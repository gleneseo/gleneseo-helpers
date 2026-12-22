import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import JobPostingsViolationsError from "../../../src/job-postings-file/job-postings-violations-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/home/user/job-postings.json");
const violations = ["0/title Missing key"];

describe("JobPostingsViolationsError", () => {
  it("should tag itself as JobPostingsViolationsError", () => {
    expect(new JobPostingsViolationsError({ path, violations })._tag).toBe(
      "JobPostingsViolationsError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new JobPostingsViolationsError({ path, violations });

    expect(Runtime.getErrorExitCode(error)).toBe(92);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the path and the violations", () => {
    const error = new JobPostingsViolationsError({ path, violations });

    expect(error.path).toBe(path);
    expect(error.violations).toStrictEqual(violations);
  });
});
