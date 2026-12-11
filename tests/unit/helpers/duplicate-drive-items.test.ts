import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import DuplicateDriveItems from "../../../src/helpers/duplicate-drive-items.js";

const isDuplicateDriveItems = Schema.is(DuplicateDriveItems);

const item = (id: string) => ({
  id,
  name: "name",
  webViewLink: `https://drive.google.com/drive/folders/${id}`,
});

describe("DuplicateDriveItems", () => {
  it("should accept two or more Drive items", () => {
    expect(isDuplicateDriveItems([item("1"), item("2")])).toBe(true);
  });

  it("should reject fewer than two items", () => {
    expect(isDuplicateDriveItems([])).toBe(false);
    expect(isDuplicateDriveItems([item("1")])).toBe(false);
  });

  it("should reject an empty link", () => {
    expect(
      isDuplicateDriveItems([item("1"), { ...item("2"), webViewLink: "" }]),
    ).toBe(false);
  });
});
