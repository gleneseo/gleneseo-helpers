import { describe, expect, it } from "vitest";
import plural from "../../../src/helpers/plural.js";

describe("plural", () => {
  it("should keep the singular for a count of 1", () => {
    expect(plural(1, "posting")).toBe("posting");
  });

  it.each([0, 2])("should add an s for a count of %d", (count) => {
    expect(plural(count, "posting")).toBe("postings");
  });
});
