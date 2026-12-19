import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Company names file cannot be read
 */
class CompanyNamesFileReadError extends Schema.TaggedError<CompanyNamesFileReadError>()(
  "CompanyNamesFileReadError",
  {
    /** The path of the Company names file */
    path: FilePath,
    /** The underlying error that caused the read to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 83;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default CompanyNamesFileReadError;
