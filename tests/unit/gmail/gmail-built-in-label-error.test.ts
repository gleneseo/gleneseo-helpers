import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailBuiltInLabelError from "../../../src/gmail/gmail-built-in-label-error.js";
import LabelName from "../../../src/helpers/label-name.js";

const make = () =>
  new GmailBuiltInLabelError({ label: LabelName.make("INBOX") });

describe("GmailBuiltInLabelError", () => {
  it("should tag itself as GmailBuiltInLabelError", () => {
    expect(make()._tag).toBe("GmailBuiltInLabelError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(55);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the label name", () => {
    expect(make().label).toBe("INBOX");
  });
});
