import { DateTime } from "effect";

/**
 * Formats a time as the timestamp in job-tracking's file names,
 * `YYYY-MM-DD-HH-MM-SS`, in the time's own time zone
 *
 * @param time - The time, in the time zone to show it in
 * @returns The timestamp
 */
const formatFileTimestamp = (time: DateTime.Zoned) => {
  const { year, month, day, hour, minute, second } = DateTime.toParts(time);
  return [year, month, day, hour, minute, second]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
};

export default formatFileTimestamp;
