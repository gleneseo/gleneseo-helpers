import { Option, Record } from "effect";
import { PYTHON_WHITESPACE, wholeWord } from "./python-strings.js";

/** The flag a workplace label sets */
type WorkplaceFlag = "hybrid" | "remote" | "inOffice";

/**
 * The flag each workplace label sets, keyed by the label lowercased with
 * whitespace and hyphens removed (`On-site` becomes `onsite`)
 */
const workplaceLabels: Record<string, WorkplaceFlag> = {
  onsite: "inOffice",
  inoffice: "inOffice",
  hybrid: "hybrid",
  remote: "remote",
  remoteonly: "remote",
};

const labelSeparators = new RegExp(`[${PYTHON_WHITESPACE}-]`, "gu");

/** The word "remote" in any case */
const remoteWord = wholeWord("remote");

/**
 * The workplace flag of a posting: the one its workplace label sets, or
 * `remote` when it has no known label and its location says "remote"
 *
 * @param workplace - The posting's workplace label (e.g. `On-site`)
 * @param location - The posting's location
 * @returns The flag, or none
 */
const workplaceFlag = (
  workplace: Option.Option<string>,
  location: Option.Option<string>,
): Option.Option<WorkplaceFlag> =>
  workplace.pipe(
    Option.flatMap((label) =>
      Record.get(
        workplaceLabels,
        label.replace(labelSeparators, "").toLowerCase(),
      ),
    ),
    Option.orElse(() =>
      Option.filter(location, (text) => remoteWord.test(text)).pipe(
        Option.as<WorkplaceFlag>("remote"),
      ),
    ),
  );

export type { WorkplaceFlag };
export default workplaceFlag;
