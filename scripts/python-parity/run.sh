#!/bin/sh
# Builds a gleneseo-helpers checkout, then compares it with job-tracking's parse_postings.py:
# check.py compares parse-job-posting-email on every saved email, and folder_check.py compares
# parse-job-postings-folder on copies of the Output directories dated on or after --since.
# Mismatches print parts of real emails. Exits 1 when either check finds a difference.
# Usage: run.sh [checkout] [--since YYYY-MM-DD]   (default: this repo, 14 days before today)
# Reads JOB_TRACKING_DIR (default ~/code/gleneseo/job-tracking) and EMAILS_ROOT (default ~/output).
set -e
here=$(cd "$(dirname "$0")" && pwd)
checkout=$here/../..
since=
while [ $# -gt 0 ]; do
  case $1 in
    --since) since="--since=$2"; shift 2 ;;
    --since=*) since=$1; shift ;;
    *) checkout=$1; shift ;;
  esac
done
checkout=$(cd "$checkout" && pwd)
(cd "$checkout" && npm run --silent build:tsc)
run_python() {
  PYTHONDONTWRITEBYTECODE=1 uv run --quiet --no-project --python 3.12 \
    --with jsonschema --with rfc3339-validator --with rfc3986-validator \
    python "$@"
}
status=0
echo "== parse-job-posting-email, every saved email"
run_python "$here/check.py" "$checkout" || status=1
echo "== parse-job-postings-folder, recent Output directories"
run_python "$here/folder_check.py" "$checkout" $since || status=1
exit $status
