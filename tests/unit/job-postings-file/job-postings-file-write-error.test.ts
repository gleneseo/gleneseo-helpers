import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsFileWriteError from "../../../src/job-postings-file/job-postings-file-write-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("./job-postings/1a.json");
const cause = new Error("disk full");
const make = () => new JobPostingsFileWriteError({ path, cause });

describe("JobPostingsFileWriteError", () => {
  it("should tag itself as JobPostingsFileWriteError", () => {
    expect(make()._tag).toBe("JobPostingsFileWriteError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(93);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its path and cause", () => {
    expect(make()).toMatchObject({ path, cause });
  });
});
