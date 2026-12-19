import { Option } from "effect";

/**
 * Matches a regex against text and takes one named group of the match
 *
 * @param regex - The regex, with the named group
 * @param group - The name of the group to take
 * @returns A function that gives the group's text for some text, or none
 * when the regex doesn't match it or the group took no part in the match
 */
const matchGroup =
  (regex: RegExp, group: string) =>
  (text: string): Option.Option<string> =>
    Option.fromNullishOr(regex.exec(text)?.groups?.[group]);

export default matchGroup;
