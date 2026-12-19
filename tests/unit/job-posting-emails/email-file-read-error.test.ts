import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import EmailFileReadError from "../../../src/job-posting-emails/email-file-read-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () => new EmailFileReadError({ path, cause: "bad" });

describe("EmailFileReadError", () => {
  it("should tag itself as EmailFileReadError", () => {
    expect(make()._tag).toBe("EmailFileReadError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(80);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
