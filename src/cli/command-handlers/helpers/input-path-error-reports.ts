import logAndFail from "./log-and-fail.js";
import type EmailsFolderNotFoundError from "../../../job-posting-emails/emails-folder-not-found-error.js";
import type JobPostingsCsvNotFoundError from "../../../job-posting-emails/job-postings-csv-not-found-error.js";
import type OutputFolderNotFoundError from "../../../job-posting-emails/output-folder-not-found-error.js";

/**
 * The `catchTags` cases for the errors from checking that the folders and
 * files a Helper is given exist and are of the right kind, kept together so
 * their messages share one home
 */
const inputPathErrorReports = {
  EmailsFolderNotFoundError: logAndFail<EmailsFolderNotFoundError>(
    (e) =>
      `❌ Emails folder [${e.path}] does not exist or is not a folder. Pass the folder the gmail Helper saved the Job posting emails into.`,
  ),
  OutputFolderNotFoundError: logAndFail<OutputFolderNotFoundError>(
    (e) =>
      `❌ Output folder [${e.path}] does not exist or is not a folder. Create the folder first; the Helper never creates it.`,
  ),
  JobPostingsCsvNotFoundError: logAndFail<JobPostingsCsvNotFoundError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] does not exist or is not a file. Save the Job postings CSV printed by job-postings and pass its path.`,
  ),
};

export default inputPathErrorReports;
