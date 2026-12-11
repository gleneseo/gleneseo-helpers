import { describe, expect, it } from "vitest";
import { drive_v3 } from "googleapis";
import DuplicateFilesFoundError from "../../../src/google/duplicate-files-found-error.js";

describe("DuplicateFilesFoundError", () => {
  it("should tag itself as DuplicateFilesFoundError", () => {
    const error = DuplicateFilesFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error._tag).toBe("DuplicateFilesFoundError");
  });

  it("should expose the duplicate files it was constructed with", () => {
    const error = DuplicateFilesFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error.duplicates).toEqual([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);
  });

  describe("fromArray", () => {
    it("should extract only the id, name and Drive link of each duplicate", () => {
      const files: drive_v3.Schema$File[] = [
        {
          id: "1",
          name: "first",
          mimeType: "application/vnd.google-apps.spreadsheet",
          webViewLink: "https://docs.google.com/spreadsheets/d/1",
        },
        {
          id: "2",
          name: "second",
          mimeType: "application/vnd.google-apps.spreadsheet",
          webViewLink: "https://docs.google.com/spreadsheets/d/2",
        },
      ];

      const error = DuplicateFilesFoundError.fromArray(files);

      expect(error.duplicates).toStrictEqual([
        {
          id: "1",
          name: "first",
          webViewLink: "https://docs.google.com/spreadsheets/d/1",
        },
        {
          id: "2",
          name: "second",
          webViewLink: "https://docs.google.com/spreadsheets/d/2",
        },
      ]);
    });

    it("should keep a Drive link that the Drive API left out as missing", () => {
      const files: drive_v3.Schema$File[] = [
        { id: "1", name: "first", webViewLink: null },
        { id: "2", name: "second" },
      ];

      const error = DuplicateFilesFoundError.fromArray(files);

      expect(error.duplicates).toStrictEqual([
        { id: "1", name: "first", webViewLink: null },
        { id: "2", name: "second", webViewLink: undefined },
      ]);
    });
  });
});
