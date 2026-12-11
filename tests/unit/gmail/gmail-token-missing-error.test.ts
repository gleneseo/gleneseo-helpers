import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import GmailTokenMissingError from "../../../src/gmail/gmail-token-missing-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const tokenPath = FilePath.make("/t.json");

describe("GmailTokenMissingError", () => {
  it("should tag itself as GmailTokenMissingError", () => {
    expect(new GmailTokenMissingError({ tokenPath })._tag).toBe(
      "GmailTokenMissingError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new GmailTokenMissingError({ tokenPath });

    expect(Runtime.getErrorExitCode(error)).toBe(53);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the token path", () => {
    expect(new GmailTokenMissingError({ tokenPath }).tokenPath).toBe(tokenPath);
  });
});
