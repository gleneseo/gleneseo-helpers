import { Option } from "effect";
import type FilePath from "../../../helpers/file-path.js";
import type { ParsedEmail } from "../../../job-posting-emails/parse-job-posting-email.js";

/**
 * Gives a noun in the singular or plural form a count calls for
 *
 * @param count - How many there are
 * @param noun - The noun in the singular
 * @returns The noun, with an `s` unless the count is 1
 */
const plural = (count: number, noun: string) =>
  count === 1 ? noun : `${noun}s`;

/**
 * Builds the Status message for one parsed Job posting email: its count of
 * Parsed postings, a warning when it has none, or a warning with both counts
 * when a Built In email has more Job links than Parsed postings
 *
 * @param path - The path of the email file
 * @param parsedEmail - What was parsed from it
 * @returns The Status message
 */
const describeParsedEmail = (
  path: typeof FilePath.Type,
  { postings: { length }, jobLinks }: ParsedEmail,
) =>
  Option.match(
    Option.filter(jobLinks, (links) => links > length),
    {
      onSome: (links) =>
        `⚠️ Found ${String(length)} Parsed ${plural(length, "posting")} in email file [${path}], but it has ${String(links)} Job ${plural(links, "link")}. Some postings may have been dropped; report it as a bug.`,
      onNone: () =>
        length === 0
          ? `⚠️ Found no Parsed postings in email file [${path}].`
          : `✅ Found ${String(length)} Parsed ${plural(length, "posting")} in email file [${path}].`,
    },
  );

export { plural };
export default describeParsedEmail;
