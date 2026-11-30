import { Effect, Option, Path, Schema } from "effect";
import PathInspector from "../config/path-inspector.js";
import FilePath from "../helpers/file-path.js";
import PreferencesViolation from "./preferences-violation.js";

/** The part of a Preferences file this rule reads: a usable `resume` path */
const WithResume = Schema.Struct({ resume: FilePath });

/**
 * Checks that the `resume` of a Preferences file points at a regular file. A
 * relative path is resolved against the Preferences file's directory, a
 * leading `~` is expanded to the home directory, and an absolute path is used
 * as is. Only the file's existence is checked, not its contents.
 *
 * @param preferencesPath - Path to the Preferences file the input was read from
 * @param input - The parsed JSON of the Preferences file
 * @returns An effect that resolves with one violation when nothing at the
 * resume path is a regular file, or when the path cannot be checked; empty
 * when it is a regular file, or when `resume` is not a non-empty string
 */
const findResumeViolations = (
  preferencesPath: typeof FilePath.Type,
  input: unknown,
): Effect.Effect<
  readonly PreferencesViolation[],
  never,
  PathInspector | Path.Path
> =>
  Effect.gen(function* () {
    const pathInspector = yield* PathInspector;
    const path = yield* Path.Path;

    const resume = Schema.decodeUnknownOption(WithResume)(input);
    if (Option.isNone(resume)) {
      return [];
    }

    const declaredResumePath = resume.value.resume;
    const resumePath = FilePath.make(
      declaredResumePath === "~" || declaredResumePath.startsWith("~/")
        ? path.join(
            yield* pathInspector.homeDirectory(),
            declaredResumePath.slice(1),
          )
        : path.resolve(path.dirname(preferencesPath), declaredResumePath),
    );
    const inspection = yield* pathInspector.inspectFile(resumePath);

    switch (inspection._tag) {
      case "RegularFile":
        return [];
      case "Uncheckable":
        return [
          {
            path: ["resume"],
            message: `Could not check the resume file at ${resumePath} (${inspection.error.reason._tag})`,
          },
        ];
      case "NotRegularFile":
      case "Missing":
        return [
          {
            path: ["resume"],
            message: `No resume file found at ${resumePath}`,
          },
        ];
    }
  });

export default findResumeViolations;
