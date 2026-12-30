"""Compares gleneseo-helpers' parse-job-postings-folder with job-tracking's parse_postings.py on Output directories.

Usage: folder_check.py CHECKOUT [--since YYYY-MM-DD] (run through run.sh, which builds the checkout
and pins Python 3.12).

Each Output directory under EMAILS_ROOT (default ~/output) dated on or after --since (default: 14
days before today) is a test set. Its date comes from its name (job-tracking-YYYYMMDD-... or a
leading YYYY-MM-DD). Its emails/ folder and its one tracker/job-postings-*.csv are copied into two
fresh temporary Output directories: job-tracking's current parse_postings.py main() runs on one and
the built Helper on the other, both with the preferences in ~/.config/job-tracking/preferences.json
(and Python with job-tracking's current job-postings schema). Their json-output files, named
without the timestamp, must be byte-identical. Their parser-output/issues.md files must both be
present or both absent, with the same `# Parser issues` header and 1-based numbering, the same
kinds and file names in the same order, and whole lines equal for `unrecognized email format` and
`no postings found`; the details of `parser error` and `postings fail the schema` may differ. How the Helper's files differ from the run's stored
json-output is printed for information only. The real Output directories are only read.

Prints one SKIPPED line per undated or incomplete Output directory, one DIFFERS block per Output
directory whose files differ, one DRIFT block per Output directory whose stored json-output differs
from the Helper's, then a summary line, and exits 1 when any Output directory differs.
"""
import argparse
import contextlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

JOB_TRACKING = Path(os.environ.get("JOB_TRACKING_DIR", Path.home() / "code/gleneseo/job-tracking"))
SKILL = JOB_TRACKING / ".claude/skills/start-job-tracking"
SCHEMA_FILE = JOB_TRACKING / ".claude/skills/get-job-postings-schema/job-postings.schema.json"
EMAILS_ROOT = Path(os.environ.get("EMAILS_ROOT", Path.home() / "output"))
PREFS = Path.home() / ".config/job-tracking/preferences.json"

sys.path.insert(0, str(SKILL))
import parse_postings  # noqa: E402

TIMESTAMP = re.compile(r"-(\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2})\.json$")
FOLDER_DATES = (re.compile(r"^job-tracking-(\d{4})(\d{2})(\d{2})-"), re.compile(r"^(\d{4})-(\d{2})-(\d{2})(?:-|$)"))


def folder_date(name: str) -> date | None:
    """The date in an Output directory's name, or None when the name holds none."""
    for pattern in FOLDER_DATES:
        match = pattern.match(name)
        if match:
            try:
                return date(*map(int, match.groups()))
            except ValueError:
                return None
    return None


def json_files(folder: Path) -> dict[str, bytes]:
    """The json-output files of the latest timestamp in `folder`, keyed by name without the timestamp."""
    if not folder.is_dir():
        return {}
    named = [(m.group(1), TIMESTAMP.sub(".json", p.name), p) for p in folder.iterdir()
             if p.is_file() and (m := TIMESTAMP.search(p.name))]
    latest = max((stamp for stamp, _, _ in named), default=None)
    return {name: path.read_bytes() for stamp, name, path in named if stamp == latest}


def postings_count(content: bytes) -> str:
    """How many Parsed postings a Job postings file holds, or `?` when it isn't a JSON array."""
    try:
        return str(len(json.loads(content)))
    except ValueError:
        return "?"


def differences(actual: dict[str, bytes], expected: dict[str, bytes], label: str) -> list[str]:
    """One line per file that is missing on either side or whose bytes differ."""
    problems = []
    for name in sorted(actual.keys() | expected.keys()):
        if name not in actual:
            problems.append(f"{name}: only in {label}")
        elif name not in expected:
            problems.append(f"{name}: missing from {label}")
        elif actual[name] != expected[name]:
            ours, theirs = actual[name].decode().splitlines(), expected[name].decode().splitlines()
            line = next((i for i, (a, b) in enumerate(zip(ours, theirs)) if a != b), min(len(ours), len(theirs)))
            ts_line = ours[line] if line < len(ours) else "(end of file)"
            other = theirs[line] if line < len(theirs) else "(end of file)"
            problems.append(f"{name}: differs (ts {postings_count(actual[name])} vs {label} "
                            f"{postings_count(expected[name])} postings), line {line + 1}: ts {ts_line} | {label} {other}")
    return problems


ISSUES_HEADER = "# Parser issues\n\n"
KINDS = ("unrecognized email format", "parser error", "postings fail the schema", "no postings found")
EXACT_KINDS = {"unrecognized email format", "no postings found"}


def issues_report(output: Path) -> str | None:
    """The contents of `output`'s parser-output/issues.md, or None when there is none."""
    path = output / "parser-output" / "issues.md"
    return path.read_text(encoding="utf-8") if path.is_file() else None


def issue_lines(report: str) -> list[str] | None:
    """The issue lines of an issues report, or None when it lacks the header or a final newline."""
    if not report.startswith(ISSUES_HEADER) or not report.endswith("\n"):
        return None
    return report[len(ISSUES_HEADER):].splitlines()


def issue_parts(line: str, index: int, names: list[str]) -> tuple[str, str] | None:
    """The kind and file name of the issue line numbered `index`, or None when it is malformed.
    Email names may hold `: `, so the file name is the longest of `names` the line goes on with."""
    for kind in KINDS:
        prefix = f"{index}. {kind}: "
        if line.startswith(prefix):
            rest = line[len(prefix):]
            name = max((n for n in names if rest.startswith(f"{n}: ")), key=len, default=None)
            return None if name is None else (kind, name)
    return None


def issues_differences(actual: str | None, expected: str | None, names: list[str]) -> list[str]:
    """One line per way the Helper's issues report breaks the rules against Python's."""
    if actual is None or expected is None:
        if actual == expected:
            return []
        return [f"issues.md: {'only in py' if actual is None else 'missing from py'}"]
    ours, theirs = issue_lines(actual), issue_lines(expected)
    if ours is None or theirs is None:
        return [f"issues.md: {'ts' if ours is None else 'py'} lacks the '# Parser issues' header or final newline"]
    problems = []
    if len(ours) != len(theirs):
        problems.append(f"issues.md: ts {len(ours)} vs py {len(theirs)} issues")
    for index, (ts_line, py_line) in enumerate(zip(ours, theirs), 1):
        ts_parts, py_parts = issue_parts(ts_line, index, names), issue_parts(py_line, index, names)
        if ts_parts is None:
            problems.append(f"issues.md line {index}: ts line is malformed or misnumbered: {ts_line}")
        elif py_parts is None:
            problems.append(f"issues.md line {index}: py line is malformed: {py_line}")
        elif ts_parts != py_parts:
            problems.append(f"issues.md line {index}: ts {': '.join(ts_parts)} | py {': '.join(py_parts)}")
        elif ts_parts[0] in EXACT_KINDS and ts_line != py_line:
            problems.append(f"issues.md line {index}: ts {ts_line} | py {py_line}")
    return problems


def prepare(root: Path, run: Path, csv: Path) -> tuple[Path, Path]:
    """Copies a run's emails folder and Job postings CSV into a new Output directory under `root`."""
    root.mkdir()
    shutil.copytree(run / "emails", root / "emails")
    (root / "tracker").mkdir()
    shutil.copy2(csv, root / "tracker" / csv.name)
    return root, root / "tracker" / csv.name


def run_python(output: Path, csv: Path) -> tuple[int | str, str]:
    """Runs parse_postings.py main() on `output`, returning its exit status and stderr."""
    stderr = io.StringIO()
    argv = sys.argv
    sys.argv = ["parse_postings.py", str(output), str(csv), str(PREFS), str(SCHEMA_FILE)]
    try:
        with contextlib.redirect_stderr(stderr):
            status = parse_postings.main()
    except Exception as e:  # noqa: BLE001
        status = f"{type(e).__name__}: {e}"
    finally:
        sys.argv = argv
    return status, stderr.getvalue()


def run_helper(checkout: Path, output: Path, csv: Path) -> tuple[int, str]:
    """Runs the built parse-job-postings-folder Helper on `output`, returning its exit status and stderr."""
    result = subprocess.run(
        ["node", str(checkout / "dist/src/index.js"), "parse-job-postings-folder", "-q",
         "--output-directory", str(output), "--preferences-file", str(PREFS), "--job-postings-csv", str(csv)],
        capture_output=True, text=True, check=False)
    return result.returncode, result.stderr


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("checkout", type=Path, help="built gleneseo-helpers checkout")
    parser.add_argument("--since", type=date.fromisoformat, default=date.today() - timedelta(days=14),
                        help="oldest Output directory date to check, YYYY-MM-DD (default: 14 days before today)")
    args = parser.parse_args()

    folders = postings = differing = drifting = skipped = 0
    for run in sorted(p for p in EMAILS_ROOT.iterdir() if p.is_dir()):
        day = folder_date(run.name)
        if day is None:
            skipped += 1
            print(f"SKIPPED {run.name}: no date in its name")
            continue
        if day < args.since:
            continue
        if not (run / "emails").is_dir():
            skipped += 1
            print(f"SKIPPED {run.name}: no emails folder")
            continue
        csvs = sorted((run / "tracker").glob("job-postings-*.csv"))
        if len(csvs) != 1:
            skipped += 1
            print(f"SKIPPED {run.name}: needs exactly one tracker/job-postings-*.csv, found {len(csvs)}")
            continue
        folders += 1
        with tempfile.TemporaryDirectory(prefix="python-parity-") as temp:
            py_output, py_csv = prepare(Path(temp) / "python", run, csvs[0])
            ts_output, ts_csv = prepare(Path(temp) / "helper", run, csvs[0])
            py_status, py_stderr = run_python(py_output, py_csv)
            ts_status, ts_stderr = run_helper(args.checkout, ts_output, ts_csv)
            expected = json_files(py_output / "json-output")
            actual = json_files(ts_output / "json-output")
            names = [p.name for p in (run / "emails").iterdir() if p.is_file()]
            expected_issues = issues_report(py_output)
            actual_issues = issues_report(ts_output)
        if py_status == 0 and ts_status == 0:
            problems = differences(actual, expected, "py") + issues_differences(actual_issues, expected_issues, names)
        elif py_status == 0:
            problems = [f"only the Helper failed (exit {ts_status}): {ts_stderr.strip()[-300:]}"]
        elif ts_status == 0:
            problems = [f"only Python failed ({py_status}): {py_stderr.strip()[-300:]}"]
        else:
            problems = []
            print(f"NOTE {run.name}: both sides failed, as they should on the same input")
        postings += len(json.loads(actual.get("job-postings.json", b"[]")))
        if problems:
            differing += 1
            print("DIFFERS", run.name)
            for problem in problems:
                print("   ", problem)
        if ts_status == 0:
            stored = json_files(run / "json-output")
            drift = ["no stored json-output"] if not stored else differences(actual, stored, "stored")
            if drift:
                drifting += 1
                print("DRIFT (information only)", run.name)
                for line in drift:
                    print("   ", line)
    print(f"since={args.since} folders={folders} skipped={skipped} postings={postings} "
          f"differences={differing} drift={drifting}")
    return 1 if differing else 0


if __name__ == "__main__":
    sys.exit(main())
