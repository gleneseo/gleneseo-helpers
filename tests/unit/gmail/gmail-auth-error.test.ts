import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailAuthError from "../../../src/gmail/gmail-auth-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const tokenPath = FilePath.make("/t.json");

describe("GmailAuthError", () => {
  it("should tag itself as GmailAuthError", () => {
    expect(new GmailAuthError({ tokenPath, cause: "bad" })._tag).toBe(
      "GmailAuthError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new GmailAuthError({ tokenPath, cause: "bad" });

    expect(Runtime.getErrorExitCode(error)).toBe(50);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the token path", () => {
    expect(new GmailAuthError({ tokenPath, cause: "bad" }).tokenPath).toBe(
      tokenPath,
    );
  });

  it("should expose the underlying cause", () => {
    expect(new GmailAuthError({ tokenPath, cause: "bad" }).cause).toBe("bad");
  });
});
