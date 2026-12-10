import { Schema } from "effect";

/**
 * The ID Gmail gives a Label, which its API takes instead of the Label's name
 */
const LabelId = Schema.NonEmptyString.pipe(Schema.brand("LabelId"));

export default LabelId;
