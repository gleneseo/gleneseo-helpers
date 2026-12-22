import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Job postings file does not exist as a regular file at the
 * given path, or cannot be read
 */
class JobPostingsFileReadError extends Schema.TaggedError<JobPostingsFileReadError>()(
  "JobPostingsFileReadError",
  {
    /** The path of the Job postings file */
    path: FilePath,
    /** The underlying error that caused the read to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 90;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default JobPostingsFileReadError;
