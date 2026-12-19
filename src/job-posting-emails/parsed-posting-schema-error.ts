import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";

/**
 * Raised when a Parsed posting taken from the Job posting email fails the
 * Parsed posting schema
 */
class ParsedPostingSchemaError extends Schema.TaggedError<ParsedPostingSchemaError>()(
  "ParsedPostingSchemaError",
  {
    /** The path of the email file */
    path: FilePath,
    /** Every violation, as `<location> <message>` lines in the order the schema reports them */
    violations: Schema.Array(Schema.String),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 84;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default ParsedPostingSchemaError;
