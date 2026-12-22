import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsFileReadError from "../../../src/job-postings-file/job-postings-file-read-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/home/user/job-postings.json");

describe("JobPostingsFileReadError", () => {
  it("should tag itself as JobPostingsFileReadError", () => {
    expect(new JobPostingsFileReadError({ path, cause: "bad" })._tag).toBe(
      "JobPostingsFileReadError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new JobPostingsFileReadError({ path, cause: "bad" });

    expect(Runtime.getErrorExitCode(error)).toBe(90);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the path and underlying cause", () => {
    const error = new JobPostingsFileReadError({ path, cause: "bad" });

    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
