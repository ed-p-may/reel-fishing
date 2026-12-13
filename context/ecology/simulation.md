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

Verify seasonal transitions, casting and landing flows, weather refreshes, offline fallbacks, survey visibility, and browser framerate across these cases. Keep gameplay on live local clock and weather without user time overrides.

## How the simulation works

1. [Water](../../src/water.js) interpolates seasonal deep-basin profiles and nudges the upper layer using seven-day air averages and temperature trends. High winds deepen the mixed layer, and windy cold snaps in autumn bring turnover forward. Oxygen starts at pressure-adjusted freshwater saturation, can peak near the thermocline and falls in depleted deep water. Winter depletion and residual oxygen loss during fall mixing have separate depth curves. Afternoon sun warms calm shallows into evening, while shorelines, weeds, and docks cast shade. When wind bearing is known, five upwind depth checks estimate shelter from nearby land; otherwise lakewide wind applies. Inferred ice blocks wind mixing and dims underwater light (snow cuts light further). At night, [moon elevation and phase](../ARCHITECTURE.md#sky-and-lake-time) add faint underwater light without warming the water.
2. Completed hourly rainfall since Eastern midnight and recent wet days drive creek flow and silt plumes, decaying by 0.58 per day. Active rain dims surface light right away before runoff clouds the inlets. Lily Brook and the north inlet sit at approximate locations from [Figure 10](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=148). Runoff adjusts clarity separately from temperature. [Lily Brook](water.md#lily-brook-after-rain) can warm or cool the cove. Only suitable mixed water can support a shallow trout pocket. Neither creek flow nor real sediment load is measured. Winter light dimming estimates ice and snow from cold water and snow totals while keeping the virtual surface open year-round.
3. [Species profiles](../../src/ecology.js) separate seasonal depth bands, preferred cover, grouping, spawning, and food from lure reaction. Low bottom oxygen forces bottom feeders higher into suspension. Food is a habitat score combining noise, weeds, slope, local warmth, and runoff seams rather than a tracked minnow count. Fish size and water temperature stagger spring runs. Summer bluegill colonies alternate between feeding and guarding. The model moves fish and changes nest defense without producing fry.
4. [Populations](../../src/population.js) spawn at repeatable seeds across a 12 m grid. Nearby groups cruise along timed contour loops even while a lure sinks, shortening routes near shoals and stopping vertical moves at unsuitable water boundaries. Individuals keep spacing and turn smoothly through lighting changes. On weather updates, a 36 m sample grid estimates total remaining habitat across the lake and scales occupancy to maintain encounter targets for play (while bumping trout numbers in spring and fall). This packs fish tighter when summer heat shrinks usable water, without tracking individual tagged fish across migrations or stocking dates.
5. [Visible swimmers](../../src/shoals.js), [cast-profile marks](../../src/profile.js), and [strikes](../../src/fishing.js) read the same active residents. A bite requires proximity, tolerable water, detection, interest and hook fit. A bluegill inspecting a large plug can lose interest without taking it. Retrieve speed and rod lifts boost detection, while hills on the bed and dense weeds block or shorten reach. A paused soft worm holds attention longer than a stationary spoon. Fish normally lose interest after six seconds of looking at one lure, though cold bass can watch a paused suspending jerkbait for up to 18 seconds. Switching lures or waiting 12 seconds resets interest, and any missed, lost, or released fish rests for 45 seconds. Strike rolls estimate a short intercept without simulating full chases.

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

The [comparison report](factual-audit.md) separates historical calibration targets from additional profiles and simulated fishing effort. Regional studies guide relative behavioral shifts rather than exact catch numbers. Fish densities, swimming speeds, sight ranges, shade strength, lure appeal, and strike odds are gameplay estimates. Rain totals do not measure stream flow, air temperature does not measure water temperature, and the water column lacks real hydrodynamic or nutrient physics.

## Verification on December 13, 2026

Run `node tools/ecology-check.mjs` for the [comparison protocol and results](factual-audit.md) and [independent field checks](field-validation.md). The field validation pass added four tests (119 passed in total) and preserved the A–L results. The harness runs independently of the build, with 26 weather and season variants across A–K and 300 ordinary casts in L. In the earlier 110-test pass, the standalone game ran offline in Chrome WebGL 2 at desktop and narrow sizes. A separate launch with current Eastern time retrieved live weather. Checks covered the guide, six species, map books, tackle selection, contours and returning to a cast. A separate controlled browser fixture exercised route cycles, a weather change, landing, release and the log with a forced strike roll. The earlier panel scores below apply only to that earlier build.

## Verification on December 12, 2026

The fifth council review reached at least 9/10 for all six species across cases A through L (Claude Sonnet filled the Gemini seat because Gemini could not read the new files). Ratings confirm internal consistency against the briefs rather than real-world fish locations.

- All 80 project tests passed, including 27 [ecology tests](../../test/ecology.test.js). A July night regression tracked 801 trout at one-second steps for a full minute without losing or duplicating fish, and 50 ms checks verified headings, speed limits, and dawn/dusk transitions.
- The standalone HTML build ran in WebGL 2 Chrome offline and with live Open-Meteo weather. Controlled checks sampled 25 condition sets across A through K, plus depth errors and takes across all six species in L (a forced zero roll verified the hook, fight, landing, and log flow without testing natural strike rates).
- Known simplifications: plant cover updates in monthly steps, weather refreshes can shift group placements, detection uses light at the fish rather than lure-vs-background contrast, spawning perch still take a nighttime feeding penalty while moving, and summer perch climb slopes more often than they suspend far off bottom.
