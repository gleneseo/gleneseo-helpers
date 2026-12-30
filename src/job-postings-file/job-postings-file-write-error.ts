import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the `json-output` folder of an Output directory cannot be
 * created, or a Job postings file cannot be written into it
 */
class JobPostingsFileWriteError extends Schema.TaggedError<JobPostingsFileWriteError>()(
  "JobPostingsFileWriteError",
  {
    /** The path of the folder or Job postings file that could not be written */
    path: FilePath,
    /** The underlying error that caused the write to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 93;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default JobPostingsFileWriteError;
