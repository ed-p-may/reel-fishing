# Technical stack

## Mac build

The [Godot project](../godot/project.godot) uses C# on .NET 10 and renders with Forward+ on Metal. Run [tools/mac.sh](../tools/mac.sh) from the repository root on Apple Silicon. The exported app includes the runtime. Players need no SDK, editor or server.

### Development tools

| Task | Requirements |
| --- | --- |
| All commands | arm64 .NET SDK **10.0.405** with runtime 10.0.16. The script prefers `~/Library/Caches/reel-fishing/4.8/dotnet/` when present and otherwise uses `PATH`. NuGet restores [Godot.NET.Sdk 4.8.0 and Astronomy Engine 2.1.19](../godot/ReelFishing.csproj). The first restore and self-contained publish need network access or a populated cache. |
| `test`, `ecology` and `catches` | The SDK alone runs the [checks project](../native-tests/Checks.csproj). |
| `import` and `run` | Godot 4.8 stable **.NET** editor. Set `GODOT_DOTNET` to the executable if it is outside `~/Library/Caches/reel-fishing/4.8/Godot_mono.app/Contents/MacOS/Godot`. |
| `export` and `package` | **Standard** Godot 4.8 stable as `godot` on `PATH`, macOS `codesign` and the matching **.NET** template at `~/Library/Application Support/Godot/export_templates/4.8.stable.mono/macos.zip`. |

Use the script for releases. It publishes the C# assembly with the pinned SDK, imports assets with standard Godot, then installs the managed runtime in the template. This avoids the editor selecting a different system SDK and returning success with missing assemblies.

### Commands

| Command | What it checks or creates |
| --- | --- |
| `tools/mac.sh test` | Compare tracked grids with [reference samples](../native-tests/terrain.json), exercise malformed data, construct the mesh and check [water, sky, weather, gait, navigation, ecology, landing, catch persistence, notes and seasonal maps](../native-tests/README.md) without starting Godot. |
| `tools/mac.sh ecology check` | Run the [native calibration, public field and simulated trips](../native-tests/README.md#ecology). |
| `tools/mac.sh ecology bites [weather.json]` | [Measure bite rates and fish movement](../native-tests/README.md#ecology) for simulated anglers. |
| `tools/mac.sh catches EXPORT.json NATIVE.json` | Preview a [private history import](../native-tests/README.md#catch-history). |
| `tools/mac.sh import` | Stage and byte-compare the four grids, GIS file, model libraries, encounter models, flyer photo, shoreline data, surface textures, sound bank with clip times and three stereo ambience loops. Generate the 24 reference maps in C#, test the data, build C# and initialize the editor cache. |
| [`./Play.command`](../Play.command) or `tools/mac.sh run` | Build current C# and launch the [third-person scene](../godot/Bowl.cs) directly in Godot. Double-click the same launcher in Finder. |
| `tools/mac.sh export` | Stage and test inputs, include the reader JSON and illustrations, publish self-contained arm64, package, ad hoc sign, verify and check the lake, guide and sound bank headlessly before replacing `dist/Reel Fishing.app`. |
| `tools/mac.sh package` | Build and verify the same app, create an arm64 ZIP and SHA-256 sidecar in `dist/`, extract, verify the signature and compare the contents. Keep the existing `dist/Reel Fishing.app` in place. |
| `tools/mac.sh release` | Build from source and [submit a signed DMG to Apple](#delivery-and-recovery). Requires the export tools, Xcode, a Developer ID Application identity and a Keychain profile. Leaves the local app in place. |

The first `run` performs a full import. Later runs compare the data, seasonal survey inputs and editor cache against `godot/.godot/play-inputs`. A match skips staging and the test suite. Run `tools/mac.sh import` to force a refresh. Keep the input list in [mac.sh](../tools/mac.sh) current when adding dependencies to the seasonal survey. The launcher shares the app’s save folder and leaves the exported app alone.

All three packaging commands stage data in a temporary project. Only `import` and `run` replace the editor’s staged data and regenerate its import files. The app’s `Contents/Resources/` includes [game notices](../godot/Notices.txt), sound and texture credits, [Godot notices](../tools/mac-notices.gd) and .NET license files. In `dist/` run `shasum -a 256 -c "Reel Fishing VERSION-arm64.zip.sha256"` using the version in the generated filename. Each clean build can generate different scene node IDs, so verify the checksum supplied with that build.

[Lake.cs](../godot/Lake.cs) owns the survey and grades. [Terrain.cs](../godot/Terrain.cs) builds the indexed mesh and provides camera clearance. Keep water depth on the 2 m survey. [WaterMaps.cs](../godot/WaterMaps.cs) derives both depth channels and a monthly 600 × 600 plant map from those inputs. See [water and sky rendering](ARCHITECTURE.md#rendering-water-and-sky) for rendering and time.

[Weather.cs](../godot/Weather.cs) requests the Open-Meteo lake forecast on launch and every 15 minutes. A validated response replaces `user://weather-v1.json` through a temporary file. Disk readings show their age until a successful refresh. Failed refreshes keep the last good reading for less than 24 hours. Older or missing data uses offline defaults.

The model libraries, [encounter rigs and coat atlas](GRAPHICS.md#animal-rigs), ash, [fish skins](../data/fish/README.md), [land textures](../data/land/README.md), MP3, clip bounds and Ogg Vorbis loops come from tracked files in `data/`. [mac.sh](../tools/mac.sh) disables automatic tangent generation for the staged GLBs because some vertex-colored surfaces have no UVs. The editor imports the assets before the C# scene is added to the pack. The headless release check loads Lincoln and the encounter rigs, verifies their skin data and opens the sound bank.

When adding a resource, check the explicit file lists in [tools/mac.sh](../tools/mac.sh) and [export filters](../godot/export_presets.cfg). The editor and the release use different staging directories. Verify the resource loads in a freshly exported app.

The pack contains the scene, shaders and shared include, staged inputs, Godot metadata and empty script placeholders. The Mono template needs the `dotnet` feature and assemblies in `Contents/Resources/data_ReelFishing_macos_arm64`. Omission can crash before the scene loads. Keep tests, source text, symbols and captures out of the package. Check a graphical launch after the headless test. The local build uses `com.bldgtyp.reelfishing` and `~/Library/Application Support/Reel Fishing/`. Native saves live there.

## Build and data layout

Read the four raw grids separately. Keep their dimensions and units aligned with [Lake.cs](../godot/Lake.cs).

| File in data/ | Layout | Use |
| --- | --- | --- |
| bowl.bin | 1501 × 1501 signed 16-bit centimetres | 2 m grid of local elevations and lakebed |
| hills.bin | 501 × 501 signed 16-bit decimetres | 32 m grid of distant terrain |
| cover.bin | 400 × 400 unsigned bytes | NAIP-derived woodland density |
| sentinel.bin | 500 × 500 unsigned bytes | Sentinel-2 green-band variation |

[gis.json](../data/gis.json) provides mapped geometry. [shore.bin](../data/shore.bin) holds the compressed road field, meshes, instance groups and painted maps. A change to the GIS or grading may require a new bake. [angling.glb](../data/angling.glb) contains six detailed catches, six school meshes and six lures. [Specimens.cs](../godot/Specimens.cs) keeps the catch nodes, corneas and ray materials. At startup [FishMesh.cs](../godot/FishMesh.cs) rebuilds both school and catch surfaces from the six [measured profiles](../godot/FishProfile.cs). Body condition varies with length. [Fish.gdshader](../godot/Fish.gdshader) animates gills, fins and tail. For a new bake of the underlying GLBs, use the [archived asset recipes](../planning/archive/godot-port/CUTOVER.md#historical-recovery) in a separate checkout. Normal builds consume both tracked files directly.

- **Sound editing.** [Sources and recutting](../data/sounds.md) cover the MP3 effects, cue times and stereo wind and water loops.
- **Animal encounters.** See [animal rigs](GRAPHICS.md#animal-rigs) for the nine weighted Blender characters and shared coat atlas. The Mac build stages the files under `data/encounters/` by basename.
- **Wildlife editing.** Save manual edits separately. From the root, `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/wildlife.py` overwrites [Wildlife.blend](../assets/Wildlife.blend) and [wildlife.glb](../data/wildlife.glb). The [generator](../tools/wildlife.py) keeps the seven models apart for editing and exports each at its own origin. The [dragonfly](WILDLIFE.md#dragonfly-on-the-rod) uses vertex colors on the body and four individually pivoted wings with [procedural veins](../godot/DragonflyWing.gdshader). The [monarch](WILDLIFE.md#monarch-butterfly) uses separate wing surfaces, [painted cells](../data/monarch.svg) and named pivots for the wings, legs and antennae. The [minnows](WILDLIFE.md#school-of-minnows) share a single mesh from [minnow.py](../tools/minnow.py) with individual stroke and bend parameters in [Minnow.gdshader](../godot/Minnow.gdshader). The [kayak otter](WILDLIFE.md#kayak-otter) shares the dock otter’s body generator and coat with its own weighted face and eyelids. The [pier turtle](WILDLIFE.md#pier-turtle-on-the-public-dock) uses a weighted armature, procedural shell markings and a [cheek drawing](../data/pier-turtle.svg). The [chickadee](WILDLIFE.md#chickadee-on-the-gunwale) uses a weighted armature and [side markings](../data/chickadee.svg). The [raccoon](WILDLIFE.md#raccoon-at-the-transom) has a weighted armature and uses [a separate drawing](../data/raccoon.svg) for the mask, bib and limbs. Run `tools/mac.sh export` and check [perches and clearances](ARCHITECTURE.md#stillness-visits) in motion.
- **Hidden places.** From the repository root, `blender -b --factory-startup --python-exit-code 1 --python tools/places.py` replaces both `assets/Places.blend` and `data/places.glb`. Preserve manual edits first. See [Hidden places](GRAPHICS.md#hidden-places).
- **Underwater editing.** [Relics.blend](../assets/Relics.blend) keeps individual parts in separate model groups. From the project root, run `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/relics.py`, then `tools/mac.sh export`. Back up manual edits first. This overwrites both Relics.blend and relics.glb. The [exporter](../tools/relics.py) builds [passages](../tools/grotto.py), [the ship and chest](../tools/pirate.py), [vehicles](../tools/ice.py) and [unmarked finds](../tools/oddities.py) in metres, Z up. The cave aprons read the tracked 2 m grid from `data/bowl.bin`. The exporter writes grain, bark and facet UVs before saving the editable scene, then joins by finish. Check exported finish names against [the relic shader](../godot/Relic.gdshader). Verify unchanged groups by comparing vertex attributes, indices and transforms after parsing both GLBs. Keep the lid origin on the hinge and the exported group names in sync with [DiveWorld.cs](../godot/DiveWorld.cs). [Mesh helpers](../tools/blender_parts.py) are shared with the fleet.
- **Boat editing.** See [the fleet export instructions](BOATS.md#editing-the-fleet) for the editable Blender scene and runtime geometry.
- **Character editing.** [Lincoln.blend](../assets/Lincoln.blend) is the editable 53-bone MPFB2 model. The runtime consumes `data/lincoln.glb` shaded with [Angler.gdshader](../godot/Angler.gdshader). [tools/lincoln.py](../tools/lincoln.py), [tools/lincoln_scuba.py](../tools/lincoln_scuba.py) and [tools/lincoln_textures.py](../tools/lincoln_textures.py) regenerate both under Blender 5.3 + MPFB2 + `uv`. Back up manual changes first and follow the [character pipeline](CHARACTER-PIPELINE.md) and [rig and export notes](../README.md#editing-lincoln).
- **GIS preprocessing.** [terrain.py](../tools/terrain.py) reads raw inputs from its working directory and writes to this checkout's data directory. Use a separate scratch directory and an isolated Python 3.12 environment. Follow [the source recipe](../README.md#rebuilding-the-derived-data). Upstream data can change.

## Verification by area

Use the [native coverage table and play checks](../native-tests/README.md) and the [graphics protocol](GRAPHICS.md#performance-checks). Keep the play window separate from headless checks. Verify a launch from the packaged app with the editor closed. Check both offline startup and reconnection. Run the ecology calibration for population or habitat changes. After shader, camera or motion changes compare matched Metal captures including transitions.

## Delivery and recovery

Use the signed DMG for USB and download. The app targets arm64 and declares macOS 13 as its minimum. Local exports and ZIPs retain ad hoc signatures.

### One-time setup

1. Install Xcode and the Developer ID Application certificate with its private key. Run `security find-identity -v -p codesigning` and select the intended 40-character fingerprint with `git config --local reelfishing.signingIdentity FINGERPRINT`.
2. To use an existing notarytool Keychain profile for that team, run `git config --local reelfishing.notaryProfile PROFILE`. Otherwise create the default profile with `xcrun notarytool store-credentials reel-fishing --apple-id YOUR_EMAIL --team-id YOUR_TEAM_ID`. Enter the app-specific password only at the hidden prompt. Check access with `xcrun notarytool history --keychain-profile PROFILE`.

### Make a release

Increment `application/version` in [export_presets.cfg](../godot/export_presets.cfg) for each build. When the displayed version changes, keep `application/short_version` and `config/version` in [project.godot](../godot/project.godot) in sync. The project and preset share [the 1024 px icon](../godot/reel_fishing.png).

With authorization to submit the game to Apple, choose one command from the repository root.

```sh
# Build from source
tools/mac.sh release

# Or sign a copy of the exact local export already tested
tools/release.sh "dist/Reel Fishing.app"
```

[The release script](../tools/release.sh) signs the native .NET libraries and helper under Resources first, then signs the host with the hardened runtime and JIT entitlement. It checks startup before submitting the signed DMG for [Apple notarization](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow). After acceptance it staples the ticket, checks Gatekeeper on the image and a copied app, and [loads the game](../tools/check-mac-app.sh) after ejecting the image. It prints the SHA-256 checksum and keeps the DMG in `dist/releases/` without overwriting earlier releases. If a submission fails, inspect `xcrun notarytool log SUBMISSION_ID --keychain-profile PROFILE`.

### Delivery check

The printed pass and QR code share the Dropbox file `dist/releases/Reel Fishing.dmg`. For an authorized update, first confirm with `shasum -a 256` that the live file matches its numbered DMG. That numbered DMG is the backup. If they differ, copy the live file before going on. Then replace its contents in place so the shared file ID survives. Verify both URLs from `_private/gift/Reel-Fishing-Download-Links.txt` without signing in. The old version number in the URLs stays the same.

Share only the verified DMG with permission. Compare a signed-out download byte for byte with the release. Test first launch on Lincoln’s Mac with normal security settings and no development tools. Check Finder and Dock launch, trackpad, sound, sleep and wake, offline play, an outing, saving and an update.

Quit the game before replacing it. Keep a private copy of `~/Library/Application Support/Reel Fishing/catches.json` if present. The previous numbered DMG holds the previous app, so save a copy of the installed app only if no DMG matches it. Check the oldest and newest catches after relaunch. If necessary preserve the new save separately, restore the previous app and its compatible save, then reopen the log. Weather data is disposable.

After both downloads and the installed app pass, keep the live DMG and the numbered DMGs for the current and previous builds in `dist/releases/`. Also keep the DMG that matches the build installed on each Mac, including Lincoln’s. If his build is unknown, ask Ed before deleting any. List older DMGs and any app copies left in `_private/release/`, then delete them with Ed’s approval. Keep every catch log backup. Each app copy takes about 300 MB and each DMG about 200 MB, and Dropbox syncs them all.
