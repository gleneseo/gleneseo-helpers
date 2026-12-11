import { Option, Schema } from "effect";

/**
 * Brands a value that comes from outside the CLI, such as a field of an API
 * response, without failing when it is invalid
 *
 * @param schema - The brand's schema, which decides whether the value is valid
 * @param value - The raw value
 * @returns The branded value, or none when it is missing or invalid
 */
const brandOption = <A>(
  schema: Schema.Schema<A>,
  value: unknown,
): Option.Option<A> => Option.liftPredicate(value, Schema.is(schema));

export default brandOption;
