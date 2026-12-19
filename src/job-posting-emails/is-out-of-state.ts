import { Option } from "effect";
import usState from "./us-state.js";

/** The state the User lives in */
const HOME_STATE = "CA";

/**
 * Whether a posting's location names a US state other than California. A
 * location that names no state is not out of state.
 *
 * @param location - The posting's location, if any
 * @returns Whether the posting is out of state
 */
const isOutOfState = (location: Option.Option<string>): boolean =>
  Option.exists(usState(location), (state) => state !== HOME_STATE);

export { HOME_STATE };
export default isOutOfState;
