import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailLabelRequestError from "../../../src/gmail/gmail-label-request-error.js";

const make = () => new GmailLabelRequestError({ cause: new Error("boom") });

describe("GmailLabelRequestError", () => {
  it("should tag itself as GmailLabelRequestError", () => {
    expect(make()._tag).toBe("GmailLabelRequestError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(58);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the cause", () => {
    expect(make().cause).toBeInstanceOf(Error);
  });
});
