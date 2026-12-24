import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import UnparsedEmailsError from "../../../src/job-posting-emails/unparsed-emails-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("./emails");
const make = () => new UnparsedEmailsError({ path, unparsed: 2, total: 5 });

describe("UnparsedEmailsError", () => {
  it("should tag itself as UnparsedEmailsError", () => {
    expect(make()._tag).toBe("UnparsedEmailsError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(89);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its path and counts", () => {
    expect(make()).toMatchObject({ path, unparsed: 2, total: 5 });
  });
});
