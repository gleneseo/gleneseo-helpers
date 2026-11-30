import os from "node:os";
import { Config, Effect, FileSystem, Option, Path, Schema } from "effect";
import FilePath from "../helpers/file-path.js";
import PreferencesViolation from "./preferences-violation.js";

/** The part of a Preferences file this rule reads: a usable `resume` path */
const WithResume = Schema.Struct({ resume: Schema.NonEmptyString });

/**
 * Finds the current user's home directory: `HOME` when it is set to a
 * non-empty value, otherwise the one the operating system reports
 */
const homeDirectory = Config.String("HOME").pipe(
  Config.option,
  Effect.orDie,
  Effect.map((home) =>
    home.pipe(
      Option.filter((x) => x !== ""),
      Option.getOrElse(() => os.homedir()),
    ),
  ),
);

/**
 * Checks that the `resume` of a Preferences file points at a regular file. A
 * relative path is resolved against the Preferences file's directory, a
 * leading `~` is expanded to the home directory, and an absolute path is used
 * as is. Only the file's existence is checked, not its contents.
 *
 * @param preferencesPath - Path to the Preferences file the input was read from
 * @param input - The parsed JSON of the Preferences file
 * @returns An effect that resolves with one violation when nothing at the
 * resume path is a regular file; empty when it is, or when `resume` is not a
 * non-empty string
 */
const findResumeViolations = (
  preferencesPath: typeof FilePath.Type,
  input: unknown,
): Effect.Effect<
  readonly PreferencesViolation[],
  never,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const resume = Schema.decodeUnknownOption(WithResume)(input);
    if (Option.isNone(resume)) {
      return [];
    }

    const raw = resume.value.resume;
    const resumePath =
      raw === "~" || raw.startsWith("~/")
        ? path.join(yield* homeDirectory, raw.slice(1))
        : path.resolve(path.dirname(preferencesPath), raw);
    const isRegularFile = yield* fileSystem.stat(resumePath).pipe(
      Effect.map((info) => info.type === "File"),
      Effect.orElseSucceed(() => false),
    );

    return isRegularFile
      ? []
      : [
          {
            path: ["resume"],
            message: `No resume file found at ${resumePath}`,
          },
        ];
  });

export default findResumeViolations;
