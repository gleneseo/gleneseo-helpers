import { Array, Option, Order, pipe } from "effect";
import { wholeWord } from "./python-strings.js";
import workplaceFlag, { type WorkplaceFlag } from "./workplace-flag.js";

/** One of several locations a job card lists, with its workplace label */
interface LocationOption {
  /** The option's location, if it gives one */
  readonly location: Option.Option<string>;
  /** The option's workplace label (e.g. `Hybrid`), if it gives one */
  readonly workplace: Option.Option<string>;
}

/**
 * The rank of an option with each workplace flag, when it is remote or in Los
 * Angeles
 */
const flagRanks: Readonly<Record<WorkplaceFlag, number>> = {
  remote: 0,
  hybrid: 1,
  inOffice: 2,
};

/** The rank of every other option */
const OTHER_RANK = 3;

/** The preferred city, as a whole word in any case */
const losAngeles = wholeWord("Los Angeles");

/**
 * How strongly an option is preferred, lowest first: remote, then hybrid in
 * Los Angeles, then in office in Los Angeles, then any other
 *
 * @param option - The option
 * @returns The option's rank, from 0 to 3
 */
const rank = ({ location, workplace }: LocationOption): number =>
  pipe(
    workplaceFlag(workplace, location),
    Option.filter(
      (flag) =>
        flag === "remote" ||
        Option.exists(location, (text) => losAngeles.test(text)),
    ),
    Option.match({
      onNone: () => OTHER_RANK,
      onSome: (flag) => flagRanks[flag],
    }),
  );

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
