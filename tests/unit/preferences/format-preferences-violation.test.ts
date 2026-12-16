import { assert, describe, it } from "@effect/vitest";
import formatPreferencesViolation, {
  formatViolationPath,
} from "../../../src/preferences/format-preferences-violation.js";
import FilePath from "../../../src/helpers/file-path.js";

describe("formatViolationPath", () => {
  it("should join the keys and indexes with slashes", () => {
    assert.strictEqual(
      formatViolationPath(["aliases", 0, "name"]),
      "aliases/0/name",
    );
  });

  it("should name the top level (root)", () => {
    assert.strictEqual(formatViolationPath([]), "(root)");
  });
});

describe("formatPreferencesViolation", () => {
  it("should print the file, the location and the message", () => {
    assert.strictEqual(
      formatPreferencesViolation(FilePath.make("./preferences.json"))({
        path: ["aliases", 0, "name"],
        message: "Missing key",
      }),
      "./preferences.json: aliases/0/name Missing key",
    );
  });

  it("should print a violation at the top level at (root)", () => {
    assert.strictEqual(
      formatPreferencesViolation(FilePath.make("p.json"))({
        path: [],
        message: "Expected object",
      }),
      "p.json: (root) Expected object",
    );
  });
});
