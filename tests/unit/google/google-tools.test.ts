import { describe, expect, it } from "@effect/vitest";
import { Duration, Effect, FileSystem, Layer } from "effect";
import { type Auth, drive_v3, google } from "googleapis";
import GoogleTools from "../../../src/google/google-tools.js";
import FolderName from "../../../src/helpers/folder-name.js";
import FolderId from "../../../src/helpers/folder-id.js";
import FileName from "../../../src/helpers/file-name.js";
import FileId from "../../../src/helpers/file-id.js";
import MissingFolderIdError from "../../../src/google/missing-folder-id-error.js";
import FolderNotFoundError from "../../../src/google/folder-not-found-error.js";
import DuplicateFoldersFoundError from "../../../src/google/duplicate-folders-found-error.js";
import MissingFileIdError from "../../../src/google/missing-file-id-error.js";
import FileNotFoundError from "../../../src/google/file-not-found-error.js";
import DuplicateFilesFoundError from "../../../src/google/duplicate-files-found-error.js";

/**
 * A Google auth client whose requests never reach the network: googleapis
 * hands each Drive request to the wrapped OAuth2 client's `request`, which
 * answers every search with the given files
 */
const fakeAuth = (files: drive_v3.Schema$File[]): Auth.GoogleAuth => {
  const client = new google.auth.OAuth2();
  client.request = (() =>
    Promise.resolve({
      data: { files },
      headers: new Headers(),
    })) as unknown as typeof client.request;
  return new google.auth.GoogleAuth({ authClient: client });
};

const timeout = Duration.seconds(10);

const NoFileSystemLayer = GoogleTools.layer.pipe(
  Layer.provide(FileSystem.layerNoop({})),
);

const folderName = FolderName.make("reports");

const getFolder = (files: drive_v3.Schema$File[]) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getFolder(fakeAuth(files), folderName, timeout);
  }).pipe(Effect.provide(NoFileSystemLayer));

const fileName = FileName.make("Job Postings");
const folderId = FolderId.make("f1");

const getFile = (files: drive_v3.Schema$File[]) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getFile(
      fakeAuth(files),
      fileName,
      folderId,
      timeout,
    );
  }).pipe(Effect.provide(NoFileSystemLayer));

describe("GoogleTools", () => {
  describe("getFolder", () => {
    it.effect(
      "should return the branded ID of the single matching folder",
      () =>
        Effect.gen(function* () {
          const folderId = yield* getFolder([{ id: "f1", name: "reports" }]);

          expect(folderId).toBe(FolderId.make("f1"));
        }),
    );

    it.effect(
      "should fail with MissingFolderIdError when the matching folder has no ID",
      () =>
        Effect.gen(function* () {
          const failure = yield* getFolder([{ name: "reports" }]).pipe(
            Effect.flip,
          );

          expect(failure).toStrictEqual(
            new MissingFolderIdError({ folderName }),
          );
        }),
    );

    it.effect(
      "should fail with MissingFolderIdError when the matching folder has an empty ID",
      () =>
        Effect.gen(function* () {
          const failure = yield* getFolder([{ id: "", name: "reports" }]).pipe(
            Effect.flip,
          );

          expect(failure).toStrictEqual(
            new MissingFolderIdError({ folderName }),
          );
        }),
    );

    it.effect(
      "should fail with FolderNotFoundError when no folder matches",
      () =>
        Effect.gen(function* () {
          const failure = yield* getFolder([]).pipe(Effect.flip);

          expect(failure).toStrictEqual(
            new FolderNotFoundError({ folderName }),
          );
        }),
    );

    it.effect(
      "should fail with DuplicateFoldersFoundError when more than one folder matches",
      () =>
        Effect.gen(function* () {
          const folders = [
            { id: "f1", name: "reports" },
            { id: "f2", name: "reports" },
          ];

          const failure = yield* getFolder(folders).pipe(Effect.flip);

          expect(failure).toStrictEqual(
            DuplicateFoldersFoundError.fromArray(folderName, folders),
          );
        }),
    );
  });

  describe("getFile", () => {
    it.effect("should return the branded ID of the single matching file", () =>
      Effect.gen(function* () {
        const fileId = yield* getFile([{ id: "s1", name: "Job Postings" }]);

        expect(fileId).toBe(FileId.make("s1"));
      }),
    );

    it.effect(
      "should fail with MissingFileIdError when the matching file has no ID",
      () =>
        Effect.gen(function* () {
          const failure = yield* getFile([{ name: "Job Postings" }]).pipe(
            Effect.flip,
          );

          expect(failure).toStrictEqual(new MissingFileIdError({ fileName }));
        }),
    );

    it.effect(
      "should fail with MissingFileIdError when the matching file has an empty ID",
      () =>
        Effect.gen(function* () {
          const failure = yield* getFile([
            { id: "", name: "Job Postings" },
          ]).pipe(Effect.flip);

          expect(failure).toStrictEqual(new MissingFileIdError({ fileName }));
        }),
    );

    it.effect("should fail with FileNotFoundError when no file matches", () =>
      Effect.gen(function* () {
        const failure = yield* getFile([]).pipe(Effect.flip);

        expect(failure).toStrictEqual(new FileNotFoundError({ fileName }));
      }),
    );

    it.effect(
      "should fail with DuplicateFilesFoundError when more than one file matches",
      () =>
        Effect.gen(function* () {
          const files = [
            { id: "s1", name: "Job Postings" },
            { id: "s2", name: "Job Postings" },
          ];

          const failure = yield* getFile(files).pipe(Effect.flip);

          expect(failure).toStrictEqual(
            DuplicateFilesFoundError.fromArray(fileName, files),
          );
        }),
    );
  });
});
