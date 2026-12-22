"""Compares gleneseo-helpers' parse-job-posting-email with job-tracking's parse_postings.py on saved emails.

Usage: check.py CHECKOUT (run through run.sh, which builds the checkout and pins Python 3.12).

Each run folder under EMAILS_ROOT (default ~/output) that holds an emails/ folder and one
tracker/job-postings-*.csv is a test set: every email is parsed by both parsers, with the
preferences in ~/.config/job-tracking/preferences.json and the tracker's company names, and the
two JSON outputs must be equal, key order included. Prints one MISMATCH block per differing email,
then a summary line, and exits 1 when any email differs.
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

JOB_TRACKING = Path(os.environ.get("JOB_TRACKING_DIR", Path.home() / "code/gleneseo/job-tracking"))
SKILL = JOB_TRACKING / ".claude/skills/start-job-tracking"
SCHEMA_FILE = JOB_TRACKING / ".claude/skills/get-job-postings-schema/job-postings.schema.json"
EMAILS_ROOT = Path(os.environ.get("EMAILS_ROOT", Path.home() / "output"))
PREFS = Path.home() / ".config/job-tracking/preferences.json"

sys.path.insert(0, str(SKILL))
from company_aliases import expand_names, normalize_company  # noqa: E402
from jsonschema import Draft202012Validator  # noqa: E402
from parse_postings import csv_company_names, lowercased, parse_file  # noqa: E402

checkout = Path(sys.argv[1])
validator = Draft202012Validator(json.loads(SCHEMA_FILE.read_text(encoding="utf-8")),
                                 format_checker=Draft202012Validator.FORMAT_CHECKER)
prefs = json.loads(PREFS.read_text(encoding="utf-8"))
low = (prefs["minimumSalary"]["yearly"], prefs["minimumSalary"]["hourly"])
too_far = lowercased(prefs["inStateTooFar"])
ignored = lowercased(prefs["ignoredTitles"])


def ordered(value):
    """Turns dicts into item lists so == also compares key order."""
    if isinstance(value, dict):
        return [(k, ordered(v)) for k, v in value.items()]
    if isinstance(value, list):
        return [ordered(v) for v in value]
    return value


def compare(email: Path, names_file: Path, blacklist: set[str]) -> tuple[list[str], int]:
    """Returns the problems found with one email, and how many postings the Helper gave."""
    problems = []
    try:
        expected = parse_file(email, low, too_far, ignored)
        for posting in expected:
            posting["blacklisted"] = normalize_company(posting["company"]) in blacklist
    except Exception as e:  # noqa: BLE001
        expected = None
        problems.append(f"python failed: {type(e).__name__}: {e}")
    result = subprocess.run(
        ["node", str(checkout / "dist/src/index.js"), "parse-job-posting-email", "-q",
         str(email), str(PREFS), str(names_file)],
        capture_output=True, text=True, check=False)
    if result.returncode != 0:
        return [*problems, f"exit {result.returncode}: {result.stderr.strip()[-300:]}"], 0
    try:
        actual = json.loads(result.stdout)
    except ValueError as e:
        return [*problems, f"stdout not JSON: {e}"], 0
    errors = [f"{'/'.join(map(str, e.absolute_path))}: {e.message}" for e in validator.iter_errors(actual)]
    if errors:
        problems.append("schema: " + "; ".join(errors[:3]))
    if expected is not None and ordered(actual) != ordered(expected):
        first = next(((i, a, b) for i, (a, b) in enumerate(zip(actual, expected)) if ordered(a) != ordered(b)), None)
        detail = "" if first is None else (
            f" #{first[0]} ts={json.dumps(first[1], ensure_ascii=False)} py={json.dumps(first[2], ensure_ascii=False)}")
        problems.append(f"differs (ts {len(actual)} vs py {len(expected)}){detail}")
    return problems, len(actual)


emails = postings = mismatches = 0
with tempfile.TemporaryDirectory() as names_dir:
    for run in sorted(p for p in EMAILS_ROOT.iterdir() if (p / "emails").is_dir()):
        csvs = sorted((run / "tracker").glob("job-postings-*.csv"))
        if len(csvs) != 1:
            print(f"SKIPPED {run.name}: needs exactly one tracker/job-postings-*.csv, found {len(csvs)}")
            continue
        names = csv_company_names(csvs[0])
        names_file = Path(names_dir) / f"{run.name}.txt"
        names_file.write_text("".join(n + "\n" for n in names), encoding="utf-8")
        blacklist = expand_names([*prefs["blacklist"], *names], prefs["aliases"])
        for email in sorted(p for p in (run / "emails").iterdir() if p.is_file()):
            emails += 1
            problems, count = compare(email, names_file, blacklist)
            postings += count
            if problems:
                mismatches += 1
                print("MISMATCH", run.name, email.name)
                for problem in problems:
                    print("   ", problem)
print(f"emails={emails} postings={postings} mismatches={mismatches}")
sys.exit(1 if mismatches else 0)
