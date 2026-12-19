import { Array, Option } from "effect";
import { HOME_STATE } from "./is-out-of-state.js";
import lowercased from "./lowercased.js";
import type ParsingRules from "./parsing-rules.js";
import { strip } from "./python-strings.js";
import usState from "./us-state.js";

/** Everything from a location's first comma on, leaving its city */
const afterCity = /,[^]*/u;

/**
 * Whether a California (or state-less) posting is in a city that is too far:
 * the text before the location's first comma, lowercased, is one of the
 * cities, which are compared lowercased with blank ones ignored
 *
 * @param location - The posting's location, if any
 * @param inStateTooFar - The cities that are too far
 * @returns Whether the posting is too far
 */
const isInStateTooFar = (
  location: Option.Option<string>,
  inStateTooFar: ParsingRules["inStateTooFar"],
): boolean =>
  Option.getOrElse(usState(location), () => HOME_STATE) === HOME_STATE &&
  Option.exists(location, (text) =>
    Array.contains(
      lowercased(inStateTooFar),
      strip(text.replace(afterCity, "")).toLowerCase(),
    ),
  );

export default isInStateTooFar;
