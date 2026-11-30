# Glossary

## Language

**Helper**:
A single-purpose function of the `gleneseo-helpers` tool, exposed as a top-level subcommand, e.g. `job-postings` or `gmail`.
_Avoid_: Tool (that is the whole `gleneseo-helpers` CLI), script

**Job Postings sheet**:
The Google Sheet, kept in a Google Drive folder, that tracks the user's job postings and that the `job-postings` Helper downloads.
_Avoid_: Job list, spreadsheet

**Tab**:
One of the pages inside the Job Postings sheet. The `job-postings` Helper reads a single Tab, chosen by its position, the first one by default.
_Avoid_: Sheet (that is the whole Job Postings sheet), worksheet

**Service account key file**:
The JSON credentials file that lets the `job-postings` Helper act as a Google Cloud service account when reading Google Drive and Sheets. It is either given explicitly or, by default, found in the Config directory as `job-postings.json`.
_Avoid_: Credentials, API key

**OAuth2 credentials file**:
The JSON file holding the OAuth2 credentials that let the `gmail` Helper act as the application when accessing the user's Gmail. It is not a Service account key file. It is either given explicitly or, by default, found in the Config directory as `gmail.json`.
_Avoid_: Access file, key file, service account key

**OAuth token**:
The cached result of the user consenting, in the browser, to let the `gmail` Helper read their mailbox, so later runs don't ask again. It is either given explicitly or, by default, kept in the Data directory as `gmail-token.json`.
_Avoid_: Credentials, access token file

**Email database**:
The SQLite file where the `gmail` Helper stores the emails it downloads, so later runs only fetch new messages. It is either given explicitly or, by default, kept in the Data directory as `gmail.sqlite`.
_Avoid_: Cache, inbox

**Gmail message ID**:
The ID Gmail gives each message, which the `gmail` Helper uses to tell emails apart and to find them in the Email database. It is Gmail's own identifier for the message, not the standard `Message-ID` email header, which the sender sets and which holds a different value.
_Avoid_: Message-ID (the standard email header), thread ID

**Sender**:
An email address or a domain to search for in the `from:` field of Gmail messages (e.g. `jobs@example.com` or `example.com`). The `gmail` Helper takes them with `--sender`, and the `domains` list of a Preferences file holds them.
_Avoid_: Domain (a Sender may be a full address)

**Preferences file**:
The JSON file that holds the user's job-search preferences, which the `validate-preferences` Helper checks. Its path is always given explicitly, so it has no Well-known location.
_Avoid_: Config file, settings file, prefs

**Preferences violation**:
One way in which a Preferences file breaks a rule it must follow (e.g. a missing required key or an out-of-range value), located by the path of the field it concerns. The `validate-preferences` Helper reports every violation in a file in one list, one per line.
_Avoid_: Validation error, schema error

**Medium match**:
A job posting that fits the user's preferences well enough to be worth a look: it meets at least `matchPercentages.medium` percent of the posting's requirements and has at most `matchLimits.medium` potential problems. A Medium match tolerates more problems than a High match.

**High match**:
A job posting that fits the user's preferences strongly: it meets at least `matchPercentages.high` percent of the posting's requirements and has at most `matchLimits.high` potential problems. A High match demands a higher percentage and allows fewer problems than a Medium match.

**Well-known location**:
The place a Helper looks for one of its files when the user doesn't give a path. It is the file's name inside the Config directory or the Data directory, depending on whether the file is configuration or generated data. The home of each directory comes from an environment variable when that is set to an absolute path, and otherwise falls back to a default under the user's home directory.
_Avoid_: Default path, default location

**Well-known file**:
A file that a Helper finds in a Well-known location when none is given explicitly, such as the Service account key file, the OAuth2 credentials file, the OAuth token, and the Email database.
_Avoid_: Default file

**Config directory**:
The `gleneseo-helpers` directory, under the user's configuration home, where Helpers keep their configuration files. It is shared by all Helpers.
_Avoid_: Settings folder, config folder

**Data directory**:
The `gleneseo-helpers` directory, under the user's data home, where Helpers keep the data they generate, such as the OAuth token and the Email database. It is shared by all Helpers and is separate from the Config directory.
_Avoid_: Storage folder, data folder, cache
