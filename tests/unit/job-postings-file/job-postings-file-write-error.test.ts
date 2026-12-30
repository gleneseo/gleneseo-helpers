import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsFileWriteError from "../../../src/job-postings-file/job-postings-file-write-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/home/user/job-postings.json");

describe("JobPostingsFileWriteError", () => {
  it("should tag itself as JobPostingsFileWriteError", () => {
    expect(new JobPostingsFileWriteError({ path, cause: "bad" })._tag).toBe(
      "JobPostingsFileWriteError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new JobPostingsFileWriteError({ path, cause: "bad" });

    expect(Runtime.getErrorExitCode(error)).toBe(93);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the path and underlying cause", () => {
    const error = new JobPostingsFileWriteError({ path, cause: "bad" });

    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
