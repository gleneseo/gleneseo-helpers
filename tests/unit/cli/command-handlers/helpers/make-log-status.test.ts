import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { TestConsole } from "effect/testing";
import makeLogStatus from "../../../../../src/cli/command-handlers/helpers/make-log-status.js";

describe("makeLogStatus", () => {
  it.effect(
    "should write the status message to standard error and not to standard out",
    () =>
      Effect.gen(function* () {
        yield* makeLogStatus(false)("Searching.");

        assert.deepStrictEqual(yield* TestConsole.errorLines, ["Searching."]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect("should write nothing when quiet", () =>
    Effect.gen(function* () {
      yield* makeLogStatus(true)("Searching.");

      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
      assert.deepStrictEqual(yield* TestConsole.logLines, []);
    }),
  );
});
