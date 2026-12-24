import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsCsvNotFoundError from "../../../src/job-posting-emails/job-postings-csv-not-found-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("./job-postings.csv");
const make = () => new JobPostingsCsvNotFoundError({ path });

describe("JobPostingsCsvNotFoundError", () => {
  it("should tag itself as JobPostingsCsvNotFoundError", () => {
    expect(make()._tag).toBe("JobPostingsCsvNotFoundError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(102);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its path", () => {
    expect(make().path).toBe(path);
  });
});
