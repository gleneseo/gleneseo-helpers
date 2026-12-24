import logAndFail from "./log-and-fail.js";
import type DuplicateCompanyColumnsError from "../../../job-posting-emails/duplicate-company-columns-error.js";
import type JobPostingsCsvParseError from "../../../job-posting-emails/job-postings-csv-parse-error.js";
import type JobPostingsCsvReadError from "../../../job-posting-emails/job-postings-csv-read-error.js";
import type MissingCompanyColumnError from "../../../job-posting-emails/missing-company-column-error.js";

/**
 * The `catchTags` cases for the errors from reading the companies of the Job
 * postings CSV, shared by the Helpers that read it so their messages can't
 * drift apart
 */
const jobPostingsCsvErrorReports = {
  JobPostingsCsvReadError: logAndFail<JobPostingsCsvReadError>(
    (e) =>
      `❌ Could not read Job postings CSV [${e.path}]. Make sure the file exists and is readable.`,
  ),
  JobPostingsCsvParseError: logAndFail<JobPostingsCsvParseError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] is not valid CSV: ${String(e.cause)}. Pass the CSV that the job-postings Helper prints.`,
  ),
  MissingCompanyColumnError: logAndFail<MissingCompanyColumnError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] is empty or has no Company column in its header row. Pass the CSV that the job-postings Helper prints.`,
  ),
  DuplicateCompanyColumnsError: logAndFail<DuplicateCompanyColumnsError>(
    (e) =>
      `❌ Job postings CSV [${e.path}] has more than one Company column in its header row. Keep one Company column.`,
  ),
};

export default jobPostingsCsvErrorReports;
