import PreferencesViolation from "./preferences-violation.js";

/**
 * Formats the path of a field in a Preferences file as it is printed
 *
 * @param path - The keys and indexes leading from the root of the file to the field
 * @returns The keys and indexes joined with `/`, or `(root)` for the root of
 * the file
 */
const formatViolationPath = (path: PreferencesViolation["path"]) =>
  path.length === 0 ? "(root)" : path.map(String).join("/");

/**
 * Formats a Preferences violation as the single line printed for it
 *
 * @param violation - The violation to format
 * @returns The violation's formatted field path, a space, and its message
 */
const formatPreferencesViolation = (violation: PreferencesViolation) =>
  `${formatViolationPath(violation.path)} ${violation.message}`;

export { formatViolationPath };
export default formatPreferencesViolation;
