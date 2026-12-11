import type { Auth } from "googleapis";
import type FilePath from "../helpers/file-path.js";

/**
 * An authorized Gmail client, together with where its OAuth token came from so
 * errors can name the file
 */
interface GmailClient {
  /** The OAuth2 client that authorizes Gmail API requests */
  readonly auth: Auth.OAuth2Client;
  /** The path of the OAuth token */
  readonly tokenPath: typeof FilePath.Type;
}

export type { GmailClient };
