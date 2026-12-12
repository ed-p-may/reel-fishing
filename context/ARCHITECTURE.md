# Architecture

All module paths below are relative to [src/](../src/). The game runs in one browser tab. The build embeds its code and assets into [game.html](../src/game.html). See [the build and data layout](TECH-STACK.md#build-and-data-layout) for the file format.

## From launch to frame

1. [game.js](../src/game.js) inflates the terrain and parses the character and boat GLBs in parallel. [lake.js](../src/lake.js) needs `initLake` before sampling heights. `siteDocks` then moves dock seeds onto the mapped shoreline.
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

## Module map

| Concern | Where to work |
| --- | --- |
| Lake and access | [lake.js](../src/lake.js) samples terrain, locates piers and packs depth pixels. [access.js](../src/access.js) defines local site geometry and grades. [sites.js](../src/sites.js) builds the ramp and beach and tests obstructions. |
| Scenery | [land.js](../src/land.js) builds terrain, town, forest, shoreline, decks and survey materials. [woodland.js](../src/woodland.js) supplies spruce and shrub geometry. |
| Atmosphere and survey | [sky.js](../src/sky.js) handles light, sky, reflection, water, weather effects and splashes. Its survey uniforms feed land.js. [profile.js](../src/profile.js) samples the cast section and positions depth labels. |
| Ecology | [habitat.js](../src/habitat.js) estimates plant cover, species preferences and the swim zone. [aquatic.js](../src/aquatic.js) draws vegetation. [traffic.js](../src/traffic.js) schedules visitors and moves them along routes. |
| Player | [models.js](../src/models.js) binds the rig, animates hands and clothing and builds the rod, boats, geese and visitors. [motion.js](../src/motion.js) supplies gait, sprint recovery and rowing. [swimming.js](../src/swimming.js) handles immersion, wetness, swim stamina and jump targets. |
| Fishing | [fishing.js](../src/fishing.js) owns encounter rules and the cast state. [fish.js](../src/fish.js) creates and animates specimens. [lures.js](../src/lures.js) builds lure meshes and tackle previews. [landing.js](../src/landing.js) choreographs pickup, camera, hold and release. |
| Interface | [ui.js](../src/ui.js) manages panels, prompts, guide, chart and log. [art.js](../src/art.js) supplies icons. [style.css](../src/style.css) styles the HTML overlay. [detail.js](../src/detail.js) shares the preview renderer between tackle and log. [audio.js](../src/audio.js) synthesizes lake sounds and cues. |

## One catch through the system

The successful path in `Fishing` is `idle → charge → flight → fish → bite → fight → caught`. During `fish`, the lure can sink or move on retrieval. Missed strikes return to `fish`. The guide and encounter logic share `activity(weather)`. Species, lure and action IDs depend on array order. Check the model and habitat lookups before reordering them.

On hook set, play.js creates the specimen. On catch, it clears movement and passes that same fish to `landFish`. The hand takes over from the line and the camera stays in the scene. A catch survives repeated Space inputs. Release with E or the on-screen action. Check that one record appears in the log and that the survey view resumes if enabled.

## Boats and hand contact

[fleet.js](../src/fleet.js) defines the [seven hulls](BOATS.md), assigns the deeper berths first and checks navigation. Test draft in feet at the center and shoreline, pier and swim clearance at the sides. Test both boats’ axes for collisions so changing boats preserves a legal parking position.

`boats` in models.js clones each named root with shared geometry and materials. Each instance owns its mooring, stance and `userData.rig`. In motion.js, `rowingRig` drives the blades, seat and hands. Stowing a paddle or oars leaves the fishing stance independent. In play.js, transfers use beam and deck height. The seat state affects cast range in fishing.js, the HUD in ui.js and the catch camera in landing.js. Sky rendering uses the hull dimensions and speed for the wake.

A change to the gunwale, beam or seats can affect the camera, boarding reach, dock clearance, grip and landing point. Check `jumpTarget` in swimming.js and `gunwale` in landing.js. Visitor craft have their own `visitor` geometry and traffic logic.
