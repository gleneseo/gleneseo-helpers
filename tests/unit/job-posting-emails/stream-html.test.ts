import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import streamHtml from "../../../src/job-posting-emails/stream-html.js";

/** A start tag, a run of text or an end tag, shaped like the Python events */
type HtmlEvent =
  | readonly ["start", string, Readonly<Record<string, string>>]
  | readonly ["text", string]
  | readonly ["end", string];

/**
 * Reads a JSON file of tests/support/stream-html
 *
 * @param name - The file's name
 * @returns The parsed contents
 */
const readSupportJson = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../support/stream-html/${name}`, import.meta.url),
      "utf8",
    ),
  );

/** The HTML snippets, by case name */
const cases = readSupportJson("cases.json") as Record<string, string>;

/**
 * The events Python's `HTMLParser` streams for each case, written by
 * `npm run generate:stream-html-python-events`
 */
const pythonEvents = readSupportJson("python-events.json") as Record<
  string,
  readonly HtmlEvent[]
>;

/**
 * The cases where `streamHtml` still streams other events than Python, each
 * with the reason. When a change makes one match, move it out of this list.
 */
const KNOWN_DIFFERENCES: Readonly<Record<string, string>> = {
  iframe: "decodes entities in the text of an iframe element",
  noembed: "decodes entities in the text of a noembed element",
  plaintext: "decodes entities in the text of a plaintext element",
  "entity in plaintext": "decodes entities in the text of a plaintext element",
  "self-closing script": "reads the rest of the document as script text",
  "self-closing style": "reads the rest of the document as style text",
  "self-closing title": "reads the rest of the document as title text",
  "self-closing textarea": "reads the rest of the document as textarea text",
  "self-closing iframe": "reads the rest of the document as iframe text",
  "self-closing div": "reports no end tag for <div/>, nor the later </div>",
  "self-closing link": "reports no end tag for <a/>, nor the later </a>",
  "self-closing br and img": "reports no end tag for <br/> and <img/>",
  "job alert link and line break": "reports no end tag for <br/>",
  "camel-cased SVG names": "restores camel-cased SVG tag names",
  "CDATA inside svg": "streams CDATA inside svg as text",
  "stray svg end tag": "drops an end tag that closes no open element",
  "short comments": "ends a comment at <!--> instead of at the next -->",
  "nested headings": "drops the </h1> written after a nested heading",
  "nested links": "drops the outer </a> of nested links",
  "nested forms": "drops a form nested in another form",
  "image element": "renames <image> to img",
};

describe("streamHtml", () => {
  /**
   * Streams a case's HTML into events shaped like the Python ones, with the
   * text runs between two events joined
   *
   * @param html - The case's HTML
   * @returns The events
   */
  const streamEvents = (html: string): HtmlEvent[] => {
    const events: HtmlEvent[] = [];
    streamHtml(html, {
      onStartTag: (name, attributes) =>
        events.push(["start", name, { ...attributes }]),
      onText: (text) => {
        const last = events.at(-1);
        if (last?.[0] === "text") {
          events[events.length - 1] = ["text", last[1] + text];
        } else {
          events.push(["text", text]);
        }
      },
      onEndTag: (name) => events.push(["end", name]),
    });
    return events;
  };

  it("should have Python events for exactly the cases", () => {
    expect(Object.keys(pythonEvents)).toStrictEqual(Object.keys(cases));
  });

  it("should list only cases as known differences", () => {
    expect(
      Object.keys(KNOWN_DIFFERENCES).filter((name) => !(name in cases)),
    ).toStrictEqual([]);
  });

  const matching = Object.keys(cases).filter(
    (name) => !(name in KNOWN_DIFFERENCES),
  );

  it.each(matching)(
    "should stream what Python's HTMLParser streams for %s",
    (name) => {
      expect(streamEvents(cases[name] ?? "")).toStrictEqual(pythonEvents[name]);
    },
  );

  it.each(Object.entries(KNOWN_DIFFERENCES))(
    "should still differ from Python's HTMLParser for %s: %s",
    (name) => {
      expect(streamEvents(cases[name] ?? "")).not.toStrictEqual(
        pythonEvents[name],
      );
    },
  );
});
