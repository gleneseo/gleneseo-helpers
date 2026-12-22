#!/bin/sh
# Builds a gleneseo-helpers checkout, then compares its parse-job-posting-email Helper with
# job-tracking's parse_postings.py on every saved email. Mismatches print parts of real emails.
# Usage: run.sh [checkout]   (default: this repo)
# Reads JOB_TRACKING_DIR (default ~/code/gleneseo/job-tracking) and EMAILS_ROOT (default ~/output).
set -e
here=$(cd "$(dirname "$0")" && pwd)
checkout=$(cd "${1:-$here/../..}" && pwd)
(cd "$checkout" && npm run --silent build:tsc)
PYTHONDONTWRITEBYTECODE=1 uv run --quiet --no-project --python 3.12 \
  --with jsonschema --with rfc3339-validator --with rfc3986-validator \
  python "$here/check.py" "$checkout"
