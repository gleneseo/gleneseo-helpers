# gleneseo-helpers

[![CI](https://github.com/gleneseo/gleneseo-helpers/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/gleneseo/gleneseo-helpers/actions/workflows/ci.yml?query=branch%3Amaster)

A CLI of Gleneseo helper commands, each exposed as a subcommand. Run `gleneseo-helpers --help` to list them.

| Subcommand                  | Description                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `job-postings`              | Downloads a Google Sheet of job postings and prints it to standard out as CSV                 |
| `gmail`                     | Downloads inbox emails into SQLite and prints them to standard out as a table                 |
| `gmail-authorize`           | Opens the browser consent page and saves the OAuth token that `gmail` uses                    |
| `gmail-label`               | Adds an existing Label to a message                                                           |
| `parse-job-posting-email`   | Parses one Job posting email and prints its Parsed postings to standard out as JSON           |
| `parse-job-postings-folder` | Parses every Job posting email in an Output directory's Emails folder into Job postings files |
| `validate-preferences`      | Checks that the Preferences file at the given path is valid JSON that follows its rules       |
| `validate-job-postings`     | Checks that the Job postings file at the given path is an array of valid Parsed postings      |
| `help`                      | Shows the application help                                                                    |

## Requirements

- Node.js `>=26.15.1 <27`
- npm `^12.2.3`
- Optional: a Docker daemon, to run the local OpenTelemetry collector (see [Docker Compose](#docker-compose)).
- For the `job-postings` subcommand: a Google Cloud service account with the Drive and Sheets APIs enabled, its JSON key file downloaded locally, and read access to the target Drive folder (share the folder with the service account's email). See [Usage](#usage).
- For the `gmail` subcommand: a Google OAuth client (Desktop app) with the Gmail API enabled, its JSON credentials file downloaded locally, and an OAuth token saved by `gmail-authorize`. See [Google OAuth client setup](#google-oauth-client-setup).

## Getting started

```sh
npm install
```

To install the `gleneseo-helpers` command locally, run `./link.sh`. It installs whatever is checked out and never runs `git pull`, so pulling the latest code is up to you. It checks that the active Node and npm satisfy `engines` in `package.json`, runs `npm ci` only when the dependencies were never installed by `npm ci` (`node_modules/.package-lock.json` is missing) or `package-lock.json` is newer than them (`./link.sh --force` always runs it), builds, makes `dist/src/index.js` executable, and runs `npm link` unless the command on your `PATH` already comes from this repo. If an unrelated `gleneseo-helpers` is on your `PATH`, it offers to remove it first. Finally it checks that `gleneseo-helpers --help` works.

Re-run `./link.sh` after any build. `npm run build` runs `clean` first, and `tsc` writes the entry point without the executable bit, so the linked command stops working until `./link.sh` restores it.

To remove it, run `./link.sh --uninstall`. It runs `npm unlink -g` for the active Node version and checks that the command is gone from your `PATH`. It leaves `node_modules/` and `dist/` alone, and refuses to remove a `gleneseo-helpers` that does not come from this repo. Run `./link.sh --help` for the usage.

## Google Cloud service account setup

The `job-postings` subcommand authenticates as a Google Cloud service account, so you need a project with the right APIs enabled and a JSON key file downloaded before you can run it.

1. In the [Google Cloud Console](https://console.cloud.google.com/), select an existing project or create a new one.
2. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) and the [Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com) for that project.
3. Go to **IAM & Admin → Service Accounts** and click **Create Service Account**. Give it a name; no project roles are required since access is granted at the Drive folder level (see step 5).
4. Open the new service account, go to the **Keys** tab, click **Add Key → Create new key**, choose **JSON**, and download it. Store this file somewhere safe outside version control — it grants access to anything shared with the service account.
5. Copy the service account's email address (looks like `<name>@<project-id>.iam.gserviceaccount.com`, visible on the service account's details page). In Google Drive, share the folder containing the Job Postings sheet with that email address, granting at least **Viewer** access.

With that done, save the key file where `job-postings` looks for it by default, or pass its path with `--key` (see [Usage](#usage)).

## Google OAuth client setup

Unlike `job-postings`, the `gmail` and `gmail-authorize` subcommands need an OAuth client rather than a service account, because they read your own mailbox. Create one once, for free:

1. In the [Google Cloud Console](https://console.cloud.google.com/), select or create a project and enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) for it.
2. Open **APIs & Services → OAuth consent screen** (or **Google Auth Platform**), click **Get started**, and choose **External** as the audience (**Internal** only for a Google Workspace mailbox that belongs to your organization).
3. Under **Audience**, add the Gmail address you will download from as a **test user**. While the app is in "Testing" status, only test users can authorize it.
4. Open **APIs & Services → Credentials → Create credentials → OAuth client ID**, choose the **Desktop app** application type, and download the JSON file.
5. Save it where `gmail` looks for it by default, or pass its path with `--credentials`:

```sh
mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/gleneseo-helpers"
mv ~/Downloads/client_secret_*.json "${XDG_CONFIG_HOME:-$HOME/.config}/gleneseo-helpers/gmail.json"
```

Treat this file as a secret.

6. Run [`gmail-authorize`](#gmail-authorize) once to approve access in your browser and save the OAuth token.

## Usage

### `job-postings`

Locates a Google Sheet in Drive by folder and file name, and prints its rows, in the order they have in the tab (minus any blank rows at the top), to standard out as CSV, so it can be redirected to a file or piped into another CLI. If the target tab has no rows, the subcommand exits with `NoTabDataError` (see [Exit codes](#exit-codes)) instead of printing a CSV.

```sh
npm start -- job-postings
```

An ASCII banner prints before the command runs, written to standard error, but only when standard error is a terminal — it's skipped when standard error is piped or redirected, as in many scripted or CI runs. Redirecting standard out alone doesn't hide it, and it never ends up in the data there. Passing `--quiet` also suppresses it. Every subcommand and the bare `gleneseo-helpers` root command print the same banner. On a terminal, the bare `gleneseo-helpers` command and the `help` subcommand animate it for about a second, with each column dropping in from above and bouncing to rest, before showing the help text; under `TERM=dumb` they print it static. The Helpers always print it static, straight away.

**Key file lookup.** If `--key` is given, that file is used and the command fails if it does not exist. Otherwise the command looks in the well-known location `gleneseo-helpers/job-postings.json` under `$XDG_CONFIG_HOME`, falling back to `~/.config` when `XDG_CONFIG_HOME` is unset, empty, or not an absolute path, and fails if no file exists there. Only regular files count. The `gleneseo-helpers` directory is shared by the other subcommands for their own configuration; `gmail` looks for its OAuth2 credentials file the same way, with `--credentials` and `gleneseo-helpers/gmail.json`.

Status messages are logged to standard error, keeping standard out free for the CSV data.

| Argument/Flag   | Description                                                   | Default                                                 |
| --------------- | ------------------------------------------------------------- | ------------------------------------------------------- |
| `--key`, `-k`   | The path to the Google service account JSON key file          | `gleneseo-helpers/job-postings.json` (Config directory) |
| `--folder`      | The Google Drive folder that contains the Job Postings sheet  | `Claude`                                                |
| `--file`        | The file name of the Job Postings sheet                       | `Job Postings`                                          |
| `--tab`, `-t`   | The 0-based position of the tab to read                       | `0`                                                     |
| `--quiet`, `-q` | Suppress the banner and status messages                       | `false`                                                 |
| `--timeout`     | Network request timeout, in seconds, for each Google API call | `5`                                                     |

For example, to read the second tab of a file named `Applications` in a folder named `2026 Search`, and redirect the CSV to `applications.csv`:

```sh
npm start -- job-postings --key ./key.json --folder "2026 Search" --file Applications --tab 1 > applications.csv
```

Or pipe it directly into another CLI application:

```sh
npm start -- job-postings | my-other-cli
```

The service account only needs read-only access — it authenticates with the `spreadsheets.readonly` and `drive.readonly` scopes.

### `gmail`

Downloads inbox emails from one or more senders (an address like `jobs@example.com`, or a whole domain like `example.com`) with the Gmail API. Each email is:

- stored in a local SQLite file, so later runs only fetch new messages,
- printed to standard out as a table, oldest first, and
- optionally saved as a plain-text file (`--output`).

```sh
npm start -- gmail [flags]
```

The subcommand only reads your mail: it never modifies or deletes it. (The token it uses is authorized with the `gmail.modify` scope, so that the [`gmail-label`](#gmail-label) Helper can add existing Labels; `gmail-authorize` is what requests it.) Status messages are logged to standard error, keeping standard out free for the table. It only uses the OAuth token saved by [`gmail-authorize`](#gmail-authorize) and never opens a browser: without a token it fails with `GmailTokenMissingError` (exit `53`) and tells you to run `gmail-authorize`.

**Senders and output.** `--sender` becomes `from:` in the Gmail search, and an email from any of the senders matches. `--output` creates the directory (and any missing parents) only when there are emails to save, and writes the files directly in it.

**File lookup.** The OAuth2 credentials file is found like the `job-postings` key file: `--credentials` if given, otherwise `gleneseo-helpers/gmail.json` in the Config directory, failing if no regular file exists there. The OAuth token and the SQLite database are generated data, so they default to `gleneseo-helpers/gmail-token.json` and `gleneseo-helpers/gmail.sqlite` in the Data directory: `$XDG_DATA_HOME`, falling back to `~/.local/share` when it is unset, empty, or not an absolute path. The token is written by `gmail-authorize`, and the database is only created after the token loads, so a run without a token doesn't leave an empty database behind.

| Flag                  | Description                                                                                                                                                                              | Default                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `--sender`, `-s`      | An email address or domain to download emails from (e.g. ziprecruiter.com); repeat for several senders; omit to download every inbox email                                               | —                                                    |
| `--credentials`, `-c` | The path to the OAuth2 credentials JSON file                                                                                                                                             | `gleneseo-helpers/gmail.json` (Config directory)     |
| `--database`, `-d`    | The SQLite file to write emails to                                                                                                                                                       | `gleneseo-helpers/gmail.sqlite` (Data directory)     |
| `--token`, `-t`       | Where the OAuth token is saved by `gmail-authorize` and read by `gmail` and `gmail-label`                                                                                                | `gleneseo-helpers/gmail-token.json` (Data directory) |
| `--output[=dir]`      | Also save each email as `<Gmail message ID> - <subject>.txt` (`.html` if it has only an HTML body) in a directory, including emails already in the database; give it as `--output=<dir>` | off; `output` when the flag has no directory         |
| `--quiet`, `-q`       | Suppress the banner and status messages                                                                                                                                                  | `false`                                              |
| `--timeout`           | Network request timeout, in seconds, for each Gmail API call                                                                                                                             | `10`                                                 |

For example:

```sh
# Every email in the inbox
npm start -- gmail

# Several senders at once, also saving each email to files in output/
npm start -- gmail --sender linkedin.com --sender ziprecruiter.com --output

# A single address, saving files to a chosen directory
npm start -- gmail --sender jobs@example.com --output=./emails
```

Before the first run, and whenever Google rejects an expired authorization (the error tells you to), run [`gmail-authorize`](#gmail-authorize).

Saved files have `From`, `To`, `Subject`, `Received`, and `Gmail-Message-ID` headers followed by the plain-text body. HTML-only emails keep their HTML body and put the same headers in HTML comments at the top of the file, with any `--` in a header value separated (`- -`) so it can't end the comment. Files are written as UTF-8, and HTML files start with a UTF-8 byte order mark so browsers decode them correctly even when the email's HTML declares another charset (e.g. `iso-8859-1`). Control characters other than tab, newline, and carriage return are stripped (so a saved email can't contain terminal escape sequences or NUL bytes), and line breaks in header values are collapsed.

Each file is named `<Gmail message ID> - <subject>.txt` (or `.html`), e.g. `18c3f2a9b7d4e1f0 - Hello.txt`, with `<subject>` cleaned and truncated as above and shown as `(no subject)` when nothing usable remains. The message ID makes every name unique, so two emails that share a subject get distinct names with no extra suffix. Because Gmail doesn't guarantee its IDs increase over time, files list roughly oldest first but not exactly. Re-running into a folder from an earlier version leaves those older files in place (nothing is renamed or deleted), so save into a fresh output directory to avoid mixing the two naming schemes.

### `validate-preferences`

Reads the Preferences file at the given path and checks that it contains valid JSON that follows every rule of the Preferences format, printing a status message when it does. Status messages go to standard error, as does the banner, so a successful run prints nothing to standard out. The path is a required argument and has no well-known location, so it must always be given.

```sh
npm start -- validate-preferences ./preferences.json
```

[`preferences.example.json`](preferences.example.json) is a Preferences file that follows every rule:

```json
{
  "resume": "/path/to/resume.json",
  "outputHome": "~/job-tracking",
  "processedLabel": "Professional/Jobs",
  "profile": { "personalFacts": [] },
  "matchPercentages": { "medium": 60, "high": 80 },
  "matchLimits": { "medium": 4, "high": 2 },
  "senders": ["linkedin.com", "alerts@ziprecruiter.com"],
  "minimumSalary": { "hourly": 85, "yearly": 180000 },
  "blacklist": ["Example Corp"],
  "aliases": [{ "name": "Example Corp", "aliases": ["Example Corp, Inc."] }],
  "ignoredTitles": ["Engineering Manager"],
  "blacklistReasons": [
    "AI company",
    "Crypto",
    "Data engineering",
    "Defense",
    "High traffic",
    "JVM",
    "Rust"
  ],
  "ignoredTitleReasons": ["Wrong discipline"],
  "automaticLow": ["blockchain"],
  "inStateTooFar": ["San Francisco"]
}
```

The rules match job-tracking's `/validate-preferences` skill:

- **Keys.** Every key above is required except `outputHome` and `processedLabel`, and so are `profile.personalFacts`, `medium` and `high` in `matchPercentages` and `matchLimits`, `hourly` and `yearly` in `minimumSalary`, and `name` and `aliases` in each `aliases` group. No other key is allowed, at any level.
- **Strings.** Every string is trimmed: no leading or trailing whitespace, and words separated by single whitespace characters, so an empty string fails. Each kind of string also has a pattern and a maximum length:

  | Kind          | Values                                                 | Pattern                                                          | Max length |
  | ------------- | ------------------------------------------------------ | ---------------------------------------------------------------- | ---------- |
  | Resume path   | `resume`                                               | ends in `.json`                                                  | 255        |
  | Output home   | `outputHome`                                           | starts with `/` or `~/`, or is exactly `~`                       | 255        |
  | Gmail Label   | `processedLabel`                                       | none                                                             | 225        |
  | Personal fact | `profile.personalFacts[]`                              | none                                                             | 200        |
  | Sender        | `senders[]`                                            | `^([a-z0-9._+-]+@)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$` | 100        |
  | Company name  | `blacklist[]`, `aliases[].name`, `aliases[].aliases[]` | `^[A-Za-z0-9][A-Za-z0-9 &+,.'()-]*$`                             | 80         |
  | Title         | `ignoredTitles[]`                                      | `^[A-Za-z0-9.][A-Za-z0-9 +#.-]*$`                                | 60         |
  | Topic         | `automaticLow[]`                                       | `^[A-Za-z0-9.][A-Za-z0-9 +#./-]*$`                               | 40         |
  | City          | `inStateTooFar[]`                                      | `^[A-Za-z][A-Za-z .'-]*$`                                        | 30         |
  | Reason        | `blacklistReasons[]`, `ignoredTitleReasons[]`          | none                                                             | 30         |

  The Sender pattern applies to `senders` only; `gmail --sender` takes any non-empty Sender.

- **Numbers.** All are integers: `matchPercentages` values from 1 to 100, `matchLimits` values from 0 to 10, `minimumSalary.hourly` at least 50, and `minimumSalary.yearly` at least 104000.
- **Lists.** `senders` and each group's `aliases` have at least one entry; every other list may be empty.
- **Values that relate to each other**, each reported at the value named first:
  - No list repeats an entry, ignoring case: `senders`, `blacklist`, `ignoredTitles`, `blacklistReasons`, `ignoredTitleReasons`, `automaticLow`, `inStateTooFar` and `profile.personalFacts`. Each later repeat is reported.
  - A name belongs to one alias group: across all of `aliases`, no group name or alias appears twice, ignoring case, and a group's own name is not one of its aliases.
  - `matchPercentages/medium` is less than `matchPercentages/high`, and `matchLimits/high` is less than `matchLimits/medium`.
  - `minimumSalary/yearly` is at least `minimumSalary/hourly` times 2080 (52 weeks of 40 hours).

  These rules skip a value whose type is already wrong, so it is reported once.

Only the format of the values is checked: the Helper never looks for the `resume` file or the `outputHome` directory, and never asks Gmail whether the `processedLabel` Label exists. The tools that use those values check them.

A missing or unreadable file fails with `PreferencesFileReadError` (exit `70`), a file that is not valid JSON fails with `PreferencesFileParseError` (exit `71`), and a file that breaks any rule fails with `PreferencesViolationsError` (exit `72`); see [Exit codes](#exit-codes). Every violation in the file is reported in the same run, after the error message, one per line as `<file>: <location> <message>`. The location is the keys and indexes joined by `/`, or `(root)` for the top level, and the lines are sorted by location:

```text
❌ Preferences file [./preferences.json] breaks the Preferences rules. Fix each value listed below and try again.
./preferences.json: blacklist/1 Repeats blacklist/0 ("Acme"), ignoring case
./preferences.json: matchPercentages/medium Expected a value between 1 and 100
./preferences.json: resume Missing key
```

Pass `--quiet`/`-q` to suppress the banner and status messages, leaving only error output; the violations still print.

| Flag            | Description                             | Default |
| --------------- | --------------------------------------- | ------- |
| `--quiet`, `-q` | Suppress the banner and status messages | `false` |

### `validate-job-postings`

Reads the Job postings file at the given path, a JSON file holding an array of Parsed postings such as the one job-tracking merges from many Job posting emails, and checks that every Parsed posting follows the Parsed posting schema that `parse-job-posting-email` uses. An empty array (`[]`) is valid. When the file is valid, the Helper prints a status message. Status messages go to standard error, as does the banner, so a successful run prints nothing to standard out. The path is a required argument and has no well-known location, so it must always be given.

```sh
npm start -- validate-job-postings ./job-postings.json
```

Each Parsed posting must have exactly the fields `parse-job-posting-email` prints: `title`, `url` (an absolute URI), `company`, `subject`, `receivedAt` (an RFC 3339 date-time such as `2026-12-02T16:04:14.000Z`) and `location` as strings; `lowSalary`, `hybrid`, `remote`, `inOffice`, `outOfState`, `inStateTooFar`, `ignoredTitle` and `blacklisted` as booleans; and, optionally, `salary` as a string. Every field but `salary` is required, `blacklisted` included, and no other field is allowed.

A missing or unreadable file fails with `JobPostingsFileReadError` (exit `90`), a file that is not valid JSON fails with `JobPostingsFileParseError` (exit `91`), and a file whose top level is not an array, or whose Parsed postings break the schema, fails with `JobPostingsViolationsError` (exit `92`); see [Exit codes](#exit-codes). Every violation in the file is reported in the same run, after the error message, one per line as `<file>: <location> <message>`. The location is the index and field joined by `/`, or `(root)` for the top level, and there is no limit on how many are listed:

```text
❌ Job postings file [./job-postings.json] breaks the Parsed posting schema. Fix each value listed below and try again.
./job-postings.json: 0/title Missing key
./job-postings.json: 1/extra Expected no excess property
./job-postings.json: 2/url Expected an absolute URI
```

Pass `--quiet`/`-q` to suppress the banner and status messages, leaving only error output; the violations still print.

| Flag            | Description                             | Default |
| --------------- | --------------------------------------- | ------- |
| `--quiet`, `-q` | Suppress the banner and status messages | `false` |

### `parse-job-posting-email`

Reads one Job posting email (a `.txt` or `.html` file saved by `gmail`), works out which job site sent it, and prints its Parsed postings to standard out as one line of compact JSON: an array, even for one posting or none, followed by a newline. It needs the Preferences file, which is checked against every Preferences rule first, and the Job postings CSV that `job-postings` prints. The banner and status messages go to standard error, so the output can be piped straight into `jq`:

```sh
npm start -- parse-job-posting-email "./emails/18c3f2a9b7d4e1f0 - Software Engineer.txt" ./preferences.json ./job-postings.csv | jq '.[].title'
```

The three paths are required positional arguments, in this order. Each must name an existing file: a missing path or a directory is refused before anything is read.

| Argument/Flag      | Description                                                                                                  | Default |
| ------------------ | ------------------------------------------------------------------------------------------------------------ | ------- |
| `email-file`       | The path to the Job posting email file (`.txt` or `.html`) saved by the gmail Helper                         | —       |
| `preferences-file` | The path to the Preferences file                                                                             | —       |
| `job-postings-csv` | The path to the Job postings CSV, as printed by `job-postings`; companies are read from its `Company` column | —       |
| `--quiet`, `-q`    | Suppress the banner and status messages                                                                      | `false` |

The email is routed by its sender, the `From` header of a `.txt` file or the `From` comment of an `.html` file, to the parser of the first job site whose domain the sender contains:

- ZipRecruiter (`ziprecruiter.com`)
- LinkedIn (`linkedin.com`)
- Wellfound (`wellfound.com`): a workplace label at the start of the location, such as `Hybrid, Los Angeles`, sets the workplace flag and is removed from the location. Without one, a posting found by a `Remote Only` search is remote, unless it is promoted
- YC Work at a Startup (`ycombinator.com`)
- Built In (`builtin.com`)

An `.html` file's headers are only the comments at its top, as `gmail` writes them; comments inside the email's own HTML are ignored. An `.html` file without a `From` comment goes to the Built In parser when it contains `builtin.com`. Without a `Subject` comment, the subject is the file name without its extension and its `<Gmail message ID> - ` prefix; without a `Received` comment, the received time is the current time. A `.txt` file has no such fallbacks: one with Parsed postings must have `Subject` and `Received` headers.

The Job postings CSV is read as CSV: quoted fields, `""` escapes and line breaks inside quotes work, a leading byte order mark is ignored, and rows may be shorter or longer than the header, as `job-postings` prints them. Fully blank lines are skipped silently. The companies are in the column whose header cell is exactly `Company` (case-sensitive, untrimmed); its position doesn't matter. Each data row's cell is taken as is, since Blacklisting ignores case and spacing. A header with no data rows is valid and names no companies. A row whose `Company` cell is missing, empty or only whitespace is skipped, and a status message on standard error warns about it, such as `⚠️ Row [42] of Job postings CSV [path] has no company name; skipping it.` The row number is the line the row starts on, counting from 1 at the file's first line, blank lines included. `--quiet` hides these warnings, and they never change the exit code or standard out.

Each Parsed posting has these keys, always in this order. Non-ASCII text such as accented company names is printed as is.

- `title`, `url` and `company`: as the email shows them
- `subject` and `receivedAt`: the email's subject and received time
- `lowSalary`: whether the whole salary range is below `minimumSalary.hourly` for `/hr` pay, or `minimumSalary.yearly` otherwise. A range that reaches the minimum isn't low, and neither is a missing salary
- `hybrid`, `remote` and `inOffice`: from a `(Hybrid)`, `(Remote)` or `(On-site)` label, or `remote` from the word "remote" in the location
- `outOfState`: whether the location names a US state other than California: the last comma-separated part that is a two-letter code or a full state name, ignoring parentheses
- `inStateTooFar`: whether a California or state-less location's city, the text before its first comma, is in `inStateTooFar`, ignoring case
- `ignoredTitle`: whether the title contains any entry of `ignoredTitles`, ignoring case
- `salary`: only when the email shows one
- `location`: `Unspecified` when the email gives none. When it lists several, such as `Remote or Washington, USA`, one is chosen: a remote one, then a hybrid one in Los Angeles, then an in-office one in Los Angeles, otherwise the first one listed
- `blacklisted`: whether the company is named in the Job postings CSV's `Company` column or the Preferences file's `blacklist`, or shares an alias group with such a name (groups that overlap chain together). Names are compared whole, ignoring case and spacing, so `Meta` doesn't match `Metabase`.

```json
[
  {
    "title": "Senior Engineer",
    "url": "https://www.linkedin.com/comm/jobs/view/1/",
    "company": "Acme",
    "subject": "Software Engineer",
    "receivedAt": "2026-12-02T16:04:14.000Z",
    "lowSalary": false,
    "hybrid": false,
    "remote": true,
    "inOffice": false,
    "outOfState": false,
    "inStateTooFar": false,
    "ignoredTitle": false,
    "salary": "$150K - $200K/yr",
    "location": "Los Angeles, CA (Remote)",
    "blacklisted": false
  }
]
```

An email from a known sender with no postings prints `[]` and exits `0`, with a status message saying so. A Built In email can lose a posting card to markup the parser doesn't expect, so the Helper also counts its Job links separately from the parsing: `<a>` tags whose link contains `builtin.com/job/`, ignoring case, with the slashes written plainly or URL-encoded inside a click tracker, even more than once (`%2F`, `%252F`). This match is looser than the parser's, so a link the parser misses is counted too. When there are more Job links than Parsed postings, it still prints the Parsed postings and exits `0`, but its status message is a warning with both counts, such as `⚠️ Found 0 Parsed postings in email file [path], but it has 1 Job link. Some postings may have been dropped; report it as a bug.` Emails from other senders aren't checked, and `--quiet` hides the warning like any other status message. When the Helper can't produce a valid result it writes an error message, prints nothing to standard out and exits with its own code (see [Exit codes](#exit-codes)): `PreferencesFileReadError`, `PreferencesFileParseError` or `PreferencesViolationsError` for the Preferences file, with the same messages as `validate-preferences`; `EmailFileReadError` or `JobPostingsCsvReadError` for a file that can't be read; `JobPostingsCsvParseError` for a Job postings CSV that is malformed CSV, such as one with an unterminated quote; `MissingCompanyColumnError` for a Job postings CSV that is empty or has no header cell exactly `Company`; `DuplicateCompanyColumnsError` for one with more than one; `UnsupportedEmailFileTypeError` for an email file that isn't `.txt` or `.html`, checked before the file is read; `UnknownSenderError` for a sender no parser handles; `MissingEmailHeaderError` for a `.txt` email with Parsed postings but no `Subject` or `Received` header; and `ParsedPostingSchemaError` when a Parsed posting fails the Parsed posting schema, which mirrors job-tracking's job postings schema, followed by its first ten violations.

### `parse-job-postings-folder`

Parses every Job posting email in the Emails folder of an Output directory (the `.txt` and `.html` files saved by `gmail`) and writes job-tracking's Job postings files into the Output directory's `json-output` folder, byte for byte as job-tracking's `parse_postings.py` writes them.

It first checks its inputs, in this order, and stops at the first that fails: the Output directory must be an existing folder, it must hold an `emails` folder (its Emails folder), the Job postings CSV must be an existing file that reads without error, and the Preferences file must be valid JSON that follows every Preferences rule. A path that is missing, of the wrong kind or unreadable fails with its own error message and exit code (see [Exit codes](#exit-codes)): `OutputDirectoryNotFoundError`, `EmailsFolderNotFoundError` or `JobPostingsCsvNotFoundError`. The Job postings CSV is then read as `parse-job-posting-email` reads it, with the same errors and warnings. The Preferences file is checked last and fails with `PreferencesFileReadError`, `PreferencesFileParseError` or `PreferencesViolationsError`, with the same messages as `validate-preferences`, listing every Preferences violation in one run.

It then parses every regular file in the Emails folder, in order of their names by Unicode code point, exactly as `parse-job-posting-email` parses one email. Subfolders are ignored. An email it can't use never stops the run: it is skipped and recorded as a Parser issue, as job-tracking does. A file that isn't `.txt` or `.html`, or whose sender no parser handles, is an `unrecognized email format`; any other parsing failure, such as an unreadable file, a file that isn't valid UTF-8 or a missing required header, is a `parser error`; and Parsed postings that break the Parsed posting schema are `postings fail the schema`. An email from a known sender with no Parsed postings is recorded as `no postings found` but still counts, adding nothing. The Parsed postings of all emails are combined in that order, and the Helper writes, all named with one local `YYYY-MM-DD-HH-MM-SS` timestamp:

- `json-output/job-postings-<timestamp>.json`: every Parsed posting
- `json-output/job-postings-<flag>-<timestamp>.json`: one Flag file for each of `lowSalary`, `hybrid`, `remote`, `inOffice`, `outOfState`, `inStateTooFar`, `ignoredTitle` and `blacklisted`, in that order, holding the Parsed postings with that Flag set
- `json-output/job-postings-eligible-<timestamp>.json`: the Eligible file. A Parsed posting is Eligible when it is not Blacklisted, has no ignored title and no low salary, and is remote or else neither out of state nor in state too far.

Before writing them it removes any `parser-output/issues.md` left by an earlier run. When there are Parser issues it then writes `parser-output/issues.md`, creating `parser-output` only when it is missing, as job-tracking does: `# Parser issues`, a blank line, then one `<n>. <kind>: <file name>: <detail>` line per Parser issue, in email order. The details of `unrecognized email format` and `no postings found` lines match job-tracking's exactly (`unsupported file type .eml`, `unsupported file type (none)`, `no parser for sender 'Jobs <jobs@example.com>'` with the sender written as Python's `repr()`, or `recognized sender, but nothing was parsed`); the other kinds use the Helper's own wording. With no Parser issues there is no `parser-output` folder. Parser issues never make the Helper fail.

Every file keeps the combined order and is written even when empty, as `[]`. The JSON has a 2-space indent, non-ASCII characters as they are, a trailing newline and the keys in the order `parse-job-posting-email` prints. The Helper creates `json-output` only when it is missing, and never creates the Output directory. A folder it cannot create, or a file it cannot write or remove, in the Output directory fails with `OutputDirectoryWriteError`. It prints nothing to standard out. Status messages on standard error report each email's count of Parsed postings, each Parser issue as it is found, and each file written with its count; `--quiet` hides them and the Banner, but never an Error message.

```sh
npm start -- parse-job-postings-folder --output-directory ./output --preferences-file ./preferences.json --job-postings-csv ./job-postings.csv
```

The three paths are required named flags.

| Flag                 | Description                                                                                                                      | Default |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `--output-directory` | The path to the Output directory, an existing folder that holds the `emails` folder with the Job posting emails saved by `gmail` | —       |
| `--preferences-file` | The path to the Preferences file                                                                                                 | —       |
| `--job-postings-csv` | The path to the Job postings CSV, as printed by `job-postings`                                                                   | —       |
| `--quiet`, `-q`      | Suppress the banner and status messages                                                                                          | `false` |

### Running the compiled CLI

`npm start` runs the CLI from source via `tsx`, with no build step. To run the compiled output instead:

```sh
npm run build:tsc
node dist/src/index.js job-postings --key ./key.json
```

The package also declares a `gleneseo-helpers` bin pointing at that same compiled entry point (`dist/src/index.js`), so once it's built, either `npm link` or `npm install -g .` exposes it as a `gleneseo-helpers` command:

```sh
npm run build:tsc
npm link
gleneseo-helpers job-postings --key ./key.json
```

All flags from the table above work the same way regardless of how the CLI is invoked.

### `gmail-authorize`

Authorizes: opens your browser to a Google consent page and saves the OAuth token that `gmail` uses. It always asks for consent and overwrites any existing token, so rerunning it is the way to re-authorize. A failed or timed-out attempt leaves an existing token untouched.

```sh
npm start -- gmail-authorize [flags]
```

Choose the test user, click **Advanced → Go to <app name> (unsafe)** past the "Google hasn't verified this app" warning (expected, since you created the app), and approve access to read and modify your mail (the `gmail.modify` scope, which lets Helpers add existing Labels to messages but not permanently delete mail or send mail) before `--timeout` runs out. While the consent screen is in "Testing" status, Google expires the token after about 7 days; run `gmail-authorize` again to re-authorize.

The OAuth2 credentials file is found as for `gmail`.

A token saved before this scope change only has read access, so rerun `gmail-authorize` once to get one that can add Labels.

Status messages, including the final `✅ Saved OAuth token to [path].` line, go to standard error; nothing is printed to standard out. The Data directory is created if needed and the token is saved with owner-only permissions.

| Flag                  | Description                                                                               | Default                                              |
| --------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `--credentials`, `-c` | The path to the OAuth2 credentials JSON file                                              | `gleneseo-helpers/gmail.json` (Config directory)     |
| `--token`, `-t`       | Where the OAuth token is saved by `gmail-authorize` and read by `gmail` and `gmail-label` | `gleneseo-helpers/gmail-token.json` (Data directory) |
| `--quiet`, `-q`       | Suppress the banner and status messages                                                   | `false`                                              |
| `--timeout`           | How long to wait, in seconds, for you to approve in the browser consent page              | `300`                                                |

### `gmail-label`

Adds an existing user-created Gmail label (a Label) to one message, given its Gmail message ID (the one in the file names `gmail --output` saves). Adding a Label the message already has succeeds, so rerunning the command is safe. It never creates a Label: the Label must already exist in Gmail, and is matched by its full name, exactly and case-sensitively (e.g. `Professional/Jobs`). Gmail's built-in labels such as `INBOX` or `STARRED` are not Labels.

```sh
npm start -- gmail-label <gmail-message-id> <label> [flags]
```

The OAuth2 credentials file is found as for `gmail`. Like `gmail`, it only uses the OAuth token saved by [`gmail-authorize`](#gmail-authorize) and never opens a browser. The token needs the `gmail.modify` scope; a token saved before that scope was requested fails with `GmailInsufficientScopeError` (exit `57`), which tells you to delete the token file and run `gmail-authorize` again. The `Loading OAuth token [...] with OAuth2 credentials file [...]` and `Added Label "<label>" to message <id>` status messages go to standard error; nothing is printed to standard out.

| Flag                  | Description                                                                               | Default                                              |
| --------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `--credentials`, `-c` | The path to the OAuth2 credentials JSON file                                              | `gleneseo-helpers/gmail.json` (Config directory)     |
| `--token`, `-t`       | Where the OAuth token is saved by `gmail-authorize` and read by `gmail` and `gmail-label` | `gleneseo-helpers/gmail-token.json` (Data directory) |
| `--quiet`, `-q`       | Suppress the banner and status messages                                                   | `false`                                              |
| `--timeout`           | Network request timeout, in seconds, for each Gmail API call                              | `10`                                                 |

### Exit codes

Each domain error a subcommand can fail with exits with its own code, so scripts can distinguish failure causes without parsing the printed message. These error messages still print with `--quiet`:

| Exit code | Error                           | Meaning                                                                                     |
| --------- | ------------------------------- | ------------------------------------------------------------------------------------------- |
| `0`       | —                               | Success.                                                                                    |
| `1`       | —                               | Unexpected failure not covered by the codes below.                                          |
| `10`      | `FolderSearchError`             | The Drive folder search request failed.                                                     |
| `11`      | `FolderNotFoundError`           | No folder matched `--folder`.                                                               |
| `12`      | `DuplicateFoldersFoundError`    | More than one folder matched `--folder`.                                                    |
| `13`      | `MissingFolderIdError`          | The matched folder is missing an ID.                                                        |
| `20`      | `FileSearchError`               | The Drive file search request failed.                                                       |
| `21`      | `FileNotFoundError`             | No file matched `--file` in the resolved folder.                                            |
| `22`      | `DuplicateFilesFoundError`      | More than one file matched `--file`.                                                        |
| `23`      | `MissingFileIdError`            | The matched file is missing an ID.                                                          |
| `30`      | `TabsFetchError`                | Fetching the file's tabs failed.                                                            |
| `31`      | `InvalidTabIndexError`          | `--tab` is outside the range of available tabs.                                             |
| `32`      | `TabValuesFetchError`           | Fetching the target tab's values failed.                                                    |
| `33`      | `NoTabDataError`                | The target tab does not contain any rows.                                                   |
| `40`      | `KeyFileNotFoundError`          | No key file exists at the given or well-known path.                                         |
| `41`      | `CredentialsFileNotFoundError`  | No OAuth2 credentials file exists at the given or well-known path.                          |
| `42`      | `CredentialsReadError`          | The OAuth2 credentials file is not a valid OAuth client file.                               |
| `43`      | `KeyFileReadError`              | The key file is not a valid service account key file.                                       |
| `50`      | `GmailAuthError`                | Authorizing with Gmail, or reading or saving the OAuth token, failed.                       |
| `51`      | `GmailListError`                | Searching Gmail for matching messages failed.                                               |
| `52`      | `GmailFetchError`               | Fetching or parsing a message failed.                                                       |
| `53`      | `GmailTokenMissingError`        | The OAuth token file doesn't exist; run `gmail-authorize`.                                  |
| `54`      | `GmailLabelNotFoundError`       | No Gmail label has the given name; `gmail-label` never creates Labels.                      |
| `55`      | `GmailBuiltInLabelError`        | The name is a built-in Gmail label such as `INBOX`; only user-created Labels are supported. |
| `56`      | `GmailMessageNotFoundError`     | Gmail has no message with the given ID, or the ID is malformed.                             |
| `57`      | `GmailInsufficientScopeError`   | The OAuth token lacks the `gmail.modify` scope; delete it and run `gmail-authorize`.        |
| `58`      | `GmailLabelRequestError`        | Adding a Label to the message failed for another reason.                                    |
| `59`      | `GmailLabelListError`           | Listing the Gmail labels to find the Label failed.                                          |
| `60`      | `EmailStoreError`               | Reading or writing the SQLite email database failed.                                        |
| `61`      | `EmailFilesWriteError`          | Writing the email files failed.                                                             |
| `70`      | `PreferencesFileReadError`      | The Preferences file does not exist or could not be read.                                   |
| `71`      | `PreferencesFileParseError`     | The Preferences file does not contain valid JSON.                                           |
| `72`      | `PreferencesViolationsError`    | The Preferences file breaks one or more Preferences rules.                                  |
| `80`      | `EmailFileReadError`            | The Job posting email file could not be read.                                               |
| `81`      | `UnsupportedEmailFileTypeError` | The Job posting email file is neither a `.txt` nor an `.html` file.                         |
| `82`      | `UnknownSenderError`            | No parser handles the Job posting email's sender.                                           |
| `83`      | `JobPostingsCsvReadError`       | The Job postings CSV could not be read.                                                     |
| `84`      | `ParsedPostingSchemaError`      | A Parsed posting failed the Parsed posting schema.                                          |
| `85`      | `MissingEmailHeaderError`       | A `.txt` Job posting email with Parsed postings has no `Subject` or `Received` header.      |
| `86`      | `JobPostingsCsvParseError`      | The Job postings CSV is malformed CSV, such as one with an unterminated quote.              |
| `87`      | `MissingCompanyColumnError`     | The Job postings CSV is empty or only blank lines, or its header has no `Company` cell.     |
| `88`      | `DuplicateCompanyColumnsError`  | The header row of the Job postings CSV has more than one `Company` cell.                    |
| `90`      | `JobPostingsFileReadError`      | The Job postings file does not exist or could not be read.                                  |
| `91`      | `JobPostingsFileParseError`     | The Job postings file does not contain valid JSON.                                          |
| `92`      | `JobPostingsViolationsError`    | The Job postings file breaks the Parsed posting schema.                                     |
| `93`      | `OutputDirectoryWriteError`     | A folder in the Output directory could not be created, or a file in it written or removed.  |
| `100`     | `EmailsFolderNotFoundError`     | The Output directory holds no `emails` folder (its Emails folder), or it cannot be read.    |
| `101`     | `OutputDirectoryNotFoundError`  | The Output directory is not an existing folder, or cannot be read; it is never created.     |
| `102`     | `JobPostingsCsvNotFoundError`   | The Job postings CSV is not an existing file, or cannot be read.                            |
| `130`     | —                               | Interrupted (e.g. `Ctrl+C`).                                                                |

A request that exceeds `--timeout` fails with the same error and exit code its underlying call would otherwise use (e.g. a folder search that times out is a `FolderSearchError`, exit `10`, and a Gmail message fetch that times out is a `GmailFetchError`, exit `52`) — timing out doesn't introduce a separate code. The same holds for the `gmail-authorize` consent wait bounded by its `--timeout`, which fails with `GmailAuthError`, exit `50`.

## Scripts

| Script                   | Description                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| `npm run build`          | Clean, check formatting, lint, compile, and test.                                         |
| `npm run build:tsc`      | Compile TypeScript.                                                                       |
| `npm run typecheck`      | Type-check without emitting output files (only updates the incremental cache in `dist/`). |
| `npm start`              | Run the CLI.                                                                              |
| `npm run start:env`      | Run the CLI with `.env.example` loaded, exporting traces to the local `otel-collector`.   |
| `npm test`               | Run the unit tests.                                                                       |
| `npm run test:coverage`  | Run the unit tests with coverage.                                                         |
| `npm run lint`           | Run ESLint.                                                                               |
| `npm run prettier:check` | Check formatting.                                                                         |
| `npm run prettier:write` | Apply formatting.                                                                         |
| `npm run clean`          | Remove build and coverage output.                                                         |

## Testing

The unit tests live in `tests/unit/**/*.test.ts`, mirroring the `src/` hierarchy. They are pure and fast, with no external dependencies, so no test command needs Docker.

### Coverage

Coverage is configured in `vitest.config.ts` and measured over everything the unit tests exercise in `src`, against a 100% threshold.

Only `npm run test:coverage` (and `npm run build`, which calls it) collects coverage and enforces the threshold. Plain `npm test` does not, so a green `npm test` is not a guarantee that `npm run build` will pass.

## Docker Compose

`docker-compose.yml` provisions a local OpenTelemetry collector for development.

### Start services

```sh
docker compose up
```

Add `-d` to run in the background:

```sh
docker compose up -d
```

### Stop services

```sh
docker compose down
```

### Services

- **otel-collector** — [`grafana/otel-lgtm`](https://github.com/grafana/docker-otel-lgtm), an all-in-one OpenTelemetry collector plus Grafana, Prometheus, Loki, and Tempo. Exposes the OTLP gRPC receiver on `localhost:4317` (override with `OTEL_COLLECTOR_GRPC_PORT`), the OTLP HTTP receiver on `localhost:4318` (override with `OTEL_COLLECTOR_HTTP_PORT`), and the Grafana UI on `localhost:3000` (override with `OTEL_GRAFANA_PORT`, login `admin` / `admin`).

Override any of these by setting environment variables in your shell or in a `.env` file next to `docker-compose.yml`.

Data is persisted to `.data/otel-lgtm` on the host, so it survives container restarts. Delete that directory to reset the collector to a clean state.

### Sending traces to the local collector

The CLI's spans (see [`Effect.withSpan`](https://effect.website)) only export once the standard OpenTelemetry environment variables point at a collector; otherwise tracing is a no-op. With `otel-collector` running, point the CLI at it using one of:

- `npm run start:env` — loads [`.env.example`](.env.example) directly via Node's `--env-file` flag, no setup required:

  ```sh
  npm run start:env -- job-postings --key ./key.json
  ```

- Your own `.env` — copy `.env.example` to `.env` (customize it if your collector isn't on the defaults), then load it the same way:

  ```sh
  cp .env.example .env
  npx tsx --env-file=.env src/index.ts job-postings --key ./key.json
  ```

- Inline environment variables:

  ```sh
  OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 OTEL_TRACES_EXPORTER=otlp npm start -- job-postings
  ```

Traces show up in Grafana at [http://localhost:3000](http://localhost:3000) under the Tempo data source (Explore → Tempo → search by service name).

## Updating dependencies

Effect packages (`effect`, `@effect/*`) are bumped with the `/check-effect-update` Claude Code skill, which reads the changelog for every release in between, flags breaking changes, then applies and verifies the bump. After an Effect bump, check out the matching tag (e.g. `effect@4.1.3`) in the local Effect source clone described in [AGENTS.md](./AGENTS.md) so it stays in step with the installed version.

For everything else, after any bump run `npm run build` (formatting, lint, typecheck, coverage). Some packages must move together or stay put:

- **`vitest` and `@vitest/coverage-v8`** — keep them on the same version; the coverage package peers on the exact vitest version.
- **`@commitlint/cli` and `@commitlint/config-conventional`** — update as a pair.
- **`prettier`** — pinned to an exact version so formatting output doesn't change unexpectedly. Bump it deliberately and run `npm run prettier:check`.
- **`@types/node`** — stay on the `26.x` line to match the Node 26 runtime.
- **`typescript`** — stay on 6.x until `typescript-eslint` supports 7 and `effect-language-service patch` (run by `npm install`'s `prepare` script) is confirmed to work with it.
- **`googleapis`** — the automated tests don't call Google, so after a bump run the CLI against a real sheet (`npm start -- job-postings`) to confirm authentication and the Drive and Sheets calls still work.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). See [AGENTS.md](./AGENTS.md) for details.
