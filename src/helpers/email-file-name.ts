import { Schema } from "effect";

/**
 * The name of a Job posting email file, without its folder
 */
const EmailFileName = Schema.NonEmptyString.pipe(Schema.brand("EmailFileName"));

export default EmailFileName;
