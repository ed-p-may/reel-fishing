#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
cache="$HOME/Library/Caches/reel-fishing/4.8"
engine=${GODOT_DOTNET:-"$cache/Godot_mono.app/Contents/MacOS/Godot"}
if [[ -x "$cache/dotnet/dotnet" ]]; then
  export DOTNET_ROOT="$cache/dotnet"
  export PATH="$DOTNET_ROOT:$PATH"
fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1
if [[ "$(dotnet --version)" != 10.0.405 ]]; then
  echo "Expected .NET SDK 10.0.405" >&2
  exit 1
fi
case "${1:-}" in
  ecology|catches) exec dotnet run -c Release --project native-tests -- "$@" ;;
  test) exec dotnet run --project native-tests ;;
  import|run|export|package) ;;
  *) echo "Usage: tools/mac.sh {import|test|run|export|package|ecology|catches}" >&2; exit 2 ;;
esac

inputs=(
  data/{shore,bowl,hills,cover,sentinel}.bin data/gis.json
  data/{lincoln,angling,boats,relics,wildlife}.glb data/raccoon.svg data/chickadee.svg data/pier-turtle.svg data/monarch.svg data/sounds.{json,mp3} data/{breeze,waterline,hull}.ogg
  data/places.glb data/bronco-memory.png
  data/encounters/{Bears,Beaver,Eagle,Moose,Otter,Snapper,Sasquatch,Humps,Shadow}.glb data/encounters/coat.png data/encounters/{beaver,moose,otter,bears}-fur.svg
  data/land/{lichen_rock,grass_ground,asphalt_02,forest_leaves_02,sandy_gravel,river_small_rocks,old_stone_wall,roof_slates_02,bark_brown_02}.webp
  data/fish/{trout,perch,pickerel,bass,crappie,bluegill,scales}.webp
  data/materials/ash.webp
)

if [[ "$1" == import || "$1" == run ]]; then
  if [[ ! -x "$engine" || "$("$engine" --version)" != 4.8.stable.mono.* ]]; then
    echo "Set GODOT_DOTNET to the Godot 4.8 .NET executable" >&2
    exit 1
  fi
  # Always build current C#. Only the seasonal survey needs code in the import key.
  dotnet build godot/ReelFishing.csproj
  stamp=godot/.godot/play-inputs
  key=$(shasum -a 256 "${inputs[@]}" tools/mac.sh godot/reader/*.webp godot/project.godot \
    native-tests/{Checks.csproj,Seasonal.cs} godot/{Casting,Ecology,FieldBook,Lake,Population,Solar,WaterColumn,WaterMaps,Weather}.cs)
  # Also detect missing or replaced staging files and editor imports.
  play_manifest() {
    echo "$key"
    stat -f '%N %z %m' godot/data/* godot/.godot/imported/*
  }
  if [[ "$1" == run && -s "$stamp" ]] && play_manifest | cmp -s - "$stamp"; then
    echo "Starting Reel Fishing with current lake data."
    exec "$engine" --path godot
  fi
  echo "Preparing lake data and importing game assets..."
fi

mkdir -p dist
work=$(mktemp -d "$root/dist/.mac.XXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/data"
for file in "${inputs[@]}"; do
  cp "$file" "$work/data/"
  cmp "$file" "$work/data/${file##*/}"
done
# Lincoln's vertex-colored clothing has no UVs or normal maps. Asking
# the importer to synthesize tangents for those surfaces is an error.
printf '[remap]\nimporter="scene"\n\n[params]\nmeshes/ensure_tangents=false\n' > "$work/data/lincoln.glb.import"
cp "$work/data/lincoln.glb.import" "$work/data/angling.glb.import"
cp "$work/data/lincoln.glb.import" "$work/data/boats.glb.import"
cp "$work/data/lincoln.glb.import" "$work/data/relics.glb.import"
cp "$work/data/lincoln.glb.import" "$work/data/wildlife.glb.import"
for animal in places Bears Beaver Eagle Moose Otter Snapper Sasquatch Humps Shadow; do
  cp "$work/data/lincoln.glb.import" "$work/data/$animal.glb.import"
done
# Keep fine markings and ground cover stable as they recede.
for texture in {grass_ground,forest_leaves_02,trout,perch,pickerel,bass,crappie,bluegill,scales}.webp coat.png beaver-fur.svg moose-fur.svg otter-fur.svg bears-fur.svg raccoon.svg chickadee.svg pier-turtle.svg monarch.svg bronco-memory.png; do
  printf '[remap]\nimporter="texture"\n\n[params]\nmipmaps/generate=true\n' > "$work/data/$texture.import"
done
dotnet run --project native-tests -- "$work/data"
if [[ "$1" == import || "$1" == run ]]; then
  # Only editor imports replace this directory and regenerate its .import files.
  if [[ -d godot/data ]]; then mv godot/data "$work/old-data"; fi
  mv "$work/data" godot/data
  # Let the .NET editor complete script registration before shutting down.
  "$engine" --headless --path godot --editor --quit-after 90 2>&1 | tee "$work/import.log"
  if grep -q 'ERROR:' "$work/import.log"; then exit 1; fi
  play_manifest > "$stamp"
  if [[ "$1" == run ]]; then "$engine" --path godot; fi
  exit 0
fi

# Godot's macOS C# exporter prefers /usr/local/share/dotnet over PATH.
# Publish explicitly so a system SDK cannot override our pinned SDK.
template="$HOME/Library/Application Support/Godot/export_templates/4.8.stable.mono/macos.zip"
if [[ "$(godot --version)" != 4.8.stable.official.* || ! -s "$template" ]]; then
  echo "Need standard Godot 4.8 on PATH and the 4.8.stable.mono macOS template." >&2
  exit 1
fi
dotnet publish godot/ReelFishing.csproj -c ExportRelease -r osx-arm64 --self-contained \
  -p:GodotTargetPlatform=macos -p:DebugType=None -p:DebugSymbols=false -o "$work/managed"

# Only game resources go into the pack. Godot resolves script paths against
# the assembly at runtime, so include the same empty files as the C# exporter.
pack="$work/pack"
mkdir "$pack"
# Import the GLBs, reader illustrations and sound bank before adding the C# scene. The standard
# editor can prepare those assets but cannot open a managed main scene.
mv "$work/data" "$pack/data"
mkdir "$pack/reader"
cp godot/reader/{articles.json,bowl.webp,strike.webp,weather.webp} "$pack/reader/"
sed '/^run\/main_scene=/d' godot/project.godot > "$pack/project.godot"
godot --headless --path "$pack" --import 2>&1 | tee "$work/pack-import.log"
if grep -q "ERROR:" "$work/pack-import.log"; then exit 1; fi
cp godot/{project.godot,export_presets.cfg,Bowl.tscn,Angler.gdshader,Eagle.gdshader,Goose.gdshader,Minnow.gdshader,Monarch.gdshader,Dragonfly.gdshader,DragonflyWing.gdshader,Moose.gdshader,Beaver.gdshader,Otter.gdshader,Bears.gdshader,Snapper.gdshader,Raccoon.gdshader,Chickadee.gdshader,PierTurtle.gdshader,PierContact.gdshader,Relief.gdshader,Shore.gdshader,Sky.gdshader,Fireflies.gdshader,Water.gdshader,Dive.gdshader,GreatWhite.gdshader,Crests.gdshader,Timber.gdshader,BassShadow.gdshader,Shower.gdshader,Fish.gdshader,Marine.gdshader,Relic.gdshader,Weeds.gdshader,Bubbles.gdshader,LakeLight.gdshaderinc} "$pack/"
for f in godot/*.cs; do echo > "$pack/${f##*/}"; done
printf '\n[editor]\nexport/convert_text_resources_to_binary=false\n' >> "$pack/project.godot"
printf '\ncustom_template/release="%s"\n' "$template" >> "$pack/export_presets.cfg"
sed -i '' 's/include_filter="/include_filter="*.cs,/' "$pack/export_presets.cfg"
app="Reel Fishing.app"
godot --headless --path "$pack" --export-release macOS "$work/$app" 2>&1 | tee "$work/export.log"
resources="$work/$app/Contents/Resources"
managed="$resources/data_ReelFishing_macos_arm64"
mv "$work/managed" "$managed"
cp godot/Notices.txt "$resources/"
# Reuse the credit tables but omit developer rebuild notes and raw source files.
{
  sed '/^## Recutting/,$d' data/sounds.md
  sed '/^To replace a map/,$d' data/land/README.md
} > "$resources/Credits.txt"
godot --headless --path "$pack" --script "$root/tools/mac-notices.gd" -- "$resources/Godot-Notices.txt"
grep -q "Permission is hereby granted" "$resources/Godot-Notices.txt"
grep -q "freesound.org" "$resources/Credits.txt"
grep -q "polyhaven.com" "$resources/Credits.txt"
runtime="${NUGET_PACKAGES:-$HOME/.nuget/packages}/microsoft.netcore.app.runtime.osx-arm64/10.0.16"
cp "$runtime"/{LICENSE,THIRD-PARTY-NOTICES}.TXT "$resources/"
# The exporter can return zero even after a failure. Check before replacing.
if grep -q 'ERROR:' "$work/export.log" || [[ ! -s "$resources/Reel Fishing.pck" ]]; then
  echo "Incomplete macOS export. Previous app preserved." >&2
  exit 1
fi
for file in ReelFishing.dll ReelFishing.runtimeconfig.json GodotSharp.dll astronomy.dll libcoreclr.dylib libhostfxr.dylib; do
  if [[ ! -s "$managed/$file" ]]; then echo "Missing $file" >&2; exit 1; fi
done
codesign --force --deep --sign - "$work/$app"
codesign --verify --deep --strict "$work/$app"
# Exercise the actual release template and its managed entry point without
# access to the developer's SDK path. Godot sometimes logs errors and exits 0.
mkdir "$work/home"
if ! env -i HOME="$work/home" PATH=/usr/bin:/bin "$work/$app/Contents/MacOS/Reel Fishing" \
    --headless --verbose --quit-after 120 > "$work/launch.log" 2>&1 ||
    grep -q 'ERROR:' "$work/launch.log" || ! grep -q '^Terrain ready:' "$work/launch.log" ||
    ! grep -q "^Encounter rigs ready" "$work/launch.log" ||
    ! grep -q "^Sound bank ready" "$work/launch.log" || ! grep -q "^Field guide ready" "$work/launch.log"; then
  cat "$work/launch.log" >&2
  echo "The exported app failed to load the lake. Previous app preserved." >&2
  exit 1
fi
grep '^Terrain ready:' "$work/launch.log"
if [[ "$1" == package ]]; then
  # Verify the actual extracted copy before publishing the local archive.
  version=$(plutil -extract CFBundleShortVersionString raw "$work/$app/Contents/Info.plist")
  archive="Reel Fishing $version-arm64.zip"
  ditto -c -k --norsrc --keepParent "$work/$app" "$work/$archive"
  mkdir "$work/unpacked"
  ditto -x -k "$work/$archive" "$work/unpacked"
  codesign --verify --deep --strict "$work/unpacked/$app"
  diff -qr "$work/$app" "$work/unpacked/$app"
  (cd "$work" && shasum -a 256 "$archive" > "$archive.sha256")
  mv "$work/$archive" "$work/$archive.sha256" dist/
  cat "dist/$archive.sha256"
  exit 0
fi
if [[ -d "dist/$app" ]]; then mv "dist/$app" "$work/previous.app"; fi
if ! mv "$work/$app" dist/; then
  if [[ -d "$work/previous.app" ]]; then mv "$work/previous.app" "dist/$app"; fi
  exit 1
fi
