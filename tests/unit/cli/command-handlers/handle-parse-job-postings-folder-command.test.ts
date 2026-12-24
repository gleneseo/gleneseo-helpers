import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { TestConsole } from "effect/testing";
import handleParseJobPostingsFolderCommand from "../../../../src/cli/command-handlers/handle-parse-job-postings-folder-command.js";
import FilePath from "../../../../src/helpers/file-path.js";

const emailsFolder = FilePath.make("./emails");
const outputFolder = FilePath.make("./job-postings");
const preferencesFile = FilePath.make("./preferences.json");
const jobPostingsCsv = FilePath.make("./job-postings.csv");

describe("handleParseJobPostingsFolderCommand", () => {
  it.effect(
    "should write only the not-implemented status message to standard error and nothing to standard out",
    () =>
      Effect.gen(function* () {
        yield* handleParseJobPostingsFolderCommand(
          emailsFolder,
          outputFolder,
          preferencesFile,
          jobPostingsCsv,
          false,
        ).pipe(Effect.provide(TestConsole.layer));

        assert.deepStrictEqual(yield* TestConsole.logLines, []);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "⚠️ The parse-job-postings-folder Helper is not implemented yet, so it read and wrote nothing.",
        ]);
      }),
  );

  it.effect("should print nothing when quiet is set", () =>
    Effect.gen(function* () {
      yield* handleParseJobPostingsFolderCommand(
        emailsFolder,
        outputFolder,
        preferencesFile,
        jobPostingsCsv,
        true,
      ).pipe(Effect.provide(TestConsole.layer));

      assert.deepStrictEqual(yield* TestConsole.logLines, []);
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
    }),
  );
});
