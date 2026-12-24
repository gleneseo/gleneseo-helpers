/**
 * Gives a noun in the singular or plural form a count calls for
 *
 * @param count - How many there are
 * @param noun - The noun in the singular
 * @returns The noun, with an `s` unless the count is 1
 */
const plural = (count: number, noun: string) =>
  count === 1 ? noun : `${noun}s`;

export default plural;
