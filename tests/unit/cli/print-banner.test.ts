import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { TestConsole } from "effect/testing";
import banner from "../../../src/cli/banner.js";
import printBanner from "../../../src/cli/print-banner.js";

const withTTY = <A, E, R>(isTTY: boolean, effect: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = process.stderr.isTTY;
      process.stderr.isTTY = isTTY;
      return original;
    }),
    () => effect,
    (original) =>
      Effect.sync(() => {
        process.stderr.isTTY = original;
      }),
  );

describe("printBanner", () => {
  it.effect(
    "should print the banner when standard error is a terminal and not quiet",
    () =>
      Effect.gen(function* () {
        yield* withTTY(true, printBanner(false));
        assert.deepStrictEqual(yield* TestConsole.errorLines, [banner]);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect(
    "should not print the banner when quiet, even if standard error is a terminal",
    () =>
      Effect.gen(function* () {
        yield* withTTY(true, printBanner(true));
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect(
    "should not print the banner when standard error is not a terminal, even if not quiet",
    () =>
      Effect.gen(function* () {
        yield* withTTY(false, printBanner(false));
        assert.deepStrictEqual(yield* TestConsole.errorLines, []);
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );
});
