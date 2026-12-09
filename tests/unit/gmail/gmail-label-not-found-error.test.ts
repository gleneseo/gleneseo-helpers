import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailLabelNotFoundError from "../../../src/gmail/gmail-label-not-found-error.js";
import LabelName from "../../../src/helpers/label-name.js";

const make = () =>
  new GmailLabelNotFoundError({ label: LabelName.make("processed") });

describe("GmailLabelNotFoundError", () => {
  it("should tag itself as GmailLabelNotFoundError", () => {
    expect(make()._tag).toBe("GmailLabelNotFoundError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(54);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the label name", () => {
    expect(make().label).toBe("processed");
  });
});
