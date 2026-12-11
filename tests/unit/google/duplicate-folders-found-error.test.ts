import { describe, expect, it } from "vitest";
import { drive_v3 } from "googleapis";
import DuplicateFoldersFoundError from "../../../src/google/duplicate-folders-found-error.js";

describe("DuplicateFoldersFoundError", () => {
  it("should tag itself as DuplicateFoldersFoundError", () => {
    const error = DuplicateFoldersFoundError.fromArray([
      { id: "1", name: "first" },
      { id: "2", name: "second" },
    ]);

    expect(error._tag).toBe("DuplicateFoldersFoundError");
  });

  it("should expose the duplicate folders it was constructed with", () => {
    const error = DuplicateFoldersFoundError.fromArray([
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
          mimeType: "application/vnd.google-apps.folder",
          webViewLink: "https://drive.google.com/drive/folders/1",
        },
        {
          id: "2",
          name: "second",
          mimeType: "application/vnd.google-apps.folder",
          webViewLink: "https://drive.google.com/drive/folders/2",
        },
      ];

      const error = DuplicateFoldersFoundError.fromArray(files);

      expect(error.duplicates).toStrictEqual([
        {
          id: "1",
          name: "first",
          webViewLink: "https://drive.google.com/drive/folders/1",
        },
        {
          id: "2",
          name: "second",
          webViewLink: "https://drive.google.com/drive/folders/2",
        },
      ]);
    });

    it("should keep a Drive link that the Drive API left out as missing", () => {
      const files: drive_v3.Schema$File[] = [
        { id: "1", name: "first", webViewLink: null },
        { id: "2", name: "second" },
      ];

      const error = DuplicateFoldersFoundError.fromArray(files);

      expect(error.duplicates).toStrictEqual([
        { id: "1", name: "first", webViewLink: null },
        { id: "2", name: "second", webViewLink: undefined },
      ]);
    });
  });
});
