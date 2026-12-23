import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsCsvParseError from "../../../src/job-posting-emails/job-postings-csv-parse-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new JobPostingsCsvParseError({ path, cause: "bad" });

describe("JobPostingsCsvParseError", () => {
  it("should tag itself as JobPostingsCsvParseError", () => {
    expect(make()._tag).toBe("JobPostingsCsvParseError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(86);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
