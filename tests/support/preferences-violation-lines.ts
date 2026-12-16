import { formatViolationPath } from "../../src/preferences/format-preferences-violation.js";
import type PreferencesViolation from "../../src/preferences/preferences-violation.js";

/**
 * Formats Preferences violations as `<location> <message>` lines, so a test
 * can compare them as plain strings
 *
 * @param violations - The violations to format
 * @returns One line per violation, in the same order
 */
const violationLines = (violations: readonly PreferencesViolation[]) =>
  violations.map(
    ({ path, message }) => `${formatViolationPath(path)} ${message}`,
  );

export { violationLines };
