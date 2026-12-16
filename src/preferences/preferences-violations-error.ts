import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";
import PreferencesViolation from "./preferences-violation.js";

/**
 * Raised when the Preferences file contains valid JSON that breaks one or
 * more of the rules a Preferences file must follow
 */
class PreferencesViolationsError extends Schema.TaggedError<PreferencesViolationsError>()(
  "PreferencesViolationsError",
  {
    /** The path of the Preferences file */
    path: FilePath,
    /** Every violation found in the file, in the order they are printed */
    violations: Schema.Array(PreferencesViolation),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 72;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default PreferencesViolationsError;
