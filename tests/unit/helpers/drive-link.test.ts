import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import DriveLink from "../../../src/helpers/drive-link.js";

const isDriveLink = Schema.is(DriveLink);

describe("DriveLink", () => {
  it("should accept a non-empty string", () => {
    expect(isDriveLink("https://drive.google.com/drive/folders/1")).toBe(true);
  });

  it("should reject an empty string", () => {
    expect(isDriveLink("")).toBe(false);
  });

  it("should reject a non-string value", () => {
    expect(isDriveLink(42)).toBe(false);
  });
});
