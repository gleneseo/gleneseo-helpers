import type ParsingRules from "./parsing-rules.js";

/**
 * Builds the check for whether a company is Blacklisted: named in the Company
 * names file or the Preferences file's blacklist, directly or through an
 * alias group. Not checked yet: no company is Blacklisted.
 *
 * @param rules - The blacklist and its alias groups
 * @param companyNames - The names in the Company names file
 * @returns The check, to be given a posting's company
 */
const makeIsBlacklisted: (
  rules: Pick<ParsingRules, "blacklist" | "aliases">,
  companyNames: readonly string[],
) => (company: string) => boolean = () => () => false;

export default makeIsBlacklisted;
