import { Schema } from "effect";

/**
 * The ID Gmail gives a label, which its API takes instead of the label's name
 */
const LabelId = Schema.NonEmptyString.pipe(Schema.brand("LabelId"));

export default LabelId;
