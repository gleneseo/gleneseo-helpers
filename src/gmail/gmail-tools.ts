import { authenticate } from "@google-cloud/local-auth";
import {
  Array,
  Context,
  Duration,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Predicate,
  Schema,
  Stream,
  String,
} from "effect";
import { type gmail_v1, google } from "googleapis";
import { simpleParser, type AddressObject } from "mailparser";
import CredentialsReadError from "./credentials-read-error.js";
import GmailAuthError from "./gmail-auth-error.js";
import GmailBuiltInLabelError from "./gmail-built-in-label-error.js";
import type { GmailClient } from "./gmail-client.js";
import GmailFetchError from "./gmail-fetch-error.js";
import GmailInsufficientScopeError from "./gmail-insufficient-scope-error.js";
import GmailLabelRequestError from "./gmail-label-request-error.js";
import GmailLabelListError from "./gmail-label-list-error.js";
import GmailLabelNotFoundError from "./gmail-label-not-found-error.js";
import GmailListError from "./gmail-list-error.js";
import GmailMessageNotFoundError from "./gmail-message-not-found-error.js";
import GmailTokenMissingError from "./gmail-token-missing-error.js";
import type Email from "../helpers/email.js";
import orEmpty from "../helpers/or-empty.js";
import orEmptyArray from "../helpers/or-empty-array.js";
import type FilePath from "../helpers/file-path.js";
import type GmailMessageId from "../helpers/gmail-message-id.js";
import LabelId from "../helpers/label-id.js";
import type LabelName from "../helpers/label-name.js";
import RequestLabel from "../helpers/request-label.js";
import tryRequest from "../helpers/try-request.js";

/**
 * Read and modify access (so the `gmail-label` Helper can add existing
 * Labels to messages) without permanent deletion or sending
 */
const SCOPES = ["https://www.googleapis.com/auth/gmail.modify"];
const MAX_RESULTS_PER_PAGE = 500;
const FETCH_CONCURRENCY = 5;

const ClientSecrets = Schema.Struct({
  client_id: Schema.String,
  client_secret: Schema.String,
  redirect_uris: Schema.optional(Schema.Array(Schema.String)),
});

const CredentialsFile = Schema.Union([
  Schema.Struct({ installed: ClientSecrets }),
  Schema.Struct({ web: ClientSecrets }),
]);

const NullableString = Schema.optionalKey(Schema.NullOr(Schema.String));

/**
 * The saved OAuth token, as written after the browser consent flow
 */
const Token = Schema.Struct({
  access_token: NullableString,
  refresh_token: NullableString,
  expiry_date: Schema.optionalKey(Schema.NullOr(Schema.Number)),
  token_type: NullableString,
  id_token: NullableString,
  scope: Schema.optionalKey(Schema.String),
});

/**
 * The string when it is present and not empty
 */
const nonEmpty = (value: string | null | undefined) =>
  Option.fromNullishOr(value).pipe(Option.filter(String.isNonEmpty));

/**
 * The HTTP status of a failed Gmail request, or `none` when the failure is
 * not an HTTP response (a timeout, a network error)
 */
const httpStatus = (cause: unknown) =>
  Predicate.hasProperty(cause, "status") && Predicate.isNumber(cause.status)
    ? Option.some(cause.status)
    : Option.none();

/**
 * The reasons a Google API error body lists, an empty list when absent
 */
const GoogleErrorReasons = Schema.Array(Schema.Unknown).pipe(
  Schema.withDecodingDefaultKey(Effect.succeed([])),
);

/**
 * The part of a failed googleapis request that carries Google's error body
 */
const GoogleApiFailure = Schema.Struct({
  response: Schema.Struct({
    data: Schema.Struct({
      error: Schema.Struct({
        errors: GoogleErrorReasons,
        details: GoogleErrorReasons,
      }),
    }),
  }),
});

/**
 * An `errors` or `details` entry saying the OAuth token's scope is too narrow
 */
const isScopeReason = Schema.is(
  Schema.Struct({
    reason: Schema.Literals([
      "insufficientPermissions",
      "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
    ]),
  }),
);

/**
 * Whether Google refused a request because the OAuth token's scope is too
 * narrow, which it signals with an `insufficientPermissions` reason or an
 * `ACCESS_TOKEN_SCOPE_INSUFFICIENT` detail in the response body
 */
const isInsufficientScope = (cause: unknown) =>
  Schema.decodeUnknownOption(GoogleApiFailure)(cause).pipe(
    Option.exists(({ response }) =>
      Array.some(
        Array.appendAll(
          response.data.error.errors,
          response.data.error.details,
        ),
        isScopeReason,
      ),
    ),
  );

/**
 * Whether Google refused a request with 400 because the message ID is
 * malformed. Only the message text tells it apart from other 400 responses,
 * such as an invalid Label ID.
 */
const isMalformedMessageId = Schema.is(
  Schema.Struct({
    response: Schema.Struct({
      status: Schema.Literal(400),
      data: Schema.Struct({
        error: Schema.Struct({ message: Schema.Literal("Invalid id value") }),
      }),
    }),
  }),
);

/**
 * Takes the first address in a parsed `From` or `To` header as an email's
 * sender or recipient
 *
 * @param header - The parsed header, or `none` when the email has none
 * @returns The address's name and email, each an empty string when missing
 */
const firstAddress = (header: Option.Option<AddressObject>) =>
  header.pipe(
    Option.flatMap((h) => Array.head(h.value)),
    Option.match({
      onNone: () => ({ name: "", email: "" }),
      onSome: (address) => ({
        name: orEmpty(address.name),
        email: orEmpty(address.address),
      }),
    }),
  );

/**
 * Builds the Gmail API object that sends requests as the client
 */
const gmailFor = (client: GmailClient): gmail_v1.Gmail =>
  google.gmail({ version: "v1", auth: client.auth });

/**
 * A collection of tools from Gmail
 */
class GmailTools extends Context.Service<
  GmailTools,
  {
    /**
     * Authorizes: opens the browser for the user to consent to read and
     * modify access (reading mail and adding existing Labels), waiting up to the timeout, then saves the OAuth token
     * (owner-only, creating its directory if needed), overwriting any existing
     * one. Nothing is written unless consent succeeds.
     *
     * @param credentialsPath - Path to the Google OAuth client JSON file
     * @param tokenPath - Path to save the OAuth token to
     * @param timeout - Maximum time to wait for the user to consent
     * @returns An Effect that resolves once the OAuth token is saved
     */
    readonly requestToken: (
      credentialsPath: typeof FilePath.Type,
      tokenPath: typeof FilePath.Type,
      timeout: Duration.Duration,
    ) => Effect.Effect<void, CredentialsReadError | GmailAuthError>;

    /**
     * Creates a Gmail auth client from a Google OAuth client file and the
     * saved OAuth token. Never opens a browser and never writes any file.
     *
     * @param credentialsPath - Path to the Google OAuth client JSON file
     * @param tokenPath - Path of the saved OAuth token
     * @returns An Effect that resolves to the client and its OAuth token path,
     * or fails with `GmailTokenMissingError` when there is no token file
     */
    readonly loadClient: (
      credentialsPath: typeof FilePath.Type,
      tokenPath: typeof FilePath.Type,
    ) => Effect.Effect<
      GmailClient,
      CredentialsReadError | GmailAuthError | GmailTokenMissingError
    >;

    /**
     * Lists the IDs of every message in Gmail matching a search query,
     * following the pages of results
     *
     * @param client - Authorized Gmail client
     * @param query - The Gmail search query
     * @param timeout - Maximum time to wait for each page request
     * @returns An Effect that resolves to the matching message IDs
     */
    readonly listMessageIds: (
      client: GmailClient,
      query: string,
      timeout: Duration.Duration,
    ) => Effect.Effect<Set<string>, GmailListError>;

    /**
     * Finds the ID of the Label with the given name, matching its full name
     * exactly and case-sensitively. Never creates a Label.
     *
     * @param client - Authorized Gmail client
     * @param name - The full name of the Label, e.g. `Professional/Jobs`
     * @param timeout - Maximum time to wait for the label list request
     * @returns An Effect that resolves to the Label's ID, or fails with
     * `GmailLabelNotFoundError` when no label has that name and
     * `GmailBuiltInLabelError` when the name is a built-in Gmail label
     */
    readonly findLabelId: (
      client: GmailClient,
      name: typeof LabelName.Type,
      timeout: Duration.Duration,
    ) => Effect.Effect<
      typeof LabelId.Type,
      GmailLabelNotFoundError | GmailBuiltInLabelError | GmailLabelListError
    >;

    /**
     * Adds a Label to a message. Adding a Label the message already has
     * succeeds.
     *
     * @param client - Authorized Gmail client
     * @param messageId - The ID of the message to label
     * @param labelId - The ID of the Label, from `findLabelId`
     * @param timeout - Maximum time to wait for the modify request
     * @returns An Effect that resolves once the message has the Label, or
     * fails with `GmailMessageNotFoundError` when Gmail has no such message or
     * rejects its ID as malformed
     * and `GmailInsufficientScopeError` when the OAuth token lacks the
     * `gmail.modify` scope
     */
    readonly addLabel: (
      client: GmailClient,
      messageId: typeof GmailMessageId.Type,
      labelId: typeof LabelId.Type,
      timeout: Duration.Duration,
    ) => Effect.Effect<
      void,
      | GmailMessageNotFoundError
      | GmailInsufficientScopeError
      | GmailLabelRequestError
    >;

    /**
     * Fetches and parses the messages with the given IDs, a few at a time
     *
     * @param client - Authorized Gmail client
     * @param ids - The IDs of the messages to fetch
     * @param timeout - Maximum time to wait for each fetch request
     * @returns An Effect that resolves to the parsed emails
     */
    readonly fetchEmails: (
      client: GmailClient,
      ids: readonly string[],
      timeout: Duration.Duration,
    ) => Effect.Effect<(typeof Email.Type)[], GmailFetchError>;
  }
>()("@app/GmailTools") {
  static readonly layer = Layer.effect(
    GmailTools,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const readCredentials = (credentialsPath: typeof FilePath.Type) =>
        Effect.gen(function* () {
          const text = yield* fs.readFileString(credentialsPath);
          const keys = yield* Schema.decodeUnknownEffect(
            Schema.fromJsonString(CredentialsFile),
          )(text);
          return "installed" in keys ? keys.installed : keys.web;
        }).pipe(
          Effect.mapError(
            (cause) =>
              new CredentialsReadError({ path: credentialsPath, cause }),
          ),
          Effect.withSpan("gmail-tools.read-credentials"),
        );

      /**
       * Reads the saved token, or `none` if there is none; a token file
       * that is not valid JSON or not shaped like a token fails with a
       * `SchemaError`
       */
      const readToken = (tokenPath: typeof FilePath.Type) =>
        fs.readFileString(tokenPath).pipe(
          Effect.flatMap(
            Schema.decodeUnknownEffect(Schema.fromJsonString(Token)),
          ),
          Effect.map(Option.some),
          Effect.catchReason(
            "PlatformError",
            "NotFound",
            () => Effect.succeedNone,
          ),
        );

      const requestToken = Effect.fn("gmail-tools.request-token")(function* (
        credentialsPath: typeof FilePath.Type,
        tokenPath: typeof FilePath.Type,
        timeout: Duration.Duration,
      ) {
        // Validate the file up front for a clear error; `authenticate` reads it again
        yield* readCredentials(credentialsPath);
        // `authenticate` takes no signal, so a timeout fails the Effect but its
        // local callback server may keep running until the process exits
        const { credentials } = yield* tryRequest({
          try: () =>
            authenticate({ keyfilePath: credentialsPath, scopes: SCOPES }),
          label: RequestLabel.make("Gmail consent"),
          toError: (cause) => new GmailAuthError({ tokenPath, cause }),
          timeout,
        });
        yield* fs
          .makeDirectory(path.dirname(tokenPath), { recursive: true })
          .pipe(
            Effect.andThen(
              fs.writeFileString(tokenPath, JSON.stringify(credentials), {
                mode: 0o600,
              }),
            ),
            Effect.mapError(
              (cause) => new GmailAuthError({ tokenPath, cause }),
            ),
          );
      });

      const loadClient = Effect.fn("gmail-tools.load-client")(function* (
        credentialsPath: typeof FilePath.Type,
        tokenPath: typeof FilePath.Type,
      ) {
        const secrets = yield* readCredentials(credentialsPath);
        const token = yield* readToken(tokenPath).pipe(
          Effect.mapError((cause) => new GmailAuthError({ tokenPath, cause })),
        );
        if (Option.isNone(token)) {
          return yield* new GmailTokenMissingError({ tokenPath });
        }
        const auth = new google.auth.OAuth2(
          secrets.client_id,
          secrets.client_secret,
          Option.fromNullishOr(secrets.redirect_uris).pipe(
            Option.flatMap(Array.head),
            Option.getOrUndefined,
          ),
        );
        auth.setCredentials(token.value);
        return { auth, tokenPath };
      });

      const listMessageIds = Effect.fn("gmail-tools.list-message-ids")(
        function* (
          client: GmailClient,
          query: string,
          timeout: Duration.Duration,
        ) {
          const gmail = gmailFor(client);
          const listPage = (pageToken: Option.Option<string>) =>
            tryRequest({
              try: (signal) =>
                gmail.users.messages.list(
                  {
                    userId: "me",
                    q: query,
                    maxResults: MAX_RESULTS_PER_PAGE,
                    ...Option.match(pageToken, {
                      onNone: () => ({}),
                      onSome: (token) => ({ pageToken: token }),
                    }),
                  },
                  { signal },
                ),
              label: RequestLabel.make("Message list"),
              toError: (cause) => new GmailListError({ cause }),
              timeout,
            }).pipe(
              Effect.map(({ data }) => {
                const ids = Array.getSomes(
                  Array.map(orEmptyArray(data.messages), (message) =>
                    nonEmpty(message.id),
                  ),
                );
                // `Stream.paginate` ends on `None`; `Some(Some(token))`
                // requests the next page
                const next = nonEmpty(data.nextPageToken).pipe(
                  Option.map(Option.some),
                );
                return [ids, next] as const;
              }),
            );
          const ids = yield* Stream.paginate(
            Option.none<string>(),
            listPage,
          ).pipe(Stream.runCollect);
          return new Set(ids);
        },
      );

      const findLabelId = Effect.fn("gmail-tools.find-label-id")(function* (
        client: GmailClient,
        name: typeof LabelName.Type,
        timeout: Duration.Duration,
      ) {
        const gmail = gmailFor(client);
        const { data } = yield* tryRequest({
          try: (signal) =>
            gmail.users.labels.list({ userId: "me" }, { signal }),
          label: RequestLabel.make("Label list"),
          toError: (cause) => new GmailLabelListError({ label: name, cause }),
          timeout,
        });
        const matches = Array.filter(
          orEmptyArray(data.labels),
          (label) => label.name === name,
        );
        const userLabel = Array.findFirst(
          matches,
          (label) => label.type === "user",
        );
        if (Option.isSome(userLabel)) {
          return yield* nonEmpty(userLabel.value.id).pipe(
            Option.map((id) => LabelId.make(id)),
            Option.match({
              onNone: () =>
                Effect.fail(
                  new GmailLabelListError({
                    label: name,
                    cause: new Error(`Label [${name}] has no ID`),
                  }),
                ),
              onSome: Effect.succeed,
            }),
          );
        }
        return yield* Array.isReadonlyArrayNonEmpty(matches)
          ? new GmailBuiltInLabelError({ label: name })
          : new GmailLabelNotFoundError({ label: name });
      });

      const addLabel = Effect.fn("gmail-tools.add-label")(function* (
        client: GmailClient,
        messageId: typeof GmailMessageId.Type,
        labelId: typeof LabelId.Type,
        timeout: Duration.Duration,
      ) {
        const gmail = gmailFor(client);
        yield* tryRequest({
          try: (signal) =>
            gmail.users.messages.modify(
              {
                userId: "me",
                id: messageId,
                requestBody: { addLabelIds: [labelId] },
              },
              { signal },
            ),
          label: RequestLabel.make("Label add"),
          toError: (cause) => {
            const status = httpStatus(cause);
            if (Option.contains(status, 404) || isMalformedMessageId(cause)) {
              return new GmailMessageNotFoundError({ messageId });
            }
            if (Option.contains(status, 403) && isInsufficientScope(cause)) {
              return new GmailInsufficientScopeError({
                messageId,
                tokenPath: client.tokenPath,
                cause,
              });
            }
            return new GmailLabelRequestError({ cause });
          },
          timeout,
        });
      });

      const fetchEmail = (
        gmail: gmail_v1.Gmail,
        id: string,
        timeout: Duration.Duration,
      ) => {
        const fetchError = (cause: unknown) =>
          new GmailFetchError({ messageId: id, cause });
        return tryRequest({
          try: (signal) =>
            gmail.users.messages.get(
              { userId: "me", id, format: "raw" },
              { signal },
            ),
          label: RequestLabel.make("Message fetch"),
          toError: fetchError,
          timeout,
        }).pipe(
          Effect.flatMap(({ data }) =>
            Effect.tryPromise({
              try: () =>
                simpleParser(Buffer.from(orEmpty(data.raw), "base64url")),
              catch: fetchError,
            }).pipe(
              Effect.flatMap((parsed) =>
                Effect.try({
                  try: () => ({
                    id,
                    from: firstAddress(Option.fromNullishOr(parsed.from)),
                    to: firstAddress(
                      Option.fromNullishOr(parsed.to).pipe(
                        Option.flatMap((to) => Array.head(Array.ensure(to))),
                      ),
                    ),
                    subject: orEmpty(parsed.subject),
                    textBody: orEmpty(parsed.text).replace(/\r\n/g, "\n"),
                    htmlBody: Option.liftPredicate(
                      parsed.html,
                      Predicate.isString,
                    )
                      .pipe(Option.getOrElse(() => ""))
                      .replace(/\r\n/g, "\n"),
                    // Throws a RangeError for an unreadable `internalDate`
                    receivedAt: new Date(
                      Number(data.internalDate),
                    ).toISOString(),
                  }),
                  catch: fetchError,
                }),
              ),
            ),
          ),
          Effect.withSpan("gmail-tools.fetch-email"),
        );
      };

      const fetchEmails = Effect.fn("gmail-tools.fetch-emails")(function* (
        client: GmailClient,
        ids: readonly string[],
        timeout: Duration.Duration,
      ) {
        const gmail = gmailFor(client);
        return yield* Effect.forEach(
          ids,
          (id) => fetchEmail(gmail, id, timeout),
          {
            concurrency: FETCH_CONCURRENCY,
          },
        );
      });

      return GmailTools.of({
        requestToken,
        loadClient,
        findLabelId,
        addLabel,
        listMessageIds,
        fetchEmails,
      });
    }),
  );
}

export default GmailTools;
