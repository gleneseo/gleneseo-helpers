import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailLabelError from "../../../src/gmail/gmail-label-error.js";

const make = () => new GmailLabelError({ cause: new Error("boom") });

describe("GmailLabelError", () => {
  it("should tag itself as GmailLabelError", () => {
    expect(make()._tag).toBe("GmailLabelError");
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
