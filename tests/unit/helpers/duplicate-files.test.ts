import { describe, expect, expectTypeOf, it } from "vitest";
import { Schema } from "effect";

import DuplicateFiles from "../../../src/helpers/duplicate-files.js";
import DuplicateFolders from "../../../src/helpers/duplicate-folders.js";
import FileId from "../../../src/helpers/file-id.js";

const isDuplicateFiles = Schema.is(DuplicateFiles);

const item = (id: string | null) => ({
  id,
  webViewLink: "https://drive.google.com/open",
});

describe("DuplicateFiles", () => {
  it("should accept two or more Duplicate files", () => {
    expect(isDuplicateFiles([item("1"), item("2")])).toBe(true);
    expect(isDuplicateFiles([item("1"), item(null), item("3")])).toBe(true);
  });

  it("should reject fewer than two items", () => {
    expect(isDuplicateFiles([])).toBe(false);
    expect(isDuplicateFiles([item("1")])).toBe(false);
  });

  it("should reject an empty ID or Drive link", () => {
    expect(isDuplicateFiles([item("1"), item("")])).toBe(false);
    expect(
      isDuplicateFiles([item("1"), { ...item("2"), webViewLink: "" }]),
    ).toBe(false);
  });

  it("should brand each ID as a FileId", () => {
    expectTypeOf<(typeof DuplicateFiles.Type)[number]["id"]>().toEqualTypeOf<
      typeof FileId.Type | null
    >();
  });

  it("should not be interchangeable with DuplicateFolders", () => {
    expectTypeOf<typeof DuplicateFolders.Type>().not.toExtend<
      typeof DuplicateFiles.Type
    >();
  });
});
