import example from "../../preferences.example.json" with { type: "json" };
import type FilePath from "../../src/helpers/file-path.js";

/** A Preferences file that follows every rule */
const validPreferencesContents = JSON.stringify(example);

/**
 * Valid JSON that breaks three rules: a missing key, an out-of-range value
 * and a repeat
 */
const invalidPreferencesContents = JSON.stringify({
  ...example,
  resume: undefined,
  matchPercentages: { medium: 0, high: 80 },
  blacklist: ["Acme", "ACME"],
});

/**
 * The error message for {@link invalidPreferencesContents}, then one line per
 * violation, as a handler writes them to standard error at once
 *
 * @param path - The path of the Preferences file the message names
 * @returns The error message and the violation lines, in order
 */
const invalidPreferencesErrorLines = (path: typeof FilePath.Type) => [
  `❌ Preferences file [${path}] breaks the Preferences rules. Fix each value listed below and try again.`,
  `${path}: blacklist/1 Repeats blacklist/0 ("Acme"), ignoring case`,
  `${path}: matchPercentages/medium Expected a value between 1 and 100`,
  `${path}: resume Missing key`,
];

export {
  invalidPreferencesContents,
  invalidPreferencesErrorLines,
  validPreferencesContents,
};
