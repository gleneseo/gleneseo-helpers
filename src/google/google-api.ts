import { Context, Layer } from "effect";
import {
  type Auth,
  type Common,
  type drive_v3,
  google,
  type sheets_v4,
} from "googleapis";

/**
 * The Drive, Sheets and service-account auth library calls, with no logic of
 * their own: each method makes one call, passes its parameters through
 * unchanged and returns what the library returns. `GoogleTools` makes every
 * decision.
 */
class GoogleApi extends Context.Service<
  GoogleApi,
  {
    /**
     * Constructs a service account auth client with
     * `new google.auth.GoogleAuth({ authClient: new google.auth.JWT(options) })`.
     * A `JWT` client is passed in as `authClient` because google-auth-library
     * deprecates `GoogleAuth`'s `keyFile` and `credentials` options with a
     * warning on standard error.
     *
     * @param options - The service account's email, private key and scopes
     * @returns The auth client
     */
    readonly makeServiceAccountAuth: (
      options: Auth.JWTOptions,
    ) => Auth.GoogleAuth;

    /**
     * Calls Drive's `files.list`
     *
     * @param auth - The auth client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly listFiles: (
      auth: Auth.GoogleAuth,
      params: drive_v3.Params$Resource$Files$List,
      signal: AbortSignal,
    ) => Promise<Common.GaxiosResponseWithHTTP2<drive_v3.Schema$FileList>>;

    /**
     * Calls Sheets' `spreadsheets.get`
     *
     * @param auth - The auth client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly getSpreadsheet: (
      auth: Auth.GoogleAuth,
      params: sheets_v4.Params$Resource$Spreadsheets$Get,
      signal: AbortSignal,
    ) => Promise<Common.GaxiosResponseWithHTTP2<sheets_v4.Schema$Spreadsheet>>;

    /**
     * Calls Sheets' `spreadsheets.values.get`
     *
     * @param auth - The auth client that authorizes the request
     * @param params - The request parameters, passed as is
     * @param signal - Aborts the request
     * @returns A Promise of the whole response
     */
    readonly getValues: (
      auth: Auth.GoogleAuth,
      params: sheets_v4.Params$Resource$Spreadsheets$Values$Get,
      signal: AbortSignal,
    ) => Promise<Common.GaxiosResponseWithHTTP2<sheets_v4.Schema$ValueRange>>;
  }
>()("@app/GoogleApi") {
  static readonly layer = Layer.succeed(
    GoogleApi,
    GoogleApi.of({
      makeServiceAccountAuth: (options) =>
        new google.auth.GoogleAuth({
          authClient: new google.auth.JWT(options),
        }),
      listFiles: (auth, params, signal) =>
        google.drive({ version: "v3", auth }).files.list(params, { signal }),
      getSpreadsheet: (auth, params, signal) =>
        google
          .sheets({ version: "v4", auth })
          .spreadsheets.get(params, { signal }),
      getValues: (auth, params, signal) =>
        google
          .sheets({ version: "v4", auth })
          .spreadsheets.values.get(params, { signal }),
    }),
  );
}

export default GoogleApi;
