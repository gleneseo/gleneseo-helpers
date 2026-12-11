import { Runtime, Schema } from "effect";
import { drive_v3 } from "googleapis";
import DuplicateDriveItems from "../helpers/duplicate-drive-items.js";
import toDuplicateDriveItems from "../helpers/to-duplicate-drive-items.js";

/**
 * Raised when a Google Drive folder search by name matches more than one
 * folder, making the match ambiguous
 */
class DuplicateFoldersFoundError extends Schema.TaggedError<DuplicateFoldersFoundError>()(
  "DuplicateFoldersFoundError",
  {
    /** The two or more folders that matched the search */
    duplicates: DuplicateDriveItems,
  },
) {
  /**
   * Builds a {@link DuplicateFoldersFoundError} from the raw Drive API file
   * list, keeping what {@link toDuplicateDriveItems} extracts from each
   * duplicate
   *
   * @param files - The Drive folders that were found to be duplicates
   * @returns A new {@link DuplicateFoldersFoundError} instance
   */
  static readonly fromArray = (files: drive_v3.Schema$File[]) =>
    new DuplicateFoldersFoundError({
      duplicates: toDuplicateDriveItems(files),
    });

  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 12;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default DuplicateFoldersFoundError;
