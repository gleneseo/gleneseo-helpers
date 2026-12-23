import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import DuplicateCompanyColumnsError from "../../../src/job-posting-emails/duplicate-company-columns-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new DuplicateCompanyColumnsError({ path });

describe("DuplicateCompanyColumnsError", () => {
  it("should tag itself as DuplicateCompanyColumnsError", () => {
    expect(make()._tag).toBe("DuplicateCompanyColumnsError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(88);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
  });
});
