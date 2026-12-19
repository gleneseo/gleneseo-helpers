import { Option } from "effect";
import isIgnoredTitle from "./is-ignored-title.js";
import isInStateTooFar from "./is-in-state-too-far.js";
import isLowSalary from "./is-low-salary.js";
import isOutOfState from "./is-out-of-state.js";
import type ParsedPosting from "./parsed-posting.js";
import type ParsingRules from "./parsing-rules.js";
import workplaceFlag from "./workplace-flag.js";

/** The `location` of a posting whose location the email doesn't give */
const UNSPECIFIED_LOCATION = "Unspecified";

/**
 * What every Parsed posting of one Job posting email shares: the email's
 * subject and received time, and the rules that set the flags
 */
interface PostingContext {
  /** The subject of the Job posting email */
  readonly subject: string;
  /** When the Job posting email was received */
  readonly receivedAt: string;
  /** The parts of the Preferences file that set the flags */
  readonly rules: ParsingRules;
  /** Whether a company is Blacklisted */
  readonly isBlacklisted: (company: string) => boolean;
}

/** What a sender's parser reads from one job card */
interface PostingCard {
  /** The posting's title */
  readonly title: string;
  /** The posting's URL */
  readonly url: string;
  /** The name of the company posting the job */
  readonly company: string;
  /** The posting's location, if the card gives one */
  readonly location: Option.Option<string>;
  /** The posting's workplace label (e.g. `Remote`), if the card gives one */
  readonly workplace: Option.Option<string>;
  /** The posting's salary, if the card gives one */
  readonly salary: Option.Option<string>;
}

/**
 * Builds the Parsed posting of a job card, setting every flag the same way
 * for every sender
 *
 * @param context - What the email's Parsed postings share
 * @param card - What the sender's parser read from the job card
 * @returns The Parsed posting, with its keys in the printed order
 */
const buildParsedPosting = (
  { subject, receivedAt, rules, isBlacklisted }: PostingContext,
  { title, url, company, location, workplace, salary }: PostingCard,
): ParsedPosting => {
  const flag = workplaceFlag(workplace, location);
  const isFlag = (name: string) =>
    Option.exists(flag, (value) => value === name);

  return {
    title,
    url,
    company,
    subject,
    receivedAt,
    lowSalary: isLowSalary(salary, rules.minimumSalary),
    hybrid: isFlag("hybrid"),
    remote: isFlag("remote"),
    inOffice: isFlag("inOffice"),
    outOfState: isOutOfState(location),
    inStateTooFar: isInStateTooFar(location, rules.inStateTooFar),
    ignoredTitle: isIgnoredTitle(title, rules.ignoredTitles),
    ...Option.match(salary, {
      onNone: () => ({}),
      onSome: (value) => ({ salary: value }),
    }),
    location: Option.getOrElse(location, () => UNSPECIFIED_LOCATION),
    blacklisted: isBlacklisted(company),
  };
};

export type { PostingCard, PostingContext };
export default buildParsedPosting;
