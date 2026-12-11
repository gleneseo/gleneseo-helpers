import { Console, Effect } from "effect";

/**
 * Builds a `catchTags` case that logs a human-readable message for a domain
 * error to standard error, then fails with that same error
 *
 * @param message - Builds the message from the error
 * @returns The case, to be given the caught error
 */
const logAndFail =
  <E>(message: (error: E) => string) =>
  (error: E): Effect.Effect<never, E> =>
    Console.error(message(error)).pipe(
      Effect.andThen(() => Effect.fail(error)),
    );

export default logAndFail;
