import { describe, expect, it } from "vitest";
import { Runtime } from "effect";
import DuplicateFoldersFoundError from "../../../src/google/duplicate-folders-found-error.js";

describe("DuplicateFoldersFoundError", () => {
  it("should tag itself as DuplicateFoldersFoundError", () => {
    const error = DuplicateFoldersFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error._tag).toBe("DuplicateFoldersFoundError");
  });

  it("should set the process exit code to 12", () => {
    const error = DuplicateFoldersFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error[Runtime.errorExitCode]).toBe(12);
  });

  it("should put the built duplicate folders on duplicates", () => {
    const error = DuplicateFoldersFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error.duplicates).toStrictEqual([
      { id: "1", name: "first", webViewLink: null },
      { id: "2", name: "second", webViewLink: null },
    ]);
  });
});
