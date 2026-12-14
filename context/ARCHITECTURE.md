# Architecture

All module paths below are relative to [src/](../src/). The game runs in one browser tab. The build embeds its code and assets into [game.html](../src/game.html). See [the build and data layout](TECH-STACK.md#build-and-data-layout) for the file format.

## From launch to frame

1. [game.js](../src/game.js) inflates the terrain, loads embedded [surface maps](../src/textures.js) and parses the character, boat and underwater GLBs in parallel. [lake.js](../src/lake.js) needs `initLake` before sampling heights. `siteDocks` then moves dock seeds onto the mapped shoreline.
2. [weather.js](../src/weather.js) supplies a shared clock and weather object. `observe` updates it in place and refreshes the UI. Startup continues while weather loads.
3. `run` creates the renderer, camera, lighting, terrain, visitors, vegetation, player and fleet. [play.js](../src/play.js) connects input, simulation, camera and presentation.
4. Each animation frame clamps elapsed time to 0–80 ms, updates boat motion, runs `controls.update`, updates plants, visitors, birds and sky, then renders through `sky.render`. The real lake clock runs independently of this animation time.

## Coordinates and units

| Value | Meaning |
| --- | --- |
| World X, Y, Z | Metres east, up and south. The lake surface is Y = 0. For EPSG 26986, X = easting − 50200 and Z = 899900 − northing. The vertical reference is 277.97 m. |
| Heading | Yaw in radians. Zero faces north (−Z). Use `forward` and `offset` in lake.js for heading-relative placement. |
| `height(x, z)` | Signed metres. Interpolate the source grid, then apply local access grading. Preserve zero and submerged samples. |
| `depth(x, z)`, `sim.bed`, `sim.z` | Positive feet below water. `sim.z` is lure depth. `sim.point.z` is a map coordinate in metres. Convert depth to scene Y with `-feet * 0.3048`. |
| `sim.range`, `sim.length` | Horizontal cast range in metres and fish length in inches. Scale the fish into metres with `length * 0.0254`. |
| `dt`, `t` | Simulation seconds. Use distance travelled to advance the stride. |

## Sky and lake time

[astronomy.js](../src/astronomy.js) uses the same lake coordinates as the weather feed and the lake surface elevation. Pass the actual instant to `skyAt`. Only the calendar and HUD use Eastern formatting. Angles are in radians. The clock's top-level altitude and azimuth are the sun's apparent elevation and true bearing. For the terrain use each body's grid bearing and direction. At the lake, a line of constant longitude toward true north runs 1.2212° clockwise from grid north (EPSG 26986).

Compute the moon's illumination from the observer, moon and sun positions before atmospheric refraction. Rotate the light vector with the disk for rendering. The sky shader reconstructs its visible hemisphere. The same directions drive shadows and water highlights. A phase and elevation estimate scales moonlight above and below water. The procedural star field rotates around the celestial pole with local sidereal time.

## Module map

| Concern | Where to work |
| --- | --- |
| Lake and access | [lake.js](../src/lake.js) samples terrain, locates piers and packs depth pixels. [access.js](../src/access.js) defines local site geometry and grades. [sites.js](../src/sites.js) builds the ramp and beach and tests obstructions. |
| Scenery | [land.js](../src/land.js) assembles terrain, shoreline, docks, sites and [nearby detail](#shore-detail). |
| Atmosphere and survey | [sky.js](../src/sky.js) handles light, sky, reflection, water, weather effects and splashes. Its survey uniforms feed land.js. [profile.js](../src/profile.js) samples the cast section and positions depth labels. |
| Ecology | [water.js](../src/water.js) estimates local water conditions. [habitat.js](../src/habitat.js) estimates plant cover, cover preferences and the swim zone. [ecology.js](../src/ecology.js) defines species responses. [population.js](../src/population.js) owns resident groups, movements and strike eligibility. [shoals.js](../src/shoals.js) draws those residents. [aquatic.js](../src/aquatic.js) draws vegetation. [traffic.js](../src/traffic.js) schedules visitors and moves them along routes. |
| Player | [models.js](../src/models.js) binds the rig, animates hands and clothing and builds the rod, boats, geese and visitors. [motion.js](../src/motion.js) supplies gait, sprint recovery and rowing. [swimming.js](../src/swimming.js) handles immersion, wetness, swim stamina and jump targets. |
| Fishing | [fishing.js](../src/fishing.js) owns encounter rules and the cast state. [fish.js](../src/fish.js) creates and animates specimens. [lures.js](../src/lures.js) builds lure meshes and tackle previews. [landing.js](../src/landing.js) choreographs pickup, camera, hold and release. |
| Fishing notes | [advice.js](../src/advice.js) owns five fixed sites and samples possible holding depths and presentations. [lessons.js](../src/lessons.js) projects the books, places chart buttons and draws a section through the site. [ui.js](../src/ui.js) pauses play in the existing panel and applies tackle only by request with the line in. |
| Lake Ecology | [book-reader.js](../src/book-reader.js) handles search, navigation and species links from the guide. [ecology-book.js](../src/ecology-book.js) assembles the articles in species ID order. [ecology-figures.js](../src/ecology-figures.js) draws the surveyed bed under a historical example, a separate basin snapshot from the water model at opening, and two schematics. The reader never queries residents or sets tackle. |
| Interface | [ui.js](../src/ui.js) manages panels, prompts, guide, chart and log. [art.js](../src/art.js) supplies icons. [style.css](../src/style.css) styles the HTML overlay. [detail.js](../src/detail.js) shares the preview renderer across tackle, log and the one-frame fish portraits in Lake Ecology. See [sound timing](#sound-timing) for the mixer and cues. |

## Seasonal diagrams

[seasonal.mjs](../tools/seasonal.mjs) runs during the build after terrain and dock initialization. Each month uses a fresh Population with seasonal defaults, 25% cloud, a 3 mph breeze and the sun at Eastern noon on the 15th of that month in 2026. Advance by zero seconds in adjacent 228 m blocks so each home cell is counted once. Keep this spacing aligned with Population.advance. Only positions within the main Bowl map count.

Pool individual fish from three months per season. Both the smoothed 40 m grid and the rounded depth quartiles use those same fish. Normalize colors separately per map. The bars share a depth scale. The book clips the grid to the survey shoreline and island and never reads the player's population. Review the short habitat labels against the maps after ecology changes.

## How a fishing note chooses a cast

Opening a book takes a snapshot of the clock and weather. The site supplies a short species list and a terrain lesson. The same habitat and water functions used for population placement sample bottom slope, seasonal plants, sunlight, inflow, temperature and oxygen. For each species, four sizes and five preferences produce hypothetical holding stations. At each reachable whole-foot depth, weight the encounter response to a pass at that point by the station quality. Compare one best presentation per species and show at most two. The order is a teaching heuristic. It omits population density, nearby residents, cast trajectory and randomness. A score is never shown as a catch probability.

The diagram uses a 36 m section along the depth gradient through the book. The live cast profile follows the player's aim. Both use `sounding`. The notes share diving limits with the retrieve and infer sink times from the lure rates. Sampling happens on opening a lesson, outside the frame loop. Reopen after a weather change. The only persistent state remains weather and catches.

## One catch through the system

The successful path in `Fishing` is `idle → charge → flight → fish → bite → fight → caught`. During `fish`, the lure can sink or move on retrieval. Missed strikes return to `fish`. The guide and population share species profiles. [Simulation notes](ecology/simulation.md) cover the water column, cell seeds and encounter boundaries. Resident `x,z` are metres and `feet` is depth. Water temperatures use °C and dissolved oxygen uses mg/L. Species, lure and action IDs depend on array order. Check the model and habitat lookups before reordering them.

On hook set, play.js creates the specimen. On catch, it clears movement and passes that same fish to `landFish`. The hand takes over from the line and the camera stays in the scene. A catch survives repeated Space inputs. Release with E or the on-screen action. Check that one record appears in the log and that the survey view resumes if enabled.

## Swimming and diving

[Swimmer](../src/swimming.js) tracks water depth at the player and dive depth separately, both positive metres. The player root follows negative dive depth. The rig rotates around the submerged hips. Forward motion uses the camera bearing and pitch, with a small neutral range and a steeper entry threshold so the usual chase view stays at the surface. The boom shortens vertically near the bed and waterline. Air exhaustion overrides dive input through ascent and refill. Only swim stamina can end the outing.

One phase drives the bilateral arm targets, kick, speed pulses and sound cues. [sky.js](../src/sky.js) samples the animated hands and ankles after the pose update and leaves wave sources in world space. Only swimming uses a fine surface mesh near the player. With the camera below water, [underwater.js](../src/underwater.js) uses a dedicated single-sample color and depth target in place of the reflection pass. This keeps sky colors out of the foreground depth samples along backlit edges. It reconstructs the ray to the bed, swimmer, fish or surface and applies attenuation, moving caustics and light shafts. Bubbles and suspended particles test against that depth. These lighting effects are illustrative and leave the ecology calculations unchanged.

### Underwater discoveries

[Relics](../src/relics.js) places the Blender models in metres and animates the chest lid about its hinge. Only the bubble trails appear above water. The open state lasts for the page session. E and the existing action button share the proximity check. X and the touch control select the eye-level camera for this dive. A blocked camera boom uses the same view temporarily. The final part of wheel zoom magnifies the over-the-shoulder view without bringing the camera through Lincoln.

Solid volumes constrain the swimmer around decks, vehicles and rock. The passages run north to south. At zero breath under a roof, Lincoln moves to the nearer opening before rising. The collision volumes are approximate. Leaves, small stones and rigging are scenery. Casts, resident paths, depth readings and contours still use the surveyed bed.

[Benthos](../src/benthos.js) builds seeded 8 m patches around the submerged camera. [Shoals](../src/shoals.js) uses the catch model’s markings at lower resolution with animated fin and body meshes. The submerged view uses optical attenuation along the ray in place of the fishing camera’s fish depth cutoff. Southern shallows and plant cover increase suspended sediment in the render only. Hidden finds have local light sources in the underwater pass.

## Sound timing

[soundscape.js](../src/soundscape.js) maps game events and positions to clips. [audio.js](../src/audio.js) owns Web Audio, the wind and water bed, looping voices, mute and tab visibility.

The speaker unlocks one audio context and decodes the embedded [bank](../data/sounds.md). Steps use the same support interval as the legs. Each breaststroke triggers a pull and a kick. Submersion filters the mix and adds a low wash until surfacing. Rowing uses the two blade-wash contacts, including the dock clearance check. Line payout lasts through flight, winding follows range change, and the two fish sounds share the visual splash thresholds in landing.js.

Sound follows Lincoln’s position and camera bearing. The closest visible goose represents the flock. Woodland calls require dry, elevated terrain with mapped tree cover outside the access clearings. Boat timbres are illustrative. Each hull emphasizes a different frequency of the same recorded water slap. Player engine speed follows travel, with the motor rowboat switching from oars under boost. The active visitor can contribute a distant motor.

## Boats and hand contact

[fleet.js](../src/fleet.js) defines the [seven hulls](BOATS.md), assigns the deeper berths first and checks navigation. Test draft in feet at the center and shoreline, pier and swim clearance at the sides. Test both boats’ axes for collisions so changing boats preserves a legal parking position.

`boats` in models.js clones each named root with shared geometry and materials. The [wooden rowboat](BOATS.md#wooden-rowboat) shares its varnish and ash map with the oars. Each instance owns its oar transforms, mooring, stance and `userData.rig`. In motion.js, `rowingRig` drives the blades, seat and hands. Stowing a paddle or oars leaves the fishing stance independent. In play.js, transfers use beam and deck height. The seat state affects cast range in fishing.js, the HUD in ui.js and the catch camera in landing.js. Sky rendering uses the hull dimensions and speed for the wake.

A change to the gunwale, beam or seats can affect the camera, boarding reach, dock clearance, grip and landing point. Check `jumpTarget` in swimming.js and `gunwale` in landing.js. Visitor craft have their own `visitor` geometry and traffic logic.

## Shore detail

- [Ground](../src/ground.js) blends surface colour and normal maps in local metres. Land tiles share mesh attributes and use separate index buffers for culling. Preserve the four-metre grid order for baked shade and the half-metre access patches. The lakebed overlay samples the depth survey independently.
- The ground mask keeps positive trail marks separate from negative tree contact and wear. Site hardwoods pass their root forks to the soil mesh, which tapers below grade beside paving. The mesh affects appearance only. [Short turf](../src/sod.js) caches seeded cells around the camera and fades the blades out before removing a cell. One generated texture packs thatch, leaf fragments and their shadows into RGB. The alpha channel uses beach coordinates to record stone contact and scuffs without another texture unit. Upload raw RGBA so the lawn colour stays independent of beach wear.
- The pier walk and beach wash use [patchHeight](../src/lake.js) for contact inside the two access patches. It follows the half-metre terrain triangles. Keep it away from the perimeter blend and keep depth and movement on the original height function.
- [Access pavement](../src/access.js) stores distance to the drive and lot edges in the terrain cover. The ground shader places paint and apron grooves directly on the grade. The ground and water share the launch axes for the submerged end of the apron. Keep access heights and the depth survey independent of this finish.
- [Mapped roads](../src/streets.js) use a single-channel distance map sampled every two metres. Both terrain meshes follow the same six-metre paved width. The understory and junction gravel use the same bilinear threshold. Keep the drive and road distances separate until the shader rounds the turns so striping stays on the drive.
- [Outer hills](../src/hills.js) join every four-metre survey edge at ±1500 m to the first complete 64 m grid ring at ±1536 m. The extra 11 m representing distant canopy rises gradually beyond 1730 m. The final 50 m of the survey shares the hill finish and road shading. Beyond walking range, a separate seed places individual trees and groups drawn from the six seasonal crowns. Draw the broad stands in eight sectors so either camera can cull them. Winter uses separate bare branch silhouettes. The ground samples their four-metre shade map. Preserve the placement sequence of nearby trees and the original survey arrays.
- [The launch walk](../src/pier-walk.js) shares its outline with terrain shading and the moving grass patch. Its concrete panels follow the half-metre access mesh. Keep straight crossfalls at the joints, a common plane at both landings and the pier end relative to the last board. The slab receives shadows. Contact shading on the terrain avoids diagonal bands from self-shadowing.
- [Trail steps](../src/land.js) follow the paths and riser tops from groundMarks. Timber instances run grain along local X, including on the posts. Place the rail splices over the post centres and group loose gravel into the same 96 m sections as shore stones. Movement still follows the surveyed terrain.
- [Shore stones](../src/stone.js) retain the original random placement order within each 96 m section. Split ledges and gravel into separate meshes after placement. Each instance samples the bank slope for contact shading. Project the shared lichen texture in metres and use the lake surface for the wet band. Loose chips use a separate seed and skip worn paths. At placement, lower any rock faces crossing a tread just below its gravel without shifting the path or changing the walking grade.
- [Cottages](../src/cottages.js) fits shells and terrace skirts to grade and supplies porch destinations for the path mask. That mask reserves paths through vegetation and shades the ground around fixed objects. One shared material uses the day and rain uniforms for window reflections, lit rooms and wet finishes. Cells store linear paint as normalized bytes and face normals as signed 16-bit values. Keep position and facade detail at full precision. Porch stairs, risers and stones are visual details. Keep movement and bathymetry on lake.js heights.
- [Forest](../src/forest.js) selects near tree instances and distant silhouettes built by [woodland](../src/woodland.js). Each distant tree has one vertical silhouette facing the eye in the main and reflected views. Its texture comes from the same branch layout as the detailed tree. Check the 56–62 m transition from both directions. The base of each nearby trunk follows the bank slope. Extend its top by the downhill drop across one radius to keep the whole rim inside the crown.
- [Shrubs](../src/woodland.js) share a four-spray atlas within a scene and season. Negative U selects the solid canes. Preserve the placement seed when changing the sprays. Keep bank plantings outside ledges and paths, and use the Town Beach rail endpoints for the garden setback. Contact shade also suppresses grass beneath the plants.
- Wild water-edge brambles use the fifth planting field. Draw their transforms in the original seeded order before separating them from garden plants. The woody structure has its own seed so leaf drop keeps the same canes. Beyond 54 m from a section's bounding sphere, drop fine twigs and leaf folds but keep the outer leaf corners. Check the switch from both directions.
- [Sites](../src/sites.js) owns the landmark hardwoods, buildings and furniture at the ramp and beach.
- Parking boulders share the stone shader with the shore. The placed variant uses the river gravel map and a fixed lift above grade. The contact shadow follows the boulder scale on the terrain grid. Preserve the original walking bounds independently. Chips and short grass use their own seed.
- Landmark hardwoods grow from tapered rings. Set branch origins on the curved centreline and run the shared bark colour and normal maps along the limb. The foliage uses instanced leaf clusters with seasonal colour and a separate seed for light and orientation. Winter trees keep their fine forks and omit the leaf clusters.
- [Site surfaces](../src/sites.js) share the site mesh. Nonnegative bark UV heights map the trunks, −1 selects plain surfaces, −2 selects galvanized steel and −3 selects rubber. On plain surfaces a negative third coordinate identifies loose pieces on the beach. On legs the first coordinate measures distance along the tube from grade. The swing rail stays level while its four legs reach local grade. Negative values in the terrain sand channel blend worn soil under the belts. Positive values retain the beach mix.
- [Site signs](../src/signs.js) paint the lettering, symbols and borders together for distance filtering. Keep the printed copy and site coordinates in [sites.js](../src/sites.js). The prohibition notice at Town Beach has a steel shoe on the adjacent boulder. Recheck its clearance if the rock placement or slope changes.
- [Site timber](../src/timber.js) batches the picnic tables, Adirondack chairs and sign supports separately from the trees. Run grain along each member and around its beveled section, with a separate mapping for end cuts. Use the [shared ash map](BOATS.md#wooden-rowboat) and the sky’s rain uniform. Chair profiles use signed distances inward from the ends of the stock. Site geometry and planting draw from the same seeded sequence, so keep hardware variations independent of the placement seed.
- Ferns borrow the shoreline clearance grid with a smaller setback than woody shrubs. Where the crown lands inside a ledge, retry around the root using its spread, shorten the reach and preserve the cell random sequence. Frond colour and leaf margins share one seasonal atlas. Check motion at the waterline and return visits after leaving the cell.
- [Understory](../src/understory.js) seeds plants by world cell, caches only nearby cells and reads wind and time from sky.js. Update after the camera moves, including after map travel. Ground plants use layer 1 to skip the water reflection. Check tree transitions in both views.
