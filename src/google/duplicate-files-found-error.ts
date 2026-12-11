import { Runtime, Schema } from "effect";
import { drive_v3 } from "googleapis";
import DuplicateFiles from "../helpers/duplicate-files.js";
import FileId from "../helpers/file-id.js";
import FileName from "../helpers/file-name.js";
import toDuplicateItems from "../helpers/to-duplicate-items.js";

/**
 * Raised when a Google Drive file search by name matches more than one
 * file, making the match ambiguous
 */
class DuplicateFilesFoundError extends Schema.TaggedError<DuplicateFilesFoundError>()(
  "DuplicateFilesFoundError",
  {
    /** The name of the Google Drive file that was searched for */
    fileName: FileName,
    /** The Duplicate files, two or more, that matched the search */
    duplicates: DuplicateFiles,
  },
) {
  /**
   * Builds a {@link DuplicateFilesFoundError} from the searched name and the raw
   * Drive API file list, keeping what {@link toDuplicateItems} extracts from
   * each Duplicate
   *
   * @param fileName - The name of the Google Drive file that was searched for
   * @param files - The Drive files that were found to be Duplicates
   * @returns A new {@link DuplicateFilesFoundError} instance
   */
  static readonly fromArray = (
    fileName: typeof FileName.Type,
    files: drive_v3.Schema$File[],
  ) =>
    new DuplicateFilesFoundError({
      fileName,
      duplicates: DuplicateFiles.make(toDuplicateItems(FileId, files)),
    });

  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 22;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default DuplicateFilesFoundError;
