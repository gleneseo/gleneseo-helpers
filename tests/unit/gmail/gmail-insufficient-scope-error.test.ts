import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailInsufficientScopeError from "../../../src/gmail/gmail-insufficient-scope-error.js";
import FilePath from "../../../src/helpers/file-path.js";
import GmailMessageId from "../../../src/helpers/gmail-message-id.js";

const tokenPath = FilePath.make("/data/token.json");

const make = () =>
  new GmailInsufficientScopeError({
    messageId: GmailMessageId.make("abc"),
    tokenPath,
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
    expect(error.tokenPath).toBe(tokenPath);
    expect(error.cause).toBeInstanceOf(Error);
  });
});
