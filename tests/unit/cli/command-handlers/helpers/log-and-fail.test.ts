import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { TestConsole } from "effect/testing";
import logAndFail from "../../../../../src/cli/command-handlers/helpers/log-and-fail.js";

class StandInError extends Schema.TaggedError<StandInError>()("StandInError", {
  detail: Schema.String,
}) {}

describe("logAndFail", () => {
  it.effect(
    "should log the message to standard error and fail with the same error",
    () =>
      Effect.gen(function* () {
        const error = new StandInError({ detail: "boom" });

        const failure = yield* logAndFail<StandInError>(
          (e) => `❌ ${e.detail}`,
        )(error).pipe(Effect.flip);

        assert.strictEqual(failure, error);
        assert.deepStrictEqual(yield* TestConsole.errorLines, ["❌ boom"]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect(
    "should log the message followed by the extra values to standard error and fail with the same error",
    () =>
      Effect.gen(function* () {
        const error = new StandInError({ detail: "boom" });
        const extra = [{ id: "1" }, { id: "2" }];

        const failure = yield* logAndFail<StandInError>((e) => [
          `❌ ${e.detail}`,
          extra,
        ])(error).pipe(Effect.flip);

        assert.strictEqual(failure, error);
        assert.deepStrictEqual(yield* TestConsole.errorLines, [
          "❌ boom",
          extra,
        ]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );
});
