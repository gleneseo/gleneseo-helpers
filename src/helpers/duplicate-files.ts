import { Schema } from "effect";
import duplicatesSchema from "./duplicates-schema.js";
import FileId from "./file-id.js";

/**
 * The Duplicate files that a search by name matched
 */
const DuplicateFiles = duplicatesSchema(FileId).pipe(
  Schema.brand("DuplicateFiles"),
);

export default DuplicateFiles;
