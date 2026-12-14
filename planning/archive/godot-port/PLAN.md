# Port sequence

- DATE: 2026-12-14
- STATUS: Complete
- AUTHOR: Codex
- ISSUE: none (local planning request, no migration issue filed)

Archived December 14. The original scope below records the migration plan. See [Phase 11](STATUS.md#phase-11-results) for the approved change to device testing and the [current build](../../../context/TECH-STACK.md#mac-build) for development.

Work in order, one phase at a time. Each phase starts from the last accepted build. Within it, split changes into small playable steps in the listed order. [Status](STATUS.md) holds the actual revisions, outcomes and next action. The final two phases have their own [cutover checklist](CUTOVER.md).

## Checks for every phase

1. Start with the relevant [source and test map](../../../context/TECH-STACK.md#verification-by-area). Map each old assertion to its native equivalent, an observed Mac check or an explained retirement. Keep the mapping with the new tests. Use small, versioned data fixtures with inputs, units and expected results. Keep screenshots, comparisons, trips and personal saves private.
2. Replay fixed inputs in both engines. Require exact discrete outcomes for deterministic examples and the original numerical tolerances where available. For random behavior reproduce the seed, draw order and time steps where practical. Compare distributions on fixed ensembles where algorithms differ, agreeing bounds before judging the results. Keep test clocks, weather and teleport controls out of release builds.
3. Run focused checks, the native suite and a fresh export for each accepted increment. While the browser exists, keep its frozen install, `pnpm test`, `pnpm build` and offline play passing. Recheck WebGL 2 wherever shared files change. Run Godot graphics checks on the actual GPU. Test a whole motion and both transitions. Record build, device, results, differences and evidence in the ledger.
4. Compare the same views, times, weather, wave phase and render sizes. Separate cold launch, first-use stalls and steady play. Follow the [graphics protocol](../../../context/GRAPHICS.md#performance-checks) at 1080p and the intended laptop setting. Measure median and p95 frame intervals, frames over 25 ms, memory and GPU time where available. For each route, repeat in reverse build order with 240 warmed frames per run. Investigate regressions outside baseline variation. Require a documented resolution or accepted tradeoff before advancing.

### Where the existing tests move

Use the file stems below from `test/*.test.js` to assign coverage. Split cross-cutting suites by behavior. Each new check should be runnable after the browser files are gone.

| Source suite | Native phase and responsibility |
| --- | --- |
| `game` | 01 bed and sites, 02 time and weather, 03–04 casting and landing, 05–07 boat contacts and swimming, 08 visitors, 09 profile |
| `astronomy` | 02 sky positions, orientation, phase and brightness |
| `lincoln`, `motion`, `audio` | 03 rig, footsteps and line, 04 landing, 05–06 hands and engines, 07 strokes and immersion, 08 ambient sound |
| `ecology`, `ecology-field` | 04 species, encounters, oxygen, paired errors and effort including blank trips |
| `fleet`, `docks` | 03 starting pier, 05 rowboat, 06 remaining hulls, draft and berths |
| `swimming`, `diving` | 07 breath, stamina, bed contact, cameras and discoveries |
| `scenery`, `sites` | 01 terrain seams, 08 construction, clearance and seasonal cover |
| `advice`, `ecology-book` | 09 notes, habitat sampling, seasonal diagrams and navigation |

## 00 Reference

**Work.** Check the current main revision, worktrees, unfinished asset work and local HTML before selecting a baseline. Rebuild from a clean checkout with Node 24 and pnpm 10, run all tests and exercise the file offline. Preserve a private copy and checksum of the exact playable HTML. Once authorized, mark that verified commit with an annotated tag such as `browser-baseline`. Verify a separate checkout of the tag can reproduce it. Keep the active copy at its existing path.

**Record.** Capture the three starts, a cast and blank retrieve, successful catch, line break, rowboat departure, crowded docks, both sides of the waterline, a full dive, rain, dusk, night and menu return. Save representative fixed inputs and expected state traces, the six species' seasonal cases, GLB names and asset hashes. Inventory `bowl.log` origins without changing them. Confirm the actual target Mac, transfer method and acceptable frame budget with Ed. Use the development Mac provisionally if the laptop is unavailable. Mark those results separately.

**Pass.** Restore the reference independently, reproduce one catch and one blank cast from recorded inputs, and identify what is already imperfect. Carry the existing scenery slowdown in [#10](https://github.com/ed-p-may/reel-fishing/issues/10) separately from new regressions. No Godot dependency in the browser build.

## 01 Mac build

**Work.** Confirm the [toolchain choice](PRD.md#proposed-technical-choices) with a minimal exported app that loads a grid, computes a sample sun position and persists a test record. Establish clean import, test, run and export commands. Put sources and tests outside the export allowlist as appropriate. Inspect the bundle. Update the development guide to distinguish the reference game from the Godot preview.

**Then** read `bowl.bin`, `hills.bin`, `cover.bin`, `sentinel.bin` and `gis.json` from the tracked inputs. Port `lake.js`, access grading and the `ground.js` and `hills.js` joins. Build bare terrain with a free camera. Preserve 2 m survey sampling, 4 m central terrain, 0.5 m access patches and the outer hills. Use the original inputs directly or generate caches with a native rebuild path.

**Pass.** From a checkout without `_private/`, launch the exported app offline outside the repo. Compare raw cm/dm samples exactly, interpolated heights within 1 cm, shoreline crossings, both patch edges, hill seams, grid axes and the three starts against Phase 00. Reopen the saved test record after an app replacement. Fail clearly on missing or truncated data. Do not depend on the experiment's generated buffers.

## 02 Water and sky

**Work.** Translate the surface and sky shaders from `sky.js`. Rebuild depth and plant textures, a clipped reflected camera excluding water, wave filtering, shoreline transparency, glints, impact rings, rain, runoff and survey ink. Recheck reflection blur and linear color handling. Recreate the seven [water study views](STATUS.md#evidence-at-scoping) from recorded settings. Test underwater scene depth and color now with a submerged camera, a moving silhouette and repeated surface crossings.

**Then** port `astronomy.js` and `weather.js`. Keep the 1.2212° grid correction, local ephemerides and live Eastern clock. Weather refreshes asynchronously every 15 minutes. Keep previous-week trends, midnight boundaries and labeled cache age. Use a minimal HUD to verify observed conditions.

**Pass.** Reuse the astronomy test tolerances against the existing JPL cases. Test both DST changes, non-Eastern system time, valid, expired and malformed weather responses and no network. Compare daylight, moon phase, rain, shallow transparency, contours and animated reflections in an exported build. Look for inverted images, seams, dark edges, sky leaks, recursive reflections and first-use hitches. Resolve those before extending the scene.

## 03 First cast

**Work.** Import `lincoln.glb` and build the starting dock. Validate named bones, rest pose, skin weights, facial shape keys, sleeve folds, hair UVs, hats and wrist pivots. Recreate the procedural pose, camera, movement and action priority from `models.js`, `motion.js` and `play.js`. Start with walk, jog, sprint and recovery. Add the rod, reel and spoon with charge, flight, splash, sink, pause, retrieve, line-in and cancel. Add the sound bank and synchronized foot, line and reel cues now.

**Pass.** From the normal third-person camera, walk onto the boards, cast and reel back repeatedly. Compare charge ranges, splash point, line path, depth over time and bed clearance across different frame rates. Check the grip, boots, sustained reel, sound toggle, interrupted input, focus loss and recovery. No simulated guaranteed bite is needed here.

## 04 First catch

**Work.** Port `water.js`, `habitat.js`, `ecology.js` and `population.js` as testable calculations. Preserve the seeded spatial cells, thermal and oxygen profiles, resident identities, schools and encounter rules. Add the six lures and five retrieves with a simple selector, species geometry, nearby shoals, profile marks and the complete `fishing.js` state machine. Restore `landing.js`, catch inspection, release and native catch storage. Build the [log migration](CUTOVER.md#catch-history) against synthetic records now.

**Pass.** Run the [A–L ecology cases](../../../context/ecology/simulation.md#acceptance-cases) across all six species, then compare the calibration and field-check outputs. Replace the ecology check, field and trip scripts with independently runnable equivalents. Keep private observations optional. Verify the same individual moves, appears on the profile and can take the lure. Check misses, refused presentations, empty water, hook set, line break, fight and exactly one log entry per catch. Repeated Space must leave the display up until release. Inspect the log after relaunch.

**First play review.** Ed tries an unforced outing, then compares a controlled landing to the browser reference. Resolve differences in timing, camera or difficulty before multiplying them across boats.

## 05 Rowboat

**Work.** Import the fleet library, enable only the starting wooden rowboat and reproduce its approved finish, mirrored ash grain, wetness and trim. Add E transfer, seated stance, oarlocks, grips, stowing, wake, blade wash, mooring, contact sounds and draft checks. Use the [boat dependencies](../../../context/ARCHITECTURE.md#boats-and-hand-contact).

**Pass.** Board from either side where legal, complete several slow and boosted strokes, reverse, coast, cast, land to the open side and disembark. Check seated range, oars against the pier, hand contact, water reflection and sound in dry and wet conditions. Repeat the departure with seven additional visible hulls for the load comparison.

## 06 Fleet

**Work.** Build the other docks and extend the proven transfer path through paddle craft, motor rowboats, bass boat, fish/ski and pontoon. Restore randomized legal berths, speed and draft limits, swept clearance, sliding seat, different stances, engine audio and prop wash. Keep the starting boat fixed. Use the [fleet table](../../../context/BOATS.md) as the per-type checklist.

**Pass.** Check the counts and berth rules over multiple seeds, swapped hull collision checks and the dual-console distance rule. Pilot, boost, fish, land a catch, transfer and disembark in every type. Verify C and line-out restrictions. Reserve overboard and swimmer tests for Phase 07.

## 07 Swimming and diving

**Work.** Add wading, wet clothing, jump, surface strokes, localized displacement, bubbles, breath, stamina and reboarding. Complete the submerged pass with depth, attenuation, caustics, particles, turbidity and filtered sound. Add eye and chase views, animated shoals, benthos, weeds, debris, `relics.glb`, chest hinge, collision volumes and escape paths. Follow the [discovery rules](../../../context/ARCHITECTURE.md#underwater-discoveries).

**Pass.** Repeatedly cross the waterline in both directions. Jump from and reboard each hull. Test shallow clearance, both cameras, a complete pull and kick, patch edges, clear and murky water and return to survey mode. Swim every passage both ways. Exhaust air in both halves under each roof. Open the chest on one breath and verify its session reset. Surfacing refills air independently of stamina. Exhaustion ends the outing without losing catches. Verify identical surveyed depths with and without discoveries.

## 08 Shoreline

**Work.** Finish the ramp and Town Beach first, then terrain materials, roads, residences, piers and paths, near and distant trees, understory, rocks, seasonal foliage, visitor boats, swimmers, geese and woodland audio. Reuse mapped data, procedural placement and the [texture inventory](../../../data/land/README.md). Check costs after each group before adding the next.

**Pass.** Walk both approaches to water, inspect known landmarks and grades, return after travel and verify clear paths. Compare daylight, low sun, winter, rain, reflections and transitions at the edge of each detail band. Measure field flowers, populated shore, deep dives and the busiest fleet view against the same Phase 00 routes. Record any pre-existing scenery differences separately.

## 09 Learning the lake

**Work.** Complete the native HUD, tackle previews, guide, catch log, help, map and travel, cast section, depth/distance probe, five notes and searchable Lake Ecology reader. Port the authored articles, diagrams and the seasonal generator in `tools/seasonal.mjs`. Rebuild all four seasonal maps and depth bars per species without JavaScript. Keep lessons independent of live resident positions.

**Pass.** Replay every [player action](../../../README.md#a-first-cast) on keyboard and trackpad in narrow, full-screen and normal windows. Confirm 5 ft dashed and 10 ft solid contours, lure and bed agreement, chart orientation, boat and dock markers and travel resets. Check line-out restrictions, lesson choices, all 24 seasonal maps, offline search, pause and resume during a cast, no stuck inputs or sounds, and inspection after release. Reconcile all test rows before [Mac acceptance](CUTOVER.md).
