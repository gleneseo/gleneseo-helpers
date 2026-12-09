import { describe, expect, it } from "vitest";
import retryAdvice from "../../../src/helpers/retry-advice.js";

describe("retryAdvice", () => {
  it("should tell the user to authorize again when Google rejected the authorization", () => {
    expect(retryAdvice(new Error("invalid_grant"))).toBe(
      "Authorization expired. Run `gleneseo-helpers gmail-authorize`.",
    );
  });

  it("should tell the user to check their setup for any other failure", () => {
    expect(retryAdvice(new Error("Quota exceeded"))).toBe(
      "Please check your setup and try again.",
    );
  });
});
