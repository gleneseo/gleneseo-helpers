import { Runtime, Schema } from "effect";
import { drive_v3 } from "googleapis";
import DuplicateDriveItems from "../helpers/duplicate-drive-items.js";
import toDuplicateDriveItems from "../helpers/to-duplicate-drive-items.js";

/**
 * Raised when a Google Drive file search by name matches more than one
 * file, making the match ambiguous
 */
class DuplicateFilesFoundError extends Schema.TaggedError<DuplicateFilesFoundError>()(
  "DuplicateFilesFoundError",
  {
    /** The two or more files that matched the search */
    duplicates: DuplicateDriveItems,
  },
) {
  /**
   * Builds a {@link DuplicateFilesFoundError} from the raw Drive API file
   * list, keeping what {@link toDuplicateDriveItems} extracts from each
   * duplicate
   *
   * @param files - The Drive files that were found to be duplicates
   * @returns A new {@link DuplicateFilesFoundError} instance
   */
  static readonly fromArray = (files: drive_v3.Schema$File[]) =>
    new DuplicateFilesFoundError({ duplicates: toDuplicateDriveItems(files) });

  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 22;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default DuplicateFilesFoundError;
