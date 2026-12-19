import type Preferences from "../preferences/preferences.js";

/**
 * The parts of the Preferences file that parsing a Job posting email reads:
 * the salary minimums, the cities that are too far, the ignored titles, and
 * the blacklist with its alias groups
 */
type ParsingRules = Pick<
  Preferences,
  "minimumSalary" | "inStateTooFar" | "ignoredTitles" | "blacklist" | "aliases"
>;

export type { ParsingRules as default };
