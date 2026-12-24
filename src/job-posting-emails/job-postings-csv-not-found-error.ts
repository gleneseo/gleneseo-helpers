import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Job postings CSV does not exist, cannot be read, or its path names something other than a file
 */
class JobPostingsCsvNotFoundError extends Schema.TaggedError<JobPostingsCsvNotFoundError>()(
  "JobPostingsCsvNotFoundError",
  {
    /** The path given for the Job postings CSV */
    path: FilePath,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 102;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default JobPostingsCsvNotFoundError;
