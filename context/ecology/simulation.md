# Underwater simulation

[Research and uncertainty](README.md) · [Historical water profiles](water.md)

## Acceptance cases

Review each of the six species independently. A case passes only when all three reviewers score that species at least 9/10. Scores assess ecological plausibility against the briefs and the behaviour of the game. They cannot establish accuracy against present-day fish locations.

| Case | Conditions | Compare |
| --- | --- | --- |
| A | Spring mixing and first warming | Shallows, spawning grounds and open water |
| B | Late spring | Nesting, schools, size and cover |
| C | Hot clear summer noon | Sun vs shade, food, shallow vs deep |
| D | Late summer stratification | Surface, refuge, hypoxic bed and suspended fish |
| E | Dawn vs dusk | Travel, feeding and afternoon heat |
| F | Full night | Light loss, school cohesion and detection |
| G | First rain vs several wet days | Lily Brook core, edge, unaffected water and clearing |
| H | Wind and cold front | Mixing, heat loss and recent history |
| I | Early fall | Forage around remaining vegetation |
| J | Late fall | Stable vs falling temperatures, afternoon, steep vs flat, matched spring temperature |
| K | Winter | Open, clear ice and snow light assumptions, oxygen and movement |
| L | Lure encounter | Target depth, visibility, size, speed, pauses, refusal and empty water |

Check seasonal transitions, casts and releases, weather refresh, missing weather, survey visibility and browser performance across these cases. No user-facing time overrides or additional live services.

## How the simulation works

1. [Water](../../src/water.js) interpolates seasonal anchors for the basin. It adjusts the upper layer with the previous week's air anomaly and trend. Recent strong winds deepen the transition, and cold, windy autumn weather can bring turnover forward. Oxygen falls independently below a seasonal depth. A lagged heating curve lets exposed shallows stay warm into the evening. Samples toward the sun, vegetation and dock footprints provide local shade. Where wind direction is available, five upwind samples of the bed estimate open-water fetch. A bank sheltered by nearby land can warm while the far bank stays mixed. Without a bearing, use lakewide wind. Inferred ice attenuates mixing as well as light. At night the [moon’s elevation and illuminated fraction](../ARCHITECTURE.md#sky-and-lake-time) determine its weak contribution to underwater light. Clouds, ice and snow attenuate it. Moonlight does not affect solar heating.
2. Completed hours of liquid precipitation since local midnight and the latest complete day have the most influence on runoff. Earlier liquid precipitation decays by a factor of 0.58 per day. Current rain can affect light before the inlet discolours. The Lily Brook and northern stream mouths are approximations based on [Figure 10](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=148). Runoff affects visibility and the temperature of the upper water separately. A cool inflow may provide trout with a second refuge even over a shallow bottom. Silt reduces contrast. Neither the inlet discharge nor the sediment load is measured. A winter light estimate uses cold water and recent snow. This supplies no playable ice, lake-level change or actual snow or ice observation.
3. [Species profiles](../../src/ecology.js) separate seasonal search depths, preferred stations, grouping, reproduction and food from the response to a particular presentation. An oxygen-poor bed can push a feeding group into suspension. Food is a spatial proxy based on variation, vegetation, slope, sun and runoff. Fish do not consume other simulated populations. Size, seasonal water temperature and a late-season adjustment stagger the start and end of spawning across cohorts. Reproduction changes location, association and nest defence. It does not add offspring.
4. [Residents](../../src/population.js) are sampled at reproducible locations in 12 m cells. Nearby groups follow timed paths along contours even while the line is in. A bottom check shortens a trout school’s loop and commute near shoals. Fish face their actual direction of movement and follow speed limits through changes in lighting. If part of a rise or dive would enter unsuitable water, the fish stops at the boundary. Individuals keep their lateral spacing and can steer toward deeper water. Their sizes and group identities come from location seeds. On a change of conditions, a 36 m sample grid estimates how much habitat remains. Adjusting occupancy for that area and for group size keeps approximate lakewide numbers stable while fish concentrate in suitable water. Spring and fall trout cohorts vary separately. Changes in habitat suitability can repopulate a station. This represents seasonal redistribution statistically. It does not track fixed numbers of marked fish through migrations, birth or mortality. No real stocking dates are assumed.
5. [Swimming fish](../../src/shoals.js), [cast-section marks](../../src/profile.js) and [strikes](../../src/fishing.js) use the same residents. A strike requires spatial overlap, suitable water, detection and a presentation response. Lure motion, including rod lifts, changes detection. The path to the lure can cross vegetation or be blocked by the bottom. A resting worm holds interest longer than a stationary spoon. A resident normally loses interest after six seconds of inspection. Cold water extends the effective pause of a suspending jerkbait for bass to as long as eighteen seconds. A rod lift during a fast retrieve still carries the pursuit cost of a fast retrieve. A different lure or twelve seconds away allows another inspection. There is no guaranteed encounter. A fish on the line leaves its group and is unavailable for 45 seconds of play after a release, miss or lost fight. The strike calculation estimates a short intercept without simulating the entire pursuit.

## What to look for

| Species | Observable behaviour |
| --- | --- |
| Rainbow trout | Some summer groups move along contours between daylight and low light. Autumn cooling gradually opens the shallows. |
| Yellow perch | Daytime groups spread gradually at dusk. Snow reduces winter visibility while daytime schools stay together. Spawning groups retain cohesion and movement. Nonbreeders can stay on feeding flats. |
| Chain pickerel | Usually alone, sometimes in pairs or trios in spring. Hot exposed shallows favour the deeper edge. A gap in the weeds gives a clearer attack path. |
| Largemouth bass | Look for cover beside a drop. Fall cooling limits pursuit and warm, still afternoons can open a shallower route. Roaming covers more ground in a warming week. At matched temperatures, stable or warming conditions give no extra fall appetite or pursuit range. The video’s proposed advantage is uncertain. |
| Black crappie | Check above the bed, especially at twilight. Passing below the school can fail at close range. |
| Bluegill | Look for smaller fish in cover, larger fish farther out and multiple individually guarded nests close together in the spawning period. |

## Limits on accuracy

The profile tests use a subset of historical measurements as calibration targets. Agreement at those depths is not independent validation. Regional observations support relative behaviour more strongly than absolute numbers. Group densities, speeds, response distances, shading, lure appeal, feeding rates and catch frequency are gameplay estimates. Rain does not measure inflow. Air temperature does not measure water temperature. The mixed layer and oxygen profile have seasonal memory through the anchors and short weather history, without a hydrodynamic or nutrient model.

## Verification on December 12, 2026

The fifth council review met the threshold for each species in every case above. Claude Sonnet filled the Gemini seat throughout because Gemini could not read the new files. The reviewers assessed code, tests and sampled behaviour against the research. Their ratings measure plausibility within these cases. They do not validate the estimates against a live fish survey.

- All 80 project tests passed, including 27 [ecology tests](../../test/ecology.test.js). The July night regression followed 801 trout at one-second intervals for a minute without losing or gaining any. Shorter 50 ms checks covered heading, speed and morning and evening light changes.
- The standalone build ran from disk in WebGL 2 Chrome offline and with live weather. A controlled browser study covered 25 sets of conditions across A–K, then checked depth mismatch and possible takes for all six species in L. A forced strike roll verified the catch, release and log sequence. That roll says nothing about the ordinary strike rate.
- Remaining approximations include monthly plant growth steps and possible changes in which groups are present during a weather refresh. Detection uses light at the fish, so the contrast of a sunlit lure seen from shade is approximate. Spawning perch can move at night while retaining the normal nighttime feeding penalty. Summer perch more often move up a slope than suspend far above the bed.
