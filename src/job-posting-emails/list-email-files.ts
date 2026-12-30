import { Array, Effect, FileSystem, Path } from "effect";
import EmailsFolderNotFoundError from "./emails-folder-not-found-error.js";
import codePointOrder from "../helpers/code-point-order.js";
import type FilePath from "../helpers/file-path.js";
import joinFilePath from "../helpers/join-file-path.js";
import pathIsKind from "../helpers/path-is-kind.js";

/**
 * Lists the Job posting emails of an Emails folder as job-tracking does: its
 * regular files, ignoring subfolders, in code-point order of their names
 *
 * @param emailsFolder - The path of the Emails folder
 * @returns An effect that resolves to the paths of the email files, or fails
 * with {@link EmailsFolderNotFoundError} when the folder cannot be listed
 */
const listEmailFiles = Effect.fn("list-email-files")(function* (
  emailsFolder: typeof FilePath.Type,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* fileSystem
    .readDirectory(emailsFolder)
    .pipe(
      Effect.mapError(
        () => new EmailsFolderNotFoundError({ path: emailsFolder }),
      ),
    );
  return yield* Effect.filter(
    Array.map(Array.sort(names, codePointOrder), (name) =>
      joinFilePath(path, emailsFolder, name),
    ),
    (emailPath) => pathIsKind(emailPath, "File"),
  );
});

export default listEmailFiles;
