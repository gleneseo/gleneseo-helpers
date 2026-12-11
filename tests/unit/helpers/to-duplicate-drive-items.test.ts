import { describe, expect, it } from "vitest";

import toDuplicateDriveItems from "../../../src/helpers/to-duplicate-drive-items.js";

describe("toDuplicateDriveItems", () => {
  it("should extract the id, name and Drive link of each item", () => {
    const duplicates = toDuplicateDriveItems([
      {
        id: "1",
        name: "first",
        webViewLink: "https://drive.google.com/drive/folders/1",
      },
      {
        id: "2",
        name: "second",
        webViewLink: "https://docs.google.com/spreadsheets/d/2",
      },
    ]);

    expect(duplicates).toStrictEqual([
      {
        id: "1",
        name: "first",
        webViewLink: "https://drive.google.com/drive/folders/1",
      },
      {
        id: "2",
        name: "second",
        webViewLink: "https://docs.google.com/spreadsheets/d/2",
      },
    ]);
  });

  it("should drop other fields", () => {
    const duplicates = toDuplicateDriveItems([
      { id: "1", name: "first", mimeType: "application/pdf" },
      { id: "2", name: "second", mimeType: "application/pdf" },
    ]);

    expect(duplicates).toStrictEqual([
      { id: "1", name: "first", webViewLink: null },
      { id: "2", name: "second", webViewLink: null },
    ]);
  });

  it("should record a missing Drive link as null", () => {
    const duplicates = toDuplicateDriveItems([
      { id: "1", name: "first" },
      { id: "2", name: "second", webViewLink: null },
    ]);

    expect(duplicates.map((x) => x.webViewLink)).toStrictEqual([null, null]);
  });

  it("should record an empty Drive link as null", () => {
    const duplicates = toDuplicateDriveItems([
      { id: "1", name: "first", webViewLink: "" },
      { id: "2", name: "second", webViewLink: "" },
    ]);

    expect(duplicates.map((x) => x.webViewLink)).toStrictEqual([null, null]);
  });
});
