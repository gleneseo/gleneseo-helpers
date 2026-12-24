import { Effect } from "effect";
import printBanner from "../print-banner.js";
import makeLogStatus from "./helpers/make-log-status.js";
import FilePath from "../../helpers/file-path.js";

/**
 * Will parse every Job posting email in the Emails folder into a Job postings
 * file in the output folder. For now it is a placeholder: it prints the banner
 * and a status message saying it is not implemented yet, writes nothing to
 * standard out and reads or writes no file.
 *
 * @param emailsFolder - Path to the Emails folder, not read yet
 * @param outputFolder - Path to the folder that will hold the Job postings
 * files, not written yet
 * @param preferencesFile - Path to the Preferences file, not read yet
 * @param jobPostingsCsv - Path to the Job postings CSV, not read yet
 * @param quiet - When true, suppresses the banner and the status message
 * @returns An effect that resolves once the status message has been written
 */
const handleParseJobPostingsFolderCommand: (
  emailsFolder: typeof FilePath.Type,
  outputFolder: typeof FilePath.Type,
  preferencesFile: typeof FilePath.Type,
  jobPostingsCsv: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<void> = (
  _emailsFolder,
  _outputFolder,
  _preferencesFile,
  _jobPostingsCsv,
  quiet,
) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);

    yield* printBanner(quiet);

    yield* logStatus(
      "⚠️ The parse-job-postings-folder Helper is not implemented yet, so it read and wrote nothing.",
    );
  }).pipe(Effect.withSpan("parse-job-postings-folder-command"));

export default handleParseJobPostingsFolderCommand;
