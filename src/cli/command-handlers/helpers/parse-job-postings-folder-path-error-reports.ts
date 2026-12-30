import logAndFail from "./log-and-fail.js";
import type EmailsFolderNotFoundError from "../../../job-posting-emails/emails-folder-not-found-error.js";
import type JobPostingsCsvNotFoundError from "../../../job-posting-emails/job-postings-csv-not-found-error.js";
import type OutputDirectoryNotFoundError from "../../../job-posting-emails/output-directory-not-found-error.js";

/**
 * The `catchTags` cases for the errors from checking that the Output
 * directory, its Emails folder and the Job postings CSV given to the `parse-job-postings-folder`
 * Helper exist, can be read and are of the right kind
 */
const parseJobPostingsFolderPathErrorReports = {
  EmailsFolderNotFoundError: logAndFail<EmailsFolderNotFoundError>(
    (e) =>
      `❌ Emails folder [${e.path}] is not an existing folder, or cannot be read. Save the Job posting emails into the "emails" folder of the Output directory with the gmail Helper first.`,
  ),
  OutputDirectoryNotFoundError: logAndFail<OutputDirectoryNotFoundError>(
    (e) =>
      `❌ Output directory [${e.path}] is not an existing folder, or cannot be read. Create the folder first; the Helper never creates it.`,
  ),
  JobPostingsCsvNotFoundError: logAndFail<JobPostingsCsvNotFoundError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] is not an existing file, or cannot be read. Save the Job postings CSV printed by job-postings and pass its path.`,
  ),
};

export default parseJobPostingsFolderPathErrorReports;
