# Mac game checks

Run `tools/mac.sh test` from the repository root. These .NET checks read the tracked grids and `data/shore.bin` without Godot or private studies. [terrain.json](terrain.json) preserves independent samples from `ea742ff`. Before revising a baseline, verify the change against the original reference and explain the difference. The historical sampling script is in the pre-cutover commit `b22fe62`.

X increases east, Z south. Coordinates, elevations and the start field `feet` (foot position above lake datum) are metres. Yaw is radians. Raw grids use centimetres for the Bowl, decimetres for hills and bytes for cover and brightness. Depth is in feet. Native interpolation must match within 0.01 m and stay on the correct side of zero.

| Area | Native coverage |
| --- | --- |
| Terrain | `LakeChecks.cs` compares raw values, axes, interpolants, shoreline pairs, patch boundaries, hills and three starts. It also rejects bad inputs. |
| Grading | `Program.cs` checks basin, island, submerged heights and unmodified edges. WalkChecks covers the starting pier. |
| Shoreline and mesh | `Program.cs` checks transition area, edge sharing, winding and rendered heights. [ShoreChecks.cs](ShoreChecks.cs) samples every mapped road segment and tests clear access routes, casts, collision footprints, backing away and planting exclusions. |
| Sun and moon | `SkyChecks.cs` uses all 13 JPL positions, angular sizes, moon fraction, limb orientation, brightness, grid and star rotations, both DST boundaries and a Pacific host clock. |
| Weather | `SkyChecks.cs` covers weekly trends, rain at midnight, malformed payloads, age thresholds, disk reload, overlap and failed requests with a fake HTTP handler. |
| Water textures | `WaterChecks.cs` compares SHA-256 of the full big-endian depth texture and January, July, October and December growth bytes, plus runoff and immersion. |
| Rendering | [Phase 02 results](../planning/archive/godot-port/STATUS.md#phase-02-results) cover seven surface views, lunar phases, precipitation and underwater depth and color. |
| Casting | [CastChecks.cs](CastChecks.cs) covers a silver spoon, open water and pier obstruction, splash timing, sag, water entry, five retrieves, pause, bed clearance and line-in. The 30, 60 and 144 Hz cases preserve the original per-rate timing. All six lures are checked at rest, under retrieve and on pause. |
| Walking | [WalkChecks.cs](WalkChecks.cs) exercises heel contacts, blocked travel, shore access, interrupted charge, 20-second sprint and five-second recovery at the same three rates. |
| Rig and audio | The release smoke check exercises the actual imported rig and clip ranges. [Phase 03 results](../planning/archive/godot-port/STATUS.md#phase-03-results) cover camera, boot and grip inspection, sound signals, muting, interrupted casts and retrieval. See [Phase 04](../planning/archive/godot-port/STATUS.md#phase-04-results) for landing. See [Phase 05](../planning/archive/godot-port/STATUS.md#phase-05-results) for grip and blade contact. |
| Ecology | [EcologyChecks](EcologyChecks.cs) checks seasonal census, habitat, movement, refusal and cooldown. See [ecology](#ecology) for the longer field and effort runs. |
| Catch and save | [CatchChecks](CatchChecks.cs) follows a moving profile mark through the July dock replay, a miss, hook set, line break, empty cast and repeated Space. [BookChecks](BookChecks.cs) tests round trips, conflicts, backup and failed writes. |
| Fleet and docks | [RowboatChecks.cs](RowboatChecks.cs) tests both approaches, safe return, seated range, line restrictions, helm response, reverse, draft, pier sweep, swim zone and gunwales at 30, 60 and 144 Hz. [FleetChecks.cs](FleetChecks.cs) verifies all 43 docks, fleet counts and clearance across 12 seeds, both hull collision orders, boosted travel, stance restrictions and trips in each type. See [Phase 06](../planning/archive/godot-port/STATUS.md#phase-06-results) for in-engine checks. Use the [departure comparison](../context/GRAPHICS.md#performance-checks) for full strokes and the extra seven hulls. |
| Swimming and diving | [SwimChecks.cs](SwimChecks.cs) covers water transitions, air, rescue, reboarding, passage escapes, chest reset and survey invariance. See [Phase 07 results](../planning/archive/godot-port/STATUS.md#phase-07-results) for Metal and catch log checks. |
| Visitors | [TrafficChecks.cs](TrafficChecks.cs) exercises eligibility, marked water, all five routes, visitor timing, speed and flock movement. [Phase 08 results](../planning/archive/godot-port/STATUS.md#phase-08-results) cover audio, travel, vegetation return, light and seasonal changes on Metal. |
| Chart and profile | [WaterChecks.cs](WaterChecks.cs) compares the surface texture to the chart at four survey points and checks the cast endpoint and vertical range. The 36 m lesson profile uses the same sampler. |
| Fishing notes | [AdviceChecks.cs](AdviceChecks.cs) covers the five sites, target depths, count to depth, tackle, runoff, seasonal change and spawning. |
| Reader and seasons | [Seasonal.cs](Seasonal.cs) checks offline links and search, all six portraits, the historical section and winter and summer basin rows. Its SHA-256 fixture covers all 24 reference grids and depth pairs in species order, spring through winter. |
| Menu and control checks | [Phase 09 results](../planning/archive/godot-port/STATUS.md#phase-09-results) cover rendering and input. |
| Launch, update and rollback | [Cutover evidence](../planning/archive/godot-port/STATUS.md#phase-11-results) and [delivery checklist](../context/TECH-STACK.md#delivery-and-recovery) |

## Learning the lake

For a Mac replay, try normal, narrow and full-screen windows. At the dock press B, open the mint book and compare target dots, then equip a plan. Test Tab and pointer focus in T. Cast, reel and open M. Check that movement and sound stop and the lesson cannot change your tackle. Check depth and distance under the pointer, hide the notes, identify a boat, return and resume reeling. Travel from a boat and while swimming. Use G to reach a species, search from I and follow a cross-link. Land a fish, release it and turn the same specimen in L. Test H and Esc and switch focus during a charge.

## Shoreline checks

For new scenery check joinery, trail risers, porch returns, stone clearance, planting exclusions and slab joints visually. The Mac suite checks the resulting placements and movement. A headless export reads every mesh, transform group and painted atlas. For a new bake, also compare the dock, both approaches, sheds, beach rail, picnic furniture, terrace foundations and shadows on Metal. Travel across the tree and ground-cover transitions in both directions. Revisit a summer flower patch after viewing open water and the same site in winter. Check that visitor motors and bird calls stop on mute and after leaving the area.

## Water reference

[water-views.json](water-views.json) stores the seven matched surface cases. In an isolated study build, use a 1280 × 720 framebuffer, 54° vertical field of view, a July growth texture, 18 seconds of wave time and identity star rotation. Look from each `eye` toward `aim`, apply its `u` uniforms, hide the guide and let the reflected viewport settle before capturing. The rain case isolates surface drops. Check falling precipitation separately. Compare RGB bytes with the corresponding reference captures. Keep fixed inputs and the moving underwater occluder outside the shipped project.

Compare the depth and growth texture hashes with [WaterChecks.cs](WaterChecks.cs). Sample `WaterMaps.Plants(x, z, month)` at x and z from −1497.5 to 1497.5 m in 5 m steps, x changing fastest. Round each result times 255 to a byte and hash the complete array.

## Ecology

From the repository root run `tools/mac.sh ecology check` for calibration, [A–L](../context/ecology/simulation.md#acceptance-cases), field comparisons and ten seeded protocols of 30 casts. Run `tools/mac.sh ecology field` for the public observations alone. The [historical evidence](../context/ecology/factual-audit.md) still governs interpretation. These checks reproduce the simulation and its known errors.

Optional `tools/mac.sh ecology trips /absolute/path/trials.json` accepts [anonymous whole trips](../context/ecology/field-validation.md#matching-whole-fishing-trips). Keep observations outside Git and the game. Ordinary tests and the full calibration require no private data.

## Catch history

The Mac game uses a local versioned save. For a historical import only, the recovery tag contains the original save exporter. Close the app and back up both histories before merging. Never ship player data.

Run `tools/mac.sh catches EXPORT.json NATIVE.json` to preview. Use a disposable destination for rehearsal. The live destination is `~/Library/Application Support/Reel Fishing/catches.json`. Resolve invalid rows on a copy. Review one-based overlap rows and rerun with `--apply`, adding `--skip=2,4` or `--keep-all` when overlaps exist. Repeating the same snapshot adds zero. A longer snapshot must retain the previous suffix. An edited source requires reconciliation.

Version 1 retains original date text and per-source order. The merge compares Eastern dates, with incoming rows first on equal times. Undated rows stay beside the next older dated row in their source or at the end. Verify ambiguous chronology manually. Check counts and inspect both ends of the log after relaunch. Successful replacements leave the previous file at `catches.json.bak`. A save warning means recent catches may exist only in memory. Preserve the file before recovery.
