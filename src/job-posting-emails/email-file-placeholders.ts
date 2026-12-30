import { Option } from "effect";

/**
 * Shows an email file's extension as job-tracking does, with `(none)` for a
 * file without one
 *
 * @param extension - The extension with its dot, or empty
 * @returns The extension, or `(none)`
 */
const extensionOrNone = (extension: string) => extension || "(none)";

/**
 * Shows an email's raw `From` value as job-tracking does, with `(missing)`
 * for an email without one
 *
 * @param sender - The raw `From` value, if the email has one
 * @returns The sender, or `(missing)`
 */
const senderOrMissing = (sender: Option.Option<string>) =>
  Option.getOrElse(sender, () => "(missing)");

export { extensionOrNone, senderOrMissing };
