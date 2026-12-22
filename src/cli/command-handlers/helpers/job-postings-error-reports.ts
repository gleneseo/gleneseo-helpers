import logAndFail from "./log-and-fail.js";
import type JobPostingsFileParseError from "../../../job-postings-file/job-postings-file-parse-error.js";
import type JobPostingsFileReadError from "../../../job-postings-file/job-postings-file-read-error.js";
import type JobPostingsViolationsError from "../../../job-postings-file/job-postings-violations-error.js";

/**
 * The `catchTags` cases for the errors from loading a Job postings file,
 * kept together so their messages share one home
 */
const jobPostingsFileErrorReports = {
  JobPostingsFileReadError: logAndFail<JobPostingsFileReadError>(
    (e) =>
      `❌ Could not read Job postings file [${e.path}]. Make sure the file exists and is readable.`,
  ),
  JobPostingsFileParseError: logAndFail<JobPostingsFileParseError>(
    (e) =>
      `❌ Job postings file [${e.path}] is not valid JSON. Fix the JSON and try again.`,
  ),
  JobPostingsViolationsError: logAndFail<JobPostingsViolationsError>((e) =>
    [
      `❌ Job postings file [${e.path}] breaks the Parsed posting schema. Fix each value listed below and try again.`,
      ...e.violations.map((violation) => `${e.path}: ${violation}`),
    ].join("\n"),
  ),
};

export default jobPostingsFileErrorReports;
