import { Flag } from "effect/cli";

/**
 * Builds a Helper's `--quiet` flag, which defaults to false
 *
 * @param suppressed - What the flag suppresses, as the description words
 * after "Suppress " (e.g. `the banner and status messages`)
 * @returns The `--quiet` flag
 */
const quietFlag = (suppressed: string): Flag.Flag<boolean> =>
  Flag.Boolean("quiet").pipe(
    Flag.withAlias("q"),
    Flag.withDefault(false),
    Flag.withDescription(`Suppress ${suppressed} (default: false)`),
  );

export default quietFlag;
