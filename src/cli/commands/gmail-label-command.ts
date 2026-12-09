import { Argument, Command, Flag } from "effect/cli";
import handleGmailLabelCommand from "../command-handlers/handle-gmail-label-command.js";
import GmailMessageId from "../../helpers/gmail-message-id.js";
import LabelName from "../../helpers/label-name.js";
import TimeoutSeconds from "../../helpers/timeout-seconds.js";
import credentialsFlag from "./helpers/credentials-flag.js";
import timeoutFlag from "./helpers/timeout-flag.js";
import tokenFlag from "./helpers/token-flag.js";

const messageId = Argument.String("gmail-message-id").pipe(
  Argument.withSchema(GmailMessageId),
  Argument.withDescription(
    "The Gmail message ID of the email to label (as in the file names the gmail helper saves)",
  ),
);

const label = Argument.String("label").pipe(
  Argument.withSchema(LabelName),
  Argument.withDescription(
    "The full name of an existing user-created Gmail label, matched exactly (e.g. Professional/Jobs)",
  ),
);

const quiet = Flag.Boolean("quiet").pipe(
  Flag.withAlias("q"),
  Flag.withDefault(false),
  Flag.withDescription(
    "Suppress the banner and status messages (default: false)",
  ),
);

const timeoutSeconds = timeoutFlag(TimeoutSeconds.make(10), "Gmail");

const gmailLabelCommand = Command.make(
  "gmail-label",
  {
    messageId,
    label,
    credentials: credentialsFlag,
    token: tokenFlag,
    quiet,
    timeoutSeconds,
  },
  ({ messageId, label, credentials, token, quiet, timeoutSeconds }) =>
    handleGmailLabelCommand(
      messageId,
      label,
      credentials,
      token,
      quiet,
      timeoutSeconds,
    ),
).pipe(
  Command.withDescription(
    "Add an existing user-created Gmail label to a message, using the OAuth token saved by gmail-authorize",
  ),
);

export default gmailLabelCommand;
