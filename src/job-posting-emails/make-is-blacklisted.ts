import { Array } from "effect";
import type ParsingRules from "./parsing-rules.js";
import { collapseWhitespace } from "./python-strings.js";

/**
 * A company name as names are compared: lowercased, with each run of
 * whitespace collapsed to one space and none around it
 *
 * @param name - The company name
 * @returns The name to compare
 */
const normalizeCompany = (name: string) =>
  collapseWhitespace(name.toLowerCase());

/**
 * Adds every name of each alias group that shares a name with the set, until
 * no group adds a new name, so overlapping groups chain together
 *
 * @param names - The normalized names
 * @param groups - The normalized names of each alias group
 * @returns The names with every joining group's names
 */
const expandNames = (
  names: ReadonlySet<string>,
  groups: readonly (readonly string[])[],
): ReadonlySet<string> => {
  const expanded = new Set([
    ...names,
    ...Array.flatten(
      Array.filter(groups, (group) =>
        Array.some(group, (name) => names.has(name)),
      ),
    ),
  ]);
  return expanded.size === names.size ? names : expandNames(expanded, groups);
};

/**
 * Builds the check for whether a company is Blacklisted: named in the Company
 * names file or the Preferences file's blacklist, directly or through an
 * alias group. Names match whole, ignoring case and spacing.
 *
 * @param rules - The blacklist and its alias groups
 * @param companyNames - The names in the `Company` column of the Job postings CSV
 * @returns The check, to be given a posting's company
 */
const makeIsBlacklisted: (
  rules: Pick<ParsingRules, "blacklist" | "aliases">,
  companyNames: readonly string[],
) => (company: string) => boolean = ({ blacklist, aliases }, companyNames) => {
  const names = expandNames(
    new Set(Array.map([...blacklist, ...companyNames], normalizeCompany)),
    Array.map(aliases, (group) =>
      Array.map([group.name, ...group.aliases], normalizeCompany),
    ),
  );
  return (company) => names.has(normalizeCompany(company));
};

export default makeIsBlacklisted;
