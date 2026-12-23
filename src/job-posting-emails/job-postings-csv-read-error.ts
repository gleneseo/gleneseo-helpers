import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Job postings CSV cannot be read
 */
class JobPostingsCsvReadError extends Schema.TaggedError<JobPostingsCsvReadError>()(
  "JobPostingsCsvReadError",
  {
    /** The path of the Job postings CSV */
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

export default JobPostingsCsvReadError;
