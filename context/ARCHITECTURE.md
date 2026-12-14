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

One phase drives the bilateral arm targets, kick, speed pulses and sound cues. [sky.js](../src/sky.js) samples the animated hands and ankles after the pose update and leaves wave sources in world space. Only swimming uses a fine surface mesh near the player. With the camera below water, [underwater.js](../src/underwater.js) uses a dedicated single-sample color and depth target in place of the reflection pass. This keeps sky colors out of the foreground depth samples along backlit edges. It reconstructs the ray to the bed, swimmer, fish or surface and applies attenuation, moving caustics and light shafts. Rain breaks up the reflection on the underside of the waves. The light on the upper rocks follows the moving surface pattern. Suspended particles and bubbles test against scene depth. Underwater, the discovery columns reuse the swimmer’s bubble shader with a distance fade and a gold or aqua tint. Their surface markers share the same motion and draw in the main scene. These lighting effects are illustrative and leave the ecology calculations unchanged.

### Underwater discoveries

[Relics](../src/relics.js) places the Blender models in metres and animates the chest lid about its hinge. The [finish library](../src/relic-finishes.js) maps exported material names to shared materials across copies. Vehicle paint, rubber and alloy sample lichen in part coordinates. Glazing lets the controls show through and leaves the depth buffer to the opaque surfaces behind it. Only the bubble trails appear above water. The open state lasts for the page session. E and the existing action button share the proximity check. X and the touch control select the eye-level camera for this dive. A blocked camera boom uses the same view temporarily. The final part of wheel zoom magnifies the over-the-shoulder view without bringing the camera through Lincoln.

[Ship and chest finishes](../src/ship-finishes.js) use the same mirrored ash as the boats. The ship and its sediment bank share the hull tilt. [Cave materials](../src/geology.js) use local metres on rock and a separate UV strip for each quartz face. Icefall writes depth for the large cloudy points. The smaller Grotto crystals blend front and rear facets. Check the tips of hanging crystals against the 3.01 m swimming limit above the cave origin when rebuilding either passage.

Solid volumes constrain the swimmer around decks, vehicles and rock. The passages run north to south. At zero breath under a roof, Lincoln moves to the nearer opening before rising. The collision volumes are approximate. Leaves, small stones and rigging are scenery. Casts, resident paths, depth readings and contours still use the surveyed bed.

[Benthos](../src/benthos.js) builds seeded 8 m patches around the submerged camera. Both plant layers check vehicle footprints after drawing their random values. A ledge within one block radius of the same footprint sits deeper in the sediment to keep the wheels and runners clear. Skipping a plant leaves the rest of the patch and the habitat model unchanged. A 1024 × 1024 single-channel contact map covers 32 m around each patch centre. Its influence fades before the edge. The 10 m [habitat cells](../src/aquatic.js) pass their planted stems to this layer so small drifts can collect at roots. [Ground shading](../src/ground.js) blends northern sand into southern mud. Fine debris rests on the same triangulated grade as the visible terrain.

Each [fallen limb](../src/driftwood.js) follows the slope between its ends. Once all neighbouring cells are present, shallow shoots slide clear of the bowed trunk. The bark, exposed wood and end grain share one instanced mesh.

The dive target uses alpha below 0.8 to distinguish neighbouring rock surfaces for contact shading. The reserved value `woodSurface` keeps the extra rock caustics off timber. Bed alpha from 0.82 to 0.96 carries direct illumination into the caustic pass. Sample these values without filtering. The foliage depth pass uses the same sway as the visible blades.

[Ribbon grass and pondweed](../src/weeds.js) switch to detailed geometry within 12 m of the patch centre. Each clump tries nearby sediment when a ledge or limb covers its root. A fully obstructed clump can disappear. The taller habitat shoots share one cached field across the waterline. Nearby shoots come first in the instance buffer so a dive can shorten the draw and turn on shadows without rebuilding the field. The normal 44 m draw radius drops to 34 m for bed detail and 35 m for tall shoots in turbid water. Check changes against the transmission curve in the dive pass.

[Shoals](../src/shoals.js) uses the catch model’s markings at lower resolution with animated fin and body meshes. The 512 px swimming atlas reserves its right margin for fins. Their material simulates transmitted light to keep the sky behind a fin from appearing at the depth of the fish. A shared depth material applies the same body bend to the shadow during dives. The submerged view uses optical attenuation along the ray in place of the fishing camera’s fish depth cutoff. Southern shallows and plant cover increase suspended sediment in the render only. Hidden finds have local light sources in the underwater pass.

## Sound timing

[soundscape.js](../src/soundscape.js) maps game events and positions to clips. [audio.js](../src/audio.js) owns Web Audio, the wind and water bed, looping voices, mute and tab visibility.

The speaker unlocks one audio context and decodes the embedded [bank](../data/sounds.md). Steps use the same support interval as the legs. Each breaststroke triggers a pull and a kick. Submersion filters the mix and adds a low wash until surfacing. Rowing uses the two blade-wash contacts, including the dock clearance check. Line payout lasts through flight, winding follows range change, and the two fish sounds share the visual splash thresholds in landing.js.

Sound follows Lincoln’s position and camera bearing. The closest visible goose represents the flock. Woodland calls require dry, elevated terrain with mapped tree cover outside the access clearings. Boat timbres are illustrative. Each hull emphasizes a different frequency of the same recorded water slap. Player engine speed follows travel, with the motor rowboat switching from oars under boost. The active visitor can contribute a distant motor.

## Boats and hand contact

[fleet.js](../src/fleet.js) defines the [seven hulls](BOATS.md), assigns the deeper berths first and checks navigation. Test draft in feet at the center and shoreline, pier and swim clearance at the sides. Test both boats’ axes for collisions so changing boats preserves a legal parking position.

`boats` in models.js clones each named root with shared geometry and materials. The [finish bindings](../src/boat-finishes.js) share a single ash texture across the wooden parts and set each surface’s rain response. See [hulls and moving parts](BOATS.md#hulls-and-moving-parts) for the boundaries between exported and animated geometry. Each instance owns its oar transforms, mooring, stance and `userData.rig`. In motion.js, `rowingRig` drives the blades, seat and hands. Stowing a paddle or oars leaves the fishing stance independent. In play.js, transfers use beam and deck height. The seat state affects cast range in fishing.js, the HUD in ui.js and the catch camera in landing.js. Sky rendering uses the hull dimensions and speed for the wake.

A change to the gunwale, beam or seats can affect the camera, boarding reach, dock clearance, grip and landing point. Check `jumpTarget` in swimming.js and `gunwale` in landing.js. Visitor craft have their own `visitor` geometry and traffic logic.

## Shore detail

- [Ground](../src/ground.js) blends surface colour and normal maps in local metres. Land tiles share mesh attributes and use separate index buffers for culling. Preserve the four-metre grid order for baked shade and the half-metre access patches. The lakebed overlay samples the depth survey independently.
- [Cottages](../src/cottages.js) fits shells and terrace skirts to grade and supplies porch destinations for the path mask. That mask reserves paths through vegetation and shades the ground around fixed objects. Porch stairs, risers and stones are visual details. Keep movement and bathymetry on lake.js heights.
- [Forest](../src/forest.js) selects near tree instances and distant silhouettes built by [woodland](../src/woodland.js). [Sites](../src/sites.js) owns the landmark hardwoods, buildings and furniture at the ramp and beach.
- [Understory](../src/understory.js) seeds plants by world cell, caches only nearby cells and reads wind and time from sky.js. Update after the camera moves, including after map travel. Ground plants use layer 1 to skip the water reflection. Check tree transitions in both views.
