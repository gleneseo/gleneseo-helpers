import { describe, expect, it } from "vitest";
import FileNotFoundError from "../../../src/google/file-not-found-error.js";
import FileName from "../../../src/helpers/file-name.js";

const fileName = FileName.make("my-file");

describe("FileNotFoundError", () => {
  it("should tag itself as FileNotFoundError", () => {
    const error = new FileNotFoundError({ fileName });

    expect(error._tag).toBe("FileNotFoundError");
  });

  it("should expose the file name that was searched for", () => {
    const error = new FileNotFoundError({ fileName });

    expect(error.fileName).toBe("my-file");
  });

  it("should format a message including the file name", () => {
    const error = new FileNotFoundError({ fileName });

    expect(error.message).toBe("File [my-file] not found");
  });
});
