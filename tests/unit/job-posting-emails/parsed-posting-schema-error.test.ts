import { Runtime } from "effect";
import { describe, expect, it } from "vitest";
import ParsedPostingSchemaError from "../../../src/job-posting-emails/parsed-posting-schema-error.js";
import FilePath from "../../../src/helpers/file-path.js";

const path = FilePath.make("/emails/abc - LinkedIn.txt");
const make = () =>
  new ParsedPostingSchemaError({
    path,
    violations: ["0/url Expected an absolute URI"],
  });

describe("ParsedPostingSchemaError", () => {
  it("should tag itself as ParsedPostingSchemaError", () => {
    expect(make()._tag).toBe("ParsedPostingSchemaError");
  });

  it("should expose a distinct exit code and skip the default error log", () => {
    const error = make();

    expect(Runtime.getErrorExitCode(error)).toBe(84);
    expect(error[Runtime.errorReported]).toBe(false);
  });

  it("should expose its fields", () => {
    const error = make();

    expect(error.path).toBe(path);
    expect(error.violations).toStrictEqual(["0/url Expected an absolute URI"]);
  });
});
