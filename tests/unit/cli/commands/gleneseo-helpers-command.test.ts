import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber, Random } from "effect";
import { Command } from "effect/cli";
import { TestClock, TestConsole } from "effect/testing";
import banner from "../../../../src/cli/banner.js";
import gleneseoHelpersCommand from "../../../../src/cli/commands/gleneseo-helpers-command.js";
import { withTerm, withTTY } from "../../../support/terminal.js";

describe("help subcommand", () => {
  it.effect(
    "should play the animated banner before the help text when standard error is a terminal",
    () =>
      Effect.gen(function* () {
        // Showing help runs no Helper, so none of the Helpers' services are
        // used, though the command's type still declares them
        const showHelp = Command.runWith(gleneseoHelpersCommand, {
          version: "0.0.0",
        })(["help"]) as Effect.Effect<void, unknown, Command.Environment>;
        const fiber = yield* withTerm(
          "xterm-256color",
          withTTY(true, showHelp),
        ).pipe(
          Effect.provide(NodeServices.layer),
          Random.withSeed("seed"),
          Effect.forkChild,
        );
        yield* TestClock.adjust(2000);
        yield* Fiber.join(fiber);

        const errorLines = (yield* TestConsole.errorLines).map(String);
        assert.isTrue(errorLines.some((line) => line.endsWith(banner)));
        assert.isTrue(errorLines.some((line) => line.includes("\u001B[?25l")));
        const output = (yield* TestConsole.logLines).map(String).join("\n");
        assert.include(output, "gmail");
      }),
  );
});
