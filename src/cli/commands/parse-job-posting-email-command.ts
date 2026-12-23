import { Argument, Command } from "effect/cli";
import handleParseJobPostingEmailCommand from "../command-handlers/handle-parse-job-posting-email-command.js";
import FilePath from "../../helpers/file-path.js";
import quietFlag from "./helpers/quiet-flag.js";

/**
 * Builds a positional argument for a file that must exist, refused before the
 * handler runs when the path is missing or names a directory
 *
 * @param name - The argument's name
 * @param description - What the file is
 * @returns The argument, whose value is the file's absolute path
 */
const existingFile = (name: string, description: string) =>
  Argument.File(name, { mustExist: true }).pipe(
    Argument.withSchema(FilePath),
    Argument.withDescription(description),
  );

const emailFile = existingFile(
  "email-file",
  "The path to the Job posting email file (.txt or .html) saved by the gmail Helper",
);

const preferencesFile = existingFile(
  "preferences-file",
  "The path to the Preferences file",
);

const jobPostingsCsv = existingFile(
  "job-postings-csv",
  "The path to the Job postings CSV, as printed by `job-postings`; companies are read from its `Company` column",
);

const quiet = quietFlag("the banner and status messages");

const parseJobPostingEmailCommand = Command.make(
  "parse-job-posting-email",
  { emailFile, preferencesFile, jobPostingsCsv, quiet },
  ({ emailFile, preferencesFile, jobPostingsCsv, quiet }) =>
    handleParseJobPostingEmailCommand(
      emailFile,
      preferencesFile,
      jobPostingsCsv,
      quiet,
    ),
).pipe(
  Command.withDescription(
    "Parse one Job posting email and print its Parsed postings to standard out as one line of JSON",
  ),
);

export default parseJobPostingEmailCommand;
