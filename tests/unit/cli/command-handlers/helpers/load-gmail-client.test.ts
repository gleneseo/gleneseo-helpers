import { assert, describe, expect, it, vi } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import type { Auth } from "googleapis";
import loadGmailClient from "../../../../../src/cli/command-handlers/helpers/load-gmail-client.js";
import CredentialsFileResolver from "../../../../../src/config/credentials-file-resolver.js";
import WellKnownFileLocator from "../../../../../src/config/well-known-file-locator.js";
import GmailTokenMissingError from "../../../../../src/gmail/gmail-token-missing-error.js";
import GmailTools from "../../../../../src/gmail/gmail-tools.js";
import FilePath from "../../../../../src/helpers/file-path.js";

const credentials = FilePath.make("/secrets/client.json");
const token = FilePath.make("/data/token.json");
// A stand-in client: the loader never uses it, it only passes it along
const auth = {} as Auth.OAuth2Client;
const statusLine = `Loading OAuth token [${token}] with OAuth2 credentials file [${credentials}] (flag).`;

const makeDoubles = (failure?: GmailTokenMissingError) => {
  const statuses: string[] = [];
  return {
    statuses,
    logStatus: (message: string) =>
      Effect.sync(() => {
        statuses.push(message);
      }),
    loadClient: vi.fn(() =>
      failure ? Effect.fail(failure) : Effect.succeed(auth),
    ),
  };
};

const run = (doubles: ReturnType<typeof makeDoubles>) =>
  loadGmailClient(
    Option.some(credentials),
    Option.some(token),
    doubles.logStatus,
  ).pipe(
    Effect.provide(
      Layer.mergeAll(
        Layer.succeed(CredentialsFileResolver, {
          resolve: () =>
            Effect.succeed({ path: credentials, source: "flag" as const }),
        }),
        Layer.succeed(WellKnownFileLocator, {
          locate: () =>
            Effect.succeed({
              path: token,
              source: "flag" as const,
              exists: true,
            }),
        }),
        Layer.succeed(GmailTools, {
          requestToken: () => Effect.die("the loader never authorizes"),
          loadClient: doubles.loadClient,
          findLabelId: () => Effect.die("unused"),
          addLabel: () => Effect.die("unused"),
          listMessageIds: () => Effect.die("unused"),
          fetchEmails: () => Effect.die("unused"),
        }),
      ),
    ),
  );

describe("loadGmailClient", () => {
  it.effect(
    "should load the client from both files and return it with the OAuth token path",
    () =>
      Effect.gen(function* () {
        const doubles = makeDoubles();

        const loaded = yield* run(doubles);

        expect(doubles.loadClient).toHaveBeenCalledExactlyOnceWith(
          credentials,
          token,
        );
        assert.strictEqual(loaded.auth, auth);
        assert.strictEqual(loaded.tokenPath, token);
      }),
  );

  it.effect("should log the Loading OAuth token line", () =>
    Effect.gen(function* () {
      const doubles = makeDoubles();

      yield* run(doubles);

      assert.deepStrictEqual(doubles.statuses, [statusLine]);
    }),
  );

  it.effect(
    "should still log the line when loading the client fails, failing with the same error",
    () =>
      Effect.gen(function* () {
        const error = new GmailTokenMissingError({ tokenPath: token });
        const doubles = makeDoubles(error);

        const failure = yield* run(doubles).pipe(Effect.flip);

        assert.strictEqual(failure, error);
        assert.deepStrictEqual(doubles.statuses, [statusLine]);
      }),
  );
});
