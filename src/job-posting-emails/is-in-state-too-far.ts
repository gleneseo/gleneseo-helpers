import type { Option } from "effect";
import type ParsingRules from "./parsing-rules.js";

/**
 * Whether a California (or state-less) posting is in a city that is too far.
 * Not checked yet: always false.
 *
 * @param location - The posting's location, if any
 * @param inStateTooFar - The cities that are too far
 * @returns Whether the posting is too far
 */
const isInStateTooFar: (
  location: Option.Option<string>,
  inStateTooFar: ParsingRules["inStateTooFar"],
) => boolean = () => false;

export default isInStateTooFar;
