import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import CompanyNamesFileReadError from "../../../src/job-posting-emails/company-names-file-read-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new CompanyNamesFileReadError({ path, cause: "bad" });

describe("CompanyNamesFileReadError", () => {
  it("should tag itself as CompanyNamesFileReadError", () => {
    expect(make()._tag).toBe("CompanyNamesFileReadError");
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
