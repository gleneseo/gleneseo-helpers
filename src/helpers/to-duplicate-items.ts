import { Schema } from "effect";
import { drive_v3 } from "googleapis";
import brandOrNull from "./brand-or-null.js";
import DriveLink from "./drive-link.js";

/**
 * Builds the items for the Duplicates from the raw Drive API file list,
 * keeping only the `id` and `webViewLink` (the link that opens the item in
 * Google Drive) of each one. Either is recorded as null when it is missing or
 * empty.
 *
 * @param idSchema - The brand of the IDs, `FolderId` or `FileId`
 * @param files - The Drive files or folders that were found to be Duplicates
 * @returns One item for each Duplicate
 */
const toDuplicateItems = <Id>(
  idSchema: Schema.Schema<Id>,
  files: drive_v3.Schema$File[],
) =>
  files.map((x) => ({
    id: brandOrNull(idSchema, x.id),
    webViewLink: brandOrNull(DriveLink, x.webViewLink),
  }));

export default toDuplicateItems;
