import PreferencesViolation from "./preferences-violation.js";

/**
 * Formats a Preferences violation as the single line printed for it
 *
 * @param violation - The violation to format
 * @returns The field path joined with `/` (or `(root)` for the root of the
 * file), a space, and the violation's message
 */
const formatPreferencesViolation = (violation: PreferencesViolation) =>
  `${violation.path.length === 0 ? "(root)" : violation.path.map(String).join("/")} ${violation.message}`;

export default formatPreferencesViolation;
