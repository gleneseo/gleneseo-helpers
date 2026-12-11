import { assert, describe, expect, it, vi } from "@effect/vitest";
import { Duration, Effect, Layer, Option, Runtime } from "effect";
import { TestConsole } from "effect/testing";
import banner from "../../../../src/cli/banner.js";
import handleGmailAuthorizeCommand from "../../../../src/cli/command-handlers/handle-gmail-authorize-command.js";
import CredentialsFileNotFoundError from "../../../../src/config/credentials-file-not-found-error.js";
import CredentialsFileResolver from "../../../../src/config/credentials-file-resolver.js";
import WellKnownFileLocator from "../../../../src/config/well-known-file-locator.js";
import CredentialsReadError from "../../../../src/gmail/credentials-read-error.js";
import GmailAuthError from "../../../../src/gmail/gmail-auth-error.js";
import GmailTools from "../../../../src/gmail/gmail-tools.js";
import FilePath from "../../../../src/helpers/file-path.js";
import TimeoutSeconds from "../../../../src/helpers/timeout-seconds.js";

const credentials = FilePath.make("/secrets/client.json");
const token = FilePath.make("/data/token.json");
const wellKnown = (fileName: string) =>
  FilePath.make(`/config/gleneseo-helpers/${fileName}`);
const timeoutSeconds = TimeoutSeconds.make(120);

const makeDoubles = (
  overrides: {
    resolve?: () => Effect.Effect<
      { path: typeof FilePath.Type; source: "flag" | "well-known location" },
      CredentialsFileNotFoundError
    >;
    requestToken?: () => Effect.Effect<
      void,
      CredentialsReadError | GmailAuthError
    >;
  } = {},
) => ({
  resolve: vi.fn(
    overrides.resolve ??
      ((explicitPath: Option.Option<typeof FilePath.Type>) =>
        Effect.succeed({
          path: Option.getOrElse(explicitPath, () => wellKnown("gmail.json")),
          source: Option.isSome(explicitPath)
            ? ("flag" as const)
            : ("well-known location" as const),
        })),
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
  requestToken: vi.fn(overrides.requestToken ?? (() => Effect.void)),
});

const provideDoubles =
  (doubles: ReturnType<typeof makeDoubles>) =>
  <A, E, R>(self: Effect.Effect<A, E, R>) =>
    self.pipe(
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(CredentialsFileResolver, { resolve: doubles.resolve }),
          Layer.succeed(WellKnownFileLocator, { locate: doubles.locate }),
          Layer.succeed(GmailTools, {
            requestToken: doubles.requestToken,
            loadClient: () => Effect.die("gmail-authorize only requests"),
            findLabelId: () => Effect.die("gmail never labels"),
            addLabel: () => Effect.die("gmail never labels"),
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

describe("handleGmailAuthorizeCommand", () => {
  it.effect(
    "should request the token with the given paths and timeout, logging status messages, including the saved path, to standard error only",
    () =>
      Effect.gen(function* () {
        const doubles = makeDoubles();

        yield* handleGmailAuthorizeCommand(
          Option.some(credentials),
          Option.some(token),
          false,
          timeoutSeconds,
        ).pipe(provideDoubles(doubles));

        expect(doubles.resolve).toHaveBeenCalledExactlyOnceWith(
          Option.some(credentials),
        );
        expect(doubles.requestToken).toHaveBeenCalledExactlyOnceWith(
          credentials,
          token,
          Duration.seconds(timeoutSeconds),
        );
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `Opening browser to authorize Gmail access with OAuth2 credentials file [${credentials}] (flag), waiting up to 2m...`,
          `✅ Saved OAuth token to [${token}].`,
        ]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect("should use the well-known locations when no paths are given", () =>
    Effect.gen(function* () {
      const doubles = makeDoubles();

      yield* handleGmailAuthorizeCommand(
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
      expect(doubles.requestToken).toHaveBeenCalledExactlyOnceWith(
        wellKnown("gmail.json"),
        wellKnown("gmail-token.json"),
        Duration.seconds(timeoutSeconds),
      );
    }),
  );

  it.effect("should print the banner when standard error is a terminal", () =>
    Effect.gen(function* () {
      yield* withTTY(
        true,
        handleGmailAuthorizeCommand(
          Option.some(credentials),
          Option.some(token),
          false,
          timeoutSeconds,
        ).pipe(provideDoubles(makeDoubles())),
      );

      assert.strictEqual((yield* TestConsole.errorLines)[0], banner);
      assert.deepStrictEqual(yield* TestConsole.logLines, []);
    }),
  );

  it.effect("should print nothing when quiet", () =>
    Effect.gen(function* () {
      yield* withTTY(
        true,
        handleGmailAuthorizeCommand(
          Option.some(credentials),
          Option.some(token),
          true,
          timeoutSeconds,
        ).pipe(provideDoubles(makeDoubles())),
      );

      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
    }),
  );

  it.effect(
    "should fail with a distinct exit code on a missing credentials file after logging it",
    () =>
      Effect.gen(function* () {
        const notFound = new CredentialsFileNotFoundError({
          path: wellKnown("gmail.json"),
          source: "well-known location",
        });
        const doubles = makeDoubles({ resolve: () => Effect.fail(notFound) });

        const failure = yield* handleGmailAuthorizeCommand(
          Option.none(),
          Option.some(token),
          false,
          timeoutSeconds,
        ).pipe(provideDoubles(doubles), Effect.flip);

        expect(doubles.requestToken).not.toHaveBeenCalled();
        expect(failure).toStrictEqual(notFound);
        expect(Runtime.getErrorExitCode(failure)).toBe(41);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          `❌ Could not find OAuth2 credentials file [${wellKnown("gmail.json")}] (well-known location). Make sure the file exists.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code on an unreadable credentials file after logging it",
    () =>
      Effect.gen(function* () {
        const error = new CredentialsReadError({
          path: credentials,
          cause: new Error("bad json"),
        });
        const doubles = makeDoubles({
          requestToken: () => Effect.fail(error),
        });

        const failure = yield* handleGmailAuthorizeCommand(
          Option.some(credentials),
          Option.some(token),
          false,
          timeoutSeconds,
        ).pipe(provideDoubles(doubles), Effect.flip);

        expect(failure).toStrictEqual(error);
        expect(Runtime.getErrorExitCode(failure)).toBe(42);
        assert.deepStrictEqual((yield* TestConsole.errorLines).slice(-1), [
          `❌ Could not read OAuth2 credentials file [${credentials}] (bad json). Make sure it is a Google OAuth client JSON file.`,
        ]);
      }),
  );

  it.effect(
    "should fail with a distinct exit code on an authorization failure after logging it",
    () =>
      Effect.gen(function* () {
        const error = new GmailAuthError({
          tokenPath: token,
          cause: new Error("timed out"),
        });
        const doubles = makeDoubles({
          requestToken: () => Effect.fail(error),
        });

        const failure = yield* handleGmailAuthorizeCommand(
          Option.some(credentials),
          Option.some(token),
          false,
          timeoutSeconds,
        ).pipe(provideDoubles(doubles), Effect.flip);

        expect(failure).toStrictEqual(error);
        expect(Runtime.getErrorExitCode(failure)).toBe(50);
        assert.deepStrictEqual((yield* TestConsole.errorLines).slice(-1), [
          `❌ Error while authorizing with Gmail for OAuth token [${token}] (timed out). If it timed out, raise --timeout. Please try again.`,
        ]);
      }),
  );
});
