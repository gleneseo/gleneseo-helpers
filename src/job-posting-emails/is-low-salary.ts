import { Array, Option, Order, Record } from "effect";
import type ParsingRules from "./parsing-rules.js";

/**
 * One amount of a salary, with its optional multiplier suffix. Digits are
 * ASCII only, because JavaScript can't turn other digits into a number.
 */
const salaryAmount = /\$?([0-9,]+(?:\.[0-9]+)?)([KkMm]?)/gu;

/** What each multiplier suffix, lowercased, multiplies an amount by */
const multipliers: Record<string, number> = { k: 1_000, m: 1_000_000 };

/**
 * The amounts of a salary in dollars. A small amount without a suffix takes
 * the suffix of the amount after it, so `$232-292k` gives 232,000 and 292,000.
 *
 * @param salary - The salary (e.g. `$150K - $200K/yr`)
 * @returns The amounts, from last to first
 */
const salaryAmounts = (salary: string): readonly number[] =>
  Array.mapAccum(
    Array.reverse(salary.matchAll(salaryAmount)),
    "",
    (carried, [, digits = "", ownSuffix = ""]) => {
      const value = Number(digits.replaceAll(",", ""));
      const suffix = ownSuffix || (value < 1000 ? carried : "");
      const multiplier = Record.get(multipliers, suffix.toLowerCase()).pipe(
        Option.getOrElse(() => 1),
      );
      return [suffix, value * multiplier] as const;
    },
  )[1];

/**
 * Whether a posting's whole salary range falls below the minimum for its pay
 * period: the hourly minimum for `/hr` pay, the yearly one otherwise. A range
 * that reaches the minimum is not low, and neither is a missing salary.
 *
 * @param salary - The salary the email shows, if any
 * @param minimumSalary - The hourly and yearly minimums
 * @returns Whether the salary is low
 */
const isLowSalary = (
  salary: Option.Option<string>,
  minimumSalary: ParsingRules["minimumSalary"],
): boolean =>
  Option.exists(salary, (text) => {
    const amounts = salaryAmounts(text);
    const minimum = text.endsWith("/hr")
      ? minimumSalary.hourly
      : minimumSalary.yearly;
    return (
      Array.isReadonlyArrayNonEmpty(amounts) &&
      Array.max(amounts, Order.Number) < minimum
    );
  });

export default isLowSalary;
