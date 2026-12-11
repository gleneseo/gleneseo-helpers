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

    expect(error.duplicates).toStrictEqual([
      { id: "1", name: "first", webViewLink: null },
      { id: "2", name: "second", webViewLink: null },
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

    it("should record a Drive link that is null, missing or empty as null", () => {
      const files: drive_v3.Schema$File[] = [
        { id: "1", name: "first", webViewLink: null },
        { id: "2", name: "second" },
        { id: "3", name: "third", webViewLink: "" },
      ];

      const error = DuplicateFilesFoundError.fromArray(files);

      expect(error.duplicates).toStrictEqual([
        { id: "1", name: "first", webViewLink: null },
        { id: "2", name: "second", webViewLink: null },
        { id: "3", name: "third", webViewLink: null },
      ]);
    });
  });
});
