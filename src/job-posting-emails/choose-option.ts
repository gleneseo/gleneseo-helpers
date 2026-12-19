import { Array, Option, Order } from "effect";
import workplaceFlag from "./workplace-flag.js";

/** One of several locations a job card lists, with its workplace label */
interface LocationOption {
  /** The option's location, if it gives one */
  readonly location: Option.Option<string>;
  /** The option's workplace label (e.g. `Hybrid`), if it gives one */
  readonly workplace: Option.Option<string>;
}

// Python's `\b` is Unicode-aware, while JavaScript's only knows ASCII word
// characters, so the word boundaries are spelled out
const losAngeles = /(?<![\p{L}\p{N}_])Los Angeles(?![\p{L}\p{N}_])/iu;

/**
 * How strongly an option is preferred, lowest first: remote, then hybrid in
 * Los Angeles, then in office in Los Angeles, then any other
 *
 * @param option - The option
 * @returns The option's rank, from 0 to 3
 */
const rank = ({ location, workplace }: LocationOption): number => {
  const flag = Option.getOrUndefined(workplaceFlag(workplace, location));
  const inLosAngeles = Option.exists(location, (text) => losAngeles.test(text));

  if (flag === "remote") {
    return 0;
  }
  if (flag === "hybrid" && inLosAngeles) {
    return 1;
  }
  if (flag === "inOffice" && inLosAngeles) {
    return 2;
  }
  return 3;
};

/**
 * Chooses among the several locations a job card lists: a remote one, then a
 * hybrid one in Los Angeles, then an in-office one in Los Angeles, otherwise
 * the first one listed. Among equally preferred options, the first listed
 * wins.
 *
 * @param options - The options, in the order the job card lists them
 * @returns The chosen option
 */
const chooseOption = (
  options: Array.NonEmptyReadonlyArray<LocationOption>,
): LocationOption => Array.min(options, Order.mapInput(Order.Number, rank));

export type { LocationOption };
export default chooseOption;
