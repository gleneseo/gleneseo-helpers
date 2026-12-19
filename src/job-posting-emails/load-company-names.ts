import { Array, Effect, FileSystem, pipe } from "effect";
import type FilePath from "../helpers/file-path.js";
import CompanyNamesFileReadError from "./company-names-file-read-error.js";
import { splitLines, strip } from "./python-strings.js";

/**
 * Reads the Company names file: UTF-8 text with one company name per line,
 * whose names have their surrounding whitespace trimmed and whose blank lines
 * are skipped. An empty file holds no names.
 *
 * @param path - Path to the Company names file
 * @returns An effect that resolves to the company names, in file order, or
 * fails with {@link CompanyNamesFileReadError} when the file cannot be read
 */
const loadCompanyNames: (
  path: typeof FilePath.Type,
) => Effect.Effect<
  readonly string[],
  CompanyNamesFileReadError,
  FileSystem.FileSystem
> = Effect.fn("load-company-names")(function* (path) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem
    .readFileString(path)
    .pipe(
      Effect.mapError(
        (cause) => new CompanyNamesFileReadError({ path, cause }),
      ),
    );

  return pipe(
    splitLines(text),
    Array.map(strip),
    Array.filter((name) => name !== ""),
  );
});

export default loadCompanyNames;
