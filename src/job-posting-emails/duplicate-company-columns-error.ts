import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the header row of the Job postings CSV has more than one cell that is exactly `Company`
 */
class DuplicateCompanyColumnsError extends Schema.TaggedError<DuplicateCompanyColumnsError>()(
  "DuplicateCompanyColumnsError",
  {
    /** The path of the Job postings CSV */
    path: FilePath,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 88;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default DuplicateCompanyColumnsError;
