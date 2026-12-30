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

const outputDirectory = pathFlag(
  "output-directory",
  "The path to the Output directory, an existing folder that holds the `emails` folder with the Job posting emails saved by the gmail Helper",
);

const preferencesFile = pathFlag(
  "preferences-file",
  "The path to the Preferences file",
);

const jobPostingsCsv = pathFlag(
  "job-postings-csv",
  "The path to the Job postings CSV, as printed by `job-postings`",
);

const quiet = quietFlag("the banner and status messages");

const parseJobPostingsFolderCommand = Command.make(
  "parse-job-postings-folder",
  { outputDirectory, preferencesFile, jobPostingsCsv, quiet },
  ({ outputDirectory, preferencesFile, jobPostingsCsv, quiet }) =>
    handleParseJobPostingsFolderCommand(
      outputDirectory,
      preferencesFile,
      jobPostingsCsv,
      quiet,
    ),
).pipe(
  Command.withDescription(
    "Parse every Job posting email in the Emails folder of an Output directory and write its Job postings files, Flag files and Eligible file into the `json-output` folder there, recording each email it skips as a Parser issue in `parser-output/issues.md`",
  ),
);

export default parseJobPostingsFolderCommand;
