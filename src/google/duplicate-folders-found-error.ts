import { Runtime, Schema } from "effect";
import { drive_v3 } from "googleapis";
import DuplicateFolders from "../helpers/duplicate-folders.js";
import FolderId from "../helpers/folder-id.js";
import FolderName from "../helpers/folder-name.js";
import toDuplicateItems from "../helpers/to-duplicate-items.js";

/**
 * Raised when a Google Drive folder search by name matches more than one
 * folder, making the match ambiguous
 */
class DuplicateFoldersFoundError extends Schema.TaggedError<DuplicateFoldersFoundError>()(
  "DuplicateFoldersFoundError",
  {
    /** The name of the Google Drive folder that was searched for */
    folderName: FolderName,
    /** The Duplicate folders, two or more, that matched the search */
    duplicates: DuplicateFolders,
  },
) {
  /**
   * Builds a {@link DuplicateFoldersFoundError} from the searched name and the raw
   * Drive API file list, keeping what {@link toDuplicateItems} extracts from
   * each Duplicate
   *
   * @param folderName - The name of the Google Drive folder that was searched for
   * @param files - The Drive folders that were found to be Duplicates
   * @returns A new {@link DuplicateFoldersFoundError} instance
   */
  static readonly fromArray = (
    folderName: typeof FolderName.Type,
    files: drive_v3.Schema$File[],
  ) =>
    new DuplicateFoldersFoundError({
      folderName,
      duplicates: DuplicateFolders.make(toDuplicateItems(FolderId, files)),
    });

  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 12;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default DuplicateFoldersFoundError;
