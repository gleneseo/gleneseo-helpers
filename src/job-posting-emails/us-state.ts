import { Array, Option, Record } from "effect";
import { PYTHON_SPACE, strip } from "./python-strings.js";

/** The state the User lives in */
const HOME_STATE = "CA";

/** The name of each US state, keyed by its two-letter code */
const usStates: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
};

/** The two-letter code of each US state, keyed by its name lowercased */
const stateCodes: Record<string, string> = Record.fromEntries(
  Record.toEntries(usStates).map(([code, name]) => [name.toLowerCase(), code]),
);

/**
 * A parenthetical such as ` (Remote)`, with the whitespace before it. `.` in
 * Python stops only at `\n`, so the body is spelled out.
 */
const parenthetical = new RegExp(`${PYTHON_SPACE}*\\([^\\n]*?\\)`, "gu");

/**
 * The state one comma-separated part of a location names, if any
 *
 * @param part - The part, such as ` CA (Remote)` or ` California`
 * @returns The state's two-letter code, or none
 */
const partState = (part: string): Option.Option<string> => {
  const token = strip(part.replace(parenthetical, ""));
  const code = token.toUpperCase();
  return token.length === 2 && Record.has(usStates, code)
    ? Option.some(code)
    : Record.get(stateCodes, token.toLowerCase());
};

/**
 * The US state of a location: the last comma-separated part that is a
 * two-letter state code or a full state name, ignoring parentheticals, as in
 * `Los Angeles, CA (Remote)` or `Burbank, California, USA`
 *
 * @param location - The posting's location, if any
 * @returns The state's two-letter code, or none
 */
const usState = (location: Option.Option<string>): Option.Option<string> =>
  Option.flatMap(location, (text) =>
    Array.findFirst(Array.reverse(text.split(",")), partState),
  );

export { HOME_STATE };
export default usState;
