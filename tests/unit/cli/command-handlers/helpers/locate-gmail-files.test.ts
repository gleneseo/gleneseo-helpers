import { describe, expect, it, vi } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import locateGmailFiles from "../../../../../src/cli/command-handlers/helpers/locate-gmail-files.js";
import CredentialsFileNotFoundError from "../../../../../src/config/credentials-file-not-found-error.js";
import CredentialsFileResolver from "../../../../../src/config/credentials-file-resolver.js";
import WellKnownFileLocator from "../../../../../src/config/well-known-file-locator.js";
import FilePath from "../../../../../src/helpers/file-path.js";

const credentials = FilePath.make("/secrets/client.json");
const token = FilePath.make("/data/token.json");
const wellKnown = (fileName: string) =>
  FilePath.make(`/home/gleneseo-helpers/${fileName}`);

const makeDoubles = (notFound?: CredentialsFileNotFoundError) => ({
  resolve: vi.fn(() =>
    notFound
      ? Effect.fail(notFound)
      : Effect.succeed({ path: credentials, source: "flag" as const }),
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
});

const provideDoubles =
  (doubles: ReturnType<typeof makeDoubles>) =>
  <A, E, R>(self: Effect.Effect<A, E, R>) =>
    self.pipe(
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(CredentialsFileResolver, { resolve: doubles.resolve }),
          Layer.succeed(WellKnownFileLocator, { locate: doubles.locate }),
        ),
      ),
    );

describe("locateGmailFiles", () => {
  it.effect(
    "should locate the OAuth token as gmail-token.json in the Data directory when no --token is given",
    () =>
      Effect.gen(function* () {
        const doubles = makeDoubles();

        const files = yield* locateGmailFiles(
          Option.some(credentials),
          Option.none(),
        ).pipe(provideDoubles(doubles));

        expect(doubles.resolve).toHaveBeenCalledExactlyOnceWith(
          Option.some(credentials),
        );
        expect(doubles.locate).toHaveBeenCalledExactlyOnceWith(
          Option.none(),
          "data",
          "gmail-token.json",
        );
        expect(files).toStrictEqual({
          credentialsFile: { path: credentials, source: "flag" },
          tokenPath: wellKnown("gmail-token.json"),
        });
      }),
  );

  it.effect("should use the given OAuth token path", () =>
    Effect.gen(function* () {
      const files = yield* locateGmailFiles(
        Option.some(credentials),
        Option.some(token),
      ).pipe(provideDoubles(makeDoubles()));

      expect(files.tokenPath).toBe(token);
    }),
  );

  it.effect(
    "should fail with CredentialsFileNotFoundError without locating the OAuth token",
    () =>
      Effect.gen(function* () {
        const notFound = new CredentialsFileNotFoundError({
          path: wellKnown("gmail.json"),
          source: "well-known location",
        });
        const doubles = makeDoubles(notFound);

        const failure = yield* locateGmailFiles(
          Option.none(),
          Option.none(),
        ).pipe(provideDoubles(doubles), Effect.flip);

        expect(failure).toBe(notFound);
        expect(doubles.locate).not.toHaveBeenCalled();
      }),
  );
});
