import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailInsufficientScopeError from "../../../src/gmail/gmail-insufficient-scope-error.js";
import GmailMessageId from "../../../src/helpers/gmail-message-id.js";

const make = () =>
  new GmailInsufficientScopeError({
    messageId: GmailMessageId.make("abc"),
    tokenPath: "/data/token.json",
    cause: new Error("boom"),
  });

describe("GmailInsufficientScopeError", () => {
  it("should tag itself as GmailInsufficientScopeError", () => {
    expect(make()._tag).toBe("GmailInsufficientScopeError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(57);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the message ID, token path and cause", () => {
    const error = make();

    expect(error.messageId).toBe("abc");
    expect(error.tokenPath).toBe("/data/token.json");
    expect(error.cause).toBeInstanceOf(Error);
  });
});
