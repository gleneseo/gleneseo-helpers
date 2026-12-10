import logAndFail from "./log-and-fail.js";
import type GmailAuthError from "../../../gmail/gmail-auth-error.js";
import type GmailTokenMissingError from "../../../gmail/gmail-token-missing-error.js";
import describeCause from "../../../helpers/describe-cause.js";

/**
 * The `catchTags` cases for the errors from loading the saved OAuth token,
 * shared by the Helpers that only use the token and never authorize
 */
const oauthTokenLoadErrorReports = {
  GmailAuthError: logAndFail<GmailAuthError>(
    (e) =>
      `❌ Error while loading the OAuth token [${e.tokenPath}] (${describeCause(e.cause)}). Run \`gleneseo-helpers gmail-authorize\` to authorize again.`,
  ),
  GmailTokenMissingError: logAndFail<GmailTokenMissingError>(
    (e) =>
      `❌ Could not find the OAuth token [${e.tokenPath}]. Run \`gleneseo-helpers gmail-authorize\` first.`,
  ),
};

export default oauthTokenLoadErrorReports;
