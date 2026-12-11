import { describe, expect, it } from "vitest";
import MissingFileIdError from "../../../src/google/missing-file-id-error.js";
import FileName from "../../../src/helpers/file-name.js";

const fileName = FileName.make("my-file");

describe("MissingFileIdError", () => {
  it("should tag itself as MissingFileIdError", () => {
    const error = new MissingFileIdError({ fileName });

    expect(error._tag).toBe("MissingFileIdError");
  });

  it("should expose the file name whose matched file was missing an ID", () => {
    const error = new MissingFileIdError({ fileName });

    expect(error.fileName).toBe("my-file");
  });

  it("should format a message including the file name", () => {
    const error = new MissingFileIdError({ fileName });

    expect(error.message).toBe("File [my-file] is missing an ID");
  });
});
