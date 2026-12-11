import { Duration, Effect, Fiber, Function } from "effect";
import { TestClock } from "effect/testing";
import type { Common } from "googleapis";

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
 * Runs the effect in the background, moves the test clock forward by the
 * given duration and returns the error the effect failed with
 *
 * @param effect - The effect expected to fail once the clock has moved
 * @param duration - How far to move the test clock
 * @returns An Effect that resolves to the effect's failure
 */
const failureAfter = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  duration: Duration.Input,
) =>
  Effect.gen(function* () {
    const fiber = yield* effect.pipe(Effect.flip, Effect.forkChild);
    yield* TestClock.adjust(duration);
    return yield* Fiber.join(fiber);
  });

export { failureAfter, pending, response, unexpected };
