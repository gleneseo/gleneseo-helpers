import { assert, describe, expect, it, vi } from "@effect/vitest";
import {
  Cause,
  Context,
  Duration,
  Effect,
  Fiber,
  FileSystem,
  Function,
  Layer,
  Option,
  Path,
  PlatformError,
  Record,
} from "effect";
import { TestClock } from "effect/testing";
import type { Auth, Common } from "googleapis";
import GmailApi from "../../../src/gmail/gmail-api.js";
import GmailTools from "../../../src/gmail/gmail-tools.js";
import FilePath from "../../../src/helpers/file-path.js";
import GmailMessageId from "../../../src/helpers/gmail-message-id.js";
import LabelId from "../../../src/helpers/label-id.js";
import LabelName from "../../../src/helpers/label-name.js";

type GmailApiShape = Context.Service.Shape<typeof GmailApi>;

const credentialsPath = FilePath.make("/config/gmail.json");
const tokenPath = FilePath.make("/config/gmail-token.json");
const credentials = JSON.stringify({
  installed: { client_id: "id", client_secret: "secret" },
});

/**
 * The OAuth2 client the fake `makeOAuth2Client` builds, which the tests pass
 * back in through the Gmail client so they can check what each request is
 * authorized by
 */
const auth = {} as Auth.OAuth2Client;

/**
 * The whole response a Gmail API call resolves to, carrying the given body
 */
const response = <T>(data: T) =>
  ({ data }) as unknown as Common.GaxiosResponseWithHTTP2<T>;

/**
 * A request that never answers
 */
const pending = () => new Promise<never>(Function.constVoid);

/**
 * A request the test did not expect, which fails
 */
const unexpected = () => Promise.reject(new Error("Unexpected request"));

/**
 * A stand-in for the Gmail library, recording what each method receives. The
 * browser consent flow never answers, as when the user walks away from it;
 * tests that reach it rely on its timeout. Every request the test does not
 * set up fails.
 */
const makeGmailApi = () => ({
  makeOAuth2Client: vi.fn<GmailApiShape["makeOAuth2Client"]>(() => auth),
  authenticate: vi.fn<GmailApiShape["authenticate"]>(pending),
  listMessages: vi.fn<GmailApiShape["listMessages"]>(unexpected),
  getMessage: vi.fn<GmailApiShape["getMessage"]>(unexpected),
  modifyMessage: vi.fn<GmailApiShape["modifyMessage"]>(unexpected),
  listLabels: vi.fn<GmailApiShape["listLabels"]>(unexpected),
});

type FakeGmailApi = ReturnType<typeof makeGmailApi>;

type ListMessagesResponse = Awaited<ReturnType<GmailApiShape["listMessages"]>>;

/**
 * The client local-auth's consent flow resolves to, holding the new token
 */
const consented = (token: Record<string, string>) =>
  ({ credentials: token }) as unknown as Awaited<
    ReturnType<GmailApiShape["authenticate"]>
  >;

/**
 * `GmailTools` over the fake Gmail library and the given file system
 */
const layerFor = (
  api: FakeGmailApi,
  fileSystem: Layer.Layer<FileSystem.FileSystem> = FileSystem.layerNoop({}),
) =>
  GmailTools.layer.pipe(
    Layer.provide(Layer.succeed(GmailApi, api)),
    Layer.provide(fileSystem),
    Layer.provide(Path.layer),
  );

/**
 * A file system holding only the given files, recording what is written and
 * created so tests can check that nothing was
 */
const makeFileSystem = (files: Record<string, string>) => {
  const writeFileString = vi.fn<FileSystem.FileSystem["writeFileString"]>(
    () => Effect.void,
  );
  const makeDirectory = vi.fn<FileSystem.FileSystem["makeDirectory"]>(
    () => Effect.void,
  );
  const layer = FileSystem.layerNoop({
    readFileString: (path) =>
      path in files
        ? Effect.succeed(files[path] ?? "")
        : Effect.fail(
            PlatformError.systemError({
              _tag: "NotFound",
              module: "FileSystem",
              method: "readFileString",
              pathOrDescriptor: path,
            }),
          ),
    writeFileString,
    makeDirectory,
  });
  return { layer, writeFileString, makeDirectory };
};

/**
 * Loads the client against a file system holding only the given files and the
 * fake Gmail library
 */
const loadClient = (files: Record<string, string>) => {
  const fileSystem = makeFileSystem(files);
  const api = makeGmailApi();
  return {
    ...fileSystem,
    api,
    effect: Effect.gen(function* () {
      const gmailTools = yield* GmailTools;
      return yield* gmailTools.loadClient(credentialsPath, tokenPath);
    }).pipe(Effect.provide(layerFor(api, fileSystem.layer))),
  };
};

const consentTimeout = Duration.minutes(5);

/**
 * Requests a token against a file system holding only the given files; the
 * browser consent flow is whatever the fake `authenticate` does
 */
const requestToken = (files: Record<string, string>) => {
  const fileSystem = makeFileSystem(files);
  const api = makeGmailApi();
  return {
    ...fileSystem,
    api,
    effect: Effect.gen(function* () {
      const gmailTools = yield* GmailTools;
      return yield* gmailTools.requestToken(
        credentialsPath,
        tokenPath,
        consentTimeout,
      );
    }).pipe(Effect.provide(layerFor(api, fileSystem.layer))),
  };
};

/**
 * The Gmail client pairing the stand-in OAuth2 client with the token path
 */
const client = { auth, tokenPath };

/**
 * Encodes an RFC 822 message as Gmail's `raw` format does
 */
const raw = (lines: readonly string[]) =>
  Buffer.from(lines.join("\r\n")).toString("base64url");

const receivedAt = "2026-03-01T12:00:00.000Z";

/**
 * Answers a `messages.get` request for each of the given raw messages, all
 * received at `internalDate` (by default {@link receivedAt}, in epoch
 * milliseconds)
 */
const messages =
  (
    byId: Record<string, readonly string[]>,
    internalDate = String(Date.parse(receivedAt)),
  ): GmailApiShape["getMessage"] =>
  (_, params) =>
    Option.fromNullishOr(params.id).pipe(
      Option.flatMap((id) =>
        Record.get(byId, id).pipe(Option.map((lines) => ({ id, lines }))),
      ),
      Option.match({
        onNone: () => Promise.reject(new Error("No such message")),
        onSome: ({ id, lines }) =>
          Promise.resolve(response({ id, raw: raw(lines), internalDate })),
      }),
    );

const timeout = Duration.seconds(10);

const listMessageIds = (api: FakeGmailApi) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.listMessageIds(client, "in:inbox", timeout);
  }).pipe(Effect.provide(layerFor(api)));

const findLabelId = (api: FakeGmailApi, name: string) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.findLabelId(client, LabelName.make(name), timeout);
  }).pipe(Effect.provide(layerFor(api)));

const addLabel = (
  api: FakeGmailApi,
  messageId = "msg-1",
  labelId = "Label_1",
) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.addLabel(
      client,
      GmailMessageId.make(messageId),
      LabelId.make(labelId),
      timeout,
    );
  }).pipe(Effect.provide(layerFor(api)));

/**
 * The error googleapis rejects with for an HTTP failure: an `Error` carrying
 * the response's status and body
 */
const httpFailure = (status: number, body: unknown, message: string) =>
  Object.assign(new Error(message), {
    status,
    response: { status, data: body },
  });

/**
 * A Gmail API stand-in whose `messages.modify` fails with the given error
 */
const modifyFailingWith = (error: Error) => {
  const api = makeGmailApi();
  api.modifyMessage.mockRejectedValue(error);
  return api;
};

const fetchEmails = (api: FakeGmailApi, ids: readonly string[]) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.fetchEmails(client, ids, timeout);
  }).pipe(Effect.provide(layerFor(api)));

describe("GmailTools", () => {
  describe("loadClient", () => {
    it.effect(
      "should build a client from the installed client's ID and secret and the saved token",
      () =>
        Effect.gen(function* () {
          const subject = loadClient({
            [credentialsPath]: credentials,
            [tokenPath]: JSON.stringify({
              access_token: "access",
              refresh_token: "refresh",
              expiry_date: 1,
            }),
          });

          const loaded = yield* subject.effect;

          assert.strictEqual(loaded.auth, auth);
          assert.strictEqual(loaded.tokenPath, tokenPath);
          expect(subject.api.makeOAuth2Client).toHaveBeenCalledExactlyOnceWith({
            clientId: "id",
            clientSecret: "secret",
            credentials: {
              access_token: "access",
              refresh_token: "refresh",
              expiry_date: 1,
            },
          });
        }),
    );

    it.effect(
      "should build a client from a web client's ID, secret and first redirect URI and the saved token",
      () =>
        Effect.gen(function* () {
          const subject = loadClient({
            [credentialsPath]: JSON.stringify({
              web: {
                client_id: "web-id",
                client_secret: "web-secret",
                redirect_uris: [
                  "http://localhost:3000/callback",
                  "http://localhost:4000/callback",
                ],
              },
            }),
            [tokenPath]: JSON.stringify({ access_token: "access" }),
          });

          yield* subject.effect;

          expect(subject.api.makeOAuth2Client).toHaveBeenCalledExactlyOnceWith({
            clientId: "web-id",
            clientSecret: "web-secret",
            redirectUri: "http://localhost:3000/callback",
            credentials: { access_token: "access" },
          });
        }),
    );

    it.effect(
      "should fail with a GmailTokenMissingError naming the token file, without opening the browser or writing, when there is no token file",
      () =>
        Effect.gen(function* () {
          const subject = loadClient({ [credentialsPath]: credentials });

          const failure = yield* subject.effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailTokenMissingError");
          if (failure._tag === "GmailTokenMissingError") {
            assert.strictEqual(failure.tokenPath, tokenPath);
          }
          expect(subject.api.authenticate).not.toHaveBeenCalled();
          expect(subject.api.makeOAuth2Client).not.toHaveBeenCalled();
          expect(subject.writeFileString).not.toHaveBeenCalled();
          expect(subject.makeDirectory).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with a GmailAuthError naming the token file when the token is not valid JSON",
      () =>
        Effect.gen(function* () {
          const failure = yield* loadClient({
            [credentialsPath]: credentials,
            [tokenPath]: "not json",
          }).effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailAuthError");
          if (failure._tag === "GmailAuthError") {
            assert.strictEqual(failure.tokenPath, tokenPath);
            expect(failure.cause).toBeInstanceOf(Error);
          }
        }),
    );

    it.effect(
      "should fail with a GmailAuthError when the token is not shaped like a token",
      () =>
        Effect.gen(function* () {
          const failure = yield* loadClient({
            [credentialsPath]: credentials,
            [tokenPath]: JSON.stringify({ expiry_date: "soon" }),
          }).effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailAuthError");
        }),
    );

    it.effect(
      "should fail with a CredentialsReadError when the credentials file is not valid JSON",
      () =>
        Effect.gen(function* () {
          const failure = yield* loadClient({
            [credentialsPath]: "not json",
          }).effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "CredentialsReadError");
        }),
    );

    it.effect(
      "should fail with a CredentialsReadError when the credentials file has neither an installed nor a web client",
      () =>
        Effect.gen(function* () {
          const failure = yield* loadClient({
            [credentialsPath]: JSON.stringify({}),
          }).effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "CredentialsReadError");
        }),
    );
  });

  describe("requestToken", () => {
    it.effect(
      "should create the Data directory and save the token with owner-only permissions after consent",
      () =>
        Effect.gen(function* () {
          const subject = requestToken({ [credentialsPath]: credentials });
          subject.api.authenticate.mockResolvedValueOnce(
            consented({ access_token: "access", refresh_token: "refresh" }),
          );

          yield* subject.effect;

          expect(subject.api.authenticate).toHaveBeenCalledExactlyOnceWith({
            keyfilePath: credentialsPath,
            scopes: ["https://www.googleapis.com/auth/gmail.modify"],
          });
          expect(subject.makeDirectory).toHaveBeenCalledExactlyOnceWith(
            "/config",
            { recursive: true },
          );
          expect(subject.writeFileString).toHaveBeenCalledExactlyOnceWith(
            tokenPath,
            JSON.stringify({
              access_token: "access",
              refresh_token: "refresh",
            }),
            { mode: 0o600 },
          );
        }),
    );

    it.effect(
      "should overwrite the token without reading it when one already exists",
      () =>
        Effect.gen(function* () {
          const subject = requestToken({
            [credentialsPath]: credentials,
            [tokenPath]: JSON.stringify({ access_token: "old" }),
          });
          subject.api.authenticate.mockResolvedValueOnce(
            consented({ access_token: "new" }),
          );

          yield* subject.effect;

          expect(subject.api.authenticate).toHaveBeenCalled();
          expect(subject.writeFileString).toHaveBeenCalledExactlyOnceWith(
            tokenPath,
            JSON.stringify({ access_token: "new" }),
            { mode: 0o600 },
          );
        }),
    );

    it.effect(
      "should fail with a GmailAuthError wrapping a timeout, writing nothing, when consent takes longer than the timeout",
      () =>
        Effect.gen(function* () {
          const subject = requestToken({
            [credentialsPath]: credentials,
            [tokenPath]: JSON.stringify({ access_token: "old" }),
          });
          const fiber = yield* subject.effect.pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(299));
          assert.isUndefined(fiber.pollUnsafe());

          yield* TestClock.adjust(Duration.seconds(1));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "GmailAuthError");
          if (failure._tag === "GmailAuthError") {
            assert.strictEqual(failure.tokenPath, tokenPath);
            assert.instanceOf(failure.cause, Cause.TimeoutError);
            assert.strictEqual(
              failure.cause.message,
              "Gmail consent timed out after 5m",
            );
          }
          expect(subject.writeFileString).not.toHaveBeenCalled();
          expect(subject.makeDirectory).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with a GmailAuthError, writing nothing, when consent is cancelled",
      () =>
        Effect.gen(function* () {
          const subject = requestToken({ [credentialsPath]: credentials });
          subject.api.authenticate.mockRejectedValueOnce(new Error("denied"));

          const failure = yield* subject.effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailAuthError");
          expect(subject.writeFileString).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with a GmailAuthError naming the token file when the token can't be written",
      () =>
        Effect.gen(function* () {
          const subject = requestToken({ [credentialsPath]: credentials });
          subject.api.authenticate.mockResolvedValueOnce(
            consented({ access_token: "access" }),
          );
          subject.writeFileString.mockReturnValue(
            Effect.fail(
              PlatformError.systemError({
                _tag: "PermissionDenied",
                module: "FileSystem",
                method: "writeFileString",
                pathOrDescriptor: tokenPath,
              }),
            ),
          );

          const failure = yield* subject.effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailAuthError");
          if (failure._tag === "GmailAuthError") {
            assert.strictEqual(failure.tokenPath, tokenPath);
          }
        }),
    );

    it.effect(
      "should fail with a CredentialsReadError without opening the browser when the credentials file is not valid JSON",
      () =>
        Effect.gen(function* () {
          const subject = requestToken({ [credentialsPath]: "not json" });

          const failure = yield* subject.effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "CredentialsReadError");
          expect(subject.api.authenticate).not.toHaveBeenCalled();
        }),
    );
  });

  describe("listMessageIds", () => {
    it.effect(
      "should collect the message IDs from every page of results, asking for up to 500 matching messages per page",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.listMessages.mockImplementation((_, params) =>
            params.pageToken === undefined
              ? Promise.resolve(
                  response({
                    messages: [{ id: "a" }, { id: "b" }],
                    nextPageToken: "page-2",
                  }),
                )
              : params.pageToken === "page-2"
                ? Promise.resolve(response({ messages: [{ id: "c" }] }))
                : unexpected(),
          );

          const ids = yield* listMessageIds(api);

          expect([...ids]).toEqual(["a", "b", "c"]);
          expect(api.listMessages.mock.calls).toEqual([
            [
              auth,
              { userId: "me", q: "in:inbox", maxResults: 500 },
              expect.any(AbortSignal),
            ],
            [
              auth,
              {
                userId: "me",
                q: "in:inbox",
                maxResults: 500,
                pageToken: "page-2",
              },
              expect.any(AbortSignal),
            ],
          ]);
        }),
    );

    it.effect("should skip messages that have no ID", () =>
      Effect.gen(function* () {
        const api = makeGmailApi();
        api.listMessages.mockResolvedValue(
          response({ messages: [{ id: "a" }, {}] }),
        );

        const ids = yield* listMessageIds(api);

        expect([...ids]).toEqual(["a"]);
      }),
    );

    it.effect("should return no IDs when no message matches", () =>
      Effect.gen(function* () {
        const api = makeGmailApi();
        api.listMessages.mockResolvedValue(response({ resultSizeEstimate: 0 }));

        const ids = yield* listMessageIds(api);

        expect(ids.size).toBe(0);
      }),
    );

    it.effect("should stop paging at an empty next page token", () =>
      Effect.gen(function* () {
        const api = makeGmailApi();
        api.listMessages.mockResolvedValueOnce(
          response({ messages: [{ id: "a" }], nextPageToken: "" }),
        );

        const ids = yield* listMessageIds(api);

        expect([...ids]).toEqual(["a"]);
        expect(api.listMessages).toHaveBeenCalledTimes(1);
      }),
    );

    it.effect("should fail with a GmailListError when listing fails", () =>
      Effect.gen(function* () {
        const api = makeGmailApi();
        api.listMessages.mockRejectedValue(new Error("Quota exceeded"));

        const failure = yield* listMessageIds(api).pipe(Effect.flip);

        assert.strictEqual(failure._tag, "GmailListError");
      }),
    );

    it.effect(
      "should fail with a GmailListError wrapping a timeout when a page outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.listMessages.mockImplementation(pending);

          const fiber = yield* listMessageIds(api).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "GmailListError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Message list timed out after 10s",
          );
        }),
    );

    it.effect(
      "should give each page its own timeout rather than one for the whole listing",
      () =>
        Effect.gen(function* () {
          const page1 = Promise.withResolvers<ListMessagesResponse>();
          const page2 = Promise.withResolvers<ListMessagesResponse>();
          const api = makeGmailApi();
          api.listMessages
            .mockReturnValueOnce(page1.promise)
            .mockReturnValueOnce(page2.promise);

          const fiber = yield* listMessageIds(api).pipe(Effect.forkChild);
          yield* TestClock.adjust(Duration.seconds(6));
          page1.resolve(
            response({ messages: [{ id: "a" }], nextPageToken: "page-2" }),
          );
          yield* Effect.promise(() => page1.promise);
          yield* TestClock.adjust(Duration.seconds(6));
          page2.resolve(response({ messages: [{ id: "b" }] }));
          const ids = yield* Fiber.join(fiber);

          expect([...ids]).toEqual(["a", "b"]);
        }),
    );
  });

  describe("fetchEmails", () => {
    it.effect(
      "should parse the sender, recipient, subject, body and receive date from the raw message",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(
            messages({
              a: [
                "From: Ada Lovelace <ada@example.com>",
                "To: Charles Babbage <charles@example.com>",
                "Subject: Engines",
                "",
                "First line",
                "Second line",
              ],
            }),
          );

          const emails = yield* fetchEmails(api, ["a"]);

          expect(emails).toEqual([
            {
              id: "a",
              from: { name: "Ada Lovelace", email: "ada@example.com" },
              to: { name: "Charles Babbage", email: "charles@example.com" },
              subject: "Engines",
              textBody: "First line\nSecond line",
              htmlBody: "",
              receivedAt,
            },
          ]);
          expect(api.getMessage).toHaveBeenCalledExactlyOnceWith(
            auth,
            { userId: "me", id: "a", format: "raw" },
            expect.any(AbortSignal),
          );
        }),
    );

    it.effect(
      "should use an empty recipient name and address when the email has no To",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(
            messages({
              a: ["From: ada@example.com", "Subject: Engines", "", "Body"],
            }),
          );

          const [email] = yield* fetchEmails(api, ["a"]);

          expect(email?.to).toEqual({ name: "", email: "" });
        }),
    );

    it.effect(
      "should use the first recipient when the email has several To headers",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(
            messages({
              a: [
                "From: ada@example.com",
                "To: Charles <charles@example.com>",
                "To: Mary <mary@example.com>",
                "Subject: Engines",
                "",
                "Body",
              ],
            }),
          );

          const [email] = yield* fetchEmails(api, ["a"]);

          expect(email?.to).toEqual({
            name: "Charles",
            email: "charles@example.com",
          });
        }),
    );

    it.effect(
      "should use an empty subject and bodies when the email has none",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(
            messages({ a: ["From: ada@example.com", "", ""] }),
          );

          const [email] = yield* fetchEmails(api, ["a"]);

          expect(email).toMatchObject({
            subject: "",
            textBody: "",
            htmlBody: "",
          });
        }),
    );

    it.effect(
      "should keep the HTML body of an HTML-only email with Unix line endings",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(
            messages({
              a: [
                "From: ada@example.com",
                "Subject: Engines",
                "Content-Type: text/html; charset=utf-8",
                "",
                "<p>First</p>",
                "<p>Second</p>",
              ],
            }),
          );

          const [email] = yield* fetchEmails(api, ["a"]);

          expect(email?.htmlBody).toBe("<p>First</p>\n<p>Second</p>");
        }),
    );

    it.effect(
      "should use an empty body when Gmail returns the message without its raw content",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockResolvedValue(
            response({
              id: "a",
              internalDate: String(Date.parse(receivedAt)),
            }),
          );

          const [email] = yield* fetchEmails(api, ["a"]);

          expect(email).toMatchObject({
            id: "a",
            subject: "",
            textBody: "",
            receivedAt,
          });
        }),
    );

    it.effect(
      "should fail with a GmailFetchError naming the message when fetching it fails",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(messages({}));

          const failure = yield* fetchEmails(api, ["missing"]).pipe(
            Effect.flip,
          );

          assert.strictEqual(failure._tag, "GmailFetchError");
          assert.strictEqual(failure.messageId, "missing");
        }),
    );

    it.effect(
      "should fail with a GmailFetchError naming the message when its receive date can't be read",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(
            messages({ a: ["From: ada@example.com", "", "Body"] }, "soon"),
          );

          const failure = yield* fetchEmails(api, ["a"]).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailFetchError");
          assert.strictEqual(failure.messageId, "a");
        }),
    );

    it.effect(
      "should fail with a GmailFetchError naming the message wrapping a timeout when a fetch outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.getMessage.mockImplementation(pending);

          const fiber = yield* fetchEmails(api, ["a"]).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "GmailFetchError");
          assert.strictEqual(failure.messageId, "a");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Message fetch timed out after 10s",
          );
        }),
    );
  });

  describe("findLabelId", () => {
    const labels = response({
      labels: [
        { id: "INBOX", name: "INBOX", type: "system" },
        { id: "Label_1", name: "processed", type: "user" },
        { id: "Label_2", name: "Professional/Jobs", type: "user" },
      ],
    });

    /**
     * A Gmail API stand-in whose `labels.list` answers with {@link labels}
     */
    const listingLabels = () => {
      const api = makeGmailApi();
      api.listLabels.mockResolvedValue(labels);
      return api;
    };

    it.effect("should resolve the ID of the Label with that name", () =>
      Effect.gen(function* () {
        const api = listingLabels();

        const id = yield* findLabelId(api, "processed");

        assert.strictEqual(id, LabelId.make("Label_1"));
        expect(api.listLabels).toHaveBeenCalledExactlyOnceWith(
          auth,
          { userId: "me" },
          expect.any(AbortSignal),
        );
      }),
    );

    it.effect("should match a nested Label by its full path", () =>
      Effect.gen(function* () {
        const id = yield* findLabelId(listingLabels(), "Professional/Jobs");

        assert.strictEqual(id, LabelId.make("Label_2"));
      }),
    );

    it.effect(
      "should fail with a GmailLabelNotFoundError when the name differs only in case",
      () =>
        Effect.gen(function* () {
          const failure = yield* findLabelId(listingLabels(), "Processed").pipe(
            Effect.flip,
          );

          assert.strictEqual(failure._tag, "GmailLabelNotFoundError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelNotFoundError naming the Label when no label has that name, never creating one",
      () =>
        Effect.gen(function* () {
          const api = listingLabels();

          const failure = yield* findLabelId(api, "missing").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelNotFoundError");
          expect(failure).toMatchObject({ label: "missing" });
          expect(api.listLabels).toHaveBeenCalledTimes(1);
          expect(api.modifyMessage).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with a GmailBuiltInLabelError when the name is a built-in Gmail label",
      () =>
        Effect.gen(function* () {
          const failure = yield* findLabelId(listingLabels(), "INBOX").pipe(
            Effect.flip,
          );

          assert.strictEqual(failure._tag, "GmailBuiltInLabelError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelListError naming the Label when Gmail lists it without an ID",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.listLabels.mockResolvedValue(
            response({ labels: [{ name: "processed", type: "user" }] }),
          );

          const failure = yield* findLabelId(api, "processed").pipe(
            Effect.flip,
          );

          assert.strictEqual(failure._tag, "GmailLabelListError");
          expect(failure).toMatchObject({ label: "processed" });
        }),
    );

    it.effect("should fail with a GmailLabelListError when listing fails", () =>
      Effect.gen(function* () {
        const api = makeGmailApi();
        api.listLabels.mockRejectedValue(new Error("Quota exceeded"));

        const failure = yield* findLabelId(api, "processed").pipe(Effect.flip);

        assert.strictEqual(failure._tag, "GmailLabelListError");
      }),
    );

    it.effect(
      "should fail with a GmailLabelListError wrapping a timeout when listing outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.listLabels.mockImplementation(pending);

          const fiber = yield* findLabelId(api, "processed").pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "GmailLabelListError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Label list timed out after 10s",
          );
        }),
    );
  });

  describe("addLabel", () => {
    it.effect(
      "should ask Gmail to add only that Label to only that message",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.modifyMessage.mockResolvedValue(response({ id: "msg-1" }));

          yield* addLabel(api, "msg-1", "Label_1");

          expect(api.modifyMessage).toHaveBeenCalledExactlyOnceWith(
            auth,
            {
              userId: "me",
              id: "msg-1",
              requestBody: { addLabelIds: ["Label_1"] },
            },
            expect.any(AbortSignal),
          );
        }),
    );

    it.effect(
      "should succeed each time when the message already has the Label",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.modifyMessage.mockResolvedValue(response({ id: "msg-1" }));

          yield* addLabel(api);
          yield* addLabel(api);
        }),
    );

    it.effect(
      "should fail with a GmailMessageNotFoundError naming the message when Gmail answers 404",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(404, {}, "Requested entity was not found."),
          );

          const failure = yield* addLabel(api, "gone").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailMessageNotFoundError");
          expect(failure).toMatchObject({ messageId: "gone" });
        }),
    );

    it.effect(
      "should fail with a GmailMessageNotFoundError naming the message when Gmail answers 400 for a malformed ID",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(
              400,
              { error: { message: "Invalid id value" } },
              "Bad Request",
            ),
          );

          const failure = yield* addLabel(api, "foo").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailMessageNotFoundError");
          expect(failure).toMatchObject({ messageId: "foo" });
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when Gmail answers 400 for an invalid Label",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(
              400,
              { error: { message: "Invalid label: Label_9" } },
              "Bad Request",
            ),
          );

          const failure = yield* addLabel(api, "foo").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when a 400 body is plain text saying the ID is invalid",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(400, "Invalid id value", "Bad Request"),
          );

          const failure = yield* addLabel(api, "foo").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailInsufficientScopeError when Gmail answers 403 because the token's scope is too narrow",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(
              403,
              {
                error: {
                  code: 403,
                  message: "Request had insufficient authentication scopes.",
                  errors: [
                    { reason: "insufficientPermissions", domain: "global" },
                  ],
                  status: "PERMISSION_DENIED",
                  details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }],
                },
              },
              "Request had insufficient authentication scopes.",
            ),
          );

          const failure = yield* addLabel(api, "msg-1").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailInsufficientScopeError");
          expect(failure).toMatchObject({ messageId: "msg-1", tokenPath });
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when Gmail answers 403 for another reason",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(
              403,
              { error: { errors: [{ reason: "rateLimitExceeded" }] } },
              "Rate limit exceeded",
            ),
          );

          const failure = yield* addLabel(api).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailInsufficientScopeError when only the 403 details name the narrow scope",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(
              403,
              {
                error: {
                  details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }],
                },
              },
              "Forbidden",
            ),
          );

          const failure = yield* addLabel(api).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailInsufficientScopeError");
          expect(failure).toMatchObject({ tokenPath });
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when a 403 body is plain text mentioning a scope reason",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(
            httpFailure(403, "insufficientPermissions", "Forbidden"),
          );

          const failure = yield* addLabel(api).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when the request fails",
      () =>
        Effect.gen(function* () {
          const api = modifyFailingWith(new Error("Quota exceeded"));

          const failure = yield* addLabel(api).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError wrapping a timeout when the request outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGmailApi();
          api.modifyMessage.mockImplementation(pending);

          const fiber = yield* addLabel(api).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Label add timed out after 10s",
          );
        }),
    );
  });
});
