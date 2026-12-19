import { Parser } from "htmlparser2";

/** What to do with each event of an HTML document, in document order */
interface HtmlHandlers {
  /**
   * Handles a start tag
   *
   * @param name - The tag's name, in lowercase
   * @param attributes - The tag's attributes, keyed by their names in
   * lowercase, with entities decoded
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
 * library's events: text the library delivers in several pieces (around an
 * entity, for example) is handed over as one run at the next piece of
 * markup, and end tags the library implies but the document doesn't write
 * are dropped.
 *
 * @param html - The HTML document
 * @param handlers - What to do with each event
 */
const streamHtml = (html: string, handlers: HtmlHandlers): void => {
  let text = "";
  const flushText = () => {
    if (text !== "") {
      handlers.onText(text);
      text = "";
    }
  };

  const parser = new Parser({
    onopentag: (name, attributes) => {
      flushText();
      handlers.onStartTag(name, attributes);
    },
    ontext: (piece) => {
      text += piece;
    },
    onclosetag: (name, isImplied) => {
      flushText();
      if (!isImplied) {
        handlers.onEndTag(name);
      }
    },
    oncomment: flushText,
    onprocessinginstruction: flushText,
  });

  parser.end(html);
  flushText();
};

export type { HtmlHandlers };
export default streamHtml;
