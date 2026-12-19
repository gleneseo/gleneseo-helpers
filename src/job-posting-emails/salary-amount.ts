import { Array } from "effect";

/**
 * One amount of a salary, such as `$1,000` or `1.5K`, as job-tracking's
 * `SALARY_AMOUNT` reads it: group 1 holds the digits and group 2 the optional
 * K or M multiplier suffix. Digits are ASCII only, because JavaScript can't
 * turn other digits into a number.
 */
const salaryAmountPattern = /\$?([0-9,]+(?:\.[0-9]+)?)([KkMm]?)/gu;

/** One amount of a salary, as written */
interface SalaryAmount {
  /** The amount's number, without its multiplier suffix */
  readonly value: number;
  /** The amount's K or M multiplier suffix, or an empty string */
  readonly suffix: string;
}

/**
 * Reads the amounts a salary writes, such as `$150K` and `$200K` in
 * `$150K - $200K/yr`
 *
 * @param salary - The salary
 * @returns The amounts, in the order the salary writes them
 */
const salaryAmounts = (salary: string): readonly SalaryAmount[] =>
  Array.map(
    Array.fromIterable(salary.matchAll(salaryAmountPattern)),
    ([, digits = "", suffix = ""]) => ({
      value: Number(digits.replaceAll(",", "")),
      suffix,
    }),
  );

export default salaryAmounts;
