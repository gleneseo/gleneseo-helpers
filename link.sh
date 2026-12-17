#!/usr/bin/env bash
# Links gleneseo-helpers onto the PATH from this checkout, or removes that link with --uninstall
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
REPO_DIR="$(pwd -P)"
BIN_NAME="gleneseo-helpers"

log() { printf '==> %s\n' "$*"; }
fail() { printf 'error: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<EOF
Usage: ./link.sh [--force | --uninstall | -h | --help]

Links $BIN_NAME onto the PATH from this checkout. It does not run git pull.

  (no flag)     install: run npm ci when the dependencies are out of date,
                build, make the entry point executable, and link it
  --force       install, always running npm ci
  --uninstall   remove the global link
  -h, --help    show this help
EOF
}

# Prints the usage to standard error and exits with a failure
usage_error() {
  printf 'error: %s\n\n' "$*" >&2
  usage >&2
  exit 2
}

FORCE=false
UNINSTALL=false
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=true ;;
    --uninstall) UNINSTALL=true ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) usage_error "unknown option: $arg" ;;
  esac
done
if [ "$FORCE" = true ] && [ "$UNINSTALL" = true ]; then
  usage_error "--force cannot be combined with --uninstall"
fi

# Resolves a path, following symlinks
resolve() { realpath "$1" 2>/dev/null || readlink -f "$1"; }

# Succeeds if the path is inside this repo
is_ours() { case "$1" in "$REPO_DIR" | "$REPO_DIR"/*) return 0 ;; *) return 1 ;; esac }

# Prints the gleneseo-helpers found on the PATH, or nothing
bin_on_path() { command -v "$BIN_NAME" || true; }

# Succeeds if the global package at the given path resolves into this repo.
# A dangling symlink counts as ours only when its target path is inside this repo; anything else unresolvable is not ours.
global_package_is_ours() {
  local package="$1" target
  if [ -e "$package" ]; then
    target="$(resolve "$package")" || return 1
    is_ours "$target"
  elif [ -L "$package" ]; then
    target="$(node -e 'const p = require("path"); console.log(p.resolve(p.dirname(process.argv[1]), process.argv[2]))' "$package" "$(readlink "$package")")" || return 1
    is_ours "$target"
  else
    return 1
  fi
}

# Fails unless the active Node and npm satisfy the `engines` field of package.json.
# Global links are kept per nvm Node version, so under the wrong Node the link would land, or be looked for, in the wrong place.
# The ranges are checked with the semver package that ships inside npm, since node_modules may not be installed yet.
check_engines() {
  local npm_dir
  npm_dir="$(dirname "$(dirname "$(resolve "$(command -v npm)")")")"
  node - "$npm_dir" "$(npm --version)" <<'JS' || fail "unsupported Node or npm version; switch to one that satisfies \"engines\" in package.json"
const path = require("path");
const [npmDir, npmVersion] = process.argv.slice(2);
// npm as found on the PATH, then the npm that ships next to this Node binary (when the PATH holds a shim)
const candidates = [npmDir, path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "npm")];
const semverPath = candidates
  .map((dir) => path.join(dir, "node_modules", "semver"))
  .find((dir) => require("fs").existsSync(dir));
if (semverPath === undefined) {
  console.error("could not find the semver package that ships with npm");
  process.exit(1);
}
const semver = require(semverPath);
const { engines } = JSON.parse(require("fs").readFileSync("package.json", "utf8"));
const actual = { node: process.versions.node, npm: npmVersion };
let ok = true;
for (const [name, range] of Object.entries(engines)) {
  if (!semver.satisfies(actual[name], range)) {
    console.error(`${name} ${actual[name]} does not satisfy ${range}`);
    ok = false;
  }
}
process.exit(ok ? 0 : 1);
JS
}

# Succeeds if the dependencies are out of date: node_modules was never installed by npm ci, or package-lock.json is newer
needs_npm_ci() {
  [ ! -e node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]
}

# Links the application unless this repo's install is already on the PATH, offering to remove an unrelated install first
link_app() {
  local existing target
  existing="$(bin_on_path)"
  if [ -n "$existing" ]; then
    target="$(resolve "$existing")"
    if is_ours "$target"; then
      log "$existing already links to this repo; skipping npm link"
      return 0
    fi

    if [ -L "$existing" ]; then
      printf '%s is a symlink to %s\n' "$existing" "$target"
    else
      printf '%s is an existing file\n' "$existing"
    fi
    [ -t 0 ] || fail "$BIN_NAME is already on the PATH and there is no terminal to confirm removal"

    local answer
    read -r -p "Remove $existing? [y/N] " answer
    case "$answer" in
      y | Y | yes | YES) rm -- "$existing" ;;
      *) fail "aborted: $existing was not removed" ;;
    esac
  fi

  log "Running npm link"
  npm link
}

install_app() {
  if [ "$FORCE" = true ] || needs_npm_ci; then
    log "Running npm ci"
    npm ci
  else
    log "Dependencies are up to date; skipping npm ci"
  fi

  log "Building"
  npm run build:tsc

  # tsc writes the entry point without the executable bit, and npm link does not add it
  chmod +x dist/src/index.js

  link_app

  log "Verifying"
  hash -r
  if [ -z "$(bin_on_path)" ]; then
    fail "$BIN_NAME is not on the PATH; add \"$(npm prefix -g)/bin\" to your PATH"
  fi
  "$BIN_NAME" --help >/dev/null || fail "'$BIN_NAME --help' failed"

  log "Installed $BIN_NAME at $(bin_on_path)"
}

# Succeeds if a global npm link for the application exists, given the path of its global package
is_linked() {
  [ -n "$(bin_on_path)" ] || [ -e "$1" ] || [ -L "$1" ]
}

uninstall_app() {
  local existing target package
  existing="$(bin_on_path)"
  if [ -n "$existing" ]; then
    target="$(resolve "$existing")"
    is_ours "$target" || fail "$existing resolves to $target, which is not part of this repo; it was not removed"
  fi

  # npm unlink -g removes the global package even when its command is not on the PATH, so it must come from this repo too
  package="$(npm root -g)/$BIN_NAME"
  if [ -e "$package" ] || [ -L "$package" ]; then
    global_package_is_ours "$package" || fail "$package is not a link to this repo; it was not removed"
  fi

  if ! is_linked "$package"; then
    log "$BIN_NAME is not installed; nothing to do"
    return 0
  fi

  log "Unlinking from $(npm prefix -g)"
  npm unlink -g "$BIN_NAME"

  log "Verifying"
  hash -r
  local remaining
  remaining="$(bin_on_path)"
  [ -z "$remaining" ] || fail "$BIN_NAME is still on the PATH at $remaining"

  log "Uninstalled $BIN_NAME"
}

check_engines
if [ "$UNINSTALL" = true ]; then
  uninstall_app
else
  install_app
fi
