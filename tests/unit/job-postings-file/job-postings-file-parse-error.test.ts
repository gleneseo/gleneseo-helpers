import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsFileParseError from "../../../src/job-postings-file/job-postings-file-parse-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/home/user/job-postings.json");

describe("JobPostingsFileParseError", () => {
  it("should tag itself as JobPostingsFileParseError", () => {
    expect(new JobPostingsFileParseError({ path, cause: "bad" })._tag).toBe(
      "JobPostingsFileParseError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new JobPostingsFileParseError({ path, cause: "bad" });

    expect(Runtime.getErrorExitCode(error)).toBe(91);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the path and underlying cause", () => {
    const error = new JobPostingsFileParseError({ path, cause: "bad" });

    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
