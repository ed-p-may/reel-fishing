# Technical stack

## Local development

The [root guide](../AGENTS.md#local-loop) has the commands. Use Node 24 and pnpm 10. [package.json](../package.json) pins Three.js 0.180.0, Astronomy Engine 2.1.19 and esbuild 0.25.12. Keep [pnpm-lock.yaml](../pnpm-lock.yaml) and the [workspace policy](../pnpm-workspace.yaml) together. The policy sets a strict 24-hour release age, blocks exotic subdependencies and permits the esbuild install script.

The runtime uses JavaScript ES modules bundled for ES2022, Three.js and WebGL 2, GLSL shaders, DOM controls, Canvas 2D and Web Audio. A recent desktop browser needs gzip support through `DecompressionStream`. [serve.mjs](../tools/serve.mjs) only serves the built file at the root URL on loopback port 4173. It does no compilation or live reload.

## Build and data layout

[build.mjs](../tools/build.mjs) bundles game.js with esbuild and WebP materials for [land](../data/land/README.md) and [timber](BOATS.md#wooden-rowboat) as data URLs, inserts CSS, JavaScript, four gzip/base64 payloads and a separate base64 MP3 into game.html, and includes the Three.js and Astronomy Engine licenses. The output `Stockbridge Bowl.html` is ignored. The inputs below are tracked so a clone can build offline after dependency installation.

The terrain payload concatenates four raw files **in this order**, without a header. Keep the producer, build order and `initLake` offsets in sync.

| File in data/ | Layout | Use |
| --- | --- | --- |
| bowl.bin | 1501 × 1501 signed 16-bit centimetres | 2 m grid of local elevations and lakebed |
| hills.bin | 501 × 501 signed 16-bit decimetres | 32 m grid of distant terrain |
| cover.bin | 400 × 400 unsigned bytes | NAIP-derived woodland density |
| sentinel.bin | 500 × 500 unsigned bytes | Sentinel-2 green-band variation |

[gis.json](../data/gis.json) enters through the lake.js import. Three.js GLTFLoader parses the three model payloads, [lincoln.glb](../data/lincoln.glb), [boats.glb](../data/boats.glb) and [relics.glb](../data/relics.glb).

- **Sound editing.** [Sources and recutting](../data/sounds.md) cover the embedded base64 MP3 and its matching cue times.
- **Underwater editing.** [Relics.blend](../assets/Relics.blend) keeps individual parts in separate model groups. From the project root, run `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/relics.py`, then `pnpm build`. Back up manual edits first. This overwrites both Relics.blend and relics.glb. The [exporter](../tools/relics.py) builds [passages](../tools/grotto.py), [the ship and chest](../tools/pirate.py) and [vehicles](../tools/ice.py) in metres, Z up. The cave aprons read the tracked 2 m grid from `data/bowl.bin`. The exporter writes grain, bark and facet UVs before saving the editable scene, then joins by finish. Check exported finish names against [vehicles](../src/relic-finishes.js), [ship and chest](../src/ship-finishes.js) and [passages](../src/geology.js). Verify unchanged groups by comparing vertex attributes, indices and transforms after parsing both GLBs. Keep the lid origin on the hinge and the exported group names in sync with [relics.js](../src/relics.js). [Mesh helpers](../tools/blender_parts.py) are shared with the fleet.
- **Boat editing.** See [the fleet export instructions](BOATS.md#editing-the-fleet) for the editable Blender scene and runtime geometry.
- **Character editing.** [Lincoln.blend](../assets/Lincoln.blend) is the editable model. The runtime consumes the GLB. [lincoln.py](../tools/lincoln.py) can regenerate both under Blender 5.3. Back up manual changes first and follow the [rig and export notes](../README.md#editing-lincoln).
- **GIS preprocessing.** [terrain.py](../tools/terrain.py) reads raw inputs from its working directory and writes to this checkout's data directory. Use a separate scratch directory and an isolated Python 3.12 environment. Follow [the source recipe](../README.md#rebuilding-the-derived-data). Upstream data can change.

## Network and local state

[weather.js](../src/weather.js) queries Open-Meteo for fixed lake coordinates at startup and every 15 minutes. It uses seven complete prior days for trends. Sky positions update locally every second. The 15-second clock tick updates Eastern time and reading age. A failed refresh can use a labeled cached observation less than 24 hours old. With no usable reading, display unavailable weather and keep seasonal and solar cues.

Browser storage is local to the browser and origin. A file opened directly and a loopback URL can have separate logs. Preserve `bowl.log` in [ui.js](../src/ui.js) and `stockbridge.weather.v1` in weather.js. Older catches resolve species by name. Check existing records before renaming species or changing the log shape.

## Verification by area

Run a focused file with e.g. `node --test test/motion.test.js`. The full `pnpm test` uses Node's built-in test discovery. Keep backup copies of test files outside the checkout since ignored directories can still be scanned.

| Test file | Automated checks | Browser follow-up for affected work |
| --- | --- | --- |
| [astronomy](../test/astronomy.test.js) | Solar and lunar arcs, sizes and lit fractions against [JPL Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html), grid bearing, refraction, limb orientation and moonlight | Check rising, overhead and setting views, daylight and nighttime phases, water reflections and the return to fishing after looking up. |
| [advice](../test/advice.test.js) | Reachable locations, seasonal water, recent rain, light, depth and presentation across six species | Open B at the dock, compare book targets and equip one. Cast and check that the book clears. In M test all five notes, depth probing, touch, keyboard and returning to an active cast. |
| [Lake Ecology](../test/ecology-book.test.js) | Species links, portraits, article targets, historical section and seasonal basin chart, four maps and depth ranges per species | Compare map orientation and bar alignment in wide and narrow layouts. Open with I and from G. Search, follow a species link, compare the chart with the guide and return to a cast. Check narrow touch layout, offline reading and the log and tackle previews afterward. |
| [ecology](../test/ecology.test.js) | Water profiles, runoff, daily and seasonal distribution, real encounters and blank casts. Run [the calibration replay](ecology/factual-audit.md) for water and catch comparisons. | Check simulated basin readings in G, moving fish, estimated conditions and arches in B. See [acceptance cases](ecology/simulation.md). |
| [field validation](../test/ecology-field.test.js) | Paired errors, excluded measurements, private trip validation and effort. Run [the offline comparisons](ecology/field-validation.md). | No browser dependency. Keep private observations and output outside the build. |
| [game](../test/game.test.js) | Basin, weather decoding, fishing, landing, survey, swim and visitors | Load the standalone file offline. Cast with contours enabled. Land, release and reopen the catch. Check Space after closing a menu. |
| [scenery](../test/scenery.test.js) | Trail clearance, dry steps, seasonal planting, repeat visits and open water | Compare the boat view, walk up a bank and travel between access points. Inspect shadows, reflections, waterline and near-to-far tree transitions. |
| [sites](../test/sites.test.js) | Shore grades, patch joins and paths to the water | Visit both map starts. Walk to the water and check shore continuity and obstructions. |
| [diving](../test/diving.test.js) | Model placement, chest reach and hinge motion, passage clearance, emergency exits, plant placement, contact across patch boundaries and regional clarity | Compare the north and south in WebGL. Check plant shadows and movement on both sides of a cell boundary and cross the waterline repeatedly. Swim a passage both ways. Switch views, open the chest by key and touch, surface, and reload offline. |
| [swimming](../test/swimming.test.js) | Camera pitch, bed clearance, breath and forced ascent | Check surface strokes, tread, dive and return in WebGL. Toggle B while swimming and verify the raised view returns after a dive. Listen for pull, kick, immersion and surface sounds. Confirm both meters, pause, reboarding and the return to casting. |
| [motion](../test/motion.test.js) | Stride, stamina, foot contact and strokes | Watch side and rear views through jog, sprint, recovery and wading. Check rowing near the pier. |
| [audio](../test/audio.test.js) | Heel strikes, line transitions, blade contacts, hulls, engines and bird locations | Enable sound from disk. Cast, reel, row away from the pier, change power, then mute and reopen the chart. Listen for stuck or repeated effects. |
| [lincoln](../test/lincoln.test.js) | GLB, joints, expressions, clothing and grip | Check both hats, casting, reeling, handoff and seated fishing poses. |
| [fleet](../test/fleet.test.js) and [docks](../test/docks.test.js) | Hull scale, shared finishes in rain and dry weather, timber UVs, blade clearance, locker lids, pontoon boarding, stroke, stance and landing | Board each type, steer, use Shift, cast and release, jump out, reboard and land. Check both dual-console stances and map hints. |

A passing build confirms packaging. Use a browser for shader compilation, appearance, focus and touch behavior. Keep review captures private.
