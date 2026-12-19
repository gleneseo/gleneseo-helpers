import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import UnsupportedEmailFileTypeError from "../../../src/job-posting-emails/unsupported-email-file-type-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () =>
  new UnsupportedEmailFileTypeError({ path, extension: ".eml" });

describe("UnsupportedEmailFileTypeError", () => {
  it("should tag itself as UnsupportedEmailFileTypeError", () => {
    expect(make()._tag).toBe("UnsupportedEmailFileTypeError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(81);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.extension).toBe(".eml");
  });
});
