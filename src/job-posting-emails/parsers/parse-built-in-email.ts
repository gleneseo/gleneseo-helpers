import { Array, Option, Record } from "effect";
import buildParsedPosting, {
  type PostingContext,
} from "../build-parsed-posting.js";
import chooseOption from "../choose-option.js";
import type ParsedPosting from "../parsed-posting.js";
import { collapseWhitespace } from "../python-strings.js";
import splitAlternatives from "../split-alternatives.js";
import streamHtml from "../stream-html.js";

/** A job link of a Built In email: its URL and the text pieces inside it */
interface JobLink {
  /** The link's `href` */
  readonly url: string;
  /** The link's text pieces, in order, with their whitespace collapsed */
  readonly texts: string[];
}

/**
 * Whether a link goes to a Built In job, directly or URL-encoded inside a
 * click tracker
 *
 * @param href - The link's `href`
 * @returns `true` when it does
 */
const isJobLink = (href: string) =>
  href.includes("builtin.com%2Fjob%2F") || href.includes("builtin.com/job/");

/**
 * Collects the job links of a Built In email. A job link starting inside
 * another one replaces it, and any `</a>` ends the current one.
 *
 * @param body - The email's HTML
 * @returns The job links, in the order they occur in the email
 */
const collectJobLinks = (body: string): readonly JobLink[] => {
  const links: JobLink[] = [];
  let current: Option.Option<JobLink> = Option.none();

  streamHtml(body, {
    onStartTag: (name, attributes) => {
      const href = Option.getOrElse(Record.get(attributes, "href"), () => "");
      if (name === "a" && isJobLink(href)) {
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
 * Reads the Parsed postings of a Built In Job posting email: each job link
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
    Array.map(collectJobLinks(body), ({ url, texts }) =>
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

export default parseBuiltInEmail;
