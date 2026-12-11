// PROTOTYPE, delete me: titles the no-article lint rule should and shouldn't flag
import { it } from "@effect/vitest";
import { Effect } from "effect";

const body = () => Effect.void;

// Should be flagged
it.effect("should fail with a FolderSearchError when the search fails", body);
it.effect(
  "should fail with an EmailStoreError when the database can't open",
  body,
);
it.effect("should fail with the TabsFetchError when fetching fails", body);
it.effect.skip("should fail with a GmailListError when listing fails", body);
it("should fail with a KeyFileReadError when the file is missing", () => {});

// Should pass
it.effect("should fail with FolderSearchError when the search fails", body);
it.effect("should fail with a distinct exit code on a search failure", body);
it.effect("should fail with the domain error when the request rejects", body);
it.effect("should fail with an unreadable credentials file error", body);
it.effect(
  "should log a FolderSearchError message and fail with the same error",
  body,
);
it("should fail with KeyFileReadError when the file is missing", () => {});
