import { Schema } from "effect";
import DriveLink from "./drive-link.js";

const Item = Schema.Struct({
  /** The Drive ID of the file or folder, if the Drive API returned one */
  id: Schema.NullishOr(Schema.String),
  /** The name of the file or folder, if the Drive API returned one */
  name: Schema.NullishOr(Schema.String),
  /**
   * The link that opens the file or folder in Google Drive, or null if the
   * Drive API returned none
   */
  webViewLink: Schema.NullOr(DriveLink),
});

/**
 * The two or more Drive items that matched a search expected to match only
 * one
 */
const DuplicateDriveItems = Schema.Array(Item)
  .check(Schema.isMinLength(2))
  .pipe(Schema.brand("DuplicateDriveItems"));

export default DuplicateDriveItems;
