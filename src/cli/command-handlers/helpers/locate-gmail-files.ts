import { Effect, type Option } from "effect";
import type CredentialsFileNotFoundError from "../../../config/credentials-file-not-found-error.js";
import CredentialsFileResolver, {
  type ResolvedCredentialsFile,
} from "../../../config/credentials-file-resolver.js";
import WellKnownFileLocator from "../../../config/well-known-file-locator.js";
import type FilePath from "../../../helpers/file-path.js";

/**
 * Resolves the OAuth2 credentials file, then locates the OAuth token, shared by
 * the Gmail Helpers so the writer of the token and its readers can't disagree
 * about where it is
 *
 * @param credentials - Path to the OAuth2 credentials JSON file, if given;
 * otherwise the well-known location is used
 * @param token - Path of the OAuth token, if given; otherwise
 * `gmail-token.json` in the Data directory is used
 * @returns An effect that resolves to the OAuth2 credentials file and the OAuth
 * token path, or fails with {@link CredentialsFileNotFoundError}
 */
const locateGmailFiles: (
  credentials: Option.Option<typeof FilePath.Type>,
  token: Option.Option<typeof FilePath.Type>,
) => Effect.Effect<
  {
    readonly credentialsFile: ResolvedCredentialsFile;
    readonly tokenPath: typeof FilePath.Type;
  },
  CredentialsFileNotFoundError,
  CredentialsFileResolver | WellKnownFileLocator
> = Effect.fn("locate-gmail-files")(function* (credentials, token) {
  const credentialsFileResolver = yield* CredentialsFileResolver;
  const wellKnownFileLocator = yield* WellKnownFileLocator;

  const credentialsFile = yield* credentialsFileResolver.resolve(credentials);
  const { path: tokenPath } = yield* wellKnownFileLocator.locate(
    token,
    "data",
    "gmail-token.json",
  );

  return { credentialsFile, tokenPath };
});

export default locateGmailFiles;
