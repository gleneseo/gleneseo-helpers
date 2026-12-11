import { describe, expect, expectTypeOf, it } from "vitest";
import { Option } from "effect";

import brandOption from "../../../src/helpers/brand-option.js";
import FileId from "../../../src/helpers/file-id.js";

describe("brandOption", () => {
  it("should return a valid value with its brand", () => {
    const id = brandOption(FileId, "1");

    expect(id).toStrictEqual(Option.some("1"));
    expectTypeOf(id).toEqualTypeOf<Option.Option<typeof FileId.Type>>();
  });

  it("should return none for an empty or missing value", () => {
    expect(brandOption(FileId, "")).toStrictEqual(Option.none());
    expect(brandOption(FileId, null)).toStrictEqual(Option.none());
    expect(brandOption(FileId, undefined)).toStrictEqual(Option.none());
  });
});
