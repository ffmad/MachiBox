#!/usr/bin/env bash
# Installs the provenance-verified standalone garrytan/gbrain binary into
# gbrain-engine/bin/gbrain (macOS arm64 / Linux x64 glibc). No Bun or API key needed.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_DIR="$SCRIPT_DIR/bin"
mkdir -p "$BIN_DIR"

if [ -x "$BIN_DIR/gbrain" ] && [ "${1:-}" != "--force" ]; then
  echo "gbrain already installed at $BIN_DIR/gbrain ($("$BIN_DIR/gbrain" --version))" >&2
  exit 0
fi

TMP_SCRIPT="$(mktemp)"
trap 'rm -f "$TMP_SCRIPT"' EXIT

curl -fsSL "https://raw.githubusercontent.com/garrytan/gbrain/stable/scripts/install.sh" -o "$TMP_SCRIPT"

# Pass GH_TOKEN if gh CLI is logged in to avoid GitHub attestation API rate limits.
if [ -z "${GH_TOKEN:-}" ] && command -v gh >/dev/null 2>&1; then
  GH_TOKEN="$(gh auth token 2>/dev/null || true)"
  export GH_TOKEN
fi

bash "$TMP_SCRIPT" --prefix "$BIN_DIR" --no-init "$@"
