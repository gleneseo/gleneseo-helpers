import { Schema } from "effect";
import DriveLink from "./drive-link.js";

/**
 * Builds the schema of the Duplicates: the two or more Drive items that
 * matched a search expected to match only one. Each use adds its own brand.
 *
 * @param idSchema - The brand of the IDs, `FolderId` or `FileId`
 * @returns The schema of the Duplicates' items
 */
const duplicatesSchema = <Id extends Schema.Top>(idSchema: Id) =>
  Schema.Array(
    Schema.Struct({
      /** The Drive ID, or null if the Drive API returned none or an empty one */
      id: Schema.NullOr(idSchema),
      /**
       * The link that opens the file or folder in Google Drive, or null if the
       * Drive API returned none or an empty one
       */
      webViewLink: Schema.NullOr(DriveLink),
    }),
  ).check(Schema.isMinLength(2));

export default duplicatesSchema;
