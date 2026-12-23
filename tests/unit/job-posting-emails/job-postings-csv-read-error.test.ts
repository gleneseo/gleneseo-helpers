import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsCsvReadError from "../../../src/job-posting-emails/job-postings-csv-read-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new JobPostingsCsvReadError({ path, cause: "bad" });

describe("JobPostingsCsvReadError", () => {
  it("should tag itself as JobPostingsCsvReadError", () => {
    expect(make()._tag).toBe("JobPostingsCsvReadError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(83);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
