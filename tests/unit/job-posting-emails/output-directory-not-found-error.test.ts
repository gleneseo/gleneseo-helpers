import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import OutputDirectoryNotFoundError from "../../../src/job-posting-emails/output-directory-not-found-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("./job-postings");
const make = () => new OutputDirectoryNotFoundError({ path });

describe("OutputDirectoryNotFoundError", () => {
  it("should tag itself as OutputDirectoryNotFoundError", () => {
    expect(make()._tag).toBe("OutputDirectoryNotFoundError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(101);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its path", () => {
    expect(make().path).toBe(path);
  });
});
