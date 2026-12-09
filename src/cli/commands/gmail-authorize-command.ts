import { Command, Flag } from "effect/cli";
import handleGmailAuthorizeCommand from "../command-handlers/handle-gmail-authorize-command.js";
import TimeoutSeconds from "../../helpers/timeout-seconds.js";
import credentialsFlag from "./helpers/credentials-flag.js";
import timeoutFlag from "./helpers/timeout-flag.js";
import tokenFlag from "./helpers/token-flag.js";

const quiet = Flag.Boolean("quiet").pipe(
  Flag.withAlias("q"),
  Flag.withDefault(false),
  Flag.withDescription(
    "Suppress the banner and status messages (default: false)",
  ),
);

const timeoutSeconds = timeoutFlag(TimeoutSeconds.make(300), "Gmail").pipe(
  Flag.withDescription(
    "How long to wait, in seconds, for you to approve in the browser consent page (default: 300)",
  ),
);

const gmailAuthorizeCommand = Command.make(
  "gmail-authorize",
  { credentials: credentialsFlag, token: tokenFlag, quiet, timeoutSeconds },
  ({ credentials, token, quiet, timeoutSeconds }) =>
    handleGmailAuthorizeCommand(credentials, token, quiet, timeoutSeconds),
).pipe(
  Command.withDescription(
    "Open the browser consent page and save the OAuth token that the gmail helper uses",
  ),
);

export default gmailAuthorizeCommand;
