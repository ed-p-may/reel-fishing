# Stockbridge Bowl field validation

December 13, 2026 · [Issue 7](https://github.com/ed-p-may/reel-fishing/issues/7) remains open · [Calibration and replay instructions](factual-audit.md)

**Keep the current parameters.** Two independent June visits show a large oxygen error in opposite directions. A single seasonal adjustment would improve one year at the expense of the other. Local size measurements cover two species. Abundance, angler catch rates and the recovery of the Lily Brook plume still lack comparable field samples.

Run `tools/mac.sh ecology check` from the project root. Lines beginning with `field` come from the [offline comparison](../../native-tests/FieldChecks.cs). Errors are modeled minus observed. Mean absolute error (MAE) uses the absolute differences before rounding. The historical comparison uses `682b059` before issues 2 and 6 and `87e25d3` after them. Issue 7 changes the measurements and checks only. No runtime coefficients changed, so errors before and after this work are identical.

## Two independent June visits

MassDEP published **column means** with the [2006 fish survey, Table 3](https://www.mass.gov/doc/2006-annual-report-fish-mercury-long-term-monitoring/download#page=8) and the [2008 survey, water physical characteristics](https://www.mass.gov/doc/2008-annual-report-fish-mercury-long-term-monitoring-0/download). Reserve both complete years for validation. Neither supplied fitted values. The [sampling methods, §2.1](https://www.mass.gov/doc/methods-for-annual-data-reports-fish-mercury-long-term-monitoring-0/download#page=6) specify the deepest station at 1 m intervals. The individual readings and endpoints are absent. Give each metre from 1 to 15 equal weight and repeat with first depth 0 or 1 m and last depth 14 or 15 m. These ranges reflect endpoint choice only.

| Date | Variable | Measured mean | Modeled mean | Endpoint range | Error |
| --- | --- | ---: | ---: | ---: | ---: |
| Jun 19, 2006 | Temperature °C | 16.4 | 12.54 | 12.54–13.49 | −3.86 |
| Jun 16, 2008 | Temperature °C | 12.2 | 12.14 | 12.14–13.08 | −0.06 |
| Jun 19, 2006 | Oxygen mg/L | 9.5 | 7.10 | 7.10–7.45 | −2.40 |
| Jun 16, 2008 | Oxygen mg/L | 4.7 | 7.69 | 7.69–7.96 | +2.99 |

The two oxygen misses give a deceptively small mean bias of +0.30 mg/L. The 2006 temperature miss and both oxygen misses persist across all four endpoint choices. Two dates cannot establish a typical error or locate the boundary of usable trout habitat.

### Does the prior week of air temperatures help?

| Comparison | Sample size | Historical MAE | Current seasonal MAE | Current MAE with air history |
| --- | ---: | ---: | ---: | ---: |
| June °C | 2 means | 1.958 | 1.961 | 2.025 |
| June oxygen mg/L | 2 means | 2.639 | 2.692 | 2.650 |
| GZA 2020 oxygen mg/L | 8 visits, 104 depths | 1.730 | 1.547 | 1.526 |
| Lycott 1988–89 °C | 4 visits, 24 depths | 2.379 | 2.379 | 2.477 |

Only the first two rows are new independent water observations. The last two reuse [previous dates and depths](factual-audit.md#water-comparisons). Readings at adjacent depths share conditions. The results do not justify a confidence interval or a new weather coefficient.

[NOAA GHCN-Daily](https://www.ncei.noaa.gov/pub/data/ghcn/daily/readme.txt) supplies a regional air proxy. Use [Great Barrington 2N](https://www.ncei.noaa.gov/pub/data/ghcn/daily/all/USC00193213.dly) for 1988–89 and [Pittsfield Municipal Airport](https://www.ncei.noaa.gov/pub/data/ghcn/daily/all/USW00014763.dly) for 2006, 2008 and 2020. For each of the seven dates preceding a visit, take the midpoint of unflagged TMAX and TMIN in tenths of °C, converted to °F. Reject missing values and nonblank quality flags. Average the seven midpoints and round the difference between the final and first three-day means to whole °F as in [weather decoding](../../godot/Weather.cs). Station reporting times, elevation and daily extrema introduce uncertainty. Keep wind, sun, snow and precipitation at the seasonal defaults. The replay isolates the air signal.

## Which depths pass the trout screen?

At each paired [Lycott Appendix D](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=175) reading, require temperature below 21.1°C and oxygen at least 5 mg/L. This uses the [refuge thresholds](../../godot/Ecology.cs) at observed metre marks including the surface. The game separately scans 1–52 ft and chooses habitat. Winter rows test the same water criteria. All four dates are historical checks in previously examined years.

| Visit | Usable pairs | Extra qualifying metres in model | Qualifying metres missed |
| --- | ---: | --- | --- |
| Aug 15, 1988 | 12 | 6 | None among scored pairs |
| Aug 23, 1988 | 12 | 6 | 10 |
| Jan 5, 1989 | 12 | None | None |
| Feb 13, 1989 | 15 | None | 8, 9, 10, 11, 12 |

For both August casts exclude 7–9 m from the paired score because all six oxygen readings are 19.9 mg/L and the sensor ceiling is unclear. Retain measured zeros. The [temperature-only miss at 7 m](factual-audit.md#water-comparisons) still stands. On August 23 the fish could have found suitable water at 10 m (16.7°C, 7.08 mg/L), a depth the model rejects. The January fit improves by one depth over the historical model and uses a calibration date with 6 inches of ice. The other misses persist. February snow, light and matching shallow water remain unknown.

The [November 18, 2025 dam inspection](https://www.stockbridge-ma.gov/media/19031#page=5) measured water 3.6 ft below the **dam crest**. Drawdown [started November 20](https://www.stockbridge-ma.gov/media/19031#page=7). A change in lake level needs repeat elevations on the same datum. [GZA's survey](https://www.thesba.org/wp-content/uploads/2011/05/StockbridgeBowlChannelDredgingProject-PreliminaryDesignReport_comp.pdf#page=5) references normal pool to the spillway. Keep the shoreline fixed.

## Water clarity and Lily Brook

[Secchi Dip-In station F617370](https://www.waterqualitydata.us/provider/STORET/NALMS/NALMS-F617370/) has [seven readings](https://www.waterqualitydata.us/data/Result/search?siteid=NALMS-F617370&mimeType=csv&zip=no) from four independent summers. Average the three July 5, 1996 readings (3.2, 3.6, 4 m) to one visit. The other dates are June 24, 1999 (4.42 m), July 15 and 27, 2000 (2.4 and 3.9 m), and July 10, 2001 (5.282 m). Only the last explicitly identifies the deep section.

Open-water light in the game decays at 0.302 per metre. As a sensitivity check, divide [two published conversion factors](https://www.chesapeakebay.net/files/documents/Tech_Syn_2.pdf#page=46) by that coefficient. These estimates of Secchi depth are 4.77 and 5.63 m, with five-visit MAE of 1.06 and 1.71 m respectively in both builds. The constant model misses the observed variability. Neither conversion is calibrated for this lake. Secchi depth does not measure fish sight range or irradiance under ice.

[Lycott E-1](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=178) and [E-15](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=192) pair station 4 with deep surface 7S. Four dates outside the three summer calibration pairs are available in the same study. Exclude dry, frozen and missing inlet readings.

| 1988 inlet minus basin | Measured °C | Modeled °C | Measured NTU |
| --- | ---: | ---: | ---: |
| Mar 17 | +2.3 | +0.30 | +0.6 |
| Apr 21 | +2.2 | +3.33 | +0.2 |
| May 26 | +1.6 | −0.75 | +0.2 |
| Oct 24 | −3.5 | −2.62 | −1.4 |

Temperature contrast MAE fell from 2.03 to 1.59°C. May still has the wrong sign. These are inflow samples. The July 19 [storm discussion and Table 13](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=52) mention a Lily Brook sample but assign the 690 mg/L suspended solids to **storm drain 2**. None of these measurements establishes plume width, the conversion from turbidity to the game's silt scale, or time to clear.

## Size, stocking and abundance

MassDEP recorded total length in the [2006 appendix](https://www.mass.gov/doc/2006-annual-report-fish-mercury-long-term-monitoring/download#page=23) and [2008 appendix](https://www.mass.gov/doc/2008-annual-report-fish-mercury-long-term-monitoring-0/download#page=27). Compare with the full playable census on each June date using seasonal conditions, converting inches to millimetres. All 87 lengths fall within the game's limits in both builds.

| Year and species | Field n | Field range, median mm | Modeled n | Modeled range, median mm |
| --- | ---: | --- | ---: | --- |
| 2006 yellow perch | 30 | 158–297, 191.5 | 5,531 | 152–356, 216 |
| 2008 yellow perch | 30 | 162–251, 191.5 | 5,506 | 152–356, 216 |
| 2006 largemouth bass | 12 | 242–512, 280 | 515 | 229–533, 338 |
| 2008 largemouth bass | 15 | 258–510, 363 | 510 | 229–533, 338 |

The [protocol](https://www.mass.gov/doc/methods-for-annual-data-reports-fish-mercury-long-term-monitoring-0/download) sought 30 perch and 12–15 bass, favoring larger perch and a range of bass sizes. It allowed box and gill nets, trotlines, electrofishing and angling. The tables lack gear and effort per catch. A 24 mm difference in median perch length merits a representative survey. Neither these quotas nor the ratios of sample counts estimate abundance.

[MassWildlife's stocking table](https://services1.arcgis.com/7iJyYTjCtKsZS1LR/arcgis/rest/services/StockedFish_View/FeatureServer/0/query?where=UPPER%28Waterbody%29+LIKE+%27%25STOCKBRIDGE%25%27&outFields=Waterbody%2CTown%2CSpecies%2CStocked_Date&f=json) returned a rainbow release on September 30 and a brown release on October 8 in the fall 2026 snapshot, using Eastern dates. The live table changes. Only rainbow trout are playable. Neither row reports quantity, size, subsequent survival or catch probability. [Sportfishing awards](https://www.mass.gov/guides/freshwater-sportfishing-awards-program) select exceptional catches and omit blank trips.

## Matching whole fishing trips

The six-species A–L rerun preserved the [earlier results](factual-audit.md#fishing-effort-and-blank-spells) across 26 conditions and 300 casts. Of 30 simulated trips, 18 were blank. No pickerel landed. Both results predate the [December 15 catch tuning](factual-audit.md#fishing-effort-and-blank-spells). **No matched real trips were available**, so there is no field error estimate for catch rate or blank frequency.

For a future matched study, predeclare the validation years, planned outings and acceptable conditions before seeing catches. Hold entire years out of tuning. Keep every complete outing including zeros. Use one angler and ten casts per outing. Do not split longer trips, drop failures or substitute tournament totals. Keep unmatched trips separately. The importer checks structure and duplicate identifiers. Only the collector can verify sampling completeness.

| Protocol | Season, habitat and light | Presentation | Reference mean depth |
| --- | --- | --- | ---: |
| `winter-0` | January dock, daylight, open water | Spoon, wait 2 s, slow | 5.1 ft |
| `spring-5` | May dock, daylight | Jig, wait 2 s, jiggle | 5.2 ft |
| `summer-0` | July dock, high sun, light wind, mostly clear | Spoon, wait 10 s, slow | 12.0 ft |
| `fall-5` | October dock, daylight | Jig, wait 4 s, jiggle | 9.1 ft |
| `weeds-2` | July inlet weeds, boat at dusk, light wind, mostly clear | Minnow, twitch immediately | 3.8 ft |

Replace the numeric suffix with `4` for an immediate fast surface popper in each condition. Match the [fixed scenarios](../../native-tests/CalibrationChecks.cs) as closely as possible. January, May and October use seasonal defaults for weather. Record actual weather and differences privately. These coarse comparisons cannot isolate a weather effect. Each year uses the same three simulation seeds per protocol.

Keep the original logs, personal details, photographs and locations outside Git. Create only an anonymous extract in the ignored `_private/ecology-trips.json`. This example is synthetic.

```json
[
  {"year":2025,"id":1,"protocol":"summer-0","casts":10,"seconds":600,"depth":11,"landed":[0,0,0,0,0,0],"other":0}
]
```

Use a unique integer trial ID across years. Count active seconds from cast preparation through landing or line return on every cast, including failures. Exclude handling, breaks and travel. Depth is mean lure depth in feet while fishing, including pauses. The simulation samples every 0.08 s. Estimated field depths are descriptive. Use the order rainbow trout, yellow perch, chain pickerel, largemouth bass, black crappie and bluegill. Count other species separately.

Run `tools/mac.sh ecology trips _private/ecology-trips.json > _private/comparison.log`. Keep the output private because a one-trip group can expose an entire record. [The comparison](../../native-tests/TripsChecks.cs) pools landed fish over total angler hours by year and protocol, reports individual trip rate ranges for the six species combined, and subtracts field rates from simulated rates by species. A six-species blank may still contain other fish. Only the six-species blank fraction is directly comparable. Report the number of independent trips alongside any rate.

## Records still needed

These draft requests identify the missing records. None has been sent. For each, request existing electronic files only, omit personal information and precise fishing locations, and ask for a cost estimate before any charge.

### [Town of Stockbridge](https://www.stockbridge-ma.gov/media/171#page=2)

Please share the underlying [Stockbridge Bowl monitoring tables](https://www.stockbridge-ma.gov/media/636#page=60) from 2019 onward, particularly GZA's 2021 limnology data. We are looking for dated temperature and oxygen profiles at the deep station and shallow references, including depth, time, light, snow, ice, probe flags and lake levels with the reference datum. Do you also have paired Lily Brook and receiving-water observations around storms, including discharge, clarity and wind?

### [MassDEP](https://www.mass.gov/forms/massdep-public-records-request-form)

Please share the individual depth readings behind the Stockbridge Bowl (MA21105) fish mercury monitoring averages on June 19, 2006 and June 16, 2008, including units, time, probe flags and sampling depth limits. Are collection sheets available that identify the gear, effort and fish selection for sample series 2006214 and 2008098?

### [MassWildlife](https://www.mass.gov/division-of-fisheries-and-wildlife-public-records-request)

Please share the most recent two complete survey years available for Stockbridge Bowl, including zero catches by sampling event, gear, mesh, effort, habitat, species and length bins. We are studying rainbow trout, yellow perch, chain pickerel, largemouth bass, black crappie and bluegill. Please include any separate release lots, recaptures or population estimates. Are there anonymous creel surveys covering unsuccessful outings and angler hours, season, time, weather, habitat, lure, presentation, depth and catch by species?

### If records are incomplete

Pair the basin and a shallow reference on the same days through heat, turnover and winter. For each rain event, sample Lily Brook, the moving plume margin and a sheltered control before rain, near peak flow and through recovery. Record discharge, temperature, NTU or Secchi, wind exposure and hours since rainfall. Reserve whole events within held-out years. Keep survey catch per unit effort separate from absolute population estimates. Preserve broader fishing diaries separately until an equivalent simulation exists.
