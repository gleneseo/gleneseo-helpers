import { Runtime, Schema } from "effect";
import FilePath from "../helpers/file-path.js";
import GmailMessageId from "../helpers/gmail-message-id.js";

/**
 * Raised when Gmail refuses to modify a message because the saved OAuth token
 * lacks the `gmail.modify` scope, so the user has to authorize again
 */
class GmailInsufficientScopeError extends Schema.TaggedError<GmailInsufficientScopeError>()(
  "GmailInsufficientScopeError",
  {
    /** The ID of the message that could not be modified */
    messageId: GmailMessageId,
    /** The path of the OAuth token */
    tokenPath: FilePath,
    /** The underlying error that Gmail answered with */
    cause: Schema.Defect(),
  },
) {
  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 57;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default GmailInsufficientScopeError;
