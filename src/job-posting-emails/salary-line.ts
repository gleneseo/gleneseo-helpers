import matchGroup from "./match-group.js";

/**
 * Takes the salary of a line that holds only a salary, such as
 * `$150K - $200K/yr` or `$85/hr`. `\p{Nd}` matches Unicode digits as Python's
 * `\d` does.
 */
const salaryLine = matchGroup(
  /^\s*(?<salary>\$[\p{Nd},.]+[KkMm]?(?:\s*-\s*\$?[\p{Nd},.]+[KkMm]?)?(?:\/(?:yr|hr))?)\s*$/u,
  "salary",
);

export default salaryLine;
