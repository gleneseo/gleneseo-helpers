# Home state and the Los Angeles tie-break stay hard-coded in `parse-job-posting-email`

`parse-job-posting-email` hard-codes two values that are really the job seeker's: the home state `CA` (`HOME_STATE` in `src/job-posting-emails/us-state.ts`), which decides `outOfState`, and the Los Angeles tie-break (`src/job-posting-emails/choose-option.ts`), which picks one option when a posting lists several locations or workplaces (remote, then hybrid in Los Angeles, then in office in Los Angeles, otherwise the first one listed). We keep both in code. They are not Preferences keys, so the Preferences file, `preferences.example.json` and job-tracking's `MIGRATION.md` do not change.

The values match job-tracking's Python parser, `parse_postings.py`, which hard-coded them first. The Helper's output was checked against that parser on the job seeker's saved emails with `npm run check:python-parity` (134 emails, 1311 postings, no mismatches), the condition the issue set for revisiting this. Moving the values into Preferences would change every job seeker's Preferences file for a tool that has one user, and the Python parser would need the same change to stay in step until it is removed.

## Considered Options

- **Required `homeState` and `homeCity` keys**: removes the hard-coding, but every Preferences file stops validating until it is migrated, and `MIGRATION.md` needs a Required step.
- **Optional `homeState` and `homeCity` keys that default to `CA` and Los Angeles**: no migration, but the defaults would still be hard-coded, and a second Preferences rule and its tests would exist for a value nobody changes.

## Consequences

- A job seeker who lives elsewhere gets wrong `outOfState` and tie-break results. Nothing in the Preferences file can fix that; the constants have to change.
- The existing `inStateTooFar` Preferences list still names California cities too far from Los Angeles, so it already assumes the same home.
- Reopen this decision when a second job seeker, or a move out of Los Angeles, needs different values. The change is then a new Preferences rule, an updated `preferences.example.json`, a `MIGRATION.md` step in job-tracking, and a choice between required keys and defaults.
