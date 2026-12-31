import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber, Random } from "effect";
import { TestClock, TestConsole } from "effect/testing";
import banner from "../../../src/cli/banner.js";
import printAnimatedBanner from "../../../src/cli/print-animated-banner.js";
import { withTerm, withTTY } from "../../support/terminal.js";

const hideCursor = "\u001B[?25l";
const showCursor = "\u001B[?25h";
const bannerRows = banner.split("\n").length;
const moveUp = `\u001B[${String(bannerRows)}A`;

/**
 * Plays the animation on a terminal with the given seed, letting the test clock
 * run past its end, and returns what was written to standard error
 */
const play = (seed: string) =>
  Effect.gen(function* () {
    const before = (yield* TestConsole.errorLines).length;
    const fiber = yield* withTerm(
      "xterm-256color",
      withTTY(true, printAnimatedBanner),
    ).pipe(Random.withSeed(seed), Effect.forkChild);
    yield* TestClock.adjust(2000);
    yield* Fiber.join(fiber);
    return (yield* TestConsole.errorLines).slice(before).map(String);
  });

describe("printAnimatedBanner", () => {
  it.effect(
    "should end with exactly the static banner and print nothing to standard out",
    () =>
      Effect.gen(function* () {
        const lines = yield* play("seed");
        const lastFrame = lines[lines.length - 2];
        assert.isTrue(lastFrame?.endsWith(banner));
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );

  it.effect("should redraw every frame after the first in place", () =>
    Effect.gen(function* () {
      const lines = yield* play("seed");
      const frames = lines.slice(0, -1);
      assert.isAbove(frames.length, 2);
      assert.isFalse(frames[0]?.includes(moveUp));
      for (const frame of frames.slice(1)) {
        assert.isTrue(frame.startsWith(moveUp));
      }
    }),
  );

  it.effect(
    "should hide the cursor before the first frame and show it after the last",
    () =>
      Effect.gen(function* () {
        const lines = yield* play("seed");
        assert.isTrue(lines[0]?.startsWith(hideCursor));
        assert.strictEqual(lines[lines.length - 1]?.includes(showCursor), true);
        assert.isFalse(lines.slice(0, -1).some((l) => l.includes(showCursor)));
      }),
  );

  it.effect(
    "should show the cursor again without the final frame when interrupted",
    () =>
      Effect.gen(function* () {
        const fiber = yield* withTerm(
          "xterm-256color",
          withTTY(true, printAnimatedBanner),
        ).pipe(Random.withSeed("seed"), Effect.forkChild);
        yield* TestClock.adjust(300);
        yield* Fiber.interrupt(fiber);
        const lines = (yield* TestConsole.errorLines).map(String);
        assert.isTrue(lines[lines.length - 1]?.includes(showCursor));
        assert.isFalse(lines.some((l) => l.endsWith(banner)));
      }),
  );

  it.effect("should print exactly the static banner when TERM is dumb", () =>
    Effect.gen(function* () {
      yield* withTerm("dumb", withTTY(true, printAnimatedBanner));
      assert.deepStrictEqual(yield* TestConsole.errorLines, [banner]);
    }),
  );

  it.effect("should print nothing when standard error is not a terminal", () =>
    Effect.gen(function* () {
      yield* withTerm("xterm-256color", withTTY(false, printAnimatedBanner));
      assert.deepStrictEqual(yield* TestConsole.errorLines, []);
      assert.deepStrictEqual(yield* TestConsole.logLines, []);
    }),
  );

  it.effect("should produce the same frames for the same seed", () =>
    Effect.gen(function* () {
      const first = yield* play("seed");
      const second = yield* play("seed");
      assert.deepStrictEqual(second, first);
      const other = yield* play("another seed");
      assert.notDeepEqual(other, first);
    }),
  );
});
