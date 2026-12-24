import { Command, Flag } from "effect/cli";
import handleParseJobPostingsFolderCommand from "../command-handlers/handle-parse-job-postings-folder-command.js";
import FilePath from "../../helpers/file-path.js";
import quietFlag from "./helpers/quiet-flag.js";

/**
 * Builds a required flag whose value is a plain path, passed on unchecked:
 * the handler, not the CLI layer, checks what the path names
 *
 * @param name - The flag's name
 * @param description - What the path names
 * @returns The flag, whose value is the path as given
 */
const pathFlag = (name: string, description: string) =>
  Flag.String(name).pipe(
    Flag.withSchema(FilePath),
    Flag.withDescription(description),
  );

const emailsFolder = pathFlag(
  "emails-folder",
  "The path to the Emails folder, which holds the Job posting emails saved by the gmail Helper",
);

const outputFolder = pathFlag(
  "output-folder",
  "The path to an existing folder to write one Job postings file per Job posting email into",
);

const preferencesFile = pathFlag(
  "preferences-file",
  "The path to the Preferences file",
);

const jobPostingsCsv = pathFlag(
  "job-postings-csv",
  "The path to the Job postings CSV, as printed by `job-postings`; companies are read from its `Company` column",
);

const quiet = quietFlag("the banner and status messages");

const parseJobPostingsFolderCommand = Command.make(
  "parse-job-postings-folder",
  { emailsFolder, outputFolder, preferencesFile, jobPostingsCsv, quiet },
  ({ emailsFolder, outputFolder, preferencesFile, jobPostingsCsv, quiet }) =>
    handleParseJobPostingsFolderCommand(
      emailsFolder,
      outputFolder,
      preferencesFile,
      jobPostingsCsv,
      quiet,
    ),
).pipe(
  Command.withDescription(
    "Parse every Job posting email in an Emails folder into Job postings files, one per email",
  ),
);

export default parseJobPostingsFolderCommand;
