import { Effect, type Option } from "effect";
import type { Auth } from "googleapis";
import locateGmailFiles from "./locate-gmail-files.js";
import type { LogStatus } from "./make-log-status.js";
import type CredentialsFileNotFoundError from "../../../config/credentials-file-not-found-error.js";
import type CredentialsFileResolver from "../../../config/credentials-file-resolver.js";
import type WellKnownFileLocator from "../../../config/well-known-file-locator.js";
import type CredentialsReadError from "../../../gmail/credentials-read-error.js";
import type GmailAuthError from "../../../gmail/gmail-auth-error.js";
import type GmailTokenMissingError from "../../../gmail/gmail-token-missing-error.js";
import GmailTools from "../../../gmail/gmail-tools.js";
import type FilePath from "../../../helpers/file-path.js";

/**
 * Loads the Gmail client from the OAuth2 credentials file and the saved OAuth
 * token, logging which files it uses before loading, so the line still shows
 * when loading fails. Never authorizes.
 *
 * @param credentials - Path to the OAuth2 credentials JSON file, if given;
 * otherwise the well-known location is used
 * @param token - Path of the OAuth token, if given; otherwise
 * `gmail-token.json` in the Data directory is used
 * @param logStatus - Logs a status message, or drops it when the Helper is quiet
 * @returns An effect that resolves to the client and the OAuth token path, or
 * fails with the error from finding or loading either file
 */
const loadGmailClient: (
  credentials: Option.Option<typeof FilePath.Type>,
  token: Option.Option<typeof FilePath.Type>,
  logStatus: LogStatus,
) => Effect.Effect<
  {
    readonly auth: Auth.OAuth2Client;
    readonly tokenPath: typeof FilePath.Type;
  },
  | CredentialsFileNotFoundError
  | CredentialsReadError
  | GmailAuthError
  | GmailTokenMissingError,
  CredentialsFileResolver | WellKnownFileLocator | GmailTools
> = Effect.fn("load-gmail-client")(function* (credentials, token, logStatus) {
  const gmailTools = yield* GmailTools;

  const { credentialsFile, tokenPath } = yield* locateGmailFiles(
    credentials,
    token,
  );
  yield* logStatus(
    `Loading OAuth token [${tokenPath}] with OAuth2 credentials file [${credentialsFile.path}] (${credentialsFile.source}).`,
  );
  const auth = yield* gmailTools.loadClient(credentialsFile.path, tokenPath);

  return { auth, tokenPath };
});

export default loadGmailClient;
