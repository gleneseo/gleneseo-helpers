import { Console, Duration, Effect, type Option } from "effect";
import printBanner from "../print-banner.js";
import credentialsErrorReports from "./helpers/credentials-error-reports.js";
import oauthTokenLoadErrorReports from "./helpers/oauth-token-load-error-reports.js";
import WellKnownFileLocator from "../../config/well-known-file-locator.js";
import CredentialsFileNotFoundError from "../../config/credentials-file-not-found-error.js";
import CredentialsFileResolver from "../../config/credentials-file-resolver.js";
import CredentialsReadError from "../../gmail/credentials-read-error.js";
import GmailAuthError from "../../gmail/gmail-auth-error.js";
import GmailBuiltInLabelError from "../../gmail/gmail-built-in-label-error.js";
import GmailInsufficientScopeError from "../../gmail/gmail-insufficient-scope-error.js";
import GmailLabelRequestError from "../../gmail/gmail-label-request-error.js";
import GmailLabelListError from "../../gmail/gmail-label-list-error.js";
import GmailLabelNotFoundError from "../../gmail/gmail-label-not-found-error.js";
import GmailMessageNotFoundError from "../../gmail/gmail-message-not-found-error.js";
import GmailTokenMissingError from "../../gmail/gmail-token-missing-error.js";
import GmailTools from "../../gmail/gmail-tools.js";
import describeCause from "../../helpers/describe-cause.js";
import type FilePath from "../../helpers/file-path.js";
import type GmailMessageId from "../../helpers/gmail-message-id.js";
import type LabelName from "../../helpers/label-name.js";
import retryAdvice from "../../helpers/retry-advice.js";
import type TimeoutSeconds from "../../helpers/timeout-seconds.js";

/**
 * The domain errors that can end a {@link handleGmailLabelCommand} run. Each
 * carries a distinct `Runtime.errorExitCode` so the process exits with a
 * code specific to the failure that occurred.
 */
type GmailLabelCommandError =
  | CredentialsFileNotFoundError
  | CredentialsReadError
  | GmailAuthError
  | GmailBuiltInLabelError
  | GmailInsufficientScopeError
  | GmailLabelRequestError
  | GmailLabelListError
  | GmailLabelNotFoundError
  | GmailMessageNotFoundError
  | GmailTokenMissingError;

/**
 * Adds an existing Label to a Gmail message (adding one the message already
 * has succeeds), logging the outcome to standard error (nothing to standard
 * out) and, for a domain error, a human-readable message before failing with
 * it
 *
 * @param messageId - The ID of the Gmail message to label
 * @param label - The full name of the Label to add, which must already exist
 * @param credentials - Path to the OAuth2 credentials JSON file, if given;
 * otherwise the well-known location is used
 * @param token - Path of the OAuth token written by `gmail-authorize`, if
 * given; otherwise `gmail-token.json` in the Data directory is used
 * @param quiet - When true, suppresses the banner and status messages;
 * errors are still printed
 * @param timeoutSeconds - Network request timeout, in seconds, for each
 * Gmail API call
 * @returns An effect that resolves once the message has the Label, or fails
 * with the {@link GmailLabelCommandError} that stopped it, after logging why
 */
const handleGmailLabelCommand: (
  messageId: typeof GmailMessageId.Type,
  label: typeof LabelName.Type,
  credentials: Option.Option<typeof FilePath.Type>,
  token: Option.Option<typeof FilePath.Type>,
  quiet: boolean,
  timeoutSeconds: typeof TimeoutSeconds.Type,
) => Effect.Effect<
  void,
  GmailLabelCommandError,
  WellKnownFileLocator | CredentialsFileResolver | GmailTools
> = Effect.fn("gmail-label-command")(
  function* (messageId, label, credentials, token, quiet, timeoutSeconds) {
    const wellKnownFileLocator = yield* WellKnownFileLocator;
    const credentialsFileResolver = yield* CredentialsFileResolver;
    const gmailTools = yield* GmailTools;
    const timeout = Duration.seconds(timeoutSeconds);

    yield* printBanner(quiet);

    const credentialsFile = yield* credentialsFileResolver.resolve(credentials);
    const tokenFile = yield* wellKnownFileLocator.locate(
      token,
      "data",
      "gmail-token.json",
    );

    const auth = yield* gmailTools.loadClient(
      credentialsFile.path,
      tokenFile.path,
    );
    const labelId = yield* gmailTools.findLabelId(auth, label, timeout);
    yield* gmailTools.addLabel(auth, messageId, labelId, timeout).pipe(
      // Logged here rather than in `catchTags` below because the message
      // names the token file, which only this scope knows
      Effect.tapErrorTag("GmailInsufficientScopeError", (e) =>
        Console.error(
          `❌ The OAuth token [${tokenFile.path}] lacks the gmail.modify access needed to add a Label to message [${e.messageId}]. Delete [${tokenFile.path}] and run \`gleneseo-helpers gmail-authorize\` to consent again.`,
        ),
      ),
    );

    if (!quiet) {
      yield* Console.error(`Added Label "${label}" to message ${messageId}`);
    }
  },
  (self, messageId, label) =>
    self.pipe(
      Effect.catchTags({
        ...credentialsErrorReports,
        ...oauthTokenLoadErrorReports,
        GmailLabelListError: (e) =>
          Console.error(
            `❌ Error while listing the Gmail labels to find the Label [${e.label}] (${describeCause(e.cause)}). ${retryAdvice(e.cause)}`,
          ).pipe(Effect.andThen(() => Effect.fail(e))),
        GmailLabelNotFoundError: (e) =>
          Console.error(
            `❌ Could not find the Label [${e.label}] in Gmail. Helpers never create Labels, so create it in Gmail first.`,
          ).pipe(Effect.andThen(() => Effect.fail(e))),
        GmailBuiltInLabelError: (e) =>
          Console.error(
            `❌ [${e.label}] is a built-in Gmail label. Only user-created Labels are supported.`,
          ).pipe(Effect.andThen(() => Effect.fail(e))),
        GmailMessageNotFoundError: (e) =>
          Console.error(
            `❌ Could not find the Gmail message [${e.messageId}]. Check the message ID.`,
          ).pipe(Effect.andThen(() => Effect.fail(e))),
        GmailLabelRequestError: (e) =>
          Console.error(
            `❌ Error while adding Label [${label}] to message [${messageId}] in Gmail (${describeCause(e.cause)}). ${retryAdvice(e.cause)}`,
          ).pipe(Effect.andThen(() => Effect.fail(e))),
      }),
    ),
);

export default handleGmailLabelCommand;
