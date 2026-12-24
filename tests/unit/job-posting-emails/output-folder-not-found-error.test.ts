import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import OutputFolderNotFoundError from "../../../src/job-posting-emails/output-folder-not-found-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("./job-postings");
const make = () => new OutputFolderNotFoundError({ path });

describe("OutputFolderNotFoundError", () => {
  it("should tag itself as OutputFolderNotFoundError", () => {
    expect(make()._tag).toBe("OutputFolderNotFoundError");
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
