# Google libraries behind logic-free wrappers

`GmailTools` and `GoogleTools` mixed calls to `googleapis` and `@google-cloud/local-auth` with the logic that interprets them, so both were excluded from the 100% coverage thresholds, and their tests faked Google by overriding `OAuth2Client.request`, coupling them to how `googleapis` routes HTTP. We put every call to those libraries behind two `Context.Service` wrappers, `GmailApi` (`src/gmail/gmail-api.ts`) and `GoogleApi` (`src/google/google-api.ts`), that hold no logic: each method makes one library call, forwards `googleapis`' own params or options object unchanged, and returns the library's Promise, full response or constructed object as is. `GmailTools` and `GoogleTools` keep every decision (request parameters, client options, timeouts through `tryRequest`, error classification, mapping to domain types), are measured at 100%, and are tested against fake wrapper layers; the wrappers are excluded from coverage and kept honest by a review rule in `CODING_STANDARDS.md`.

## Considered Options

- **Keep faking HTTP through `OAuth2Client.request`**: no new seam, but the tests depend on `googleapis` internals and the files stay unmeasured.
- **Effect-returning wrapper methods** (`Effect.tryPromise` inside the wrapper, failing with a shared tagged error): every failure would need an `Error` wrapper that no handler ever sees, and `tryRequest` would need an Effect-based form. Returning the Promise keeps the wrapper thinner and leaves `tryRequest` and its timeout, abort and error mapping unchanged on the tested side.
- **Domain-shaped wrapper results** (`Email`, `LabelId`, …): turning responses into domain values is logic, which would end up in the unmeasured file.

## Consequences

- The wrappers are exempt from the `CODING_STANDARDS.md` §6 lines on `Effect.fn`, tagged errors and timeouts, because their methods return Promises or plain values; the `*Tools` methods that call them through `tryRequest` meet those lines.
- Anything that branches, picks a default or maps a value belongs in `GmailTools` or `GoogleTools`, never in a wrapper, even when it looks small.
