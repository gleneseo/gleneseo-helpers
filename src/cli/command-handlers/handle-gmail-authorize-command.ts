import { Console, Duration, Effect, type Option } from "effect";
import printBanner from "../print-banner.js";
import WellKnownFileLocator from "../../config/well-known-file-locator.js";
import CredentialsFileNotFoundError from "../../config/credentials-file-not-found-error.js";
import CredentialsFileResolver from "../../config/credentials-file-resolver.js";
import CredentialsReadError from "../../gmail/credentials-read-error.js";
import GmailAuthError from "../../gmail/gmail-auth-error.js";
import GmailTools from "../../gmail/gmail-tools.js";
import describeCause from "../../helpers/describe-cause.js";
import type FilePath from "../../helpers/file-path.js";
import type TimeoutSeconds from "../../helpers/timeout-seconds.js";

/**
 * The domain errors that can end a {@link handleGmailAuthorizeCommand} run.
 * Each carries a distinct `Runtime.errorExitCode` so the process exits with a
 * code specific to the failure that occurred.
 */
type GmailAuthorizeError =
  CredentialsFileNotFoundError | CredentialsReadError | GmailAuthError;

/**
 * Authorizes: opens the browser consent page and saves the OAuth token,
 * overwriting any existing one, logging progress to standard error (nothing
 * to standard out) and, for a domain error, a human-readable message before
 * failing with it
 *
 * @param credentials - Path to the OAuth2 credentials JSON file, if given;
 * otherwise the well-known location is used
 * @param token - Path to save the OAuth token to, if given; otherwise
 * `gmail-token.json` in the Data directory is used
 * @param quiet - When true, suppresses the banner and status messages;
 * errors are still printed
 * @param timeoutSeconds - How long, in seconds, to wait for the user to
 * consent in the browser
 * @returns An effect that resolves once the OAuth token is saved, or fails
 * with the {@link GmailAuthorizeError} that stopped it, after logging why
 */
const handleGmailAuthorizeCommand: (
  credentials: Option.Option<typeof FilePath.Type>,
  token: Option.Option<typeof FilePath.Type>,
  quiet: boolean,
  timeoutSeconds: typeof TimeoutSeconds.Type,
) => Effect.Effect<
  void,
  GmailAuthorizeError,
  WellKnownFileLocator | CredentialsFileResolver | GmailTools
> = Effect.fn("gmail-authorize-command")(
  function* (credentials, token, quiet, timeoutSeconds) {
    const wellKnownFileLocator = yield* WellKnownFileLocator;
    const credentialsFileResolver = yield* CredentialsFileResolver;
    const gmailTools = yield* GmailTools;
    const timeout = Duration.seconds(timeoutSeconds);

    const logStatus = (message: string) =>
      quiet ? Effect.void : Console.error(message);

    yield* printBanner(quiet);

    const credentialsFile = yield* credentialsFileResolver.resolve(credentials);
    const tokenFile = yield* wellKnownFileLocator.locate(
      token,
      "data",
      "gmail-token.json",
    );

    yield* logStatus(
      `Opening browser to authorize Gmail access with OAuth2 credentials file [${credentialsFile.path}] (${credentialsFile.source}), waiting up to ${Duration.format(timeout)}...`,
    );
    yield* gmailTools.requestToken(
      credentialsFile.path,
      tokenFile.path,
      timeout,
    );
    yield* logStatus(`✅ Saved OAuth token to [${tokenFile.path}].`);
  },
  Effect.catchTags({
    CredentialsFileNotFoundError: (e) =>
      Console.error(
        `❌ Could not find OAuth2 credentials file [${e.path}] (${e.source}). Make sure the file exists.`,
      ).pipe(Effect.andThen(() => Effect.fail(e))),
    CredentialsReadError: (e) =>
      Console.error(
        `❌ Could not read OAuth2 credentials file [${e.path}] (${describeCause(e.cause)}). Make sure it is a Google OAuth client JSON file.`,
      ).pipe(Effect.andThen(() => Effect.fail(e))),
    GmailAuthError: (e) =>
      Console.error(
        `❌ Error while authorizing with Gmail for OAuth token [${e.tokenPath}] (${describeCause(e.cause)}). If it timed out, raise --timeout. Please try again.`,
      ).pipe(Effect.andThen(() => Effect.fail(e))),
  }),
);

export default handleGmailAuthorizeCommand;
