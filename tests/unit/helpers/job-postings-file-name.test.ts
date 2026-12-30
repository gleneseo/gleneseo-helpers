import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import JobPostingsFileName from "../../../src/helpers/job-postings-file-name.js";

const isJobPostingsFileName = Schema.is(JobPostingsFileName);

describe("JobPostingsFileName", () => {
  it("should accept a non-empty string", () => {
    expect(
      isJobPostingsFileName("job-postings-eligible-2026-03-04-05-06-07.json"),
    ).toBe(true);
  });

  it("should reject an empty string", () => {
    expect(isJobPostingsFileName("")).toBe(false);
  });

  it("should reject a non-string value", () => {
    expect(isJobPostingsFileName(42)).toBe(false);
  });
});
