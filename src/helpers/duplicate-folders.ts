import { Schema } from "effect";
import duplicatesSchema from "./duplicates-schema.js";
import FolderId from "./folder-id.js";

/**
 * The Duplicate folders that a search by name matched
 */
const DuplicateFolders = duplicatesSchema(FolderId).pipe(
  Schema.brand("DuplicateFolders"),
);

export default DuplicateFolders;
