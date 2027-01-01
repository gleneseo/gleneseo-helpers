import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber, Random } from "effect";
import { TestClock, TestConsole } from "effect/testing";
import banner from "../../../../src/cli/banner.js";
import handleGleneseoHelpersCommand from "../../../../src/cli/command-handlers/handle-gleneseo-helpers-command.js";
import { withTerm, withTTY } from "../../../support/terminal.js";

describe("handleGleneseoHelpersCommand", () => {
  it.effect(
    "should play the animated banner and then show help when standard error is a terminal",
    () =>
      Effect.gen(function* () {
        const fiber = yield* withTerm(
          "xterm-256color",
          withTTY(true, handleGleneseoHelpersCommand().pipe(Effect.flip)),
        ).pipe(Random.withSeed("seed"), Effect.forkChild);
        yield* TestClock.adjust(2000);
        const error = yield* Fiber.join(fiber);

        assert.strictEqual(error._tag, "ShowHelp");
        const lines = (yield* TestConsole.errorLines).map(String);
        assert.isTrue(lines[lines.length - 2]?.endsWith(banner));
        assert.deepStrictEqual(yield* TestConsole.logLines, []);
      }),
  );
});
