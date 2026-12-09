import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailMessageNotFoundError from "../../../src/gmail/gmail-message-not-found-error.js";
import GmailMessageId from "../../../src/helpers/gmail-message-id.js";

const make = () =>
  new GmailMessageNotFoundError({ messageId: GmailMessageId.make("abc") });

describe("GmailMessageNotFoundError", () => {
  it("should tag itself as GmailMessageNotFoundError", () => {
    expect(make()._tag).toBe("GmailMessageNotFoundError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(56);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the message ID", () => {
    expect(make().messageId).toBe("abc");
  });
});
