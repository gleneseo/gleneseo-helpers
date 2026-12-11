// PROTOTYPE, delete me: titles the no-article lint rule should and shouldn't flag.
// Each title that should be flagged carries a disable comment, and eslint.config.mjs
// reports an unused one as an error here, so `npm run lint` passes only when every
// expected title is flagged and no other title is
import { it } from "@effect/vitest";
import { Effect } from "effect";

const body = () => Effect.void;
const sync = () => undefined;

// Should be flagged
// eslint-disable-next-line no-restricted-syntax -- expected: article before an error tag
it.effect("should fail with a FolderSearchError when the search fails", body);
// eslint-disable-next-line no-restricted-syntax -- expected: article before an error tag
it.effect(
  "should fail with an EmailStoreError when the database can't open",
  body,
);
// eslint-disable-next-line no-restricted-syntax -- expected: article before an error tag
it.effect("should fail with the TabsFetchError when fetching fails", body);
// eslint-disable-next-line no-restricted-syntax -- expected: article before an error tag
it.effect.skip("should fail with a GmailListError when listing fails", body);
// eslint-disable-next-line vitest/valid-title -- expected: article before an error tag
it("should fail with a KeyFileReadError when the file is missing", sync);

// Should pass
it.effect("should fail with FolderSearchError when the search fails", body);
it.effect("should fail with a distinct exit code on a search failure", body);
it.effect("should fail with the domain error when the request rejects", body);
it.effect("should fail with an unreadable credentials file error", body);
it.effect(
  "should log a FolderSearchError message and fail with the same error",
  body,
);
it("should fail with KeyFileReadError when the file is missing", sync);
