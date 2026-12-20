#!/bin/bash
# Run a local Reel Fishing export or private study with no onscreen window.
set -euo pipefail
if [[ $# -lt 1 ]]; then
  echo 'Usage: tools/hidden-metal.sh "dist/Reel Fishing.app" [Godot options] [--quit-after frames]' >&2
  exit 2
fi
app=$1
shift
exe="$app/Contents/MacOS/Reel Fishing"
if [[ ! -x "$exe" || ! -f "$app/Contents/Resources/Reel Fishing.pck" ]] ||
   [[ $(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist") != com.bldgtyp.reelfishing ]] ||
   ! codesign -dv "$app" 2>&1 | grep -Fx 'Signature=adhoc' >/dev/null; then
  echo 'Use the local ad hoc Reel Fishing.app from tools/mac.sh export or its private study copy.' >&2
  exit 2
fi
args=(--audio-driver Dummy --rendering-driver metal)
frames=300
while [[ $# -gt 0 ]]; do
  case "$1" in
    --quit-after)
      frames=${2:-}
      if [[ ! $frames =~ ^[1-9][0-9]{0,7}$ ]]; then
        echo 'Set --quit-after to a positive frame count.' >&2
        exit 2
      fi
      shift ;;
    --headless|--display-driver|--rendering-driver|--rendering-method|--audio-driver|--editor|-e)
      echo "Remove $1. This launcher selects Metal with silent audio." >&2
      exit 2 ;;
    *) args+=("$1") ;;
  esac
  shift
done

work=$(mktemp -d /tmp/reel-hidden-metal.XXXXXXXX)
trap 'rm -rf "$work"' EXIT
mkdir "$work/home"
clang -Wall -Werror -dynamiclib -fobjc-arc -framework AppKit \
  "$(dirname "$0")/hidden-metal.m" -o "$work/guard.dylib"

# Verify the engine and guard before requesting any graphical startup.
run_study() {
  HOME="$work/home" DYLD_INSERT_LIBRARIES="$work/guard.dylib" "$exe" "$@"
}
if ! run_study --headless --version >"$work/version" 2>&1 ||
   ! grep -q '^Hidden Metal guard ready ' "$work/version" ||
   ! grep -q '^4\.8\.stable\.mono\.' "$work/version"; then
  cat "$work/version" >&2
  echo 'Hidden launch unavailable. Verify the guard with the Godot 4.8 .NET template.' >&2
  exit 1
fi

run_study --quit-after "$frames" "${args[@]}" 2>&1 | tee "$work/run.log"
if ! grep -q '^Hidden Metal guard ready ' "$work/run.log" ||
   ! grep -q '^Metal .*Forward+' "$work/run.log" || grep -q 'ERROR:' "$work/run.log"; then
  echo 'Hidden Metal run failed. Check the renderer and errors above.' >&2
  exit 1
fi
