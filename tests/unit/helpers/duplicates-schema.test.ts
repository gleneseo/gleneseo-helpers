import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import duplicatesSchema from "../../../src/helpers/duplicates-schema.js";
import FileId from "../../../src/helpers/file-id.js";

const isDuplicates = Schema.is(duplicatesSchema(FileId));

const item = { id: "1", webViewLink: null };

describe("duplicatesSchema", () => {
  it("should accept two or more items and reject fewer", () => {
    expect(isDuplicates([item, item])).toBe(true);
    expect(isDuplicates([item])).toBe(false);
  });

  it("should require both the ID and the Drive link", () => {
    expect(isDuplicates([item, { id: "2" }])).toBe(false);
    expect(isDuplicates([item, { webViewLink: null }])).toBe(false);
  });
});
