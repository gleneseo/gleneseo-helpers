import { Schema } from "effect";

/**
 * The full name of a Gmail Label, such as `processed` or `Professional/Jobs`
 */
const LabelName = Schema.NonEmptyString.pipe(Schema.brand("LabelName"));

export default LabelName;
