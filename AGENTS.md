# AGENTS.md

## Local Effect Source

The Effect v4 repository is cloned to `~/.local/share/vendors/effect` for reference. Use this to explore APIs,
find usage examples, and understand implementation details when the documentation isn't enough.

## Shared rules

Commit, branching, stacked PR, git stash and reviewer rules: see the Home Repo's [AGENTS.md](../home/AGENTS.md).

## Coding standards

The review-time coding standards, including test naming and code documentation, live in `CODING_STANDARDS.md`.

## Checks and running

- `npm run build` is the real gate: it runs prettier, eslint, the test-mirror check, `tsc` and the tests, then ends in `proof`.
  Run `proof` only as the build's last step: by itself it only prints `HEAD` through cowsay and proves nothing.
- PR template's Proof section: paste the entire cowsay output that closes a successful `npm run build`, from the top of the speech bubble holding the `HEAD` hash to the last line of the art. Send the build's output to a file and read its end, so the exit status stays visible.
- Install the local command with `./link.sh` (README). It installs whatever is checked out, so switch to an up-to-date `master` first.
- Release: see `docs/agents/release.md`.
- Run a Helper from source with `npm start -- <helper> <args>`, or from the build with `node dist/src/index.js <helper> <args>`.
- Python parity: `npm run check:python-parity` compares the Helpers with job-tracking's `parse_postings.py` and fails if either of its two checks finds a difference.
  The single-email check compares `parse-job-posting-email` on every email saved under `~/output/*/emails`.
  The folder-level check reruns `parse_postings.py` and `parse-job-postings-folder` on temporary copies of each Output directory dated on or after `--since YYYY-MM-DD` (default: 14 days before today; e.g. `npm run check:python-parity -- --since 2026-11-01`), requires byte-identical `json-output` files and matching `parser-output/issues.md` reports, and prints drift from the stored `json-output` for information only.
  Run it when a change touches `src/job-posting-emails/`, `src/job-postings-file/`, the `parse-job-postings-folder` handler or the HTML dependencies (`htmlparser2`, `entities`). Its Python lives in `scripts/python-parity/`.
- `tests/unit/job-posting-emails/stream-html.test.ts` checks `streamHtml` against the events Python's `HTMLParser` streams.
  Read `tests/support/stream-html/README.md` before changing its cases, `streamHtml` or the HTML dependencies.

## Language server

`.claude/settings.json` turns on the `typescript-lsp` plugin, which needs `typescript-language-server` on the `PATH`: `npm install -g typescript-language-server`.
It uses the repo's own TypeScript, so a global `typescript` isn't needed. Start the session in this repo: the server's workspace root is where the session starts.
Its diagnostics cover only the file just edited; the typecheck hook in `.claude/settings.json` catches errors in other files.
Open files keep the content of Claude's last Edit/Write, so after a shell change (`git checkout`, `git switch`, `sed`) its hovers and diagnostics can be stale: trust `npm run typecheck`, or edit the file with the Edit tool to resync it.

Prefer LSP over Grep/Glob/Read for code navigation:

- `goToDefinition` / `goToImplementation` to jump to source
- `findReferences` to see all usages across the codebase
- `workspaceSymbol` to find where something is defined
- `documentSymbol` to list all symbols in a file
- `hover` for type info without reading the file
- `incomingCalls` / `outgoingCalls` for call hierarchy

Before renaming a function or changing its signature, use `findReferences` to find all call sites.

Use Grep/Glob only for text and pattern searches (comments, strings, config values), where LSP doesn't help.

If you suspect the server is still loading (e.g. `workspaceSymbol` finds nothing for a symbol you know exists), wait 5 seconds and retry.
After three retries, fall back to text search and say so.

After writing or editing code, check LSP diagnostics before moving on.
Fix any type errors or missing imports immediately.

## Project Structure

| Path                                                     | Purpose                                                                                                                                                                                                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                                           | Application entry point. Composes dependency layers (services, observability, Node runtime) and executes the root `gleneseo-helpers` CLI command, whose subcommands are the individual helpers.                                                                |
| `src/cli/commands/`                                      | Effect CLI command definitions (the root command plus one file per subcommand: `Command.make`, argument/flag configurations, metadata, descriptions).                                                                                                          |
| `src/cli/commands/helpers/`                              | Flag builders shared by several subcommands (e.g. `timeoutFlag` for `--timeout`), so equivalent flags keep one definition.                                                                                                                                     |
| `src/cli/command-handlers/`                              | Effect CLI command handlers containing orchestration logic, status messages, and domain error handling.                                                                                                                                                        |
| `src/cli/command-handlers/helpers/`                      | Code shared by several handlers so it keeps one definition: error reports (`catchTags` cases built with `logAndFail`), the status message writer that honors `--quiet` (`makeLogStatus`), and the Gmail Helpers' client loading (`loadGmailClient`).           |
| `src/<domain>/` (e.g. `src/google/`, `src/file-system/`) | Domain-specific services extending `Context.Service` (with associated `Layer`s), tagged errors extending `Schema.TaggedError`, and domain functions built with `Effect.fn` that need no CLI input (e.g. `locateGmailFiles`, `saveEmailFiles` in `src/gmail/`). |
| `src/helpers/`                                           | Pure utility functions (e.g. CSV formatting, sorting) and shared Schema / branded types (e.g. `FilePath`, `FolderName`, `SheetIndex`).                                                                                                                         |
| `scripts/`                                               | Standalone build scripts run with `tsx` from `package.json` scripts (e.g. `check-test-mirror.ts`, run by `npm run lint`). Plain TypeScript, not Effect; any logic worth unit testing lives in `src/` so its test can mirror the source.                        |
| `tests/unit/`                                            | Unit tests organized mirroring the `src/` directory hierarchy (e.g. `tests/unit/cli/command-handlers/`, `tests/unit/google/`, `tests/unit/helpers/`).                                                                                                          |
| `tests/support/`                                         | Test helpers shared by several test files, kept outside `tests/unit/` so the test-mirror check skips them (e.g. `google-api-fakes.ts`: fake Google responses and `failureAfter` for timeout tests).                                                            |

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (`gleneseo/gleneseo-helpers`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
