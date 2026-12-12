import { assert, describe, expect, it, vi } from "@effect/vitest";
import { Duration, Effect, Layer, Option, Runtime } from "effect";
import { TestConsole } from "effect/testing";
import type { Auth } from "googleapis";
import banner from "../../../../src/cli/banner.js";
import handleGmailLabelCommand from "../../../../src/cli/command-handlers/handle-gmail-label-command.js";
import CredentialsFileNotFoundError from "../../../../src/config/credentials-file-not-found-error.js";
import CredentialsFileResolver from "../../../../src/config/credentials-file-resolver.js";
import WellKnownFileLocator from "../../../../src/config/well-known-file-locator.js";
import CredentialsReadError from "../../../../src/gmail/credentials-read-error.js";
import GmailAuthError from "../../../../src/gmail/gmail-auth-error.js";
import GmailBuiltInLabelError from "../../../../src/gmail/gmail-built-in-label-error.js";
import GmailInsufficientScopeError from "../../../../src/gmail/gmail-insufficient-scope-error.js";
import GmailLabelRequestError from "../../../../src/gmail/gmail-label-request-error.js";
import GmailLabelListError from "../../../../src/gmail/gmail-label-list-error.js";
import GmailLabelNotFoundError from "../../../../src/gmail/gmail-label-not-found-error.js";
import GmailMessageNotFoundError from "../../../../src/gmail/gmail-message-not-found-error.js";
import GmailTokenMissingError from "../../../../src/gmail/gmail-token-missing-error.js";
import GmailTools from "../../../../src/gmail/gmail-tools.js";
import FilePath from "../../../../src/helpers/file-path.js";
import GmailMessageId from "../../../../src/helpers/gmail-message-id.js";
import LabelId from "../../../../src/helpers/label-id.js";
import LabelName from "../../../../src/helpers/label-name.js";
import TimeoutSeconds from "../../../../src/helpers/timeout-seconds.js";

const credentials = FilePath.make("/secrets/client.json");
const token = FilePath.make("/data/token.json");
const wellKnown = (fileName: string) =>
  FilePath.make(`/config/gleneseo-helpers/${fileName}`);
const messageId = GmailMessageId.make("msg-1");
const label = LabelName.make("processed");
const labelId = LabelId.make("Label_1");
const timeoutSeconds = TimeoutSeconds.make(10);
// A stand-in client: the doubles never use it, they only pass it along
const client = { auth: {} as unknown as Auth.OAuth2Client, tokenPath: token };

type Stage = "resolve" | "loadClient" | "findLabelId" | "addLabel";

/**
 * Doubles that all succeed, except the one stage given a failure
 */
const makeDoubles = (failure?: { stage: Stage; error: Error }) => {
  // Each stage's double fails with whichever error its case gives it, which
  // the stage's real type can't express, so the failure is typed as `never`
  const at = <A>(stage: Stage, value: A): Effect.Effect<A> =>
    failure?.stage === stage
      ? (Effect.fail(failure.error) as Effect.Effect<never>)
      : Effect.succeed(value);
  return {
    resolve: vi.fn((explicitPath: Option.Option<typeof FilePath.Type>) =>
      at("resolve", {
        path: Option.getOrElse(explicitPath, () => wellKnown("gmail.json")),
        source: Option.isSome(explicitPath)
          ? ("flag" as const)
          : ("well-known location" as const),
      }),
    ),
    locate: vi.fn(
      (
        explicitPath: Option.Option<typeof FilePath.Type>,
        _directory: "config" | "data",
        fileName: string,
      ) =>
        Effect.succeed({
          path: Option.getOrElse(explicitPath, () => wellKnown(fileName)),
          source: Option.isSome(explicitPath)
            ? ("flag" as const)
            : ("well-known location" as const),
          exists: true,
        }),
    ),
    loadClient: vi.fn(() => at("loadClient", client)),
    findLabelId: vi.fn(() => at("findLabelId", labelId)),
    addLabel: vi.fn(() => at("addLabel", undefined)),
  };
};

const provideDoubles =
  (doubles: ReturnType<typeof makeDoubles>) =>
  <A, E, R>(self: Effect.Effect<A, E, R>) =>
    self.pipe(
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(CredentialsFileResolver, { resolve: doubles.resolve }),
          Layer.succeed(WellKnownFileLocator, { locate: doubles.locate }),
          Layer.succeed(GmailTools, {
            requestToken: () => Effect.die("gmail-label never authorizes"),
            loadClient: doubles.loadClient,
            findLabelId: doubles.findLabelId,
            addLabel: doubles.addLabel,
            listMessageIds: () => Effect.die("unused"),
            fetchEmails: () => Effect.die("unused"),
          }),
        ),
      ),
    );

const withTTY = <A, E, R>(isTTY: boolean, effect: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = process.stderr.isTTY;
      process.stderr.isTTY = isTTY;
      return original;
    }),
    () => effect,
    (original) =>
      Effect.sync(() => {
        process.stderr.isTTY = original;
      }),
  );

const run = (doubles: ReturnType<typeof makeDoubles>, quiet = false) =>
  handleGmailLabelCommand(
    messageId,
    label,
    Option.some(credentials),
    Option.some(token),
    quiet,
    timeoutSeconds,
  ).pipe(provideDoubles(doubles));

describe("handleGmailLabelCommand", () => {
  it.effect(
    "should add the Label found by name to the message and log its status messages to standard error only",
    () =>
      Effect.gen(function* () {
        const doubles = makeDoubles();

        yield* run(doubles);

        expect(doubles.resolve).toHaveBeenCalledExactlyOnceWith(
          Option.some(credentials),
        );
        expect(doubles.loadClient).toHaveBeenCalledExactlyOnceWith(
          credentials,
          token,
        );
        expect(doubles.findLabelId).toHaveBeenCalledExactlyOnceWith(
          client,
          label,
          Duration.seconds(timeoutSeconds),
        );
        expect(doubles.addLabel).toHaveBeenCalledExactlyOnceWith(
          client,
          messageId,
          labelId,
          Duration.seconds(timeoutSeconds),
        );
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `Loading OAuth token [${token}] with OAuth2 credentials file [${credentials}] (flag).`,
          `Added Label "processed" to message msg-1`,
        ]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect("should use the well-known locations when no paths are given", () =>
    Effect.gen(function* () {
      const doubles = makeDoubles();

      yield* handleGmailLabelCommand(
        messageId,
        label,
        Option.none(),
        Option.none(),
        false,
        timeoutSeconds,
      ).pipe(provideDoubles(doubles));

      expect(doubles.locate).toHaveBeenCalledExactlyOnceWith(
        Option.none(),
        "data",
        "gmail-token.json",
      );
      expect(doubles.loadClient).toHaveBeenCalledExactlyOnceWith(
        wellKnown("gmail.json"),
        wellKnown("gmail-token.json"),
      );
    }),
  );

  it.effect("should print the banner when standard error is a terminal", () =>
    Effect.gen(function* () {
      yield* withTTY(true, run(makeDoubles()));

      assert.strictEqual((yield* TestConsole.errorLines)[0], banner);
      assert.deepStrictEqual(yield* TestConsole.logLines, []);
    }),
  );

  it.effect("should print nothing when quiet", () =>
    Effect.gen(function* () {
      yield* withTTY(true, run(makeDoubles(), true));

      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
    }),
  );

  describe("when a step fails", () => {
    const cases: readonly {
      readonly name: string;
      readonly stage: Stage;
      readonly error: Error;
      readonly exitCode: number;
      readonly message: string;
    }[] = [
      {
        name: "a missing credentials file",
        stage: "resolve",
        error: new CredentialsFileNotFoundError({
          path: wellKnown("gmail.json"),
          source: "well-known location",
        }),
        exitCode: 41,
        message: `❌ Could not find OAuth2 credentials file [${wellKnown("gmail.json")}] (well-known location). Make sure the file exists.`,
      },
      {
        name: "an unreadable credentials file",
        stage: "loadClient",
        error: new CredentialsReadError({
          path: credentials,
          cause: new Error("bad json"),
        }),
        exitCode: 42,
        message: `❌ Could not read OAuth2 credentials file [${credentials}] (bad json). Make sure it is a Google OAuth client JSON file.`,
      },
      {
        name: "an unreadable OAuth token",
        stage: "loadClient",
        error: new GmailAuthError({
          tokenPath: token,
          cause: new Error("bad token"),
        }),
        exitCode: 50,
        message: `❌ Error while loading the OAuth token [${token}] (bad token). Run \`gleneseo-helpers gmail-authorize\` to authorize again.`,
      },
      {
        name: "a missing OAuth token",
        stage: "loadClient",
        error: new GmailTokenMissingError({ tokenPath: token }),
        exitCode: 53,
        message: `❌ Could not find the OAuth token [${token}]. Run \`gleneseo-helpers gmail-authorize\` first.`,
      },
      {
        name: "a Label that does not exist",
        stage: "findLabelId",
        error: new GmailLabelNotFoundError({ label }),
        exitCode: 54,
        message:
          "❌ Could not find the Label [processed] in Gmail. Helpers never create Labels, so create it in Gmail first.",
      },
      {
        name: "a built-in Gmail label",
        stage: "findLabelId",
        error: new GmailBuiltInLabelError({ label: LabelName.make("INBOX") }),
        exitCode: 55,
        message:
          "❌ [INBOX] is a built-in Gmail label. Only user-created Labels are supported.",
      },
      {
        name: "a message that does not exist",
        stage: "addLabel",
        error: new GmailMessageNotFoundError({ messageId }),
        exitCode: 56,
        message:
          "❌ Could not find the Gmail message [msg-1]. Check the message ID.",
      },
      {
        name: "an OAuth token without the gmail.modify scope",
        stage: "addLabel",
        error: new GmailInsufficientScopeError({
          messageId,
          tokenPath: token,
          cause: new Error("insufficient"),
        }),
        exitCode: 57,
        message: `❌ The OAuth token [${token}] lacks the gmail.modify access needed to add a Label to message [msg-1]. Delete [${token}] and run \`gleneseo-helpers gmail-authorize\` to consent again.`,
      },
      {
        name: "another Gmail failure while listing labels",
        stage: "findLabelId",
        error: new GmailLabelListError({
          label,
          cause: new Error("Quota exceeded"),
        }),
        exitCode: 59,
        message:
          "❌ Error while listing the Gmail labels to find the Label [processed] (Quota exceeded). Please check your setup and try again.",
      },
      {
        name: "an expired authorization while listing labels",
        stage: "findLabelId",
        error: new GmailLabelListError({
          label,
          cause: new Error("invalid_grant"),
        }),
        exitCode: 59,
        message:
          "❌ Error while listing the Gmail labels to find the Label [processed] (invalid_grant). Authorization expired. Run `gleneseo-helpers gmail-authorize`.",
      },
      {
        name: "an expired authorization while adding the Label",
        stage: "addLabel",
        error: new GmailLabelRequestError({
          cause: new Error("invalid_grant"),
        }),
        exitCode: 58,
        message:
          "❌ Error while adding Label [processed] to message [msg-1] in Gmail (invalid_grant). Authorization expired. Run `gleneseo-helpers gmail-authorize`.",
      },
    ];

    for (const { name, stage, error, exitCode, message } of cases) {
      it.effect(
        `should fail with the error's own exit code after logging it for ${name}`,
        () =>
          Effect.gen(function* () {
            const doubles = makeDoubles({ stage, error });

            const failure = yield* run(doubles).pipe(Effect.flip);

            expect(failure).toStrictEqual(error);
            expect(Runtime.getErrorExitCode(failure)).toBe(exitCode);
            assert.deepStrictEqual((yield* TestConsole.errorLines).slice(-1), [
              message,
            ]);
          }),
      );
    }

    it.effect("should not add any Label when the Label is not found", () =>
      Effect.gen(function* () {
        const doubles = makeDoubles({
          stage: "findLabelId",
          error: new GmailLabelNotFoundError({ label }),
        });

        yield* run(doubles).pipe(Effect.flip);

        expect(doubles.addLabel).not.toHaveBeenCalled();
      }),
    );

    it.effect("should still print errors when quiet", () =>
      Effect.gen(function* () {
        const doubles = makeDoubles({
          stage: "addLabel",
          error: new GmailMessageNotFoundError({ messageId }),
        });

        yield* run(doubles, true).pipe(Effect.flip);

        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "❌ Could not find the Gmail message [msg-1]. Check the message ID.",
        ]);
      }),
    );
  });
});
