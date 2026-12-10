import { Schema } from "effect";

/**
 * The ID Gmail gives a message
 */
const GmailMessageId = Schema.NonEmptyString.pipe(
  Schema.brand("GmailMessageId"),
);

export default GmailMessageId;
