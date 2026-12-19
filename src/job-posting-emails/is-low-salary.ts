import type { Option } from "effect";
import type ParsingRules from "./parsing-rules.js";

/**
 * Whether a posting's whole salary range falls below the minimum for its pay
 * period. Not checked yet: always false.
 *
 * @param salary - The salary the email shows, if any
 * @param minimumSalary - The hourly and yearly minimums
 * @returns Whether the salary is low
 */
const isLowSalary: (
  salary: Option.Option<string>,
  minimumSalary: ParsingRules["minimumSalary"],
) => boolean = () => false;

export default isLowSalary;
