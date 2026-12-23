import { parse } from "csv-parse/sync";
import { Array, Effect, FileSystem, Option, Schema } from "effect";
import type FilePath from "../helpers/file-path.js";
import DuplicateCompanyColumnsError from "./duplicate-company-columns-error.js";
import JobPostingsCsvParseError from "./job-postings-csv-parse-error.js";
import JobPostingsCsvReadError from "./job-postings-csv-read-error.js";
import MissingCompanyColumnError from "./missing-company-column-error.js";

/** One row `csv-parse` read with `info: true`: its cells and the line it ends on */
const CsvRow = Schema.Struct({
  record: Schema.Array(Schema.String),
  info: Schema.Struct({ lines: Schema.Number }),
});

/** The companies read from a Job postings CSV */
interface JobPostingsCsvCompanies {
  /** The company of each row that has one, in file order, as written */
  readonly companyNames: readonly string[];
  /** The line each row without a company starts on, counting from 1 */
  readonly skippedRows: readonly number[];
}

/**
 * Counts the line breaks inside a row's cells, which tells how many lines
 * above its last line it started
 *
 * @param record - The row's cells
 * @returns The number of line feeds in the cells
 */
const countLineBreaks = (record: readonly string[]) =>
  record.join("").split("\n").length - 1;

/**
 * Reads the companies from the `Company` column of the Job postings CSV that
 * `job-postings` prints. Fully blank lines are skipped, rows may be shorter
 * or longer than the header, and a leading byte order mark is ignored. The
 * column is the header cell that is exactly `Company`. A row whose `Company`
 * cell is missing, empty or only whitespace is left out and reported in
 * `skippedRows`. It does no logging.
 *
 * @param path - Path to the Job postings CSV
 * @returns An effect that resolves to the company names and the skipped
 * rows, or fails with {@link JobPostingsCsvReadError} when the file cannot
 * be read, {@link JobPostingsCsvParseError} when it is malformed CSV,
 * {@link MissingCompanyColumnError} when it has no header with a `Company`
 * cell, or {@link DuplicateCompanyColumnsError} when the header has several
 */
const readJobPostingsCsvCompanies: (
  path: typeof FilePath.Type,
) => Effect.Effect<
  JobPostingsCsvCompanies,
  | JobPostingsCsvReadError
  | JobPostingsCsvParseError
  | MissingCompanyColumnError
  | DuplicateCompanyColumnsError,
  FileSystem.FileSystem
> = Effect.fn("read-job-postings-csv-companies")(function* (path) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem
    .readFileString(path)
    .pipe(
      Effect.mapError((cause) => new JobPostingsCsvReadError({ path, cause })),
    );

  const parsed = yield* Effect.try({
    try: () =>
      parse(text, {
        bom: true,
        skip_empty_lines: true,
        relax_column_count: true,
        info: true,
      }),
    catch: (cause) => new JobPostingsCsvParseError({ path, cause }),
  });
  const [header, ...rows] = yield* Schema.decodeUnknownEffect(
    Schema.Array(CsvRow),
  )(parsed).pipe(
    // csv-parse always gives { record, info } rows with `info: true`, so a decode failure is a bug, not a malformed file
    Effect.orDie,
  );

  if (header === undefined) {
    return yield* new MissingCompanyColumnError({ path });
  }

  const columns = Array.flatMap(header.record, (cell, index) =>
    cell === "Company" ? [index] : [],
  );
  const [column, ...extraColumns] = columns;

  if (column === undefined) {
    return yield* new MissingCompanyColumnError({ path });
  }
  if (extraColumns.length > 0) {
    return yield* new DuplicateCompanyColumnsError({ path });
  }

  const named = rows.map((row) => ({
    company: Option.getOrElse(Array.get(row.record, column), () => ""),
    line: row.info.lines - countLineBreaks(row.record),
  }));
  const hasCompany = ({ company }: { readonly company: string }) =>
    company.trim() !== "";

  return {
    companyNames: named.filter(hasCompany).map(({ company }) => company),
    skippedRows: named
      .filter((row) => !hasCompany(row))
      .map(({ line }) => line),
  };
});

export default readJobPostingsCsvCompanies;
