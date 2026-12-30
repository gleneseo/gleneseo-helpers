import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import OutputDirectoryWriteError from "../../../src/job-postings-file/output-directory-write-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/home/user/output/parser-output/issues.md");

describe("OutputDirectoryWriteError", () => {
  it("should tag itself as OutputDirectoryWriteError", () => {
    expect(
      new OutputDirectoryWriteError({ action: "write", path, cause: "bad" })
        ._tag,
    ).toBe("OutputDirectoryWriteError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new OutputDirectoryWriteError({
      action: "write",
      path,
      cause: "bad",
    });

    expect(Runtime.getErrorExitCode(error)).toBe(93);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the action, path and underlying cause", () => {
    const error = new OutputDirectoryWriteError({
      action: "remove",
      path,
      cause: "bad",
    });

    expect(error.action).toBe("remove");
    expect(error.path).toBe(path);
    expect(error.cause).toBe("bad");
  });
});
