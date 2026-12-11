import { assert, describe, expect, it, vi } from "@effect/vitest";
import {
  Cause,
  Context,
  Duration,
  Effect,
  Fiber,
  FileSystem,
  Function,
  Layer,
  PlatformError,
} from "effect";
import { TestClock } from "effect/testing";
import type { Auth, Common, drive_v3 } from "googleapis";
import GoogleApi from "../../../src/google/google-api.js";
import GoogleTools from "../../../src/google/google-tools.js";
import FilePath from "../../../src/helpers/file-path.js";
import FolderName from "../../../src/helpers/folder-name.js";
import FolderId from "../../../src/helpers/folder-id.js";
import FileName from "../../../src/helpers/file-name.js";
import FileId from "../../../src/helpers/file-id.js";
import TabIndex from "../../../src/helpers/tab-index.js";
import MissingFolderIdError from "../../../src/google/missing-folder-id-error.js";
import FolderNotFoundError from "../../../src/google/folder-not-found-error.js";
import DuplicateFoldersFoundError from "../../../src/google/duplicate-folders-found-error.js";
import MissingFileIdError from "../../../src/google/missing-file-id-error.js";
import FileNotFoundError from "../../../src/google/file-not-found-error.js";
import DuplicateFilesFoundError from "../../../src/google/duplicate-files-found-error.js";
import InvalidTabIndexError from "../../../src/google/invalid-tab-index-error.js";
import TabValuesFetchError from "../../../src/google/tab-values-fetch-error.js";

type GoogleApiShape = Context.Service.Shape<typeof GoogleApi>;

/**
 * The auth client the fake `makeServiceAccountAuth` builds, which the tests
 * pass back in so they can check what each request is authorized by
 */
const auth = {} as Auth.GoogleAuth;

/**
 * The whole response a Google API call resolves to, carrying the given body
 */
const response = <T>(data: T) =>
  ({ data }) as unknown as Common.GaxiosResponseWithHTTP2<T>;

/**
 * A request that never answers
 */
const pending = () => new Promise<never>(Function.constVoid);

/**
 * A request the test did not expect, which fails
 */
const unexpected = () => Promise.reject(new Error("Unexpected request"));

/**
 * A stand-in for the Drive, Sheets and auth libraries, recording what each
 * method receives. Every request the test does not set up fails.
 */
const makeGoogleApi = () => ({
  makeServiceAccountAuth: vi.fn<GoogleApiShape["makeServiceAccountAuth"]>(
    () => auth,
  ),
  listFiles: vi.fn<GoogleApiShape["listFiles"]>(unexpected),
  getSpreadsheet: vi.fn<GoogleApiShape["getSpreadsheet"]>(unexpected),
  getValues: vi.fn<GoogleApiShape["getValues"]>(unexpected),
});

type FakeGoogleApi = ReturnType<typeof makeGoogleApi>;

/**
 * `GoogleTools` over the fake Google libraries and the given file system
 */
const layerFor = (
  api: FakeGoogleApi,
  fileSystem: Layer.Layer<FileSystem.FileSystem> = FileSystem.layerNoop({}),
) =>
  GoogleTools.layer.pipe(
    Layer.provide(Layer.succeed(GoogleApi, api)),
    Layer.provide(fileSystem),
  );

/**
 * A Google API stand-in whose Drive searches answer with the given files
 */
const listing = (files: drive_v3.Schema$File[]) => {
  const api = makeGoogleApi();
  api.listFiles.mockResolvedValue(response({ files }));
  return api;
};

const timeout = Duration.seconds(10);

const keyFilePath = FilePath.make("/config/service-account.json");

/**
 * Creates the auth client against a file system holding only the given files
 */
const getAuth = (api: FakeGoogleApi, files: Record<string, string>) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getAuth(keyFilePath);
  }).pipe(
    Effect.provide(
      layerFor(
        api,
        FileSystem.layerNoop({
          readFileString: (path) =>
            path in files
              ? Effect.succeed(files[path] ?? "")
              : Effect.fail(
                  PlatformError.systemError({
                    _tag: "NotFound",
                    module: "FileSystem",
                    method: "readFileString",
                    pathOrDescriptor: path,
                  }),
                ),
        }),
      ),
    ),
  );

const folderName = FolderName.make("reports");

const getFolders = (api: FakeGoogleApi) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getFolders(auth, folderName, timeout);
  }).pipe(Effect.provide(layerFor(api)));

const getFolder = (files: drive_v3.Schema$File[]) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getFolder(auth, folderName, timeout);
  }).pipe(Effect.provide(layerFor(listing(files))));

const fileName = FileName.make("Job Postings");
const folderId = FolderId.make("f1");

const getFiles = (api: FakeGoogleApi) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getFiles(auth, fileName, folderId, timeout);
  }).pipe(Effect.provide(layerFor(api)));

const getFile = (files: drive_v3.Schema$File[]) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getFile(auth, fileName, folderId, timeout);
  }).pipe(Effect.provide(layerFor(listing(files))));

const fileId = FileId.make("s1");

const getTabValues = (api: FakeGoogleApi, tabIndex = 0) =>
  Effect.gen(function* () {
    const googleTools = yield* GoogleTools;
    return yield* googleTools.getTabValues(
      auth,
      fileId,
      TabIndex.make(tabIndex),
      timeout,
    );
  }).pipe(Effect.provide(layerFor(api)));

/**
 * A Google API stand-in whose spreadsheet has the given Tabs (none listed
 * when `undefined`), and whose values requests answer with the given rows
 */
const spreadsheet = (
  sheets: readonly object[] | undefined,
  values: string[][] = [["a"]],
) => {
  const api = makeGoogleApi();
  api.getSpreadsheet.mockResolvedValue(
    response(sheets === undefined ? {} : { sheets: [...sheets] }),
  );
  api.getValues.mockResolvedValue(response({ values }));
  return api;
};

describe("GoogleTools", () => {
  describe("getAuth", () => {
    it.effect(
      "should build a service account auth client from the key file's email and private key, scoped to read-only Sheets and Drive",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();

          const result = yield* getAuth(api, {
            [keyFilePath]: JSON.stringify({
              client_email: "bot@example.iam.gserviceaccount.com",
              private_key: "-----BEGIN PRIVATE KEY-----",
            }),
          });

          expect(result).toBe(auth);
          expect(api.makeServiceAccountAuth.mock.calls).toEqual([
            [
              {
                email: "bot@example.iam.gserviceaccount.com",
                key: "-----BEGIN PRIVATE KEY-----",
                scopes: [
                  "https://www.googleapis.com/auth/spreadsheets.readonly",
                  "https://www.googleapis.com/auth/drive.readonly",
                ],
              },
            ],
          ]);
        }),
    );

    it.effect(
      "should fail with a KeyFileReadError naming the path when the key file cannot be read",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();

          const failure = yield* getAuth(api, {}).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "KeyFileReadError");
          assert.strictEqual(failure.path, keyFilePath);
          expect(api.makeServiceAccountAuth).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with a KeyFileReadError when the key file is not a valid service account key file",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();

          const failure = yield* getAuth(api, {
            [keyFilePath]: JSON.stringify({ client_email: "bot@example.com" }),
          }).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "KeyFileReadError");
          expect(api.makeServiceAccountAuth).not.toHaveBeenCalled();
        }),
    );
  });

  describe("getFolders", () => {
    it.effect(
      "should search Drive for non-trashed folders with exactly that name, returning up to 10 with their ID, name and link",
      () =>
        Effect.gen(function* () {
          const folders = [{ id: "f1", name: "reports" }];
          const api = listing(folders);

          const result = yield* getFolders(api);

          expect(result).toEqual(folders);
          expect(api.listFiles.mock.calls).toEqual([
            [
              auth,
              {
                q: 'name = "reports" and mimeType = "application/vnd.google-apps.folder" and trashed = false',
                fields: "files(id, name, webViewLink)",
                pageSize: 10,
              },
              expect.any(AbortSignal),
            ],
          ]);
        }),
    );

    it.effect("should return no folders when the response has no files", () =>
      Effect.gen(function* () {
        const api = makeGoogleApi();
        api.listFiles.mockResolvedValue(response({}));

        const result = yield* getFolders(api);

        expect(result).toEqual([]);
      }),
    );

    it.effect(
      "should fail with a FolderSearchError when the search fails",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();
          const cause = new Error("Quota exceeded");
          api.listFiles.mockRejectedValue(cause);

          const failure = yield* getFolders(api).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "FolderSearchError");
          assert.strictEqual(failure.cause, cause);
        }),
    );

    it.effect(
      "should fail with a FolderSearchError wrapping a timeout when the search outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();
          api.listFiles.mockImplementation(pending);

          const fiber = yield* getFolders(api).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "FolderSearchError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Folder search timed out after 10s",
          );
        }),
    );
  });

  describe("getFolder", () => {
    it.effect(
      "should return the branded ID of the single matching folder",
      () =>
        Effect.gen(function* () {
          const result = yield* getFolder([{ id: "f1", name: "reports" }]);

          expect(result).toBe(FolderId.make("f1"));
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

  describe("getFiles", () => {
    it.effect(
      "should search the folder for non-trashed spreadsheets with exactly that name, returning up to 10 with their ID, name and link",
      () =>
        Effect.gen(function* () {
          const files = [{ id: "s1", name: "Job Postings" }];
          const api = listing(files);

          const result = yield* getFiles(api);

          expect(result).toEqual(files);
          expect(api.listFiles.mock.calls).toEqual([
            [
              auth,
              {
                q: `name = "Job Postings" and mimeType = "application/vnd.google-apps.spreadsheet" and 'f1' in parents and trashed = false`,
                fields: "files(id, name, webViewLink)",
                pageSize: 10,
              },
              expect.any(AbortSignal),
            ],
          ]);
        }),
    );

    it.effect("should return no files when the response has no files", () =>
      Effect.gen(function* () {
        const api = makeGoogleApi();
        api.listFiles.mockResolvedValue(response({}));

        const result = yield* getFiles(api);

        expect(result).toEqual([]);
      }),
    );

    it.effect("should fail with a FileSearchError when the search fails", () =>
      Effect.gen(function* () {
        const api = makeGoogleApi();
        const cause = new Error("Quota exceeded");
        api.listFiles.mockRejectedValue(cause);

        const failure = yield* getFiles(api).pipe(Effect.flip);

        assert.strictEqual(failure._tag, "FileSearchError");
        assert.strictEqual(failure.cause, cause);
      }),
    );

    it.effect(
      "should fail with a FileSearchError wrapping a timeout when the search outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();
          api.listFiles.mockImplementation(pending);

          const fiber = yield* getFiles(api).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "FileSearchError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "File search timed out after 10s",
          );
        }),
    );
  });

  describe("getFile", () => {
    it.effect("should return the branded ID of the single matching file", () =>
      Effect.gen(function* () {
        const result = yield* getFile([{ id: "s1", name: "Job Postings" }]);

        expect(result).toBe(FileId.make("s1"));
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

  describe("getTabValues", () => {
    it.effect(
      "should fetch the values of the Tab at the given index by its title",
      () =>
        Effect.gen(function* () {
          const api = spreadsheet(
            [
              { properties: { title: "Applied" } },
              { properties: { title: "Rejected" } },
            ],
            [
              ["Company", "Role"],
              ["Acme", "Engineer"],
            ],
          );

          const result = yield* getTabValues(api, 1);

          expect(result).toEqual([
            ["Company", "Role"],
            ["Acme", "Engineer"],
          ]);
          expect(api.getSpreadsheet.mock.calls).toEqual([
            [auth, { spreadsheetId: "s1" }, expect.any(AbortSignal)],
          ]);
          expect(api.getValues.mock.calls).toEqual([
            [
              auth,
              { spreadsheetId: "s1", range: "Rejected" },
              expect.any(AbortSignal),
            ],
          ]);
        }),
    );

    it.effect(
      "should fetch the range Sheet1 when the Tab has no properties",
      () =>
        Effect.gen(function* () {
          const api = spreadsheet([{}]);

          yield* getTabValues(api);

          expect(api.getValues.mock.calls).toEqual([
            [
              auth,
              { spreadsheetId: "s1", range: "Sheet1" },
              expect.any(AbortSignal),
            ],
          ]);
        }),
    );

    it.effect("should fetch the range Sheet1 when the Tab has no title", () =>
      Effect.gen(function* () {
        const api = spreadsheet([{ properties: {} }]);

        yield* getTabValues(api);

        expect(api.getValues.mock.calls).toEqual([
          [
            auth,
            { spreadsheetId: "s1", range: "Sheet1" },
            expect.any(AbortSignal),
          ],
        ]);
      }),
    );

    it.effect("should return no rows when the Tab has no values", () =>
      Effect.gen(function* () {
        const api = spreadsheet([{ properties: { title: "Applied" } }]);
        api.getValues.mockResolvedValue(response({}));

        const result = yield* getTabValues(api);

        expect(result).toEqual([]);
      }),
    );

    it.effect(
      "should fail with InvalidTabIndexError giving the Tab count when the index is out of range, fetching no values",
      () =>
        Effect.gen(function* () {
          const api = spreadsheet([{ properties: { title: "Applied" } }]);

          const failure = yield* getTabValues(api, 1).pipe(Effect.flip);

          expect(failure).toStrictEqual(
            new InvalidTabIndexError({
              indexRequested: TabIndex.make(1),
              totalCount: 1,
            }),
          );
          expect(api.getValues).not.toHaveBeenCalled();
        }),
    );

    it.effect(
      "should fail with InvalidTabIndexError giving a Tab count of 0 when the spreadsheet has no Tabs",
      () =>
        Effect.gen(function* () {
          const api = spreadsheet(undefined);

          const failure = yield* getTabValues(api).pipe(Effect.flip);

          expect(failure).toStrictEqual(
            new InvalidTabIndexError({
              indexRequested: TabIndex.make(0),
              totalCount: 0,
            }),
          );
        }),
    );

    it.effect(
      "should fail with a TabsFetchError when fetching the Tabs fails",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();
          const cause = new Error("Not found");
          api.getSpreadsheet.mockRejectedValue(cause);

          const failure = yield* getTabValues(api).pipe(Effect.flip);

          assert.strictEqual(failure._tag, "TabsFetchError");
          assert.strictEqual(failure.cause, cause);
        }),
    );

    it.effect(
      "should fail with a TabsFetchError wrapping a timeout when fetching the Tabs outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = makeGoogleApi();
          api.getSpreadsheet.mockImplementation(pending);

          const fiber = yield* getTabValues(api).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "TabsFetchError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Tabs fetch timed out after 10s",
          );
        }),
    );

    it.effect(
      "should fail with a TabValuesFetchError naming the Tab index when fetching its values fails",
      () =>
        Effect.gen(function* () {
          const api = spreadsheet([{ properties: { title: "Applied" } }]);
          const cause = new Error("Not found");
          api.getValues.mockRejectedValue(cause);

          const failure = yield* getTabValues(api).pipe(Effect.flip);

          expect(failure).toStrictEqual(
            new TabValuesFetchError({ tabIndex: TabIndex.make(0), cause }),
          );
        }),
    );

    it.effect(
      "should fail with a TabValuesFetchError wrapping a timeout when fetching the values outlasts the timeout",
      () =>
        Effect.gen(function* () {
          const api = spreadsheet([{ properties: { title: "Applied" } }]);
          api.getValues.mockImplementation(pending);

          const fiber = yield* getTabValues(api).pipe(
            Effect.flip,
            Effect.forkChild,
          );
          yield* TestClock.adjust(Duration.seconds(11));
          const failure = yield* Fiber.join(fiber);

          assert.strictEqual(failure._tag, "TabValuesFetchError");
          assert.instanceOf(failure.cause, Cause.TimeoutError);
          assert.strictEqual(
            failure.cause.message,
            "Tab values fetch timed out after 10s",
          );
        }),
    );
  });
});
