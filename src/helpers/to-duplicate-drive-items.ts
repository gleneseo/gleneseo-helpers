import { Option, Schema } from "effect";
import { drive_v3 } from "googleapis";
import DriveLink from "./drive-link.js";
import DuplicateDriveItems from "./duplicate-drive-items.js";

/**
 * Builds the duplicate Drive items from the raw Drive API file list,
 * extracting only the `id`, `name` and `webViewLink` (the link that opens the
 * item in Google Drive) of each one. A `webViewLink` that is missing or empty
 * is recorded as null.
 *
 * @param files - The Drive files or folders that were found to be duplicates
 * @returns The duplicate Drive items
 */
const toDuplicateDriveItems = (
  files: drive_v3.Schema$File[],
): typeof DuplicateDriveItems.Type =>
  DuplicateDriveItems.make(
    files.map((x) => ({
      id: x.id,
      name: x.name,
      webViewLink: Option.liftPredicate(
        x.webViewLink,
        Schema.is(DriveLink),
      ).pipe(Option.getOrNull),
    })),
  );

export default toDuplicateDriveItems;
