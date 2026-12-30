import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import EmailFileName from "../../../src/helpers/email-file-name.js";

const isEmailFileName = Schema.is(EmailFileName);

describe("EmailFileName", () => {
  it("should accept a non-empty string", () => {
    expect(isEmailFileName("a.txt")).toBe(true);
  });

  it("should reject an empty string", () => {
    expect(isEmailFileName("")).toBe(false);
  });

  it("should reject a non-string value", () => {
    expect(isEmailFileName(42)).toBe(false);
  });
});
