import { Option, Runtime } from "effect";
import { describe, expect, it } from "vitest";
import UnknownSenderError from "../../../src/job-posting-emails/unknown-sender-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () =>
  new UnknownSenderError({ path, sender: Option.some("jobs@example.com") });

describe("UnknownSenderError", () => {
  it("should tag itself as UnknownSenderError", () => {
    expect(make()._tag).toBe("UnknownSenderError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(82);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.sender).toStrictEqual(Option.some("jobs@example.com"));
  });
});
