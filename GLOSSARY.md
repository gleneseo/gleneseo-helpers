# gleneseo-helpers

The `gleneseo-helpers` CLI, which downloads the user's job postings and Gmail emails, parses job posting emails and checks their job-search preferences and Job postings files. It exists so those tasks can be run from the command line and scripted.

## Language

### Helpers

**Helper**:
A single-purpose function of the `gleneseo-helpers` tool, exposed as a top-level subcommand, e.g. `job-postings` or `gmail`. The bare `gleneseo-helpers` command and `help` only show what is available, so neither is a Helper.
_Avoid_: Tool (that is the whole `gleneseo-helpers` CLI), script

**User**:
The person who runs the Helpers and whose job postings, emails and preferences they handle.
_Avoid_: Job seeker

### Output

**Status message**:
A line a Helper writes to say what it is doing or has done, which `--quiet` suppresses. The data a Helper produces, such as the CSV or the table, is not a Status message, and neither is an error message.
_Avoid_: Progress message, status line

**Error message**:
The `❌` line a Helper writes to standard error when it stops because of a failure, saying what went wrong and what to do about it. `--quiet` never suppresses it. It is neither a Status message nor data a Helper produces.
_Avoid_: Error report, error log

**Banner**:
The decorative ASCII art that `gleneseo-helpers` writes to standard error before it runs. It appears only when standard error is a terminal, so there is none when that goes to a file or a pipe. It is neither a Status message nor data a Helper produces, and a Helper's `--quiet` suppresses it along with Status messages. The bare `gleneseo-helpers` command and `help` have no `--quiet`, so they always show it on a terminal, animated for about a second (each column drops in and bounces to rest) before the help text, or static when `TERM=dumb`. The Helpers print it static.
_Avoid_: Logo, header, splash

### Job postings

**Job Postings sheet**:
The Google Sheet, kept in a Google Drive folder, that tracks the user's job postings and that the `job-postings` Helper downloads.
_Avoid_: Job list, spreadsheet

**Tab**:
One of the pages inside the Job Postings sheet. The `job-postings` Helper reads a single Tab, chosen by its position, the first one by default.
_Avoid_: Sheet (that is the whole Job Postings sheet), worksheet

**Duplicate**:
One of two or more Google Drive folders, or spreadsheet files in one folder, whose name matches the name a Helper searched for, which must be unique. A Helper stops when it finds Duplicates, because it can't tell which one is meant.
_Avoid_: Match, conflict, collision

**Service account key file**:
The JSON credentials file that lets the `job-postings` Helper act as a Google Cloud service account when reading Google Drive and Sheets. It is either given explicitly or, by default, found in the Config directory as `job-postings.json`.
_Avoid_: Credentials, API key

**Job postings file**:
A JSON file holding an array of Parsed postings, such as the files the `parse-job-postings-folder` Helper writes: all the Parsed postings of an Output directory, a Flag file or the Eligible file. The `validate-job-postings` Helper checks it against the Parsed posting schema. It is not the Job Postings sheet, and the `job-postings` Helper neither reads nor writes it.
_Avoid_: Job Postings sheet (that is the Google Sheet), postings JSON, Job postings CSV (that is the CSV of the Job Postings sheet)

**Job postings CSV**:
The CSV that the `job-postings` Helper prints from one Tab of the Job Postings sheet, its header row first. Its `Company` column holds each row's company, which the `parse-job-posting-email` Helper reads to tell which Parsed postings are Blacklisted. It is not the Job postings file.
_Avoid_: Tracker file, company names file, sheet export

### Gmail

**OAuth2 credentials file**:
The JSON file holding the OAuth2 credentials that let the `gmail` Helper act as the application when accessing the user's Gmail. It is not a Service account key file. It is either given explicitly or, by default, found in the Config directory as `gmail.json`.
_Avoid_: Access file, key file, service account key

**Authorize**:
The act of the user consenting, in the browser, to let the Helpers read their mailbox and add existing Labels to messages. Only the `gmail-authorize` Helper does it, and it asks for consent every time it runs. The `gmail` Helper never authorizes: without an OAuth token it stops and tells the user to run `gmail-authorize`.
_Avoid_: Login, sign in

**OAuth token**:
The result of the user authorizing, saved so the Helpers can read their mailbox and add Labels on later runs without asking again. The `gmail-authorize` Helper writes it and the `gmail` Helper only uses it. It is either given explicitly or, by default, kept in the Data directory as `gmail-token.json`.
_Avoid_: Credentials, access token file

**Email database**:
The SQLite file where the `gmail` Helper stores the emails it downloads, so later runs only fetch new messages. It is either given explicitly or, by default, kept in the Data directory as `gmail.sqlite`.
_Avoid_: Cache, inbox

**Gmail message ID**:
The ID Gmail gives each message, which the `gmail` Helper uses to tell emails apart and to find them in the Email database. It is Gmail's own identifier for the message, not the standard `Message-ID` email header, which the sender sets and which holds a different value.
_Avoid_: Message-ID (the standard email header), thread ID

**Sender**:
An email address or a domain to search for in the `from:` field of Gmail messages (e.g. `jobs@example.com` or `example.com`). The `gmail` Helper takes them with `--sender`, and the `senders` list of a Preferences file holds them.
_Avoid_: Domain (a Sender may be a full address)

**Label**:
A user-created Gmail label, such as `processed` or `Professional/Jobs`, that the `gmail-label` Helper adds to a message. It is named by its full name, matched exactly and case-sensitively, and must already exist: Helpers never create Labels. Gmail's built-in labels, such as `INBOX` or `STARRED`, are not Labels.
_Avoid_: Tag, folder, category, system label

### Job posting emails

**Job posting email**:
An email from a job site, saved by the `gmail` Helper as a `.txt` or `.html` file, that lists one or more postings.
_Avoid_: Job alert, digest

**Emails folder**:
The `emails` folder inside an Output directory, holding the Job posting emails that the `gmail` Helper saved and that the `parse-job-postings-folder` Helper reads.
_Avoid_: Inbox (that is the Gmail mailbox), Email database (that is the SQLite file)

**Output directory**:
For the `parse-job-postings-folder` Helper, the folder of one job-tracking run: the Helper reads the Emails folder inside it and writes its Job postings files and Parser issues report into it.
_Avoid_: Output folder, run folder

**Parser issue**:
For the `parse-job-postings-folder` Helper, a Job posting email it skipped, because no parser handles it, its parser failed or its Parsed postings break the Parsed posting schema, or one it parsed into no Parsed postings, recorded with the reason in the Output directory's issues report.
_Avoid_: Parse error, warning

**Parsed posting**:
One posting that the `parse-job-posting-email` Helper takes from a Job posting email. It is not a row of the Job Postings sheet.
_Avoid_: Job posting, job, listing

**Job link**:
A link in a Built In Job posting email to a posting on Built In, written as `builtin.com/job/` in any case, plainly or URL-encoded (even more than once) inside a click tracker. The `parse-job-posting-email` Helper counts them separately from the Parsed postings, so it can warn when it drops a posting.
_Avoid_: Job URL

**Blacklisted**:
Said of a Parsed posting whose company is named in the `Company` column of the Job postings CSV or in the Preferences file's blacklist, matched by its whole name ignoring case and spacing, directly or through an alias group.
_Avoid_: Blocked, excluded

**Flag**:
For the `parse-job-posting-email` and `parse-job-postings-folder` Helpers, one of the eight yes/no properties of a Parsed posting: low salary, hybrid, remote, in office, out of state, in state too far, ignored title and Blacklisted.
_Avoid_: Filter, tag, attribute

**Flag file**:
For the `parse-job-postings-folder` Helper, a Job postings file holding the Parsed postings of an Output directory that have one Flag set.
_Avoid_: Filter file, filtered postings

**Eligible**:
For the `parse-job-postings-folder` Helper, said of a Parsed posting that is not Blacklisted, has no ignored title and no low salary, and is remote or else neither out of state nor in state too far.
_Avoid_: Qualified, matching, candidate

**Eligible file**:
For the `parse-job-postings-folder` Helper, the Job postings file holding every Eligible Parsed posting of an Output directory.
_Avoid_: Shortlist, filtered postings

### Preferences

**Preferences file**:
The JSON file that holds the user's job-search preferences, which the `validate-preferences` Helper checks and the `parse-job-posting-email` Helper reads. Its path is always given explicitly, so it has no Well-known location.
_Avoid_: Config file, settings file, prefs

**Preferences violation**:
One way in which a Preferences file breaks a rule of its format (e.g. a missing required key, an out-of-range value or a repeated entry), located by the keys and indexes that lead to the value. The `validate-preferences` Helper reports every violation in a file in one run, one per line.
_Avoid_: Validation error, schema error

### File locations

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
