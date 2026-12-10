import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailLabelListError from "../../../src/gmail/gmail-label-list-error.js";
import LabelName from "../../../src/helpers/label-name.js";

const make = () =>
  new GmailLabelListError({
    label: LabelName.make("processed"),
    cause: new Error("boom"),
  });

describe("GmailLabelListError", () => {
  it("should tag itself as GmailLabelListError", () => {
    expect(make()._tag).toBe("GmailLabelListError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(59);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the Label name and cause", () => {
    const error = make();

    expect(error.label).toBe("processed");
    expect(error.cause).toBeInstanceOf(Error);
  });
});
