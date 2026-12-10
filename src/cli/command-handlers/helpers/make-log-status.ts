import { Console, Effect } from "effect";

/**
 * Builds the function a handler writes its status messages with, which writes
 * each message to standard error, or does nothing when `quiet` is true
 *
 * @param quiet - When true, the returned function writes nothing
 * @returns The function, to be given each status message
 */
const makeLogStatus =
  (quiet: boolean) =>
  (message: string): Effect.Effect<void> =>
    quiet ? Effect.void : Console.error(message);

export default makeLogStatus;
