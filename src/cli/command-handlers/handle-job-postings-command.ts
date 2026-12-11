import { Console, Duration, Effect, Option } from "effect";
import printBanner from "../print-banner.js";
import logAndFail from "./helpers/log-and-fail.js";
import makeLogStatus from "./helpers/make-log-status.js";
import KeyFileResolver from "../../config/key-file-resolver.js";
import KeyFileNotFoundError from "../../config/key-file-not-found-error.js";
import GoogleTools from "../../google/google-tools.js";
import KeyFileReadError from "../../google/key-file-read-error.js";
import MissingFolderIdError from "../../google/missing-folder-id-error.js";
import FilePath from "../../helpers/file-path.js";
import FolderName from "../../helpers/folder-name.js";
import FileName from "../../helpers/file-name.js";
import FolderId from "../../helpers/folder-id.js";
import TabIndex from "../../helpers/tab-index.js";
import TimeoutSeconds from "../../helpers/timeout-seconds.js";
import MissingFileIdError from "../../google/missing-file-id-error.js";
import FileId from "../../helpers/file-id.js";
import sortValues from "../../helpers/sort-values.js";
import createCsv from "../../helpers/create-csv.js";
import DuplicateFiles from "../../helpers/duplicate-files.js";
import DuplicateFolders from "../../helpers/duplicate-folders.js";
import DuplicateFilesFoundError from "../../google/duplicate-files-found-error.js";
import DuplicateFoldersFoundError from "../../google/duplicate-folders-found-error.js";
import FileNotFoundError from "../../google/file-not-found-error.js";
import FileSearchError from "../../google/file-search-error.js";
import FolderNotFoundError from "../../google/folder-not-found-error.js";
import FolderSearchError from "../../google/folder-search-error.js";
import InvalidTabIndexError from "../../google/invalid-tab-index-error.js";
import NoTabDataError from "../../google/no-tab-data-error.js";
import TabsFetchError from "../../google/tabs-fetch-error.js";
import TabValuesFetchError from "../../google/tab-values-fetch-error.js";

/**
 * The domain errors that can end a {@link handleJobPostingsCommand} run. Each
 * carries a distinct `Runtime.errorExitCode` so the process exits with a
 * code specific to the failure that occurred.
 */
type JobPostingsError =
  | DuplicateFilesFoundError
  | DuplicateFoldersFoundError
  | FileNotFoundError
  | FileSearchError
  | FolderNotFoundError
  | FolderSearchError
  | InvalidTabIndexError
  | KeyFileNotFoundError
  | KeyFileReadError
  | MissingFileIdError
  | MissingFolderIdError
  | NoTabDataError
  | TabsFetchError
  | TabValuesFetchError;

/**
 * Lists the Drive link of each Duplicate, separated by commas, for the end of
 * a Duplicate files or folders Error message. A Duplicate without a Drive
 * link shows as `(no link)`.
 *
 * @param duplicates - The Duplicate folders or files to list the links of
 * @returns The links, ready to follow `Matching links: `
 */
const formatMatchingLinks = (
  duplicates: typeof DuplicateFolders.Type | typeof DuplicateFiles.Type,
): string =>
  duplicates
    .map((duplicate) =>
      Option.fromNullOr(duplicate.webViewLink).pipe(
        Option.getOrElse(() => "(no link)"),
      ),
    )
    .join(", ");

/**
 * Resolves the key file, authenticates with Google using it, locates the Job
 * Postings sheet by folder and file name, reads the given tab, sorts its
 * values, and prints them to standard out as CSV, logging status messages to
 * standard error along the way and, for a domain error, a human-readable
 * message before failing with it
 *
 * @param key - Path to the Google service account JSON key file, if
 * given; otherwise the well-known location is used
 * @param folderName - Name of the Google Drive folder containing the Job
 * Postings sheet
 * @param fileName - File name of the Job Postings sheet
 * @param tabIndex - Zero-based index of the tab to read
 * @param quiet - When true, suppresses the banner and status messages;
 * runtime errors are still printed
 * @param timeoutSeconds - Network request timeout, in seconds, for each
 * Google API call
 * @returns An effect that resolves once the command has finished, or fails
 * with the {@link JobPostingsError} that stopped it, after logging why
 */
const handleJobPostingsCommand: (
  key: Option.Option<typeof FilePath.Type>,
  folderName: typeof FolderName.Type,
  fileName: typeof FileName.Type,
  tabIndex: typeof TabIndex.Type,
  quiet: boolean,
  timeoutSeconds: typeof TimeoutSeconds.Type,
) => Effect.Effect<void, JobPostingsError, GoogleTools | KeyFileResolver> = (
  key,
  folderName,
  fileName,
  tabIndex,
  quiet,
  timeoutSeconds,
) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    const keyFileResolver = yield* KeyFileResolver;
    const timeout = Duration.seconds(timeoutSeconds);

    const logStatus = makeLogStatus(quiet);

    yield* printBanner(quiet);

    const keyFile = yield* keyFileResolver.resolve(key);

    yield* logStatus(
      `Authenticating with key file [${keyFile.path}] (${keyFile.source}).`,
    );
    const auth = yield* googleTools.getAuth(keyFile.path);

    yield* logStatus(`Searching for folder [${folderName}].`);
    const folder = yield* googleTools.getFolder(auth, folderName, timeout);

    if (!folder.id) {
      return yield* new MissingFolderIdError({ folderName });
    }

    yield* logStatus(
      `Searching for file [${fileName}] in folder [${folderName}].`,
    );
    const file = yield* googleTools.getFile(
      auth,
      fileName,
      FolderId.make(folder.id),
      timeout,
    );

    if (!file.id) {
      return yield* new MissingFileIdError({ fileName });
    }

    yield* logStatus(
      `Fetching values for tab at index [${tabIndex.toString()}] in file [${fileName}].`,
    );
    const values = yield* googleTools.getTabValues(
      auth,
      FileId.make(file.id),
      tabIndex,
      timeout,
    );

    if (!values.length) {
      return yield* new NoTabDataError({ tabIndex });
    }

    yield* logStatus(`Sorting values from [${fileName}].`);
    yield* sortValues(values).pipe(
      Effect.andThen((x) => createCsv(x)),
      Effect.andThen((x) => Console.log(x)),
      Effect.andThen(() => logStatus("Success.")),
    );
  }).pipe(
    Effect.withSpan("job-postings-command"),
    Effect.catchTags({
      DuplicateFilesFoundError: logAndFail(
        (e) =>
          `❌ Multiple files found for [${fileName}] in folder [${folderName}]. The file name must be unique. Matching links: ${formatMatchingLinks(e.duplicates)}`,
      ),
      DuplicateFoldersFoundError: logAndFail(
        (e) =>
          `❌ Multiple folders found for [${folderName}]. The folder name must be unique. Matching links: ${formatMatchingLinks(e.duplicates)}`,
      ),
      FileNotFoundError: logAndFail(
        () =>
          `❌ Could not find file [${fileName}] in folder [${folderName}]. Make sure the file exists and that the service account has access.`,
      ),
      FileSearchError: logAndFail(
        () =>
          `❌ Error while searching for file [${fileName}] in folder [${folderName}]. Please check your setup and try again.`,
      ),
      FolderNotFoundError: logAndFail(
        () =>
          `❌ Could not find folder [${folderName}]. Make sure the folder exists and that the service account has access.`,
      ),
      FolderSearchError: logAndFail(
        () =>
          `❌ Error while searching for folder [${folderName}]. Please check your setup and try again.`,
      ),
      InvalidTabIndexError: logAndFail(
        (e) =>
          `❌ Tab index [${e.indexRequested.toString()}] is invalid for file [${fileName}]. Only [${e.totalCount.toString()}] tab(s) available.`,
      ),
      KeyFileNotFoundError: logAndFail(
        (e) =>
          `❌ Could not find key file [${e.path}] (${e.source}). Make sure the file exists.`,
      ),
      KeyFileReadError: logAndFail(
        (e) =>
          `❌ Could not read key file [${e.path}]. Make sure it is a valid service account key file.`,
      ),
      MissingFileIdError: logAndFail(
        () =>
          `❌ File [${fileName}] is missing an ID. Please check your Google Drive setup and try again.`,
      ),
      MissingFolderIdError: logAndFail(
        () =>
          `❌ Folder [${folderName}] is missing an ID. Please check your Google Drive setup and try again.`,
      ),
      NoTabDataError: logAndFail(
        (e) =>
          `❌ Tab at index [${e.tabIndex.toString()}] in file [${fileName}] does not contain any rows. Add rows to the tab and try again.`,
      ),
      TabsFetchError: logAndFail(
        () =>
          `❌ Error while fetching tabs for file [${fileName}]. Please check your setup and try again.`,
      ),
      TabValuesFetchError: logAndFail(
        (e) =>
          `❌ Error while fetching values for tab [${e.tabIndex.toString()}] in file [${fileName}]. Please check your setup and try again.`,
      ),
    }),
  );

export default handleJobPostingsCommand;
