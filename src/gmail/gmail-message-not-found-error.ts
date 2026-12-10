import { Runtime, Schema } from "effect";
import GmailMessageId from "../helpers/gmail-message-id.js";

/**
 * Raised when Gmail has no message with the given ID, or rejects the ID as
 * malformed
 */
class GmailMessageNotFoundError extends Schema.TaggedError<GmailMessageNotFoundError>()(
  "GmailMessageNotFoundError",
  {
    /** The ID of the message that does not exist */
    messageId: GmailMessageId,
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 56;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailMessageNotFoundError;
