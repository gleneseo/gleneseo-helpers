/**
 * One amount of a salary, such as `$1,000` or `1.5K`, as job-tracking's
 * `SALARY_AMOUNT` reads it: group 1 holds the digits and group 2 the optional
 * K or M multiplier suffix. Digits are ASCII only, because JavaScript can't
 * turn other digits into a number. Use it with `matchAll`, which leaves this
 * shared global pattern's state untouched.
 */
const salaryAmount = /\$?([0-9,]+(?:\.[0-9]+)?)([KkMm]?)/gu;

export default salaryAmount;
