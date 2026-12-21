#!/bin/bash
# Run without the developer's SDK path or saves. Godot can log errors and exit 0.
set -euo pipefail
home=$(mktemp -d "${TMPDIR:-/tmp}/reel-check.XXXXXX")
trap 'rm -rf "$home"' EXIT
log="$home/launch.log"
if ! env -i HOME="$home" PATH=/usr/bin:/bin "$1/Contents/MacOS/Reel Fishing" \
    --headless --verbose --quit-after 120 > "$log" 2>&1 ||
    grep -q 'ERROR:' "$log" || ! grep -q '^Terrain ready:' "$log" ||
    ! grep -q '^Encounter rigs ready' "$log" ||
    ! grep -q '^Sound bank ready' "$log" || ! grep -q '^Field guide ready' "$log"; then
  cat "$log" >&2
  echo "The exported app failed to load the lake. Previous app preserved." >&2
  exit 1
fi
grep '^Terrain ready:' "$log"
