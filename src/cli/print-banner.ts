import { Console, Effect } from "effect";
import banner from "./banner.js";

/**
 * Prints the banner to standard error, but only when standard error is a
 * terminal and the Helper is not quiet, so it stays out of the data on standard
 * out and out of redirected or scripted error output
 *
 * @param quiet - When true, the banner is suppressed
 * @returns An effect that resolves once the banner has been printed, or
 * immediately when it is suppressed
 */
const printBanner: (quiet: boolean) => Effect.Effect<void> = (quiet) =>
  Effect.suspend(() =>
    !quiet && process.stderr.isTTY ? Console.error(banner) : Effect.void,
  );

export default printBanner;
