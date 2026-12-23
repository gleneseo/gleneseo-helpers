import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import MissingCompanyColumnError from "../../../src/job-posting-emails/missing-company-column-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new MissingCompanyColumnError({ path });

describe("MissingCompanyColumnError", () => {
  it("should tag itself as MissingCompanyColumnError", () => {
    expect(make()._tag).toBe("MissingCompanyColumnError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(87);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
  });
});
