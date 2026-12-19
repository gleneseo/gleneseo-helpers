import { Array, Option, Record } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import chooseOption from "../choose-option.js";
import type ParsedPosting from "../parsed-posting.js";
import { collapseWhitespace } from "../python-strings.js";
import splitAlternatives from "../split-alternatives.js";
import streamHtml from "../stream-html.js";

/** The domain of Built In, in its senders and its links */
const BUILT_IN_DOMAIN = "builtin.com";

/** A posting link of a Built In email: its URL and the text pieces inside it */
interface BuiltInPostingLink {
  /** The link's `href` */
  readonly url: string;
  /** The link's text pieces, in order, with their whitespace collapsed */
  readonly texts: string[];
}

/**
 * Whether a link goes to a Built In posting, directly or URL-encoded inside a
 * click tracker
 *
 * @param href - The link's `href`
 * @returns `true` when it does
 */
const isPostingLink = (href: string) =>
  href.includes(`${BUILT_IN_DOMAIN}%2Fjob%2F`) ||
  href.includes(`${BUILT_IN_DOMAIN}/job/`);

/**
 * Collects the posting links of a Built In email. A posting link starting inside
 * another one replaces it, and any `</a>` ends the current one.
 *
 * @param body - The email's HTML
 * @returns The posting links, in the order they occur in the email
 */
const collectPostingLinks = (body: string): readonly BuiltInPostingLink[] => {
  const links: BuiltInPostingLink[] = [];
  let current: Option.Option<BuiltInPostingLink> = Option.none();

  streamHtml(body, {
    onStartTag: (name, attributes) => {
      const href = Option.getOrElse(Record.get(attributes, "href"), () => "");
      if (name === "a" && isPostingLink(href)) {
        current = Option.some({ url: href, texts: [] });
      }
    },
    onText: (text) => {
      const collapsed = collapseWhitespace(text);
      if (Option.isSome(current) && collapsed !== "") {
        current.value.texts.push(collapsed);
      }
    },
    onEndTag: (name) => {
      if (name === "a" && Option.isSome(current)) {
        links.push(current.value);
        current = Option.none();
      }
    },
  });

  return links;
};

/**
 * Whether a link is a Job link. It is looser than {@link isPostingLink} and
 * matches every link that does, so that a link the parser misses is still
 * counted: it ignores case and reads `/` written as `%2F`, however many times
 * its `%` is itself encoded (e.g. `%252F`).
 *
 * @param href - The link's `href`
 * @returns `true` when it is a Job link
 */
const isJobLink = (href: string) =>
  href
    .toLowerCase()
    .replace(/%(?:25)+/gu, "%")
    .replaceAll("%2f", "/")
    .includes(`${BUILT_IN_DOMAIN}/job/`);

/**
 * Counts the Job links of a Built In email: every `<a>` start tag whose
 * `href` is a Job link, however the markup around it is nested. It reads the
 * email apart from {@link collectPostingLinks}, and with its own match, so a
 * Job link that the parsing drops or misses is still counted.
 *
 * @param body - The email's HTML
 * @returns The number of Job links
 */
const countJobLinks = (body: string): number => {
  let count = 0;

  streamHtml(body, {
    onStartTag: (name, attributes) => {
      if (
        name === "a" &&
        Option.exists(Record.get(attributes, "href"), isJobLink)
      ) {
        count += 1;
      }
    },
    onText: () => undefined,
    onEndTag: () => undefined,
  });

  return count;
};

/**
 * Reads the Parsed postings of a Built In Job posting email: each posting link
 * with at least two text pieces gives one. Its pieces are the company, the
 * title, then the workplace and the location, with the first piece starting
 * with `$` taken out as the salary. A workplace listing alternatives (e.g.
 * `Hybrid and Remote`) goes through the choice among several options.
 *
 * @param body - The email's HTML
 * @param context - What the email's Parsed postings share
 * @returns The Parsed postings, in the order they occur in the email
 */
const parseBuiltInEmail = (
  body: string,
  context: PostingContext,
): readonly ParsedPosting[] =>
  Array.getSomes(
    Array.map(collectPostingLinks(body), ({ url, texts }) =>
      Option.map(
        Option.all({
          company: Array.get(texts, 0),
          title: Array.get(texts, 1),
        }),
        ({ company, title }) => {
          const pieces = Array.drop(texts, 2);
          const salary = Array.findFirst(pieces, (piece) =>
            piece.startsWith("$"),
          );
          const rest = Array.filter(
            pieces,
            (piece) => !Option.contains(salary, piece),
          );
          const location = Array.get(rest, 1);
          const chosen = chooseOption(
            Option.match(Array.head(rest), {
              onNone: () => [{ location, workplace: Option.none<string>() }],
              onSome: (workplace) =>
                Array.map(splitAlternatives(workplace), (option) => ({
                  location,
                  workplace: Option.some(option),
                })),
            }),
          );

          return buildParsedPosting(context, {
            title,
            url,
            company,
            ...chosen,
            salary,
          });
        },
      ),
    ),
  );

export { BUILT_IN_DOMAIN, countJobLinks };
export default parseBuiltInEmail;
