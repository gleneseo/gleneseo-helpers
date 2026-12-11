import { assert, describe, expect, it } from "@effect/vitest";
// `vi.mock` is only hoisted above the imports when `vi` comes from `vitest`
// itself, not from its `@effect/vitest` re-export
import { vi } from "vitest";
import {
  Array,
  Cause,
  Duration,
  Effect,
  Fiber,
  FileSystem,
  Function,
  Layer,
  Match,
  Option,
  Path,
  PlatformError,
  Record,
} from "effect";
import { authenticate } from "@google-cloud/local-auth";
import { TestClock } from "effect/testing";
import { type Auth, google } from "googleapis";
import GmailTools from "../../../src/gmail/gmail-tools.js";
import FilePath from "../../../src/helpers/file-path.js";
import GmailMessageId from "../../../src/helpers/gmail-message-id.js";
import LabelId from "../../../src/helpers/label-id.js";
import LabelName from "../../../src/helpers/label-name.js";

// The browser consent flow never answers, as when the user walks away from
// it; tests that reach it rely on its timeout
vi.mock("@google-cloud/local-auth", () => ({
  authenticate: vi.fn(() => new Promise<never>(() => undefined)),
}));

const credentialsPath = FilePath.make("/config/gmail.json");
const tokenPath = FilePath.make("/config/gmail-token.json");
const credentials = JSON.stringify({
  installed: { client_id: "id", client_secret: "secret" },
});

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
  const layer = GmailTools.layer.pipe(
    Layer.provide(
      FileSystem.layerNoop({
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
      }),
    ),
    Layer.provide(Path.layer),
  );
  return { layer, writeFileString, makeDirectory };
};

/**
 * Loads the client against a file system holding only the given files, so no
 * network call or browser consent flow happens
 */
const loadClient = (files: Record<string, string>) => {
  const fileSystem = makeFileSystem(files);
  return {
    ...fileSystem,
    effect: Effect.gen(function* () {
      const gmailTools = yield* GmailTools;
      return yield* gmailTools.loadClient(credentialsPath, tokenPath);
    }).pipe(Effect.provide(fileSystem.layer)),
  };
};

const consentTimeout = Duration.minutes(5);

/**
 * Requests a token against a file system holding only the given files; the
 * browser consent flow is whatever the mocked `authenticate` does
 */
const requestToken = (files: Record<string, string>) => {
  const fileSystem = makeFileSystem(files);
  return {
    ...fileSystem,
    effect: Effect.gen(function* () {
      const gmailTools = yield* GmailTools;
      return yield* gmailTools.requestToken(
        credentialsPath,
        tokenPath,
        consentTimeout,
      );
    }).pipe(Effect.provide(fileSystem.layer)),
  };
};

/**
 * A Gmail API response, an error to reject the request with, `pending` for a
 * request that never answers, or `later` for a response the test hands over
 * when it chooses
 */
type Reply =
  | { readonly data: unknown }
  | { readonly error: Error }
  | { readonly pending: true }
  | { readonly later: Promise<unknown> };

/**
 * An OAuth2 client whose requests never reach the network: googleapis hands
 * each HTTP request to the client's `request`, which answers it from
 * `respond`
 */
const fakeAuth = (
  respond: (
    url: string,
    params: Record<string, unknown>,
    body: unknown,
  ) => Reply,
): Auth.OAuth2Client => {
  const auth = new google.auth.OAuth2();
  auth.request = ((opts: {
    url: string;
    params?: Record<string, unknown>;
    data?: unknown;
  }) => {
    const reply = respond(
      opts.url,
      Option.fromNullishOr(opts.params).pipe(Option.getOrElse(() => ({}))),
      opts.data,
    );
    return Match.value(reply).pipe(
      Match.when(
        { pending: true },
        () => new Promise<never>(Function.constVoid),
      ),
      Match.when({ later: Match.defined }, ({ later }) =>
        later.then((data) => ({ data, headers: new Headers() })),
      ),
      Match.when({ error: Match.defined }, ({ error }) =>
        Promise.reject(error),
      ),
      Match.when({ data: Match.any }, ({ data }) =>
        Promise.resolve({ data, headers: new Headers() }),
      ),
      Match.exhaustive,
    );
  }) as typeof auth.request;
  return auth;
};

/**
 * The Gmail client pairing a stand-in OAuth2 client with the token path
 */
const clientFor = (auth: Auth.OAuth2Client) => ({ auth, tokenPath });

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
  ) =>
  (url: string): Reply =>
    Array.last(url.split("/")).pipe(
      Option.flatMap((id) =>
        Record.get(byId, id).pipe(Option.map((lines) => ({ id, lines }))),
      ),
      Option.match({
        onNone: () => ({ error: new Error(`No message at ${url}`) }),
        onSome: ({ id, lines }) => ({
          data: {
            id,
            raw: raw(lines),
            internalDate,
          },
        }),
      }),
    );

const timeout = Duration.seconds(10);

const NoFileSystemLayer = GmailTools.layer.pipe(
  Layer.provide(FileSystem.layerNoop({})),
  Layer.provide(Path.layer),
);

const listMessageIds = (auth: Auth.OAuth2Client) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.listMessageIds(
      clientFor(auth),
      "in:inbox",
      timeout,
    );
  }).pipe(Effect.provide(NoFileSystemLayer));

const findLabelId = (auth: Auth.OAuth2Client, name: string) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.findLabelId(
      clientFor(auth),
      LabelName.make(name),
      timeout,
    );
  }).pipe(Effect.provide(NoFileSystemLayer));

const addLabel = (
  auth: Auth.OAuth2Client,
  messageId = "msg-1",
  labelId = "Label_1",
) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.addLabel(
      clientFor(auth),
      GmailMessageId.make(messageId),
      LabelId.make(labelId),
      timeout,
    );
  }).pipe(Effect.provide(NoFileSystemLayer));

/**
 * The error googleapis rejects with for an HTTP failure: an `Error` carrying
 * the response's status and body
 */
const httpFailure = (status: number, body: unknown, message: string) =>
  Object.assign(new Error(message), {
    status,
    response: { status, data: body },
  });

const fetchEmails = (auth: Auth.OAuth2Client, ids: readonly string[]) =>
  Effect.gen(function* () {
    const gmailTools = yield* GmailTools;
    return yield* gmailTools.fetchEmails(clientFor(auth), ids, timeout);
  }).pipe(Effect.provide(NoFileSystemLayer));

describe("GmailTools", () => {
  describe("loadClient", () => {
    it.effect("should build a client from the saved token", () =>
      Effect.gen(function* () {
        const client = yield* loadClient({
          [credentialsPath]: credentials,
          [tokenPath]: JSON.stringify({
            access_token: "access",
            refresh_token: "refresh",
            expiry_date: 1,
          }),
        }).effect;

        assert.strictEqual(client.tokenPath, tokenPath);
        assert.deepStrictEqual(client.auth.credentials, {
          access_token: "access",
          refresh_token: "refresh",
          expiry_date: 1,
        });
      }),
    );

    it.effect(
      "should fail with a GmailTokenMissingError naming the token file, without opening the browser or writing, when there is no token file",
      () =>
        Effect.gen(function* () {
          vi.mocked(authenticate).mockClear();
          const subject = loadClient({ [credentialsPath]: credentials });

          const failure = yield* subject.effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailTokenMissingError");
          if (failure._tag === "GmailTokenMissingError") {
            assert.strictEqual(failure.tokenPath, tokenPath);
          }
          expect(authenticate).not.toHaveBeenCalled();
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
          vi.mocked(authenticate).mockResolvedValueOnce({
            credentials: { access_token: "access", refresh_token: "refresh" },
          } as Awaited<ReturnType<typeof authenticate>>);
          const subject = requestToken({ [credentialsPath]: credentials });

          yield* subject.effect;

          expect(authenticate).toHaveBeenLastCalledWith({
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
          vi.mocked(authenticate).mockResolvedValueOnce({
            credentials: { access_token: "new" },
          } as Awaited<ReturnType<typeof authenticate>>);
          const subject = requestToken({
            [credentialsPath]: credentials,
            [tokenPath]: JSON.stringify({ access_token: "old" }),
          });

          yield* subject.effect;

          expect(authenticate).toHaveBeenCalled();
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
          vi.mocked(authenticate).mockRejectedValueOnce(new Error("denied"));
          const subject = requestToken({ [credentialsPath]: credentials });

          const failure = yield* subject.effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailAuthError");
          expect(subject.writeFileString).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with a GmailAuthError naming the token file when the token can't be written",
      () =>
        Effect.gen(function* () {
          vi.mocked(authenticate).mockResolvedValueOnce({
            credentials: { access_token: "access" },
          } as Awaited<ReturnType<typeof authenticate>>);
          const subject = requestToken({ [credentialsPath]: credentials });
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
          vi.mocked(authenticate).mockClear();

          const failure = yield* requestToken({
            [credentialsPath]: "not json",
          }).effect.pipe(Effect.flip);

          assert.strictEqual(failure._tag, "CredentialsReadError");
          expect(authenticate).not.toHaveBeenCalled();
        }),
    );
  });

  describe("listMessageIds", () => {
    it.effect("should collect the message IDs from every page of results", () =>
      Effect.gen(function* () {
        const auth = fakeAuth((_, params) =>
          params["pageToken"] === undefined
            ? {
                data: {
                  messages: [{ id: "a" }, { id: "b" }],
                  nextPageToken: "page-2",
                },
              }
            : params["pageToken"] === "page-2"
              ? { data: { messages: [{ id: "c" }] } }
              : { error: new Error("Unexpected page") },
        );

        const ids = yield* listMessageIds(auth);

        expect([...ids]).toEqual(["a", "b", "c"]);
      }),
    );

    it.effect("should skip messages that have no ID", () =>
      Effect.gen(function* () {
        const auth = fakeAuth(() => ({
          data: { messages: [{ id: "a" }, {}] },
        }));

        const ids = yield* listMessageIds(auth);

        expect([...ids]).toEqual(["a"]);
      }),
    );

    it.effect("should return no IDs when no message matches", () =>
      Effect.gen(function* () {
        const auth = fakeAuth(() => ({ data: { resultSizeEstimate: 0 } }));

        const ids = yield* listMessageIds(auth);

        expect(ids.size).toBe(0);
      }),
    );

    it.effect("should stop paging at an empty next page token", () =>
      Effect.gen(function* () {
        const auth = fakeAuth((_, params) =>
          params["pageToken"] === undefined
            ? { data: { messages: [{ id: "a" }], nextPageToken: "" } }
            : { error: new Error("Unexpected page") },
        );

        const ids = yield* listMessageIds(auth);

        expect([...ids]).toEqual(["a"]);
      }),
    );

    it.effect("should fail with a GmailListError when listing fails", () =>
      Effect.gen(function* () {
        const auth = fakeAuth(() => ({ error: new Error("Quota exceeded") }));

        const failure = yield* listMessageIds(auth).pipe(Effect.flip);

        assert.strictEqual(failure._tag, "GmailListError");
      }),
    );

    it.effect(
      "should fail with a GmailListError wrapping a timeout when a page outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({ pending: true }));

          const fiber = yield* listMessageIds(auth).pipe(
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
          const page1 = Promise.withResolvers<unknown>();
          const page2 = Promise.withResolvers<unknown>();
          const auth = fakeAuth((_, params) =>
            params["pageToken"] === undefined
              ? { later: page1.promise }
              : { later: page2.promise },
          );

          const fiber = yield* listMessageIds(auth).pipe(Effect.forkChild);
          yield* TestClock.adjust(Duration.seconds(6));
          page1.resolve({ messages: [{ id: "a" }], nextPageToken: "page-2" });
          yield* Effect.promise(() => page1.promise);
          yield* TestClock.adjust(Duration.seconds(6));
          page2.resolve({ messages: [{ id: "b" }] });
          const ids = yield* Fiber.join(fiber);

          expect([...ids]).toEqual(["a", "b"]);
        }),
    );
  });

  describe("fetchEmails", () => {
    it.effect(
      "should parse the sender, recipient, subject, body and receive date",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(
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

          const emails = yield* fetchEmails(auth, ["a"]);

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
        }),
    );

    it.effect(
      "should use an empty recipient name and address when the email has no To",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(
            messages({
              a: ["From: ada@example.com", "Subject: Engines", "", "Body"],
            }),
          );

          const [email] = yield* fetchEmails(auth, ["a"]);

          expect(email?.to).toEqual({ name: "", email: "" });
        }),
    );

    it.effect(
      "should use the first recipient when the email has several To headers",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(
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

          const [email] = yield* fetchEmails(auth, ["a"]);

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
          const auth = fakeAuth(
            messages({ a: ["From: ada@example.com", "", ""] }),
          );

          const [email] = yield* fetchEmails(auth, ["a"]);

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
          const auth = fakeAuth(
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

          const [email] = yield* fetchEmails(auth, ["a"]);

          expect(email?.htmlBody).toBe("<p>First</p>\n<p>Second</p>");
        }),
    );

    it.effect(
      "should fail with a GmailFetchError naming the message when fetching it fails",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(messages({}));

          const failure = yield* fetchEmails(auth, ["missing"]).pipe(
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
          const auth = fakeAuth(
            messages({ a: ["From: ada@example.com", "", "Body"] }, "soon"),
          );

          const failure = yield* fetchEmails(auth, ["a"]).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailFetchError");
          assert.strictEqual(failure.messageId, "a");
        }),
    );

    it.effect(
      "should fail with a GmailFetchError naming the message wrapping a timeout when a fetch outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({ pending: true }));

          const fiber = yield* fetchEmails(auth, ["a"]).pipe(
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
    const labels = {
      data: {
        labels: [
          { id: "INBOX", name: "INBOX", type: "system" },
          { id: "Label_1", name: "processed", type: "user" },
          { id: "Label_2", name: "Professional/Jobs", type: "user" },
        ],
      },
    };

    it.effect("should resolve the ID of the Label with that name", () =>
      Effect.gen(function* () {
        const auth = fakeAuth(() => labels);

        const id = yield* findLabelId(auth, "processed");

        assert.strictEqual(id, LabelId.make("Label_1"));
      }),
    );

    it.effect("should match a nested Label by its full path", () =>
      Effect.gen(function* () {
        const auth = fakeAuth(() => labels);

        const id = yield* findLabelId(auth, "Professional/Jobs");

        assert.strictEqual(id, LabelId.make("Label_2"));
      }),
    );

    it.effect(
      "should fail with a GmailLabelNotFoundError when the name differs only in case",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => labels);

          const failure = yield* findLabelId(auth, "Processed").pipe(
            Effect.flip,
          );

          assert.strictEqual(failure._tag, "GmailLabelNotFoundError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelNotFoundError naming the Label when no label has that name, never creating one",
      () =>
        Effect.gen(function* () {
          const requested: string[] = [];
          const auth = fakeAuth((url) => {
            requested.push(url);
            return labels;
          });

          const failure = yield* findLabelId(auth, "missing").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelNotFoundError");
          expect(failure).toMatchObject({ label: "missing" });
          assert.strictEqual(requested.length, 1);
        }),
    );

    it.effect(
      "should fail with a GmailBuiltInLabelError when the name is a built-in Gmail label",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => labels);

          const failure = yield* findLabelId(auth, "INBOX").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailBuiltInLabelError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelListError naming the Label when Gmail lists it without an ID",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            data: { labels: [{ name: "processed", type: "user" }] },
          }));

          const failure = yield* findLabelId(auth, "processed").pipe(
            Effect.flip,
          );

          assert.strictEqual(failure._tag, "GmailLabelListError");
          expect(failure).toMatchObject({ label: "processed" });
        }),
    );

    it.effect("should fail with a GmailLabelListError when listing fails", () =>
      Effect.gen(function* () {
        const auth = fakeAuth(() => ({ error: new Error("Quota exceeded") }));

        const failure = yield* findLabelId(auth, "processed").pipe(Effect.flip);

        assert.strictEqual(failure._tag, "GmailLabelListError");
      }),
    );

    it.effect(
      "should fail with a GmailLabelListError wrapping a timeout when listing outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({ pending: true }));

          const fiber = yield* findLabelId(auth, "processed").pipe(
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
          const requests: { url: string; body: unknown }[] = [];
          const auth = fakeAuth((url, _, body) => {
            requests.push({ url, body });
            return { data: { id: "msg-1" } };
          });

          yield* addLabel(auth, "msg-1", "Label_1");

          assert.strictEqual(requests.length, 1);
          expect(requests[0]?.url).toMatch(/\/messages\/msg-1\/modify$/);
          assert.deepStrictEqual(requests[0]?.body, {
            addLabelIds: ["Label_1"],
          });
        }),
    );

    it.effect(
      "should succeed each time when the message already has the Label",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({ data: { id: "msg-1" } }));

          yield* addLabel(auth);
          yield* addLabel(auth);
        }),
    );

    it.effect(
      "should fail with a GmailMessageNotFoundError naming the message when Gmail answers 404",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(404, {}, "Requested entity was not found."),
          }));

          const failure = yield* addLabel(auth, "gone").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailMessageNotFoundError");
          expect(failure).toMatchObject({ messageId: "gone" });
        }),
    );

    it.effect(
      "should fail with a GmailMessageNotFoundError naming the message when Gmail answers 400 for a malformed ID",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(
              400,
              { error: { message: "Invalid id value" } },
              "Bad Request",
            ),
          }));

          const failure = yield* addLabel(auth, "foo").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailMessageNotFoundError");
          expect(failure).toMatchObject({ messageId: "foo" });
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when Gmail answers 400 for an invalid Label",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(
              400,
              { error: { message: "Invalid label: Label_9" } },
              "Bad Request",
            ),
          }));

          const failure = yield* addLabel(auth, "foo").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when a 400 body is plain text saying the ID is invalid",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(400, "Invalid id value", "Bad Request"),
          }));

          const failure = yield* addLabel(auth, "foo").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailInsufficientScopeError when Gmail answers 403 because the token's scope is too narrow",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(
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
          }));

          const failure = yield* addLabel(auth, "msg-1").pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailInsufficientScopeError");
          expect(failure).toMatchObject({ messageId: "msg-1", tokenPath });
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when Gmail answers 403 for another reason",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(
              403,
              { error: { errors: [{ reason: "rateLimitExceeded" }] } },
              "Rate limit exceeded",
            ),
          }));

          const failure = yield* addLabel(auth).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailInsufficientScopeError when only the 403 details name the narrow scope",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(
              403,
              {
                error: {
                  details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }],
                },
              },
              "Forbidden",
            ),
          }));

          const failure = yield* addLabel(auth).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailInsufficientScopeError");
          expect(failure).toMatchObject({ tokenPath });
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when a 403 body is plain text mentioning a scope reason",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({
            error: httpFailure(403, "insufficientPermissions", "Forbidden"),
          }));

          const failure = yield* addLabel(auth).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError when the request fails",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({ error: new Error("Quota exceeded") }));

          const failure = yield* addLabel(auth).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "GmailLabelRequestError");
        }),
    );

    it.effect(
      "should fail with a GmailLabelRequestError wrapping a timeout when the request outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const auth = fakeAuth(() => ({ pending: true }));

          const fiber = yield* addLabel(auth).pipe(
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
