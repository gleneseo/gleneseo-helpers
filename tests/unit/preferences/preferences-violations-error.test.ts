import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import PreferencesViolationsError from "../../../src/preferences/preferences-violations-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/config/preferences.json");
const violations = [{ path: ["resume"], message: "Missing key" }];

describe("PreferencesViolationsError", () => {
  it("should tag itself as PreferencesViolationsError", () => {
    expect(new PreferencesViolationsError({ path, violations })._tag).toBe(
      "PreferencesViolationsError",
    );
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = new PreferencesViolationsError({ path, violations });

    expect(Runtime.getErrorExitCode(error)).toBe(72);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose the path and the violations", () => {
    const error = new PreferencesViolationsError({ path, violations });

    expect(error.path).toBe(path);
    expect(error.violations).toStrictEqual(violations);
  });
});
