import logAndFail from "./log-and-fail.js";
import formatPreferencesViolation from "../../../preferences/format-preferences-violation.js";
import type PreferencesFileParseError from "../../../preferences/preferences-file-parse-error.js";
import type PreferencesFileReadError from "../../../preferences/preferences-file-read-error.js";
import type PreferencesViolationsError from "../../../preferences/preferences-violations-error.js";

/**
 * The `catchTags` cases for the errors from loading the Preferences file,
 * shared by the Helpers that read it so their messages can't drift apart
 */
const preferencesErrorReports = {
  PreferencesFileReadError: logAndFail<PreferencesFileReadError>(
    (e) =>
      `❌ Could not read Preferences file [${e.path}]. Make sure the file exists and is readable.`,
  ),
  PreferencesFileParseError: logAndFail<PreferencesFileParseError>(
    (e) =>
      `❌ Preferences file [${e.path}] is not valid JSON. Fix the JSON and try again.`,
  ),
  PreferencesViolationsError: logAndFail<PreferencesViolationsError>((e) =>
    [
      `❌ Preferences file [${e.path}] breaks the Preferences rules. Fix each value listed below and try again.`,
      ...e.violations.map(formatPreferencesViolation(e.path)),
    ].join("\n"),
  ),
};

export default preferencesErrorReports;
