import describeCause from "./describe-cause.js";

/**
 * Advice to end a Gmail API failure message with: when Google rejected the
 * authorization (`invalid_grant`), to authorize again, otherwise to check the
 * setup
 *
 * @param cause - The underlying error of the failed Gmail request
 * @returns The advice sentence
 */
const retryAdvice = (cause: unknown) =>
  describeCause(cause).includes("invalid_grant")
    ? "Authorization expired. Run `gleneseo-helpers gmail-authorize`."
    : "Please check your setup and try again.";

export default retryAdvice;
