import { describe, expect, expectTypeOf, it } from "vitest";

import FileId from "../../../src/helpers/file-id.js";
import FolderId from "../../../src/helpers/folder-id.js";
import toDuplicateItems from "../../../src/helpers/to-duplicate-items.js";

describe("toDuplicateItems", () => {
  it("should keep only the ID and Drive link of each Duplicate", () => {
    const items = toDuplicateItems(FolderId, [
      {
        id: "1",
        name: "reports",
        webViewLink: "https://drive.google.com/drive/folders/1",
      },
      {
        id: "2",
        name: "reports",
        webViewLink: "https://drive.google.com/drive/folders/2",
      },
    ]);

    expect(items).toStrictEqual([
      { id: "1", webViewLink: "https://drive.google.com/drive/folders/1" },
      { id: "2", webViewLink: "https://drive.google.com/drive/folders/2" },
    ]);
  });

  it("should brand each ID with the given ID brand", () => {
    const ids = toDuplicateItems(FileId, [{ id: "1" }, { id: "2" }]).map(
      (x) => x.id,
    );

    expect(ids).toStrictEqual(["1", "2"]);
    expectTypeOf(ids).toEqualTypeOf<(typeof FileId.Type | null)[]>();
  });

  it("should record a missing or empty ID and Drive link as null", () => {
    const items = toDuplicateItems(FileId, [
      {},
      { id: null, webViewLink: null },
      { id: "", webViewLink: "" },
    ]);

    expect(items).toStrictEqual([
      { id: null, webViewLink: null },
      { id: null, webViewLink: null },
      { id: null, webViewLink: null },
    ]);
  });
});
