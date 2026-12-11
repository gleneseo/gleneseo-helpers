import { describe, expect, it } from "vitest";
import { Runtime } from "effect";
import DuplicateFilesFoundError from "../../../src/google/duplicate-files-found-error.js";
import FileName from "../../../src/helpers/file-name.js";

const fileName = FileName.make("reports");

describe("DuplicateFilesFoundError", () => {
  it("should tag itself as DuplicateFilesFoundError", () => {
    const error = DuplicateFilesFoundError.fromArray(fileName, [
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error._tag).toBe("DuplicateFilesFoundError");
  });

  it("should set the process exit code to 22", () => {
    const error = DuplicateFilesFoundError.fromArray(fileName, [
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error[Runtime.errorExitCode]).toBe(22);
  });

  it("should put the built Duplicate files on duplicates", () => {
    const error = DuplicateFilesFoundError.fromArray(fileName, [
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error.duplicates).toStrictEqual([
      { id: "1", webViewLink: null },
      { id: "2", webViewLink: null },
    ]);
  });

  it("should put the searched name on fileName", () => {
    const error = DuplicateFilesFoundError.fromArray(fileName, [
      { id: "1" },
      { id: "2" },
    ]);

    expect(error.fileName).toBe("reports");
  });
});
