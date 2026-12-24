# Coding standards

The rules a reviewer applies to every change. They are judgement calls that no linter or type checker can enforce. Formatting, lint and type rules live in the tooling (`npm run build`). Layout conventions live in `AGENTS.md`; commit and branch conventions live in the Home Repo's `AGENTS.md`.

Apply every rule to the whole diff, including the docs and tests the change touches. Cite the rule by its number.

## 1. Domain language

Names, log and error messages, flag descriptions, TSDoc and docs use the terms defined in `GLOSSARY.md`, and avoid each term's _Avoid_ words.

- A page inside the Job Postings sheet is a **Tab**. "Sheet" means the whole Job Postings sheet, and "Google Sheets" or "spreadsheet" names the product or file type.
- When a change introduces or redefines a domain concept, it adds or updates the `GLOSSARY.md` entry in the same change. When the originating issue or spec says which entries to add or leave out, it wins.
- External API identifiers (e.g. Google's `data.sheets`, `spreadsheetId`) keep their own names. The rule applies to the names this repo chooses.

## 2. Branded types for domain values

A value that has a brand in `src/helpers/` (e.g. `TabIndex`, `FolderName`, `FilePath`) carries that brand everywhere it travels: function parameters, service methods, and fields on tagged errors (`tabIndex: TabIndex`, not `Schema.Natural`).

- A new domain value that would otherwise be a bare `string` or `number` gets its own brand in `src/helpers/`.
- Raw values become branded once, at the boundary where they enter (a flag schema, or `X.make(...)` on an API response), and stay branded from there on.

## 3. Domain errors

- Each domain error is a `Schema.TaggedError` in its own file under its domain folder, with TSDoc on the class and on every field.
- It sets a `Runtime.errorExitCode` that is unique across the CLI, grouped by concern in blocks of ten (10s folders, 20s files, 30s tabs, 40s config files, 50s Gmail, 60s email storage, 70s Preferences, 80s Job posting emails, 90s Job postings files, 100s input paths (a Helper's own folder and file arguments)). It also sets `Runtime.errorReported = false`.
- The command handler catches it in `catchTags`, logs a human-readable `❌` message that names the user's inputs and the next step to take, and re-fails with the same error.
- The README's exit-code table lists the code, the tag and when it happens.

## 4. Every user-facing change reaches the docs

A change to a flag (added, renamed, new alias, new default) or to an error updates every place that describes it in the same change:

- the flag's `--help` description
- the README flags table and any README examples that use the flag
- the README exit-code table and any prose naming the flag or error

The test is that searching the repo for the old name finds nothing left over.

## 5. Flag naming

- Flags are short nouns with no type suffix: `--file`, `--folder`, `--key`, `--tab`.
- A short alias, when there is one, is the flag's first letter and is unique within its subcommand.
- The description names what the value is and ends with `(default: …)` whenever the flag has a default.
- Equivalent concepts across Helpers use the same flag shape (e.g. `--key`/`-k` and `--credentials`/`-c` both take a path, and both default to a file in the Config directory).

## 6. Services

- A service extends `Context.Service`, exposes a `static readonly layer`, and documents each method with TSDoc.
- Each method is built with `Effect.fn("<service>.<method>")`, both in kebab-case (e.g. `google-tools.get-tab-values`), so trace spans read consistently.
- Every external call (network, file system, database) fails with its own tagged error. A network call also has a timeout that fails with that same error, with a `Cause.TimeoutError` as its cause.
- A Google wrapper service (`GmailApi`, `GoogleApi`) is exempt from the two lines above, because its methods return Promises or plain values rather than Effects. The `*Tools` methods that call it through `tryRequest` meet them (see rule 11).

## 7. One home per shape

When the change repeats a logic shape that already exists (the same pipeline, wrapper or message pattern), it reuses or extracts the shared version rather than adding another copy (e.g. `src/helpers/try-request.ts` is the shared request wrapper). If the extraction is out of scope, the review names it, and the follow-up goes in a GitHub issue.

## 8. Effect failures are `Error`s

Every `Effect.fail` (and `yield* new XError(...)`, or a `catch:` in `Effect.tryPromise`/`Effect.try`) fails with an `Error` instance, in `src` and in tests alike.

- In `src`, that is a domain tagged error (rule 3) or an Effect error such as `Cause.TimeoutError` or `CliError`.
- In tests, it is the same tagged error the code under test would raise. When the test needs a stand-in, it uses a small tagged error defined in the test.
- A failure value that is a string, number, plain object or `undefined` is a violation. So is a bare `new Error(...)` passed to `Effect.fail`. A bare `Error` is fine as the `cause` inside a tagged error.

## 9. Every cast in `src` explains itself

In `src`, a type assertion (`x as T`, `x as unknown as T`, `<T>x`) or a non-null assertion (`x!`) has a comment on the line above it saying why the type system can't prove the type and why the cast is safe. A good example is "googleapis types `data.files` loosely; the query's `fields` guarantees `id` and `name`". `as const` is not a cast and needs no comment.

Prefer the alternatives that need no cast: a `Schema` decode, a type guard or `Predicate`, or `satisfies`. A cast whose comment can't name a reason is a sign one of those fits.

Tests are exempt, because their casts usually build test doubles or deliberately malformed inputs.

## 10. Effect helpers over raw JavaScript

When the `effect` library has a helper for the operation, use it instead of the raw JavaScript equivalent. Typical cases:

| Raw JavaScript                                                   | Effect helper                                                         |
| ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| `arr[i]`, `arr.find(...)` that may miss                          | `Array.get`, `Array.findFirst` (returning `Option`)                   |
| `null`/`undefined` checks, `?? fallback` chains on domain values | `Option` (`Option.fromNullishOr`, `Option.match`, `Option.getOrElse`) |
| `try`/`catch`, `await`, `.then`                                  | `Effect.try`, `Effect.tryPromise`, `Effect.gen`                       |
| `setTimeout`, numeric milliseconds                               | `Effect.sleep`, `Effect.timeout*`, `Duration`                         |
| `JSON.parse` plus manual checks, `typeof` validation             | `Schema.decodeUnknown*`                                               |
| `console.*`, `process.env`, `node:fs`                            | `Console`, `Config`, `FileSystem`                                     |
| Hand-rolled sorting, grouping or comparison                      | `Array.sort` with `Order`, `Array.groupBy`, `Equivalence`             |

Plain language features that have no Effect counterpart worth using stay as they are (property access, template strings, `.length`). The same goes for the boundary of a third-party API (e.g. the `googleapis` promise inside `Effect.tryPromise`). When in doubt, check the local Effect source at `~/.local/share/vendors/effect` for a helper before writing one by hand.

## 11. Google wrapper services hold no logic

A Google wrapper service (`GmailApi` in `src/gmail/gmail-api.ts`, and `GoogleApi` in `src/google/google-api.ts` for Drive, Sheets and service-account auth) holds the calls to `googleapis` and `@google-cloud/local-auth`. It is excluded from coverage, so it must stay too simple to need tests (see `docs/adr/0001-google-libraries-behind-logic-free-wrappers.md`).

- Each method makes exactly one library call and returns what the library returns: its Promise, whole response or constructed object. A request method builds its API object (`google.gmail({ version: "v1", auth })` in `GmailApi`, `google.drive({ version: "v3", auth })` or `google.sheets({ version: "v4", auth })` in `GoogleApi`) and passes its `signal` as `{ signal }` on the way to that one request.
- It passes every parameter through unchanged. No branching, mapping or defaults, even when they look small.
- Anything else (request params, client options, pagination, timeouts, error classification, mapping to domain types) belongs in the matching `*Tools` service, which is measured and tested against a fake wrapper layer.

## 12. Test names

A test's name starts with `should` and says what the code does.

- A test that expects a failure names the error by its tag, with no article: `should fail with FolderSearchError when the search fails`, not `should fail with a FolderSearchError when the search fails`. An article before a name that isn't a tag is fine (`should fail with a distinct exit code`).

Lint enforces both: the `should` prefix, and no `a`, `an` or `the` before a capitalized name ending in `Error`. It doesn't check titles built with template literals, so review still covers those.

## Rule checked in review

This rule is mechanical but isn't automated: a lint rule would have to find the phrases in free-form prose (abbreviations, lists, code, tags), which is too complex to maintain (see #57). Review checks it:

- **Code documentation:** a documentation string never ends in a `.`, unless it includes multiple phrases (e.g. multiple sentences), in which case every phrase, including the last, ends in a `.`.
