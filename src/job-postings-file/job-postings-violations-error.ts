import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when the Job postings file contains valid JSON that breaks the
 * Parsed posting schema: its top level is not an array, or one or more of its
 * Parsed postings has a missing, wrongly typed or extra field
 */
class JobPostingsViolationsError extends Schema.TaggedError<JobPostingsViolationsError>()(
  "JobPostingsViolationsError",
  {
    /** The path of the Job postings file */
    path: FilePath,
    /** Every violation, as `<location> <message>` lines in the order the schema reports them */
    violations: Schema.Array(Schema.String),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 92;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default JobPostingsViolationsError;
