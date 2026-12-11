import { describe, expect, expectTypeOf, it } from "vitest";
import { Schema } from "effect";

import DuplicateFolders from "../../../src/helpers/duplicate-folders.js";
import DuplicateFiles from "../../../src/helpers/duplicate-files.js";
import FolderId from "../../../src/helpers/folder-id.js";

const isDuplicateFolders = Schema.is(DuplicateFolders);

const item = (id: string | null) => ({
  id,
  webViewLink: "https://drive.google.com/open",
});

describe("DuplicateFolders", () => {
  it("should accept two or more Duplicate folders", () => {
    expect(isDuplicateFolders([item("1"), item("2")])).toBe(true);
    expect(isDuplicateFolders([item("1"), item(null), item("3")])).toBe(true);
  });

  it("should reject fewer than two items", () => {
    expect(isDuplicateFolders([])).toBe(false);
    expect(isDuplicateFolders([item("1")])).toBe(false);
  });

  it("should reject an empty ID or Drive link", () => {
    expect(isDuplicateFolders([item("1"), item("")])).toBe(false);
    expect(
      isDuplicateFolders([item("1"), { ...item("2"), webViewLink: "" }]),
    ).toBe(false);
  });

  it("should brand each ID as a FolderId", () => {
    expectTypeOf<(typeof DuplicateFolders.Type)[number]["id"]>().toEqualTypeOf<
      typeof FolderId.Type | null
    >();
  });

  it("should not be interchangeable with DuplicateFiles", () => {
    expectTypeOf<typeof DuplicateFiles.Type>().not.toExtend<
      typeof DuplicateFolders.Type
    >();
  });
});
