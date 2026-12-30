import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import FileTimestamp from "../../../src/helpers/file-timestamp.js";

const isFileTimestamp = Schema.is(FileTimestamp);

describe("FileTimestamp", () => {
  it("should accept a YYYY-MM-DD-HH-MM-SS timestamp", () => {
    expect(isFileTimestamp("2026-03-04-05-06-07")).toBe(true);
  });

  it.each(["", "2026-03-04", "2026-03-04T05:06:07", "2026-3-4-5-6-7"])(
    "should reject %j",
    (value) => {
      expect(isFileTimestamp(value)).toBe(false);
    },
  );

  it("should reject a non-string value", () => {
    expect(isFileTimestamp(42)).toBe(false);
  });
});
