import { Console, Effect, Predicate } from "effect";

/**
 * What to log for an error: either the message alone, or the message followed
 * by extra values that `Console.error` writes after it
 */
type ErrorMessage = string | readonly [string, ...unknown[]];

/**
 * Builds a `catchTags` case that logs a human-readable message for a domain
 * error to standard error, then fails with that same error
 *
 * @param message - Builds the message from the error, optionally followed by
 * extra values to log after it
 * @returns The case, to be given the caught error
 */
const logAndFail =
  <E>(message: (error: E) => ErrorMessage) =>
  (error: E): Effect.Effect<never, E> => {
    const line = message(error);
    return (
      Predicate.isString(line) ? Console.error(line) : Console.error(...line)
    ).pipe(Effect.andThen(() => Effect.fail(error)));
  };

export default logAndFail;
