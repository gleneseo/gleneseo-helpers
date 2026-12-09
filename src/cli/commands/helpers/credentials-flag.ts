import { Flag } from "effect/cli";
import FilePath from "../../../helpers/file-path.js";

/**
 * The `--credentials` flag shared by the Helpers that read the OAuth2
 * credentials file, so they can't drift apart
 */
const credentialsFlag = Flag.File("credentials").pipe(
  Flag.withSchema(FilePath),
  Flag.withAlias("c"),
  Flag.optional,
  Flag.withDescription(
    "The path to the OAuth2 credentials JSON file (default: gleneseo-helpers/gmail.json in $XDG_CONFIG_HOME, or ~/.config if unset)",
  ),
);

export default credentialsFlag;
