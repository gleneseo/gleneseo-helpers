import logAndFail from "./log-and-fail.js";
import type CredentialsFileNotFoundError from "../../../config/credentials-file-not-found-error.js";
import type CredentialsReadError from "../../../gmail/credentials-read-error.js";
import describeCause from "../../../helpers/describe-cause.js";

/**
 * The `catchTags` cases for the errors from finding and reading the OAuth2
 * credentials file, shared by the Helpers that use it so their messages can't
 * drift apart
 */
const credentialsErrorReports = {
  CredentialsFileNotFoundError: logAndFail<CredentialsFileNotFoundError>(
    (e) =>
      `❌ Could not find OAuth2 credentials file [${e.path}] (${e.source}). Make sure the file exists.`,
  ),
  CredentialsReadError: logAndFail<CredentialsReadError>(
    (e) =>
      `❌ Could not read OAuth2 credentials file [${e.path}] (${describeCause(e.cause)}). Make sure it is a Google OAuth client JSON file.`,
  ),
};

export default credentialsErrorReports;
