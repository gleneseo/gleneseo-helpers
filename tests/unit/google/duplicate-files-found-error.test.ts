import { describe, expect, it } from "vitest";
import { Runtime } from "effect";
import DuplicateFilesFoundError from "../../../src/google/duplicate-files-found-error.js";

describe("DuplicateFilesFoundError", () => {
  it("should tag itself as DuplicateFilesFoundError", () => {
    const error = DuplicateFilesFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error._tag).toBe("DuplicateFilesFoundError");
  });

  it("should set the process exit code to 22", () => {
    const error = DuplicateFilesFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error[Runtime.errorExitCode]).toBe(22);
  });

  it("should put the built duplicate files on duplicates", () => {
    const error = DuplicateFilesFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error.duplicates).toStrictEqual([
      { id: "1", name: "first", webViewLink: null },
      { id: "2", name: "second", webViewLink: null },
    ]);
  });
});
