import { Flag } from "effect/cli";
import FilePath from "../../../helpers/file-path.js";

/**
 * The `--token` flag shared by the Helpers that write or read the OAuth
 * token, so they can't drift apart
 */
const tokenFlag = Flag.File("token").pipe(
  Flag.withSchema(FilePath),
  Flag.withAlias("t"),
  Flag.optional,
  Flag.withDescription(
    "Where the OAuth token is saved by gmail-authorize and read by gmail and gmail-label (default: gleneseo-helpers/gmail-token.json in $XDG_DATA_HOME, or ~/.local/share if unset)",
  ),
);

export default tokenFlag;
