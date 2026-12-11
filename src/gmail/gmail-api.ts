import { authenticate, type LocalAuthOptions } from "@google-cloud/local-auth";
import { Context, Layer } from "effect";
import { type Auth, type Common, type gmail_v1, google } from "googleapis";

/**
 * The Gmail and local-auth library calls, with no logic of their own: each
 * method makes one call, passes its parameters through unchanged and returns
 * what the library returns. `GmailTools` makes every decision.
 */
class GmailApi extends Context.Service<
  GmailApi,
  {
    /**
     * Constructs an OAuth2 client with `new google.auth.OAuth2(options)`
     *
     * @param options - The client's ID, secret, redirect URI and OAuth token
     * @returns The OAuth2 client
     */
    readonly makeOAuth2Client: (
      options: Auth.OAuth2ClientOptions,
    ) => Auth.OAuth2Client;

    /**
     * Runs local-auth's browser consent flow
     *
     * @param options - The Google OAuth client file and the scopes to request
     * @returns A Promise of the OAuth2 client holding the new OAuth token
     */
    readonly authenticate: typeof authenticate;

    /**
     * Calls `users.messages.list`
     *
     * @param auth - The OAuth2 client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly listMessages: (
      auth: Auth.OAuth2Client,
      params: gmail_v1.Params$Resource$Users$Messages$List,
      signal: AbortSignal,
    ) => Promise<
      Common.GaxiosResponseWithHTTP2<gmail_v1.Schema$ListMessagesResponse>
    >;

    /**
     * Calls `users.messages.get`
     *
     * @param auth - The OAuth2 client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly getMessage: (
      auth: Auth.OAuth2Client,
      params: gmail_v1.Params$Resource$Users$Messages$Get,
      signal: AbortSignal,
    ) => Promise<Common.GaxiosResponseWithHTTP2<gmail_v1.Schema$Message>>;

    /**
     * Calls `users.messages.modify`
     *
     * @param auth - The OAuth2 client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly modifyMessage: (
      auth: Auth.OAuth2Client,
      params: gmail_v1.Params$Resource$Users$Messages$Modify,
      signal: AbortSignal,
    ) => Promise<Common.GaxiosResponseWithHTTP2<gmail_v1.Schema$Message>>;

    /**
     * Calls `users.labels.list`
     *
     * @param auth - The OAuth2 client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly listLabels: (
      auth: Auth.OAuth2Client,
      params: gmail_v1.Params$Resource$Users$Labels$List,
      signal: AbortSignal,
    ) => Promise<
      Common.GaxiosResponseWithHTTP2<gmail_v1.Schema$ListLabelsResponse>
    >;
  }
>()("@app/GmailApi") {
  static readonly layer = Layer.succeed(
    GmailApi,
    GmailApi.of({
      makeOAuth2Client: (options) => new google.auth.OAuth2(options),
      authenticate: (options: LocalAuthOptions) => authenticate(options),
      listMessages: (auth, params, signal) =>
        google
          .gmail({ version: "v1", auth })
          .users.messages.list(params, { signal }),
      getMessage: (auth, params, signal) =>
        google
          .gmail({ version: "v1", auth })
          .users.messages.get(params, { signal }),
      modifyMessage: (auth, params, signal) =>
        google
          .gmail({ version: "v1", auth })
          .users.messages.modify(params, { signal }),
      listLabels: (auth, params, signal) =>
        google
          .gmail({ version: "v1", auth })
          .users.labels.list(params, { signal }),
    }),
  );
}

export default GmailApi;
