import FilePath from "../helpers/file-path.js";
import PreferencesViolation from "./preferences-violation.js";

/**
 * Formats the location of a value in a Preferences file as it is printed
 *
 * @param path - The keys and indexes leading from the top level of the file
 * to the value
 * @returns The keys and indexes joined with `/`, or `(root)` for the top
 * level of the file
 */
const formatViolationPath = (path: PreferencesViolation["path"]) =>
  path.length === 0 ? "(root)" : path.map(String).join("/");

/**
 * Formats a Preferences violation as the line printed for it
 *
 * @param file - The path of the Preferences file, as the user gave it
 * @returns A function that formats a violation as
 * `<file>: <location> <message>`
 */
const formatPreferencesViolation =
  (file: typeof FilePath.Type) => (violation: PreferencesViolation) =>
    `${file}: ${formatViolationPath(violation.path)} ${violation.message}`;

export { formatViolationPath };
export default formatPreferencesViolation;
