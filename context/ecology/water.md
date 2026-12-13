# Stockbridge Bowl through the water column

[Species briefs and research scope](README.md) · Depths below the surface · Temperature in °C unless marked · Dissolved oxygen (DO) in mg/L

On August 24, 2005, MassDEP water quality sampling at station W1291 showed how tightly summer trout habitat gets pinched in Stockbridge Bowl: water was too warm at 16 ft, right in the comfort zone at 25 ft, and nearly devoid of oxygen at 30 ft.

| Depth in m | Depth in ft | Water °C | Water °F | DO |
| ---: | ---: | ---: | ---: | ---: |
| 0.6 | 2.0 | 23.8 | 74.8 | 8.3 |
| 5.0 | 16.4 | 23.7 | 74.7 | 8.3 |
| 6.5 | 21.3 | 15.7 | 60.3 | 9.7 |
| 7.5 | 24.6 | 13.1 | 55.6 | 9.8 |
| 9.0 | 29.5 | 9.5 | 49.1 | <0.2 |

Paired readings from the [MassDEP lake survey, pp. 40 and 41](https://www.mass.gov/files/documents/2017/03/zo/CN%2520224.5TM_2005_Lakewaterquality.pdf#page=40). The values above carry no data qualifiers in the report. Readings at 5.5, 6, 8.5, and 8.7 m had an unstable flag on one probe ([p. 57](https://www.mass.gov/files/documents/2017/03/zo/CN%2520224.5TM_2005_Lakewaterquality.pdf#page=57)), leaving the exact boundary between 7.5 and 9 m uncertain. The cast took over an hour and stopped well short of the 52 ft maximum depth.

## Seasonal turnover at the deep station

Stockbridge Bowl turns over twice a year. In spring, cold water holds nearly uniform density top to bottom, so wind mixes oxygen down into the basin. As summer heats the surface, wind mixes only a warm upper layer above a sharp temperature gradient called the thermocline. Isolated deep water stays cool while bacterial decay and respiration use up oxygen. Sometimes oxygen peaks mid-depth where light supports algae before dropping sharply below. Autumn cooling and wind deepen the mixed layer until the lake turns over and reoxygenates the bottom. Winter ice seals out wind and keeps near-freezing water sitting above denser 39°F bottom water.

These 1988 and 1989 profiles show why temperature and oxygen must be tracked together. Each cell gives **°C / mg/L** at that depth. The 10 m sample sits about 33 ft down, still well above the bottom.

| Date | Surface | 5 m · 16 ft | 7 m · 23 ft | 10 m · 33 ft | Seasonal state |
| --- | ---: | ---: | ---: | ---: | --- |
| Apr 21, 1988 | 6 / 11.6 | 6 / 11.4 | 6 / 11.4 | 6 / 11.4 | Spring mixing |
| Jun 14 | 21.2 / 9 | 17.5 / 8.6 | 11.5 / 7.7 | 7.5 / 7 | Deep water still oxygenated |
| Jul 25 | 25 / 7.8 | 20.7 / 6.6 | 10.9 / 9.35 | 8.2 / 0.75 | Strong summer stratification |
| Oct 6 | 15.6 / 12.92 | 15.5 / 12.2 | 15.5 / 12.74 | 9.5 / 2.04 | Upper layer deepened, mixing incomplete |
| Oct 24 | 10.4 / 10.91 | 10.3 / 9.18 | 10.3 / 9.6 | 10.3 / 8.81 | Deep oxygen restored |
| Jan 5, 1989 | 0.9 / 13.68 | 2.9 / 8.03 | 2.5 / 4.14 | 2.2 / 1.12 | Ice cover, oxygen loss at depth |

Source: Lycott [1991 diagnostic study, Appendix D](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=175) and [stratification discussion](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=44). The report brackets fall turnover between visits (the appendix dates the first October profile as October 6 while the narrative says October 7). Exact turnover dates vary year to year.

### Available summer trout water

Lycott's [Table 21, p. 60](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=73) defines potential trout water as **below 70°F with at least 5 mg/L DO**. In 1988, qualifying lake volume dropped from 99% on June 14 to 30% on June 28, rebounded to 42% on July 5, and shrank to 19.6% on July 25 and 16.2% on August 11 (covering 7 to 9.5 m, or 23 to 31 ft; note the table says August 11 while the appendix says August 15).

Temporary volume swings explain how summer holdover trout survive even when deep water goes anoxic, tying together [MassWildlife's notes](https://www.mass.gov/info-details/stockbridge-bowl) and the [town's 2022 draft watershed plan](https://www.stockbridge-ma.gov/media/636#page=29). This filter marks potential habitat rather than preferred feeding temperatures or exact fish locations.

![West bank and east shelf with an illustrative summer trout layer](sections.svg)

Sampling the [game's depth grid](../../src/lake.js) every 2 m along two 200 m east-west lines illustrates how bank slope changes access to that band. Starting in water on the steep west bank (X -420, Z -190, heading east), the July 25 interval (5 to 7.5 m, or 16.4 to 24.6 ft) hits the bed between **20 and 38 m** offshore. Starting on the gentle east shelf (+580, -300, heading west), that same band stays out beyond **178 to 198 m**. One 50 m cast off the west bank crosses the entire trout layer, while the same cast on the east shelf stays above it. Surveyed depth here is exact, while extending a flat mid-lake layer shore-to-shore ignores local heating, inflows, and tilted thermoclines.

## Rain, wind, and sunlight timescales

| Weather event | Immediate effects | Uncertainties |
| --- | --- | --- |
| Passing shower | Clouds and raindrops cut glare and surface contrast right away, narrowing the difference between sunny banks and dock shade. | Whether tributaries rise, feeding picks up, or surface dimming reaches deep water. |
| Sustained wind or cold front | Mixing cools and deepens the upper layer, though strong summer stratification resists full turnover. | Wind direction, open-water fetch, and starting stability all matter. A [multi-lake storm study](https://www.usgs.gov/publications/extent-and-variability-storm-induced-temperature-changes-lakes-measured-long-term-and) found small average cooling and frequent lag times. |
| Multi-day rain | Runoff pushes silt, organic matter, and insects into creek coves, altering visibility and local temperature even after skies clear. | Flow rate, particle settling, and water density set plume reach and duration; weekly rain totals cannot predict them. |
| Clear cold afternoon | Sunlight warms calm, shallow shelves over several hours. Baitfish often follow the warmth beside nearby drop-offs. | Wind mixing wipes out shallow heating; fish under dock shade see sunlit prey clearly. |
| Bright winter day | Open water, clear ice, and snow-covered ice pass very different light levels ([winter lake synthesis](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2020JG006165)). | Sun over snow barely reaches depth; warm midday air does not warm 20 ft of water; local ice and snow state are unmeasured. |

Physical mechanisms rest on solid lake science, whereas fish responses carry more guesswork. Underwater visibility depends on sun angle, cloud cover, wave chop, overhead shade, turbidity, and viewing angle. Standard Secchi disk depths measure vertical clarity to the human eye rather than how far a bass spots a moving minnow.

### Lily Brook after rain

The [watershed plan, p. 17](https://www.stockbridge-ma.gov/media/636#page=17) locates **Lily Brook on the northeast shore**, fed in part by Marsh Brook through two culverts and a sediment basin. The shallow, weed-choked southwestern **outlet**, Pagenstecher Reach (Larrywaug Brook), drains differently. Long-term sediment build-up tells little about clarity on a given afternoon.

During [storm sampling on July 19, 1988](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=52), a small road drain measured 690 mg/L of suspended solids at just 0.02 cubic feet per second, while Lily Brook stood out for nitrogen rather than a major sediment spike. Total solids in mg/L do not convert cleanly to optical cloudiness (NTU) without local sampling.

In play, compare the muddy inflow core, the clearer outer seam, sheltered pockets behind weeds, and a clean bay across the lake. Cool, clear creek flow carrying drifting insects draws trout, whereas warm, muddy water pushes fish out to the seam or blinds ambush fish in place.

## Data gaps

1. Fresh multi-year temperature, dissolved oxygen, and clarity profiles at the deep basin and a shallow reference site from July through September, turnover, and winter ice.
2. Paired before-and-after storm measurements at Lily Brook and a control cove tracking flow, water temperature, turbidity, and recovery time, plus afternoon sun-vs-shade water temperatures.
3. Current plant mapping with canopy height and outer weed-line depth, plus actual winter drawdown levels and ice/snow cover. [MassWildlife](https://www.mass.gov/info-details/stockbridge-bowl) notes winter drawdowns, whereas the game keeps a fixed shoreline and summer plant layout.

The [weather module](../../src/weather.js) caches seven full days of air temperature means, daily precipitation, and max winds alongside current weather, wind direction, and completed hourly rainfall since Eastern midnight. [Open-Meteo hourly fields](https://open-meteo.com/en/docs) sum the preceding hour, and future forecast hours are ignored. The [simulation](simulation.md) uses those inputs as proxies because live water temperature, oxygen, stream flow, light penetration, and ice cover are unavailable.
