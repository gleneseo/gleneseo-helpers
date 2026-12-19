import type { PostingContext } from "./build-parsed-posting.js";
import type ParsedPosting from "./parsed-posting.js";
import parseBuiltInEmail from "./parsers/parse-built-in-email.js";
import parseDiceEmail from "./parsers/parse-dice-email.js";
import parseLinkedInEmail from "./parsers/parse-linkedin-email.js";
import parseWellfoundEmail from "./parsers/parse-wellfound-email.js";
import parseWorkAtAStartupEmail from "./parsers/parse-work-at-a-startup-email.js";
import parseZipRecruiterEmail from "./parsers/parse-ziprecruiter-email.js";

/**
 * Reads the Parsed postings of one sender's Job posting email
 */
type SenderParser = (
  body: string,
  context: PostingContext,
) => readonly ParsedPosting[];

/**
 * Each sender's parser, keyed by the domain the email's sender contains when
 * the parser handles it. The first match wins.
 */
const senderParsers: Readonly<Record<string, SenderParser>> = {
  "ziprecruiter.com": parseZipRecruiterEmail,
  "linkedin.com": parseLinkedInEmail,
  "dice.com": parseDiceEmail,
  "wellfound.com": parseWellfoundEmail,
  "ycombinator.com": parseWorkAtAStartupEmail,
  "builtin.com": parseBuiltInEmail,
};

export type { SenderParser };
export default senderParsers;
