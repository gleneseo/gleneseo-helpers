import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Job postings CSV is malformed CSV, such as one with an unterminated quote
 */
class JobPostingsCsvParseError extends Schema.TaggedError<JobPostingsCsvParseError>()(
  "JobPostingsCsvParseError",
  {
    /** The path of the Job postings CSV */
    path: FilePath,
    /** The underlying error that caused the parse to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 86;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default JobPostingsCsvParseError;
