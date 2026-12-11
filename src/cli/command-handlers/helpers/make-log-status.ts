import { Console, Effect } from "effect";

/**
 * Writes one status message, or does nothing when the Helper is quiet
 */
type LogStatus = (message: string) => Effect.Effect<void>;

/**
 * Builds the function a handler writes its status messages with, which writes
 * each message to standard error, or does nothing when `quiet` is true
 *
 * @param quiet - When true, the returned function writes nothing
 * @returns The function, to be given each status message
 */
const makeLogStatus =
  (quiet: boolean): LogStatus =>
  (message) =>
    quiet ? Effect.void : Console.error(message);

export type { LogStatus };
export default makeLogStatus;
