import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import EmailsFolderNotFoundError from "../../../src/job-posting-emails/emails-folder-not-found-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("./emails");
const make = () => new EmailsFolderNotFoundError({ path });

describe("EmailsFolderNotFoundError", () => {
  it("should tag itself as EmailsFolderNotFoundError", () => {
    expect(make()._tag).toBe("EmailsFolderNotFoundError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(100);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its path", () => {
    expect(make().path).toBe(path);
  });
});
