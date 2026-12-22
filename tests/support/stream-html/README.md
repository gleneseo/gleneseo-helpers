# stream-html golden files

`tests/unit/job-posting-emails/stream-html.test.ts` checks that `streamHtml` streams the same start tag, text and end
tag events as Python's `HTMLParser`, which job-tracking's `parse_postings.py` uses. The files here hold its inputs and
expected results:

- `cases.json`: the HTML snippets, by case name.
- `python-events.json`: the events Python 3.12's `HTMLParser` streams for each case. Generated: never edit it by hand.
- `generate-python-events.py`: writes `python-events.json`. Run it with `npm run generate:stream-html-python-events`,
  which needs `uv` and pins Python 3.12.

`python-events.json` is committed, so running the tests (`npm test`, `npm run build`, CI) needs no Python.

The test asserts that every case outside `KNOWN_DIFFERENCES` (in the test file) matches Python, and that every case in
it still differs. Each known difference carries its reason.

## When to do what

- **You added or changed a case in `cases.json`:** run `npm run generate:stream-html-python-events`, then `npm test`.
  If the new case differs from Python, fix `streamHtml` or add the case to `KNOWN_DIFFERENCES` with its reason.
- **A dependency changed (`htmlparser2`, `entities`):** run `npm test` without regenerating, since Python's events
  haven't changed. A failing match means the bump changed the parsing: fix `streamHtml` or, if the difference can't
  matter, add it to `KNOWN_DIFFERENCES`. A failing known difference means the case matches Python now: remove it from
  the list.
- **You changed `streamHtml`:** run `npm test`, and update `KNOWN_DIFFERENCES` the same way.
- **The Python version job-tracking pins changed:** update the version in the
  `generate:stream-html-python-events` script and the version check in `generate-python-events.py`, regenerate, then
  run `npm test`.

For whole emails rather than snippets, `npm run check:python-parity` compares `parse-job-posting-email` with
`parse_postings.py` on the emails saved under `~/output` (see `scripts/python-parity/`).
