import { Schema } from "effect";

/**
 * One way in which a Preferences file breaks a rule, located by the path of
 * the field it concerns
 */
const PreferencesViolation = Schema.Struct({
  /** The keys and indexes leading from the root of the file to the field; empty for the root itself */
  path: Schema.Array(Schema.PropertyKey),
  /** What is wrong with the field */
  message: Schema.String,
});

/** The type of a {@link PreferencesViolation} value */
type PreferencesViolation = typeof PreferencesViolation.Type;

export default PreferencesViolation;
