import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import MissingEmailHeaderError from "../../../src/job-posting-emails/missing-email-header-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new MissingEmailHeaderError({ path, header: "Subject" });

describe("MissingEmailHeaderError", () => {
  it("should tag itself as MissingEmailHeaderError", () => {
    expect(make()._tag).toBe("MissingEmailHeaderError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(85);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.header).toBe("Subject");
  });
});
