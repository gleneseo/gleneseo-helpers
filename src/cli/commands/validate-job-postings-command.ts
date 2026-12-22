import { Argument, Command } from "effect/cli";
import handleValidateJobPostingsCommand from "../command-handlers/handle-validate-job-postings-command.js";
import FilePath from "../../helpers/file-path.js";
import quietFlag from "./helpers/quiet-flag.js";

const path = Argument.String("path").pipe(
  Argument.withSchema(FilePath),
  Argument.withDescription("The path to the Job postings file to validate"),
);

const quiet = quietFlag("the banner and status messages");

const validateJobPostingsCommand = Command.make(
  "validate-job-postings",
  { path, quiet },
  ({ path, quiet }) => handleValidateJobPostingsCommand(path, quiet),
).pipe(
  Command.withDescription(
    "Check that the Job postings file at the given path exists, contains valid JSON and is an array of Parsed postings that follow the Parsed posting schema, listing every violation",
  ),
);

export default validateJobPostingsCommand;
