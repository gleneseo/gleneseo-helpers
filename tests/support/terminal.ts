import { Effect } from "effect";

/**
 * Runs the effect with `process.stderr.isTTY` set to the given value, and
 * restores the original value afterwards
 */
export const withTTY = <A, E, R>(
  isTTY: boolean,
  effect: Effect.Effect<A, E, R>,
) =>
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

/**
 * Runs the effect with the `TERM` environment variable set to the given value,
 * and restores the original value (or unsets it) afterwards
 */
export const withTerm = <A, E, R>(
  term: string,
  effect: Effect.Effect<A, E, R>,
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const original = process.env["TERM"];
      process.env["TERM"] = term;
      return original;
    }),
    () => effect,
    (original) =>
      Effect.sync(() => {
        if (original === undefined) {
          delete process.env["TERM"];
        } else {
          process.env["TERM"] = original;
        }
      }),
  );
