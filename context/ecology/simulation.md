# Underwater simulation

[Research and uncertainty](README.md) · [Historical water profiles](water.md)

## Acceptance cases

Test each of the six species independently. A case passes when all three reviewers score each species at least 9/10 for ecological consistency against the species briefs and in-game behavior. Scores check internal consistency rather than real-world catch prediction.

| Case | Conditions | What to check |
| --- | --- | --- |
| A | Spring mixing and first warming | Shallows, spawning grounds, and open water |
| B | Late spring | Nesting, schools, fish size, and weed cover |
| C | Hot clear summer noon | Sun vs shade, baitfish, shallow vs deep |
| D | Late summer stratification | Warm surface, trout band, low-oxygen bed, suspended fish |
| E | Dawn vs dusk | Travel routes, feeding, and afternoon shelf warming |
| F | Full night | Darkness, school scatter, and shorter sightlines |
| G | First shower vs wet week | Lily Brook core, outer seam, clean bay, and clearing rate |
| H | Wind and cold front | Surface mixing, cooling, and seven-day history |
| I | Early fall | Baitfish and predators around surviving weeds |
| J | Late fall | Steady vs cooling weeks, afternoon warmth, steep vs flat banks, spring comparison |
| K | Winter | Open water, clear ice vs snow dimming, oxygen, and slow movement |
| L | Lure encounter | Target depth, visibility, size, retrieve speed, pauses, refusal, and blank casts |

Verify seasonal transitions, casting and landing flows, weather refreshes, offline fallbacks, survey visibility, and Metal frame rate across these cases. Keep gameplay on current Eastern time and lake weather.

## How the simulation works

1. [Water](../../godot/WaterColumn.cs) interpolates seasonal deep-basin profiles and nudges the upper layer using seven-day air averages and temperature trends. High winds deepen the mixed layer, and windy cold snaps in autumn bring turnover forward. Oxygen starts at pressure-adjusted freshwater saturation, can peak near the thermocline and falls in depleted deep water. Winter depletion and residual oxygen loss during fall mixing have separate depth curves. Afternoon sun warms calm shallows into evening, while shorelines, weeds, and docks cast shade. When wind bearing is known, five upwind depth checks estimate shelter from nearby land; otherwise lakewide wind applies. Inferred ice blocks wind mixing and dims underwater light (snow cuts light further). At night, [moon elevation and phase](../ARCHITECTURE.md#sky-and-lake-time) add faint underwater light without warming the water.
2. Completed hourly rainfall since Eastern midnight and recent wet days drive creek flow and silt plumes, decaying by 0.58 per day. Active rain dims surface light right away before runoff clouds the inlets. Lily Brook and the north inlet sit at approximate locations from [Figure 10](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=148). Runoff adjusts clarity separately from temperature. [Lily Brook](water.md#lily-brook-after-rain) can warm or cool the cove. Only suitable mixed water can support a shallow trout pocket. Neither creek flow nor real sediment load is measured. Winter light dimming estimates ice and snow from cold water and snow totals while keeping the virtual surface open year-round.
3. [Species profiles](../../godot/Ecology.cs) separate seasonal depth bands, preferred cover, grouping, spawning, and food from lure reaction. Low bottom oxygen forces bottom feeders higher into suspension. Food is a habitat score combining noise, weeds, slope, local warmth, and runoff seams rather than a tracked minnow count. Fish size and water temperature stagger spring runs. Summer bluegill colonies alternate between feeding and guarding. The model moves fish and changes nest defense without producing fry.
4. [Populations](../../godot/Population.cs) spawn at repeatable seeds across a 12 m grid. Nearby groups cruise along timed contour loops even while a lure sinks, then [travel](../../godot/Roaming.cs) to another spot, usually after one to three minutes. Each school weighs its present spot against seven others within 14 to 60 m of home (less in cold water) by the same habitat score, then swims there if the route keeps to usable water. Light and recent weather tilt that choice. Bass and crappie hold over shallower beds at dusk than at noon and over deeper beds after a cold front, by about 1 to 3 ft on average. Fall trout also come in at dusk. Pickerel and bluegill lean the same way but seldom travel far enough to show it. Pickerel move only every several minutes. Nest guards, perch and pickerel spawning runs and trout in a cool inlet stay home. Bass cruise up to 1.9 times as fast in warm water as in winter, and the other species 1.1 to 1.4 times. Cold and darkness slow cruising to no less than 80% of the winter pace. Groups keep to habitat by shortening routes near shoals and stopping vertical moves at unsuitable water boundaries. Individuals keep spacing and turn smoothly through lighting changes. On weather updates, a 36 m sample grid estimates total remaining habitat across the lake and scales occupancy to maintain encounter targets for play (while bumping trout numbers in spring and fall). This packs fish tighter when summer heat shrinks usable water, without tracking individual tagged fish across migrations or stocking dates.
5. [Visible swimmers](../../godot/Specimens.cs), [cast-profile marks](../../godot/CastProfile.cs), and [strikes](../../godot/Casting.cs) read the same active residents. A fish turns toward a lure from 1.5 times its striking distance in daylight and up to twice in the dark. It follows for up to eight seconds, stops short of the lure, and breaks off if weeds or the bed hide it. Nesting fish do not follow. A bite requires proximity, tolerable water, detection, interest and hook fit. A bluegill inspecting a large plug can lose interest without taking it. Retrieve speed and rod lifts boost detection, while hills on the bed and dense weeds block or shorten reach. A paused soft worm holds attention longer than a stationary spoon. Fish normally lose interest after six seconds of looking at one lure, though cold bass can watch a paused suspending jerkbait for up to 18 seconds. [Lincoln in the water](../../godot/Disturbance.cs) frightens fish within about 3 to 5 ft at an ordinary swimming pace, half that when he is still and up to one and a half times as far when he jumps in. One alarmed fish sets off schoolmates within 9 m, so a whole school can leave when he nears its edge. Schools bolt together, pickerel hold longest, nesting males return within seconds and cold shortens the escape. Frightened fish ignore lures until they settle, usually in 20 to 90 seconds. Docks and boats do not disturb them. Switching lures or waiting 12 seconds resets interest, and any missed, lost, or released fish rests for 45 seconds. Darkness shortens sight to no less than half its daylight distance and lowers activity by 10 to 41%. These values favor play over strict realism and were tuned with `tools/mac.sh ecology bites`. The [tuning record](../../planning/archive/catchable-fish.md) lists targets and results.

## Species behavior to check

| Species | Observable behavior |
| --- | --- |
| Rainbow trout | Some summer schools commute along contours by day and rise slightly at dusk. Fall cooling reopens shallow water gradually. Cruising responds to temperature at the holding depth. Trout still chase in cold water. |
| Yellow perch | Daytime schools scatter at dusk. Winter snow dims water without breaking up daytime schools. Spawners follow the bed around 2–10 ft in groups while non-breeders stay on deeper flats. |
| Chain pickerel | Usually solitary, with pairs or trios in 1–3 ft weeds around ice-out before most perch spawn. Hot shallow sun pushes them to shaded pockets or outer weed edges. Gaps in weeds give clearer strike lanes. |
| Largemouth bass | Favor cover next to drop-offs. Fall cooling shortens chases, while calm sunny afternoons reopen shallow shelves. Warming trends expand roaming slightly. At identical water temperatures, steady vs warming fall weather gives no built-in appetite boost over spring. |
| Black crappie | Suspend off bottom, rising at twilight. Strike weight tapers sharply over the first 2 ft below a fish. Slim minnows beat perch plugs. Crappie start nesting before bass in the model. |
| Bluegill | Small fish hug dense weeds; bigger fish roam outer edges or suspend. Males guard tight clusters of shallow nests in waves through August. Winter crappie and bluegill respond to depth and surviving vegetation even in dry weather. |

## Modeling limits

The [comparison report](factual-audit.md) separates historical calibration targets from additional profiles and simulated fishing effort. Regional studies guide relative behavioral shifts rather than exact catch numbers. Fish densities, swimming speeds, travel ranges, alarm distances, sight ranges, shade strength, lure appeal, and strike odds are gameplay estimates. Rain totals do not measure stream flow, air temperature does not measure water temperature, and the water column lacks real hydrodynamic or nutrient physics.

## Checking changes

Run `tools/mac.sh test` for resident movement, lure response, missed bites, fights, release and persistence. Run `tools/mac.sh ecology check` for the [calibration](factual-audit.md), [independent field comparisons](field-validation.md) and simulated effort. Inspect the case results for each species. A fixed strike roll can verify a landing but cannot establish a natural catch rate. Keep physical observations separate from simulation replays.

For a visual check, compare fish positions underwater and in the cast profile during the same retrieve. Check that schools leave and arrive over several minutes, and that fish bolt from a swimmer and drift back. Check movement while the lure sinks, pause and resume, and verify that a released fish cannot immediately take the lure again. Use a private build for controlled dates and weather.

## Known simplifications

Plant cover updates in monthly steps, weather refreshes can add or remove a school, a school further than about 170 m away pauses until Lincoln comes near, detection uses light at the fish rather than lure-vs-background contrast, spawning perch still take a nighttime feeding penalty while moving, and summer perch climb slopes more often than they suspend far off bottom.
