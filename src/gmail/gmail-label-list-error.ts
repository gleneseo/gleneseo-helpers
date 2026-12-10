import { Runtime, Schema } from "effect";
import LabelName from "../helpers/label-name.js";

/**
 * Raised when listing the Gmail labels to find a Label fails, or the list
 * holds the Label without an ID
 */
class GmailLabelListError extends Schema.TaggedError<GmailLabelListError>()(
  "GmailLabelListError",
  {
    /** The full name of the Label being looked up */
    label: LabelName,
    /** The underlying error that caused the listing to fail */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 59;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailLabelListError;
