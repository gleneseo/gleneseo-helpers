import { decodeHTML } from "entities";
import { Parser } from "htmlparser2";

/**
 * The elements whose text Python's `HTMLParser` hands over undecoded and
 * `htmlparser2` reads as raw text
 */
const RAW_TEXT_ELEMENTS: ReadonlySet<string> = new Set([
  "script",
  "style",
  "xmp",
]);

/** What to do with each event of an HTML document, in document order */
interface HtmlHandlers {
  /**
   * Handles a start tag
   *
   * @param name - The tag's name, in lowercase
   * @param attributes - The tag's attributes, keyed by their names in
   * lowercase, with entities decoded; a name written twice keeps its last
   * value
   */
  readonly onStartTag: (
    name: string,
    attributes: Readonly<Record<string, string>>,
  ) => void;
  /**
   * Handles a run of text between two pieces of markup
   *
   * @param text - The text, with entities decoded
   */
  readonly onText: (text: string) => void;
  /**
   * Handles an end tag written in the document
   *
   * @param name - The tag's name, in lowercase
   */
  readonly onEndTag: (name: string) => void;
}

/**
 * Streams the start tag, text and end tag events of an HTML document the way
 * Python's `HTMLParser` does, through `htmlparser2`. It only adapts the
 * library's events: text the library delivers in several pieces is handed
 * over as one run at the next piece of markup, end tags the library implies
 * but the document doesn't write are dropped, an attribute written twice
 * keeps its last value, and entities are decoded the way Python's
 * `html.unescape` does, so legacy ones without a semicolon (e.g. `&copy=`)
 * are decoded in attribute values too. Like Python, it leaves the text of
 * `script`, `style` and `xmp` elements undecoded.
 *
 * The wrapper is meant to hold no logic, yet it holds these few steps because
 * `htmlparser2` alone doesn't stream what Python's `HTMLParser` does, and the
 * Built In parser must read every email the way job-tracking's
 * `parse_postings.py` does. Each step closes one such gap and nothing more;
 * the parsing itself stays in the Built In parser.
 *
 * @param html - The HTML document
 * @param handlers - What to do with each event
 */
const streamHtml = (html: string, handlers: HtmlHandlers): void => {
  let text = "";
  let inRawText = false;
  const flushText = () => {
    if (text !== "") {
      handlers.onText(inRawText ? text : decodeHTML(text));
      text = "";
    }
  };
  let attributes: Record<string, string> = {};

  const parser = new Parser(
    {
      onopentagname: () => {
        flushText();
        attributes = {};
      },
      onattribute: (name, value) => {
        attributes[name] = decodeHTML(value);
      },
      onopentag: (name) => {
        inRawText = RAW_TEXT_ELEMENTS.has(name);
        handlers.onStartTag(name, attributes);
      },
      ontext: (piece) => {
        text += piece;
      },
      onclosetag: (name, isImplied) => {
        flushText();
        inRawText = false;
        if (!isImplied) {
          handlers.onEndTag(name);
        }
      },
      oncomment: flushText,
      onprocessinginstruction: flushText,
    },
    { decodeEntities: false },
  );

  parser.end(html);
  flushText();
};

export default streamHtml;
