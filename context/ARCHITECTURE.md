# Architecture

## From launch to frame

[project.godot](../godot/project.godot) opens [Bowl.tscn](../godot/Bowl.tscn). [Bowl.cs](../godot/Bowl.cs) initializes the lake, camera, sky, scene and player. [Fishing.cs](../godot/Fishing.cs) coordinates input, movement, casting and panels. The [test project](../native-tests/Checks.csproj) compiles the platform-independent simulation files directly. Keep Godot nodes, rendering and input in the scene layer so the same simulation code runs under the [plain .NET checks](../native-tests/README.md). Keep controlled clocks and rolls in those checks or isolated studies.

## Coordinates and units

| Value | Meaning |
| --- | --- |
| World X, Y, Z | Metres east, up and south. The lake surface is Y = 0. For EPSG 26986, X = easting − 50200 and Z = 899900 − northing. The vertical reference is 277.97 m. |
| Heading | Yaw in radians. Zero faces north (−Z). Positive world Z points south. |
| `Lake.Height(x, z)` | Signed metres. Interpolate the source grid, then apply local access grading. Preserve zero and submerged samples. |
| `Lake.Depth(x, z)` and lure depth | Positive feet below water. Keep these depths separate from the Z coordinate in metres. Convert depth to scene Y with `-feet * 0.3048`. |
| Range and fish length | Horizontal cast range in metres and fish length in inches. Scale the fish into metres with `length * 0.0254`. |
| `dt`, `t` | Simulation seconds. Use distance travelled to advance the stride. |

## Sky and lake time

Use [Solar.cs](../godot/Solar.cs) for celestial positions and Eastern time. [Weather.cs](../godot/Weather.cs) handles live observations, cache age and offline fallback independently of the rendering loop.

### Sky and wetland sightings

[SkyEvents.cs](../godot/SkyEvents.cs) admits one event per launch across this group. A single one-in-seven roll covers balloon, rainbow, shooting star and fireflies. A separate draw keyed to the Eastern night (noon to noon) reserves one chance in 120 each for the aurora, meteor shower and three moving lights. The lights need open sky, less than 18% cloud and a sun below −18°. They share one direction and fade in the sky shader, end immediately at twilight or interruption and skip the history write. Weather, daylight and viewing conditions can veto either draw. A seven-streak shower uses one slot. The last kind and Unix time in `user://last-sighting.txt` suppress a repeat for 48 hours. Losing that file only loses the cooldown. Keep future competing sky events in this scheduler.

The rainbow needs low sun and live evidence of rain within 90 minutes. The last completed wet hour can cross midnight. A daily total, cold offline start or cached reading alone cannot trigger it. [SkyShow.cs](../godot/SkyShow.cs) takes the final camera pose and advances on unpaused play time. The two arcs, low northern curtain and world-fixed streaks share [the sky shader](../godot/Sky.gdshader) with the reflection. [Horizon.cs](../godot/Horizon.cs) builds a striped balloon on a downwind route between two terrain horizons and a single instanced [firefly](../godot/Fireflies.gdshader) draw over the southern rush roots. These visuals have no fishing, control or audio callbacks.

## Casting, fish and catches

[Fishing.cs](../godot/Fishing.cs) handles the third-person camera, input and prompts. [Walker.cs](../godot/Walker.cs) owns distance, gait phase, running stamina and transitions between land and water. [Casting.cs](../godot/Casting.cs) handles pier clearance and the six lures from charge through retrieval, bite, fight and catch. Both are plain C# and use the lake coordinates above. The line length and pier clearance are in metres. Depth and bed readings are in feet. `CastState.Fish` means the lure is in the water.

[WaterColumn.cs](../godot/WaterColumn.cs) samples habitat, temperature, oxygen and light. [Ecology.cs](../godot/Ecology.cs) supplies seasonal species profiles and presentation response. Advance [Population.cs](../godot/Population.cs) once before each cast tick. The nearby school meshes, four-metre [profile slice](../godot/CastProfile.cs) and strike all use the same residents. During a cast, `Encounter` records which fish notice the lure and the next `Advance` turns them toward it, so keep that order. Following and roaming state must survive a weather refresh, which rebuilds residents. Exclude the hooked key from the schools and keep a 45-second cooldown after release. Never create a fish to satisfy a cast.

The catch transition writes one record to [CatchBook.cs](../godot/CatchBook.cs). [Landing.cs](../godot/Landing.cs) uses the leader length from `Casting.LeaderDrop` to choose a hand pose and frame the fish until release. [Tackle.cs](../godot/Tackle.cs) routes the line through the pinch to the mouth. For a lip grip, the lower rim of the catch mesh (`Catch3/Part3_0`) follows the thumb and index finger. [FishMesh.cs](../godot/FishMesh.cs) uses the [same profile](../godot/FishProfile.cs) for both resolutions of each species and wraps the muzzle around an open mouth. UV.y identifies upper and lower lip vertices even where the rim curls back. UV2 carries opening weight and throat shading. [Fish.gdshader](../godot/Fish.gdshader) moves the lower contact by (−0.016, −0.053) body lengths at full grip. Keep that displacement in sync with the rim offset in Landing. Test the line and lip poses on either side of 12 inches. [CatchLog.cs](../godot/CatchLog.cs) uses its own 3D viewport and rebuilds the specimen by name, length and optional pattern (0–3). The resident key selects the same pattern on every refresh. Legacy records and field guide plates use pattern 0. A failed write leaves the catch visible in memory with a warning. See [history and recovery](../native-tests/README.md#catch-history).

The four school instance channels carry phase, pattern, swimming effort and signed turn rate. Trout, pickerel and bass advance the stroke with swimming speed and carry its phase through a school refresh and hook set. [FishMotion.cs](../godot/FishMotion.cs) reads tension, surges and reeling for the fight. Its clock keeps running while Lincoln holds the fish and lowers it. Using the reversible arm timeline for fatigue would freeze the struggle on display and replay it on release. These poses never affect pursuit, tension or catch odds.

[RodMotion.cs](../godot/RodMotion.cs) reads the cast and advances damped springs for grip movement, tip lag, load and reeling. Fish length in inches, tension and surges drive the visible bend. Keep lure depth, strike detection and break thresholds in [Casting.cs](../godot/Casting.cs). A quick tap and a held lift affect the lure immediately while the rod follows through.

[Angler.cs](../godot/Angler.cs) solves the elbows in body space using the GLB’s rest transforms. Keep the entire crank orbit within arm reach before solving the hands. [Tackle.cs](../godot/Tackle.cs) uses the same crank angle as the wrist, bends fixed-length sections toward the line and threads the filament through the guides. The last guide anchors the sampled line, water entry and lure.

[LakeAudio.cs](../godot/LakeAudio.cs) takes heel contacts, cast events and retrieve speed from the simulation. Losing focus clears held input, cancels only an unfinished charge and silences active voices. Tab explicitly resets the line and switches camera controls.

## Menus and field guide

[FieldDesk.cs](../godot/FieldDesk.cs) routes the menus and clears held inputs and playback on entry. [Bowl.cs](../godot/Bowl.cs) suspends world updates while reading or unfocused. Returning restores the cast with the reel stopped and refreshes Eastern time. The tackle box can replace a lure by bringing the line in. Fishing notes can only equip with the line in.

[LakeChart.cs](../godot/LakeChart.cs) draws north up, with the same positive-east X and positive-south Z as the survey. The pointer samples the bed directly. Chart travel stops boarding, leaves the boat in place and clears the cast, swimming and camera offsets. [Discoveries](../godot/Discoveries.cs) keep their session state.

[Advice.cs](../godot/Advice.cs) ranks potential targets at five fixed sites from conditions, habitat and presentation. It accepts a water column and has no access to the player's fish list. Both the 36 m section across the slope and the [cast profile](../godot/CastProfile.cs) use 141 bed and cover samples along their respective bearings. Only the cast profile includes live fish.

[Reader.cs](../godot/Reader.cs) displays [local chapters](../godot/reader/articles.json) with chapter IDs as cross-reference targets. The historical lake section, runoff and strike plates are static illustrations from the original book. Temperature and oxygen rows use the water state when the guide opens. [Portrait.cs](../godot/Portrait.cs) renders copies of tackle and specimens in separate viewports. Only focused or hovered lures animate, subject to the Mac Reduce Motion preference.

## Rendering water and sky

[Bowl.cs](../godot/Bowl.cs) drives the free camera. It updates [Solar.cs](../godot/Solar.cs) once per second using UTC instants, and schedules [asynchronous weather updates](../godot/Weather.cs) separately. [LakeView.cs](../godot/LakeView.cs) shares refracted directions, angular radii, the moon’s illumination and the sidereal rotation with the shaders. Wave animation advances on frame time.

- Layer 1 contains sky, terrain, dry Lincoln, tackle and the above-water [pier](../godot/Pier.cs). The mirrored camera looks across Y = 0 with inverted up, clips submerged terrain in the ground shader and sees only layer 1. The immersed rig, line, submerged post lengths, water, precipitation and the submerged pass are on layer 2. The reflected viewport scales to 72% of the rendered image with a 1,100 px width cap. A four-sample filter softens the reflection. Depth and plant textures carry numerical values, so they skip color-space conversion.
- Keep the survey datum fixed at zero. In the last 5 mm of approach the rendered sheet stays just ahead of the near plane. Underwater, disable the mirror and the sheet. [Dive.gdshader](../godot/Dive.gdshader) reconstructs the first opaque hit from Forward+ reverse-Z depth and attenuates scene color over the shorter path to that hit or the water ceiling. Opaque geometry therefore occludes the bright surface. Immersion also requires the camera to be over the lake footprint because some distant terrain falls below datum.

- [Water.gdshader](../godot/Water.gdshader) keeps the middle of the lake mesh on a 37.5 cm world grid around the camera. The perimeter reaches the lake bounds. Wind drives two crossing waves in the shallows. Displacement fades with depth, distance, immersion and proximity to the separate swimmer patch. Reverse-Z depth gives the path from the surface to the first solid hit for transparency and broken foam. [LakeLight.gdshaderinc](../godot/LakeLight.gdshaderinc) shares wave timing with the damp ground and stone finishes and the caustic pattern with the dive pass.

## Seasonal diagrams

The build runs [Seasonal.cs](../native-tests/Seasonal.cs) after terrain and dock initialization. [Program.cs](../native-tests/Program.cs) passes the staging directory when importing or exporting. Only that staged copy receives `seasons.bin`. [SeasonPlates.cs](../godot/SeasonPlates.cs) reads two quartile bytes followed by 40 × 54 north-up density bytes per season in species order. Each month uses a fresh Population with seasonal defaults, 25% cloud, a 3 mph breeze and the sun at Eastern noon on the 15th of that month in 2026. Advance by zero seconds in adjacent 228 m blocks so each home cell is counted once. Keep this spacing aligned with `Population.Advance`. Only positions within the main Bowl map count.

Pool individual fish from three months per season. Both the smoothed 40 m grid and the rounded depth quartiles use those same fish. Normalize colors separately per map. The bars share a depth scale. The book clips the grid to the survey shoreline and island and never reads the player's population. Review the short habitat labels against the maps after ecology changes.

## Swimming and diving

[Swimmer.cs](../godot/Swimmer.cs) tracks immersion separately from dive depth. Start swimming past 1.33 m and resume wading at 1.21 m to avoid flickering between poses. Only forward motion in water deeper than 2.15 m can start a dive. Without scuba gear, breath recovers at the surface while swim stamina continues to drain. Running out of air under a roof sends Lincoln toward the nearer opening. Exhaustion resets the walker at the ramp and leaves the catch book alone.

The Town Beach door rests slightly ajar. Opening it reveals the kit. A separate interaction after the swing removes the tank and unlocks scuba with a local `user://scuba-found` marker. Only discovery persists across launches. Chart travel keeps the worn outfit. Check eligibility before opening the tackle box because opening a page stops boat motion and cancels casting input. While equipped, Lincoln stows his rod and both swim reserves stay full. Release movement to coast and level out. The existing depth, collision, discovery and shark checks still apply.

[SwimPose.cs](../godot/SwimPose.cs) follows the 1.8 s stroke clock. The animated hands and ankles drive local surface displacement in world space. [Diving.cs](../godot/Diving.cs) handles the camera and gauges. [LakeAudio.cs](../godot/LakeAudio.cs) filters sound as the listener submerges.

### Lake encounters

[Encounters.cs](../godot/Encounters.cs) reserves one launch in twenty for a lake mystery. On the remaining launches, six animals and the rubber duck share a one-in-seven chance. After 12–32 seconds with the line in, it checks the view, daylight, weather, depth, vegetation and traffic every four seconds. The first suitable route spends the draw. The most recent ordinary kind has a 48-hour cooldown in `user://last-encounter.txt`. A prior sky sighting, stillness visit or visible shark blocks this group. Once an encounter starts it excludes those other groups for the outing.

[EncounterShow.cs](../godot/EncounterShow.cs) poses the selected [model](../godot/EncounterModel.cs) in lake coordinates. The nine characters use [Blender armatures](GRAPHICS.md#animal-rigs) with one skinned mesh apiece. The duck retains its rigid body. The bears and moose use surveyed banks. Bears blend from a four-beat walk into paddling as the bottom drops away. [MooseMotion.cs](../godot/MooseMotion.cs) plants the hooves in lake coordinates through the turn and walk. The jaw carries the weeds and its contact with the lake triggers a ripple on the dip and lift. [BeaverMotion.cs](../godot/BeaverMotion.cs) samples the crossing by encounter age. The beaver tucks its forefeet, alternates hind kicks and lifts the tail with a delayed paddle bend. The impact time and position drive a single ring, spray and panned slap. [EagleMotion.cs](../godot/EagleMotion.cs) coordinates the eagle’s reach, wrist recovery and tail fan. The grip and visual catch follow one leg pivot. The prey never enters the fish simulation. The otter pauses on its back between half rolls. Other paths start relative to a dock, the hull or the view and stay fixed after selection. The water shader has separate animal wakes and a wildlife ring. Only the beaver uses the panned tail splash. These models have no collision bodies or fishing callbacks. Casting, travel and free flight clear the encounter. Pausing freezes its clock.

Mysteries share the same outing limit and leave no encounter history. The first eligible route wins. From April through November the western bank can show three skips and a single stride or, separately, a bare print on wooded mud. The print uses the terrain shader. In calm daylight before 11 AM Eastern the three crests need at least four metres of water. A widening ring continues after submersion. A slow boat over five metres of water can see a passing shadow along a fixed cross-hull path. Diving or switching to contours defers selection. An active shadow clears on transfer or contour view. None of these effects enters the fish population, steering or catch records.

[DuckInspection.cs](../godot/DuckInspection.cs) temporarily moves the same duck to Lincoln’s hand and saves the chase camera pose. A click selects the duck directly. E gives boarding and stepping ashore priority. Releasing restores the pose and resumes the frozen drift without writing to the catch log.

### Stillness visits

[Stillness.cs](../godot/Stillness.cs) gives one in three launches a chance at one visit across the seven animals. It waits 10–16 seconds for continuous quiet, including pauses with a lure in the water. Weather, daylight, posture, gear and local clearance determine eligibility. Travel and switching to the free camera clear the scene without rerolling the outing. Pausing stops the clock.

[Wildlife.cs](../godot/Wildlife.cs) samples the final cap, guide and rocking wooden rail transforms after the fishing pose. Check the brim vertex if the summer cap changes. The chickadee and raccoon use the wooden rowboat geometry. The otter checks both sides of the kayak. The school of minnows is visual only. None of the seven participates in population, lure, input or camera logic. A separate water shader ring lets the otter and turtle surface without replacing strike cues. The public pier has a permanent narrow sloping board outside its walkable footprint. Keep the board and turtle path aligned.

### Underwater discoveries

[DeepPass.cs](../godot/DeepPass.cs) gives a level view one 30% chance per dive once Lincoln is at least 9 m down over a bed at least 14.5 m deep. That contour isolates the deepest basin on the current survey. [GreatWhite.cs](../godot/GreatWhite.cs) draws the silhouette between the dive pass and bubbles. Keep the path fixed in world space and check both the swimmer and the camera as it recedes. Turning or swimming toward it starts a one-way fade. The encounter has its own random source and no collision, ecology or save state.

The [discovery volumes](../godot/Discoveries.cs) constrain swimming, escape and camera placement independently of the survey. Keep those volumes out of bed and lure depth calculations. [DiveWorld.cs](../godot/DiveWorld.cs) places nine sites with bubble trails and five unmarked finds. The chest stays open for the session. The bass in the bowl is a display model from [Specimens.cs](../godot/Specimens.cs). It never enters the fish population. The gnome’s line is decorative. Only the main bodies of the finds constrain swimmers and cameras. The booth and its open door share one solid volume. [Benthos.cs](../godot/Benthos.cs) builds nearby 8 m patches using the lake grade and habitat. Seed by patch so revisiting a patch reproduces the same cover.

## Sound timing

[LakeAudio.cs](../godot/LakeAudio.cs) handles [recorded clips and cue times](../data/sounds.md), one-shot events and loops. Test line pickup, casts, reeling, footsteps, blade entry, drips, engine transitions, swimming and the submerged filter. Pause and focus changes must stop sustained sounds.

[LakeAmbience.cs](../godot/LakeAmbience.cs) samples the nearest land–water crossings within 20 m of Lincoln, including beneath docks. It updates after movement and keeps the direction in world space so turning the camera pans the bank without resampling. The wind follows weather and tree cover. Hull lapping is strongest at rest and fades as the wake builds. The three stereo loops fade independently, start at varied offsets and drop away underwater. Boarding, jumping, landing a fish and cancelling a cast clear movement input without interrupting the lake. Mute, focus loss, menus and closing the app stop all voices.

The first approach within 6 m of the telephone at least 1 m down with the camera submerged gets one 8% chance per dive. Surfacing resets the visit. The roll is independent of fishing and other sounds. A muted visit still counts. A short synthesized double ring pans with the camera through the lake filter and stops on ascent from exhaustion, surfacing, mute or interruption.

Sound follows Lincoln’s position and camera bearing. The closest visible goose represents the flock. Woodland calls require dry, elevated terrain with mapped tree cover outside the access clearings. Boat timbres are illustrative. Each hull emphasizes a different frequency of the same recorded water slap. Player engine speed follows travel, with the motor rowboat switching from oars under boost. The active visitor can contribute a distant motor.

## Boats and hand contact

[BoardingPath.cs](../godot/BoardingPath.cs) samples the pier or bank toward the boat and lays out alternating footfalls on either side of the gap. It reverses the route for a departure. Both the walker and the rig use the same timed marks. Keep planted boots fixed on land and apply hull motion only to the portion of each step aboard. The crossing sets the heel of the boat. The last step blends into the pilot stance before the oars deploy. Waders use the step targets on the water return clock.

[WaterTransfer.cs](../godot/WaterTransfer.cs) blends from the current joint rotations at takeoff, entry, reboarding and recovery. The jump ends at foot contact with the lake. The pose continues down into the first swimming stroke while control resumes. For boarding from a swim, the controller and wrist targets share the same elliptical estimate of the gunwale. Extra distance extends only the approach. Transform handholds through the rocking hull before solving the arms.

During a sprint, [Angler.cs](../godot/Angler.cs) drives the grip from the stride phase with the elbow leading the wrist. [Tackle.cs](../godot/Tackle.cs) adds the delayed flex toward the tip. Keep this motion tied to the idle carry so it fades with pace and leaves line tension and casting alone.

[Lake.cs](../godot/Lake.cs) sites 43 piers at shoreline crossings. Walking, casting, navigation and [pier meshes](../godot/Pier.cs) use the same positions. [Fleet.cs](../godot/Fleet.cs) places the fixed first rowboat and reserves randomized berths for the rest of the [fleet](BOATS.md), deeper drafts first. It checks both sides as needed and keeps a 32 m departure lane clear, including summer swim restrictions. Check center depth in feet, six hull samples for obstructions and both hulls’ axes for overlap. [Rowboat.cs](../godot/Rowboat.cs) controls the current craft, stance and transfers. Translation uses steps of at most 0.22 m. A legal step ashore must leave Lincoln within the 4.35 m boarding radius.

[Rowing.cs](../godot/Rowing.cs) drives the stern-facing turn, paddle strokes, sliding helm seat and blade immersion. The oars, paddle grips and wheel use hull-local targets. In the canoe the upper hand cups the T and the lower hand draws the shaft back past the knee. In the kayak the shaft shifts toward the working side to clear the raised knee. Solve both legs toward fixed hull positions on the canoe floor or kayak tread so the torso can rotate without swinging the boots. Match those positions to the hull when changing a seat or footwell.

The fish/ski seat slides back 0.62 m for a standing cast. Its consoles stay fixed. [Angler.cs](../godot/Angler.cs) solves contact in Lincoln’s scaled body frame. Keep seat and drive independent so Lincoln can stay seated while the blades fold. [Landing.cs](../godot/Landing.cs) turns him toward an open gunwale and returns the fish there without moving the hull. In the canoe and kayak the legs stay aligned with the hull as the upper body turns toward the catch. [LakeView.cs](../godot/LakeView.cs) and [LakeAudio.cs](../godot/LakeAudio.cs) read the same blade pressures. Engine loops follow commanded travel and actual speed relative to each boat’s boost speed. The utility outboard runs under Shift. Wash scales with beam and the propeller trail starts aft of the transom at speed. Normal window close stops playback before the audio server exits.

## Shore detail

[Shore.cs](../godot/Shore.cs) decodes the road distance field, half-metre contact and path mask, fixed collision boxes and ground paint from [shore.bin](../data/shore.bin). Its surface records follow the four-metre survey grid, then each half-metre access patch in row order with shared edges stored once. [Bowl.cs](../godot/Bowl.cs) binds these to terrain vertices. Preserve the order when changing the generator or [Terrain.cs](../godot/Terrain.cs). Walking and landing check the access obstacles and rotated GIS footprints. Terrain elevations, water depth and the cast still come from [Lake.cs](../godot/Lake.cs).

[Shoreline.cs](../godot/Shoreline.cs) shares mesh and texture resources across draw groups. [Grove.cs](../godot/Grove.cs) selects nearby trees and caches seeded 8 m patches. When travelling or changing seasons, refresh the visible instances before rendering the reflection. The cameras use the same horizontal distance for the 56–62 m crown transition and 19–30 m ground-cover fade. Detailed broadleaf crowns drop their leaves in November and recover in April. Flowers appear May through September. [Shore.gdshader](../godot/Shore.gdshader) simplifies the original finishes and uses a colour shift for autumn.

Each patch also owns the cobble and rush clusters seeded inside it. `Shore.Waterline` anchors each member to the rendered triangle, including clusters that cross patch boundaries. These two instanced meshes remain visible through the waterline and in shallow dives. They add no collision, mapped habitat or change to the depth grid. Leave the launch apron, piers and swim area open.

[Traffic.cs](../godot/Traffic.cs) selects eligible visitors from Eastern month, sun altitude and weather. [Visitors.cs](../godot/Visitors.cs) draws the five routes, swimmers and flock independently of the playable fleet. The geese use layer 4 outside the mirror. The flock shares a mesh for each wing. The shoulder rotates through the stroke while the recovery blend shape folds the outer feathers at the wrist. [LakeAudio.cs](../godot/LakeAudio.cs) feeds all three stereo ambience buses into the lake filter, with distance from Lincoln and pan relative to the camera.
