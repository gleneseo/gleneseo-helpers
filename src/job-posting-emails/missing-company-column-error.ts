import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Job postings CSV is empty or has only blank lines, or its header row has no cell that is exactly `Company`
 */
class MissingCompanyColumnError extends Schema.TaggedError<MissingCompanyColumnError>()(
  "MissingCompanyColumnError",
  {
    /** The path of the Job postings CSV */
    path: FilePath,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 87;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default MissingCompanyColumnError;
