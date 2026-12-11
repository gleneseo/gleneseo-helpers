import { Option, Runtime, Schema } from "effect";
import { drive_v3 } from "googleapis";
import DriveLink from "../helpers/drive-link.js";

const Item = Schema.Struct({
  /** The Drive ID of the folder, if the Drive API returned one */
  id: Schema.NullishOr(Schema.String),
  /** The name of the folder, if the Drive API returned one */
  name: Schema.NullishOr(Schema.String),
  /**
   * The link that opens the folder in Google Drive, or null if the Drive API
   * returned none
   */
  webViewLink: Schema.NullOr(DriveLink),
});

const AtLeastTwoItemsArray = Schema.Array(Item)
  .check(Schema.isMinLength(2))
  .pipe(Schema.brand("AtLeastTwoItemsArray"));

/**
 * Raised when a Google Drive folder search by name matches more than one
 * folder, making the match ambiguous
 */
class DuplicateFoldersFoundError extends Schema.TaggedError<DuplicateFoldersFoundError>()(
  "DuplicateFoldersFoundError",
  {
    /** The two or more folders that matched the search */
    duplicates: AtLeastTwoItemsArray,
  },
) {
  /**
   * Builds a {@link DuplicateFoldersFoundError} from the raw Drive API file
   * list, extracting only the `id`, `name` and `webViewLink` (the link that
   * opens it in Google Drive) of each duplicate. A `webViewLink` that is
   * missing or empty is recorded as null.
   *
   * @param files - The Drive files that were found to be duplicates
   * @returns A new {@link DuplicateFoldersFoundError} instance
   */
  static readonly fromArray = (files: drive_v3.Schema$File[]) =>
    new DuplicateFoldersFoundError({
      duplicates: AtLeastTwoItemsArray.make(
        files.map((x) => ({
          id: x.id,
          name: x.name,
          webViewLink: Option.liftPredicate(
            x.webViewLink,
            Schema.is(DriveLink),
          ).pipe(Option.getOrNull),
        })),
      ),
    });

  /** Read by NodeRuntime's default teardown to set the process exit code */
  override readonly [Runtime.errorExitCode] = 12;

  /** Already logged with a human-readable message; skip NodeRuntime's default error log */
  override readonly [Runtime.errorReported] = false;
}

export default DuplicateFoldersFoundError;
