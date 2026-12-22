import { Effect, FileSystem } from "effect";
import printBanner from "../print-banner.js";
import jobPostingsFileErrorReports from "./helpers/job-postings-error-reports.js";
import makeLogStatus from "./helpers/make-log-status.js";
import FilePath from "../../helpers/file-path.js";
import JobPostingsFileParseError from "../../job-postings-file/job-postings-file-parse-error.js";
import JobPostingsFileReadError from "../../job-postings-file/job-postings-file-read-error.js";
import JobPostingsViolationsError from "../../job-postings-file/job-postings-violations-error.js";
import loadJobPostings from "../../job-postings-file/load-job-postings.js";

/**
 * The domain errors that can end a {@link handleValidateJobPostingsCommand}
 * run. Each carries a distinct `Runtime.errorExitCode` so the process exits
 * with a code specific to the failure that occurred.
 */
type ValidateJobPostingsError =
  | JobPostingsFileReadError
  | JobPostingsFileParseError
  | JobPostingsViolationsError;

/**
 * Reads the Job postings file at the given path and checks that it contains
 * valid JSON holding an array of Parsed postings that follow the Parsed
 * posting schema, printing the banner and a status message when it does, and,
 * for a domain error, a human-readable message (followed by one line per
 * violation) before failing with it
 *
 * @param path - Path to the Job postings file to validate
 * @param quiet - When true, suppresses the banner and the status message;
 * errors and violations are still printed
 * @returns An effect that resolves once the Job postings file has been
 * validated, or fails with the {@link ValidateJobPostingsError} that stopped
 * it, after logging why
 */
const handleValidateJobPostingsCommand: (
  path: typeof FilePath.Type,
  quiet: boolean,
) => Effect.Effect<void, ValidateJobPostingsError, FileSystem.FileSystem> = (
  path,
  quiet,
) =>
  Effect.gen(function* () {
    const logStatus = makeLogStatus(quiet);

    yield* printBanner(quiet);

    yield* loadJobPostings(path);

    yield* logStatus(`✅ Job postings file [${path}] is valid.`);
  }).pipe(
    Effect.withSpan("validate-job-postings-command"),
    Effect.catchTags(jobPostingsFileErrorReports),
  );

export default handleValidateJobPostingsCommand;
