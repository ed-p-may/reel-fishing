# Mac game checks

Run `tools/mac.sh test` from the repository root. The [checks project](Checks.csproj) compiles the simulation with .NET 10 and reads the tracked data without running Godot. For changes to scenes, art, sound, input or packaging, also run `tools/mac.sh export` and play the exported app on Metal. See [Mac setup](../context/TECH-STACK.md#mac-build).

[terrain.json](terrain.json) preserves independently sampled reference values. If the survey or grading changes, check affected points against the source data before updating the fixture. Record the reason for any change.

X increases east, Z south. Coordinates, elevations and the start field `feet` (foot position above lake datum) are metres. Yaw is radians. Raw grids use centimetres for the Bowl, decimetres for hills and bytes for cover and brightness. Depth is in feet. Native interpolation must match within 0.01 m and stay on the correct side of zero.

| Area | Native coverage |
| --- | --- |
| Terrain | `LakeChecks.cs` compares raw values, axes, interpolants, shoreline pairs, patch boundaries, hills and three starts. It also rejects bad inputs. |
| Grading | `Program.cs` checks basin, island, submerged heights and unmodified edges. WalkChecks covers the starting pier. |
| Shoreline and mesh | `Program.cs` checks transition area, edge sharing, winding and rendered heights. [ShoreChecks.cs](ShoreChecks.cs) samples every mapped road segment and tests clear access routes, casts, collision footprints, backing away and planting exclusions. |
| Sun and moon | `SkyChecks.cs` uses all 13 JPL positions, angular sizes, moon fraction, limb orientation, brightness, grid and star rotations, both DST boundaries and a Pacific host clock. |
| Weather | `SkyChecks.cs` covers weekly trends, rain at midnight, malformed payloads, age thresholds, disk reload, overlap and failed requests with a fake HTTP handler. |
| Sky and wetlands | [SkyEventChecks.cs](SkyEventChecks.cs) exercises the shared outing roll, cooldown across launches, rain clearing, rare nights across midnight, trail gaps and weather suppression. Test the [visual checks](../context/GRAPHICS.md#where-to-make-a-change) on Metal. |
| Water textures | `WaterChecks.cs` compares SHA-256 of the full big-endian depth texture and January, July, October and December growth bytes, plus runoff and immersion. |
| Rendering | Compare the [seven surface views](#water-reference), moon phases, rain, reflections and depth cues. Cross the waterline in both directions. |
| Casting | [CastChecks.cs](CastChecks.cs) covers a silver spoon, open water and pier obstruction, splash timing, sag, water entry, five retrieves, pause, bed clearance and line-in. The 30, 60 and 144 Hz cases preserve the original per-rate timing. All six lures are checked at rest, under retrieve and on pause. |
| Walking | [WalkChecks.cs](WalkChecks.cs) checks heel and toe clearance and planted contact through the walk, jog and sprint. It also exercises heel contacts, blocked travel, shore access, interrupted charge, 20-second sprint and five-second recovery at the same three rates. |
| Lake ambience | [AmbienceChecks.cs](AmbienceChecks.cs) checks wind, all 43 dock sites, direction, open water, hull wash and immersion. In the app, turn on sound with N, approach the bank, turn away, board, row and drift. Listen through a cast, a retrieve and a dive. Check silence in menus, on focus loss and when muted. |
| Rig and audio | [CastChecks.cs](CastChecks.cs) checks lift response, tap momentum, tip settling and crank travel at 30, 60 and 144 Hz, plus fish load. Export checks the imported rig and audio clip ranges. Inspect boot contact, both grips over a full turn, short and held lifts, a run and the handoff after landing. Check muting, interrupted casts and resuming a retrieve. |
| Ecology | [EcologyChecks](EcologyChecks.cs) checks seasonal census, habitat, movement, winter roaming, following a lure, refusal and cooldown. See [ecology](#ecology) for the longer field and effort runs. |
| Fish motion | [FishMotionChecks.cs](FishMotionChecks.cs) checks stroke continuity, line load, species differences, settling and release at 30, 60 and 144 Hz. In the export, watch the tail through a turn, check contact at pickup and hold each fish for at least four seconds before release. |
| Catch and save | [CatchChecks](CatchChecks.cs) checks the bass grip threshold and pickerel clearance, then follows a moving profile mark through the July dock replay, a miss, hook set, line break, empty cast and repeated Space. [BookChecks](BookChecks.cs) tests round trips, conflicts, backup and failed writes. |
| Fleet and docks | [RowboatChecks.cs](RowboatChecks.cs) tests both approaches, safe return, seated range, line restrictions, helm response, reverse, draft, pier sweep, swim zone and gunwales at 30, 60 and 144 Hz. [FleetChecks.cs](FleetChecks.cs) verifies all 43 docks, fleet counts and clearance across 12 seeds, both hull collision orders, boosted travel, stance restrictions and trips in each type. Follow the [fleet replay](#fleet-and-docks). |
| Swimming and diving | [SwimChecks.cs](SwimChecks.cs) covers water transitions, air, rescue, reboarding, passage escapes, chest reset, survey invariance, the deep-water pass, booth clearance and one ring chance per dive. Inspect the five unmarked sites from both sides. Check the bass through a full peek and retreat. During a ring, check stereo direction, pause, mute and surfacing. Check the silhouette on Metal from chase and X views. Let it pass, then on another dive turn and swim toward it. It should vanish before you can center it. In the app dive under a roof, return to the surface and reboard. Check that exhaustion returns Lincoln to the ramp with his log intact. |
| Hidden places | ShoreChecks covers cabin entry and exit. SwimChecks covers the house crossing and open roof ascent. SkyEventChecks covers the rare formation, weather, twilight and unchanged history. |
| Lake encounters | [EncounterChecks.cs](EncounterChecks.cs) exercises the seven ordinary routes, the shared mystery draw, morning and depth restrictions, the separate footprint, history isolation, dock clearance, repeat suppression, reach and boarding priority. The [beaver study](../context/WILDLIFE.md#worked-example) adds glide height, alternating strokes, contour visibility, wake strength, paddle contact and dive clearance checks at 30, 60 and 144 Hz. The [moose study](../context/WILDLIFE.md#moose-feeding-study) checks muzzle immersion, weed pickup, hoof clearance and planted feet through the pivot, contact with the rendered bank, hock height, lower leg length and the return to shore at the same rates. The [eagle study](../context/WILDLIFE.md#eagle-fishing-study) checks the strike, a single lift, wing clearance, fish tail clearance during the climb and departure at those rates. The exported app checks the nine rigs, bone axes, weights, pigment, UVs, shared coat texture and both fur masks at headless startup. On Metal, watch entry and exit from both banks and a boat, check both dive views, and listen for one panned slap with sound on and silence with mute. Try a duck out of reach and beside the hull, drag it, then release with click, E and Esc. Check camera, drift, casting and catch log. Approach the skipping stones, follow the last crest’s wake, then check the passing shadow from the helm while turning, jumping or showing contours. |
| Stillness visits | [StillnessChecks.cs](StillnessChecks.cs) checks shared odds, weather, real shore and hull sites, interrupted visits and a fixed strike with and without the dragonfly. Verify feet, perches, water rings and motion in the exported game. |
| Visitors | [TrafficChecks.cs](TrafficChecks.cs) exercises eligibility, marked water, all five routes, visitor timing, speed and flock movement. See [shoreline checks](#shoreline-checks). |
| Chart and profile | [WaterChecks.cs](WaterChecks.cs) compares the surface texture to the chart at four survey points and checks the cast endpoint and vertical range. The 36 m lesson profile uses the same sampler. |
| Fishing notes | [AdviceChecks.cs](AdviceChecks.cs) covers the five sites, target depths, count to depth, tackle, runoff, seasonal change and spawning. |
| Reader and seasons | [Seasonal.cs](Seasonal.cs) checks offline links and search, all six portraits, the historical section and winter and summer basin rows. Its SHA-256 fixture covers all 24 reference grids and depth pairs in species order, spring through winter. |
| Menu and control checks | Follow [Learning the lake](#learning-the-lake) with keyboard, pointer and trackpad. |
| Launch, update and rollback | Use the [delivery checklist](../context/TECH-STACK.md#delivery-and-recovery). Test with disposable saves. Verify a previous catch in 3D after updating and after restoring the prior app and save. |

## Fleet and docks

[RowboatChecks.cs](RowboatChecks.cs) follows the boot targets from dock and sloping bank in both directions at 30, 60 and 144 Hz. It also checks the longer hop at the first available landing on a return trip. In the exported app, compare the starting dock from the side and chase camera. Watch the approach, the split stance over the gap and the turn into the seat. Step back out and check that Lincoln rises before pushing off. Repeat from shore and on a standing boat.

[SwimChecks.cs](SwimChecks.cs) checks push-off, splashdown, approach speed, bracing outside the rail and clearance before crossing at 30, 60 and 144 Hz. In the Mac app, watch **J** through the first full tread, then press **E** and follow both hands, the leading knee, trailing boot and return to the oars or rod. Compare a seated rowboat and a standing bass boat from the side and chase camera. For **Option + W**, include acceleration, a full stride and release. Check that the right palm stays on the handle through the backswing.

Watch both canoe sides in profile through pickup, a catch, a full pull, recovery and release. Check that the upper wrist clears the face and the lower hand stays on the shaft. Look down across the kayak to check the shaft passes outside each knee. Compare the heels against the floor or tread during forward and reverse strokes, turns and boost. Repeat the walk, jog and sprint from the side, checking the cuff against the boot as the trailing heel rises.

Board and leave each of the [seven hull types](../context/BOATS.md). Test forward, reverse, steering, boost, one cast, landing and a return to the dock. Check oar and paddle grip, deployment, a full stroke and stowing. Test both stances on the fish/ski boat. Compare [rowboat departure](../context/GRAPHICS.md#performance-checks) at normal and increased load.

## Learning the lake

For a Mac replay, try normal, narrow and full-screen windows. At the dock press B, open the mint book and compare target dots, then equip a plan. Test Tab and pointer focus in T. Cast, reel and open M. Check that movement and sound stop and the lesson cannot change your tackle. Check depth and distance under the pointer, hide the notes, identify a boat, return and resume reeling. Travel from a boat and while swimming. Use G to reach a species, search from I and follow a cross-link. Land a fish, release it and turn the same specimen in L. Test H and Esc and switch focus during a charge.

## Shoreline checks

The suite checks that waterline clusters repeat on revisits, meet the rendered bed, include emergent and submerged details and keep access lanes clear. On Metal, watch a wave rise and recede past the same stone. Compare the wet edge, reflections and submerged detail, then cross the surface and return. Check the open beach, ramp, a rocky bank and winter rushes.

Watch a full goose wingbeat from below and ahead. Check the wrist and primary tips against the sky. Look across the winter launch cove for repeating stripes on the banks, then revisit in summer.

At the dock and from a kayak, watch a small bluegill, a long pickerel and a largemouth bass from pickup through release. Rotate the camera during inspection. Check the line from fingers to mouth, clearance below the tail and the thumb inside the bass’s lower lip. On the kayak check that boots stay inside the hull while Lincoln turns.

For new scenery check joinery, trail risers, porch returns, stone clearance, planting exclusions and slab joints visually. The Mac suite checks the resulting placements and movement. A headless export reads every mesh, transform group and painted atlas. For a new bake, also compare the dock, both approaches, sheds, beach rail, picnic furniture, terrace foundations and shadows on Metal. Travel across the tree and ground-cover transitions in both directions. Revisit a summer flower patch after viewing open water and the same site in winter. Check that visitor motors and bird calls stop on mute and after leaving the area.

## Water reference

[water-views.json](water-views.json) stores the seven matched surface cases. In an isolated study build, use a 1280 × 720 framebuffer, 54° vertical field of view, a July growth texture, 18 seconds of wave time and identity star rotation. Look from each `eye` toward `aim`, apply its `u` uniforms, hide the guide and let the reflected viewport settle before capturing. The rain case isolates surface drops. Check falling precipitation separately. Compare RGB bytes with the corresponding reference captures. Keep fixed inputs and the moving underwater occluder outside the shipped project.

Compare the depth and growth texture hashes with [WaterChecks.cs](WaterChecks.cs). Sample `WaterMaps.Plants(x, z, month)` at x and z from −1497.5 to 1497.5 m in 5 m steps, x changing fastest. Round each result times 255 to a byte and hash the complete array.

## Ecology

From the repository root run `tools/mac.sh ecology check` for calibration, [A–L](../context/ecology/simulation.md#acceptance-cases), field comparisons and ten seeded protocols of 30 casts. Run `tools/mac.sh ecology field` for the public observations alone. The [historical evidence](../context/ecology/factual-audit.md) still governs interpretation. These checks reproduce the simulation and its known errors.

Run `tools/mac.sh ecology bites [weather.json]` to measure how forgiving the fishing is. [BiteChecks.cs](BiteChecks.cs) sends a beginner, a field book follower and an angler casting at visible fish to the starting dock and around the lake, across seasons and hours. It reports bites per cast, minutes per bite, how close fish came and how fast they swam. It asserts nothing and can take 15 minutes. Pass the game's saved `weather-v1.json` to replay a recent session.

Optional `tools/mac.sh ecology trips /absolute/path/trials.json` accepts [anonymous whole trips](../context/ecology/field-validation.md#matching-whole-fishing-trips). Keep observations outside Git and the game. Ordinary tests and the full calibration require no private data.

## Catch history

The app saves catches locally. Check that a new catch retains its markings after reopening the log. An older record with no pattern should show the first skin. In a dive, watch a school turn and compare the gills, fins and tail with a fish on the line and a lip-held bass through release. Compare the open mouth, raised gill edge and tail joint in profile and from a three-quarter angle. Check a 9″ bass on the line and an 18″ bass in the hand. Compare each [profile](../data/fish/README.md) from the side. Look for a separate trout adipose fin, two perch dorsals, a long pickerel bill with a dark eye bar, rounded crappie fins and a bluegill ear flap. Check clearance below the pelvic fins in the static bluegill guide plate and while rotating the fish in the catch log.

The following commands apply only to an existing historical export. Close the app and back up both histories before merging. Never ship player data.

Run `tools/mac.sh catches EXPORT.json NATIVE.json` to preview. Use a disposable destination for rehearsal. The live destination is `~/Library/Application Support/Reel Fishing/catches.json`. Resolve invalid rows on a copy. Review one-based overlap rows and rerun with `--apply`, adding `--skip=2,4` or `--keep-all` when overlaps exist. Repeating the same snapshot adds zero. A longer snapshot must retain the previous suffix. An edited source requires reconciliation.

Version 1 retains original date text and per-source order. The merge compares Eastern dates, with incoming rows first on equal times. Undated rows stay beside the next older dated row in their source or at the end. Verify ambiguous chronology manually. Check counts and inspect both ends of the log after relaunch. Successful replacements leave the previous file at `catches.json.bak`. A save warning means recent catches may exist only in memory. Preserve the file before recovery.
