import { Argument, Command } from "effect/cli";
import handleValidatePreferencesCommand from "../command-handlers/handle-validate-preferences-command.js";
import FilePath from "../../helpers/file-path.js";
import quietFlag from "./helpers/quiet-flag.js";

const path = Argument.String("path").pipe(
  Argument.withSchema(FilePath),
  Argument.withDescription("The path to the Preferences file to validate"),
);

const quiet = quietFlag("the banner and status messages");

const validatePreferencesCommand = Command.make(
  "validate-preferences",
  { path, quiet },
  ({ path, quiet }) => handleValidatePreferencesCommand(path, quiet),
).pipe(
  Command.withDescription(
    "Check that the Preferences file at the given path exists, contains valid JSON and follows the Preferences rules, listing every violation",
  ),
);

export default validatePreferencesCommand;
