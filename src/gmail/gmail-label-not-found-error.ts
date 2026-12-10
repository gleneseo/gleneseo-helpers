import { Runtime, Schema } from "effect";
import LabelName from "../helpers/label-name.js";

/**
 * Raised when no Gmail Label has the given name; Helpers never create Labels,
 * so it has to exist in Gmail first
 */
class GmailLabelNotFoundError extends Schema.TaggedError<GmailLabelNotFoundError>()(
  "GmailLabelNotFoundError",
  {
    /** The name of the Label that does not exist */
    label: LabelName,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 54;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailLabelNotFoundError;
