import { Runtime, Schema } from "effect";
import LabelName from "../helpers/label-name.js";

/**
 * Raised when the given name is a built-in Gmail label such as `INBOX` or
 * `STARRED`, which is not a Label
 */
class GmailBuiltInLabelError extends Schema.TaggedError<GmailBuiltInLabelError>()(
  "GmailBuiltInLabelError",
  {
    /** The name of the built-in label */
    label: LabelName,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 55;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailBuiltInLabelError;
