import { Array, pipe, Result } from "effect";
import type { EmailParts } from "./email-parts.js";
import { splitLines, strip } from "./python-strings.js";

/**
 * Splits a `.txt` Job posting email into its headers, the `Name: value` lines
 * before the first blank line, and its body, the rest. A later header with
 * the same name wins.
 *
 * @param text - The email file's contents
 * @returns The headers and the body
 */
const readTextEmail = (text: string): EmailParts => {
  const blankLine = text.indexOf("\n\n");
  const head = blankLine === -1 ? text : text.slice(0, blankLine);

  return {
    headers: new Map(
      pipe(
        splitLines(head),
        Array.filterMap((line) => {
          const colon = line.indexOf(":");
          return colon === -1
            ? Result.failVoid
            : Result.succeed([
                strip(line.slice(0, colon)).toLowerCase(),
                strip(line.slice(colon + 1)),
              ] as const);
        }),
      ),
    ),
    body: blankLine === -1 ? "" : text.slice(blankLine + 2),
  };
};

export default readTextEmail;
