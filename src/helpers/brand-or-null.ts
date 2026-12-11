import { Option, Schema } from "effect";
import brandOption from "./brand-option.js";

/**
 * Brands a value that comes from outside the CLI, such as a field of an API
 * response, without failing when it is invalid
 *
 * @param schema - The brand's schema, which decides whether the value is valid
 * @param value - The raw value
 * @returns The branded value, or null when it is missing or invalid
 */
const brandOrNull = <A>(schema: Schema.Schema<A>, value: unknown): A | null =>
  brandOption(schema, value).pipe(Option.getOrNull);

export default brandOrNull;
