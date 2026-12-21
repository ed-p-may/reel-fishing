#!/bin/bash
# Sign a copy of an existing Reel Fishing export. For a fresh build use tools/mac.sh release.
set -euo pipefail
die() { echo "$*" >&2; exit 1; }
[[ $# == 1 && -d "$1/Contents" ]] || die "Usage: tools/release.sh 'dist/Reel Fishing.app'"
source_app=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
plist="$source_app/Contents/Info.plist"
bundle=$(plutil -extract CFBundleIdentifier raw "$plist")
version=$(plutil -extract CFBundleShortVersionString raw "$plist")
build=$(plutil -extract CFBundleVersion raw "$plist")
[[ "$bundle" == com.bldgtyp.reelfishing ]] || die "Unexpected bundle ID: $bundle"
[[ "$version" =~ ^[0-9]+(\.[0-9]+)*$ && "$build" =~ ^[0-9]+$ ]] || die "Invalid version or build."
name="Reel Fishing $version ($build).dmg"
dest="$PWD/dist/releases/$name"
[[ ! -e "$dest" ]] || die "Already released: $dest. Increment the build number for a new release."
identity=$(git config --local --get reelfishing.signingIdentity || true)
profile=$(git config --local --get reelfishing.notaryProfile || echo reel-fishing)
[[ "$identity" =~ ^[0-9A-Fa-f]{40}$ ]] || die "Set reelfishing.signingIdentity. See context/TECH-STACK.md."
security find-identity -v -p codesigning | awk -v id="$identity" '
  toupper($2) == toupper(id) && /"Developer ID Application: / {found=1}
  END {exit !found}' || die "Configured Developer ID Application identity is unavailable."
codesign --verify --deep --strict "$source_app"
lipo -verify_arch arm64 "$source_app/Contents/MacOS/Reel Fishing"
xcrun notarytool history --keychain-profile "$profile" --output-format json >/dev/null

work=$(mktemp -d "${TMPDIR:-/tmp}/reel-release.XXXXXX")
mount="$work/mounted"
mounted=false
cleanup() {
  if $mounted; then
    hdiutil detach "$mount" -quiet || { echo "Check mounted image at $mount" >&2; return; }
  fi
  rm -rf "$work"
}
trap cleanup EXIT

mkdir "$work/image"
app="$work/image/Reel Fishing.app"
ditto --noextattr --noqtn "$source_app" "$app"
echo "Signing Reel Fishing $version, build $build"
# .NET ships native code under Resources, outside the usual nested-code locations.
runtime="$app/Contents/Resources/data_ReelFishing_macos_arm64"
for file in "$runtime"/*.dylib "$runtime/createdump"; do
  lipo -verify_arch arm64 "$file"
  codesign --force --sign "$identity" --timestamp --options runtime "$file"
  codesign --verify --strict "$file"
done
# Only the Godot host runs the .NET JIT.
plutil -create xml1 "$work/entitlements.plist"
/usr/libexec/PlistBuddy -c "Add :com.apple.security.cs.allow-jit bool true" "$work/entitlements.plist"
codesign --force --sign "$identity" --timestamp --options runtime \
  --entitlements "$work/entitlements.plist" "$app"
codesign --verify --deep --strict "$app"
tools/check-mac-app.sh "$app"

ln -s /Applications "$work/image/Applications"
dmg="$work/$name"
hdiutil create -quiet -fs HFS+ -format UDZO -volname "Reel Fishing" -srcfolder "$work/image" "$dmg"
codesign --sign "$identity" --timestamp --identifier "$bundle.dmg" "$dmg"
codesign --verify --strict "$dmg"
hdiutil verify -quiet "$dmg"

echo "Submitting the signed disk image to Apple using Keychain profile '$profile'"
result=$(xcrun notarytool submit "$dmg" --keychain-profile "$profile" --wait --timeout 30m --output-format json) || {
  echo "$result" >&2
  die "Check notarytool history before retrying."
}
id=$(plutil -extract id raw -o - - <<<"$result")
status=$(plutil -extract status raw -o - - <<<"$result")
echo "Apple submission $id: $status"
[[ "$status" == Accepted ]] || die "Inspect with: xcrun notarytool log $id --keychain-profile $profile"
xcrun stapler staple "$dmg"
xcrun stapler validate "$dmg"
codesign --verify --strict "$dmg"
spctl -a -vv -t open --context context:primary-signature "$dmg"

hdiutil attach -readonly -nobrowse -mountpoint "$mount" "$dmg" -quiet
mounted=true
[[ $(readlink "$mount/Applications") == /Applications ]] || die "Missing Applications shortcut."
ditto "$mount/Reel Fishing.app" "$work/installed.app"
hdiutil detach "$mount" -quiet
mounted=false
codesign --verify --deep --strict "$work/installed.app"
spctl -a -vv -t execute "$work/installed.app"
tools/check-mac-app.sh "$work/installed.app"

mkdir -p dist/releases
mv -n "$dmg" "$dest"
[[ ! -e "$dmg" ]] || die "Destination already exists: $dest"
shasum -a 256 "$dest"
