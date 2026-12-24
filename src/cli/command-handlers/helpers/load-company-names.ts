import { Effect } from "effect";
import type { LogStatus } from "./make-log-status.js";
import type FilePath from "../../../helpers/file-path.js";
import readJobPostingsCsvCompanies from "../../../job-posting-emails/read-job-postings-csv-companies.js";

/**
 * Reads the company names from the Job postings CSV, writing a status message
 * that warns about each row without one
 *
 * @param path - Path to the Job postings CSV
 * @param logStatus - Writes a status message
 * @returns An effect that resolves to the company names, or fails as
 * {@link readJobPostingsCsvCompanies} does
 */
const loadCompanyNames = (path: typeof FilePath.Type, logStatus: LogStatus) =>
  Effect.gen(function* () {
    const { companyNames, skippedRows } =
      yield* readJobPostingsCsvCompanies(path);

    for (const row of skippedRows) {
      yield* logStatus(
        `⚠️ Row [${String(row)}] of Job postings CSV [${path}] has no company name; skipping it.`,
      );
    }

    return companyNames;
  });

export default loadCompanyNames;
