import { describe, expect, expectTypeOf, it } from "vitest";

import brandOrNull from "../../../src/helpers/brand-or-null.js";
import FileId from "../../../src/helpers/file-id.js";

describe("brandOrNull", () => {
  it("should return a valid value with its brand", () => {
    const id = brandOrNull(FileId, "1");

    expect(id).toBe("1");
    expectTypeOf(id).toEqualTypeOf<typeof FileId.Type | null>();
  });

  it("should return null for an empty or missing value", () => {
    expect(brandOrNull(FileId, "")).toBeNull();
    expect(brandOrNull(FileId, null)).toBeNull();
    expect(brandOrNull(FileId, undefined)).toBeNull();
  });
});
