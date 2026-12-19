import type { Option } from "effect";

/**
 * Whether a posting's location names a US state other than California. Not
 * checked yet: always false.
 *
 * @param location - The posting's location, if any
 * @returns Whether the posting is out of state
 */
const isOutOfState: (location: Option.Option<string>) => boolean = () => false;

export default isOutOfState;
