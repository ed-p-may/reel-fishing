# Stockbridge Bowl simulation compared with field observations

December 13, 2026 · [Issue 6](https://github.com/ed-p-may/reel-fishing/issues/6) · [Issue 2](https://github.com/ed-p-may/reel-fishing/issues/2) · [Simulation and cases A–L](simulation.md)

The revised model fits winter surface saturation and removes an unsupported summer cold pocket at Lily Brook. Deep oxygen timing remains uncertain. In one hot August profile the seasonal estimate misclassified water at 7 m as cool enough for trout. Fish numbers and catch rates remain gameplay estimates.

[Issue 7 field validation](field-validation.md) adds independent years, checks size ranges and identifies the observations still needed. It preserves the calibration and gameplay reported here.

## Repeat the comparison

With the [Mac setup](../TECH-STACK.md#mac-build), run `tools/mac.sh ecology check` from the project root. To compare revisions, run that command in each clean checkout with identical inputs and compare the two logs. [CalibrationChecks.cs](../../native-tests/CalibrationChecks.cs) and [TripsChecks.cs](../../native-tests/TripsChecks.cs) keep the observations, weather cases, locations and seeds outside the game. No personal log or clock override enters the app.

## Water comparisons

**Calibration inputs.** [Lycott Appendix D](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=175), its trout volume table and the [2005 MassDEP profile](water.md) informed the old curve. The revision uses the June 14–28 oxygen decline, October 24 residual gradient and January 5 winter profile. Surface saturation follows Benson–Krause. [Lily Brook station pairs](water.md#lily-brook-after-rain) constrain the summer proxy. Agreement on these dates is a fit check.

**Separate comparisons.** No day-specific weather adjustment was applied. Compare the seasonal basin column at the recorded depths in metres, converted to feet. Mean absolute error (MAE) weights each sampled depth equally. Measurements from one visit are correlated. The eight 2020 profiles are from another year. They were examined during development but did not supply fitted values. Additional Lycott dates share the original study and are weaker checks. No confidence interval is justified by this sampling design.

### Dissolved oxygen in mg/L

[GZA 2020 table in the town watershed plan, printed p. 37](https://www.stockbridge-ma.gov/media/636#page=39). All eight dates have complete readings at 1 m steps from 1 to 13 m. Omit partial rows at 0.5, 14 and 15 m. Zeros are the reported values. Each row below has 13 pairs.

| Date | Observed range | Revised range | Old MAE | Revised MAE |
| --- | ---: | ---: | ---: | ---: |
| Apr 29 | 10.3–11.3 | 11.25–11.35 | 0.20 | 0.27 |
| May 19 | 7.1–10.5 | 6.58–11.01 | 0.62 | 0.61 |
| Jun 18 | 0–12.4 | 3.73–10.05 | 3.06 | 2.61 |
| Jul 27 | 0–12.4 | 0.29–9.16 | 2.05 | 1.95 |
| Aug 28 | 0–10.3 | 0.16–9.64 | 0.54 | 0.53 |
| Sep 17 | 0–9.2 | 0.49–9.84 | 0.80 | 0.80 |
| Oct 15 | 0–8.1 | 4.21–9.97 | 3.18 | 2.36 |
| Nov 10 | 5.9–8.9 | 10.71–11.47 | 3.39 | 3.25 |
| **104 pairs** | **0–12.4** | **0.16–11.47** | **1.73** | **1.55** |

At the 5 mg/L trout threshold, the last qualifying metre in July was 9 m observed and 7 m modeled. In August both reached 8 m. In October the model supplied oxygen too early at 11–12 m. November remained high at every depth. These measurements alone cannot locate the trout band without simultaneous temperatures.

A separate **February 13, 1989** check at 0, 5, 7, 8, 9 and 10 m gives 8.17–16.85 observed and 2.00–13.82 simulated. MAE fell from 6.52 to 6.29. Appendix E dates a similar visit one day later. The apparent supersaturation and deep oxygen differ strongly from January. A single seasonal curve misses this variation. No matching light or snow series supports fitting a winter production term.

### Temperature in °C

Lycott Appendix D at the same six depths as the February check. These dates were excluded from new tuning. November coincides with the existing late-fall anchor. Treat it as a replay, not an independent test. Old and revised values agree to the precision shown.

| Date | Observed range | Simulated range | MAE |
| --- | ---: | ---: | ---: |
| Aug 23, 1988 | 16.7–28.5 | 8.96–24.04 | 7.88 |
| Sep 28 | 9.4–18.1 | 8.73–17.58 | 1.46 |
| Nov 25 | 5.2–5.3 | 5.30–5.30 | 0.08 |
| Feb 13, 1989 | 0.8–3.8 | 0.81–3.87 | 0.09 |

Across 24 pairs the MAE was 2.38°C. At 7 m on August 23 the model gave 13.36°C against 25.5°C measured, enough to put trout on the wrong side of the thermal boundary. Multiple gradients during hot periods and year-to-year timing need additional paired profiles. The repeat 19.9 mg/L readings in the summer appendix are unsuitable as precise oxygen targets without probe range information.

### Shallows after rain

The three [summer inlet observations](water.md#lily-brook-after-rain) reduce the apparent seasonal cooling error. They do not supply a shallow lake profile or an inlet-to-control rain sequence. Case G samples 2 ft down at the mouth, the inlet fishing note 90 m out, and the southwest outlet as a distant control. Each cell gives modeled °C / dimensionless silt. The same high sun and 3 mph wind apply throughout. Active rain dims the first shower.

| Rain history | Mouth | Outer station | Control |
| --- | ---: | ---: | ---: |
| Dry | 25.97 / 0 | 25.84 / 0 | 25.32 / 0 |
| First shower, 0.05 in/h | 25.64 / 0.01 | 25.52 / 0 | 25.18 / 0 |
| Three days at 1 in/day | 26.23 / 0.99 | 26.06 / 0.70 | 25.32 / 0 |
| Four dry days later | 26.08 / 0.14 | 25.91 / 0 | 25.32 / 0 |

The southwest outlet is vegetated and may have its own background turbidity. Zero means no modeled storm contribution. To calibrate attenuation and recovery, sample flow, temperature, NTU or Secchi depth, wind exposure and elapsed time together before rain, at peak and over subsequent days. Include depth-resolved oxygen at a shallow reference, snow and underwater light in winter.

## Fish presence and location

[MassWildlife](https://www.mass.gov/info-details/stockbridge-bowl) reports all five warmwater species, stocked trout and holdovers. [Lycott, pp. 59–60](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=72) reports perch at 65% and 54% of the 1978 and 1988 samples by number, pickerel at 3.5% and 7.8%, and bass at 3.5% and 2%. The 1988 sample combined rainbow and brown trout at 7.2%. The summary does not give a matching denominator of catchable individuals, size and gear selectivity, or standardized angling effort. Netting and electrofishing proportions cannot set swimmer counts.

The harness checks all six species in **26 conditions** across A–K. Each census tiles the main Bowl by non-overlapping home cells at one instant. Output arrays follow the table order below and contain count, mean fish depth in feet, mean group size experienced by a fish, guard count, fraction over beds ≤8 ft, and profile activity. The latter is a relative response multiplier. Survey catches provide no comparable local school or activity series.

| Species | Play target | July noon count | Mean depth July / January (ft) | July group | July noon / dark activity | Interpretation |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| [Rainbow trout](rainbow-trout.md) | 800 | 801 | 22.1 / 5.9 | 2.0 | 0.89 / 0.20 | Cold-water pursuit remains possible. Spring and fall increase encounters without simulating individual releases. |
| [Yellow perch](yellow-perch.md) | 5,500 | 5,769 | 10.0 / 22.0 | 16.1 | 1.03 / 0.05 | Day schools follow deeper spawning flats than pickerel. |
| [Chain pickerel](chain-pickerel.md) | 360 | 331 | 4.5 / 5.8 | 1.0 | 0.88 / 0.26 | Solitary in summer, pairs or trios near ice-out. |
| [Largemouth bass](largemouth-bass.md) | 520 | 524 | 4.1 / 10.8 | 1.0 | 0.82 / 0.48 | Shallow guards overlap later crappie nests. Cooling pushes adults toward drops. |
| [Black crappie](black-crappie.md) | 4,000 | 4,276 | 8.2 / 12.9 | 9.7 | 0.56 / 0.66 | Suspended groups rise at dusk. The below-fish penalty increases smoothly. |
| [Bluegill](bluegill.md) | 5,200 | 5,219 | 4.8 / 12.2 | 12.3 | 0.99 / 0.05 | Colonies still had 132 guards on August 23. A large lure can draw interest without a hookup. |

Values use C0, K1 and F0. Targets control the number of playable encounters. Multiplying them to represent all age classes would also multiply visible fish and strike opportunities. Leave these targets unchanged until there is an independent abundance estimate and a way to separate all fish from catchable fish. [Water notes](water.md#winter-level-and-oxygen) explain the fixed summer shoreline and conflicting drawdown figures.

## Fishing effort and blank spells

**Changed December 22, 2026.** The table and totals below predate fish following lures, better night sight and schools that travel. The same 300 casts now land 78 fish: 26 trout, 24 perch, 9 pickerel, 6 bass, 10 crappie and 3 bluegill. 11 of 30 trips are blank. After the December 15 changes they landed 65 fish with 11 blank trips. The increase is a choice for play with no field catch data behind it. See the tuning records for [following lures](../../planning/archive/catchable-fish.md) and [travelling schools](../../planning/archive/travelling-fish.md).

Case L uses ordinary strike rolls and the actual casting, fight and landing code. For each row and build, three ten-cast trips use seeds 148, 526 and 983 on the same fan of bearings. The population and cooldowns persist within a trip. Each trip begins with the same resident distribution for that condition. The comparison changes the strike rolls across trips, without independently sampling lakes or dates.

One second of charging precedes each cast. After splashdown the player waits the listed seconds before reeling, sets the hook promptly and backs off under high tension. Simulation steps during flight, retrieve and fight are 0.08 s. Effort includes charging through landing or line return and excludes menus, travel and handling. Depth averages the three trip means while fishing. The last column gives each trip’s longest run of consecutive blank casts, including leading and trailing blanks.

| Location and presentation | Mean ft | Revised minutes | Landed old → new | Fish/hour old → new | Blank runs now |
| --- | ---: | ---: | ---: | ---: | --- |
| Jan 12 dock, slow spoon after 2 s | 5.11 | 18.24 | 4 → 0 | 14.33 → 0 | 10, 10, 10 |
| May 20 dock, jiggle after 2 s | 5.16 | 44.21 | 10 → 10 | 13.57 → 13.57 | 4, 3, 4 |
| Jul 25 dock, slow spoon after 10 s | 12.01 | 21.84 | 3 → 3 | 8.24 → 8.24 | 4, 6, 10 |
| Oct 24 dock, jiggle after 4 s | 9.05 | 45.95 | 8 → 10 | 10.64 → 13.06 | 3, 3, 2 |
| Jul 25 Lily Brook at dusk, twitch minnow immediately | 3.83 | 20.75 | 1 → 3 | 2.79 → 8.68 | 7, 5, 10 |
| Jul 25 dock, fast popper immediately | 0 | 8.37 | 3 → 3 | 21.51 → 21.51 | 4, 9, 10 |
| Fast popper in each of the other four conditions | 0 | 8.38–8.54 each | 0 → 0 each | 0 → 0 each | 10, 10, 10 each |

The dock samples represent daytime. The boat sample faces west from the inlet note in low western sun. The harness lists exact light, wind and cloud inputs, with seasonal defaults for missing data. The summer popper caught bass despite missing the trout band. A fast retrieve covers more casts per hour, so always compare time and cast counts together.

The revised run landed 2 rainbow trout, 19 perch, 0 pickerel, 3 bass, 3 crappie and 2 bluegill in 300 casts. **18 of 30 trips were blank**, compared with 16 before. Both runs landed 29 fish overall. All six species had residents and positive response to a nearby suitable lure in a separate geometry check. The absence of pickerel landings in this small sample says little about their numbers. Wider winter trout routes can take fish away from the dock even while they chase faster. Strike draws also shift with time step, so these results describe this protocol only.

No matched local creel survey or trip series with failures and hours fished was available. Award catches and presence lists cannot establish catch per unit effort. Leave absolute strike rates, sight distance, feeding windows and encounter targets uncalibrated. Future comparisons need trip duration including zeros, species, time of day, weather history, broad habitat, fishing depth, lure size, retrieve, refusals and landings. Hold out whole trips and years. Keep personal records, photographs and private coordinates outside the repository and bundle.
