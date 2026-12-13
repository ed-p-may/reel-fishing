# Stockbridge Bowl through the water column

[Species briefs and research scope](README.md) · Depths below the surface · Temperature in °C unless marked · Dissolved oxygen (DO) in mg/L

**A trout can be too warm at 16 ft, in good water at 25 ft and almost out of oxygen at 30 ft, all on the same cast.** At Stockbridge Bowl on August 24, 2005, MassDEP measured the following at station W1291.

| Depth in m | Depth in ft | Water °C | Water °F | DO |
| ---: | ---: | ---: | ---: | ---: |
| 0.6 | 2.0 | 23.8 | 74.8 | 8.3 |
| 5.0 | 16.4 | 23.7 | 74.7 | 8.3 |
| 6.5 | 21.3 | 15.7 | 60.3 | 9.7 |
| 7.5 | 24.6 | 13.1 | 55.6 | 9.8 |
| 9.0 | 29.5 | 9.5 | 49.1 | <0.2 |

Selected paired readings from the [MassDEP lake survey, pp. 40–41](https://www.mass.gov/files/documents/2017/03/zo/CN%2520224.5TM_2005_Lakewaterquality.pdf#page=40). The temperature and oxygen columns above have no qualifiers in the report. Intermediate readings at 5.5, 6, 8.5 and 8.7 m have an unstable reading flag on one variable ([p. 57](https://www.mass.gov/files/documents/2017/03/zo/CN%2520224.5TM_2005_Lakewaterquality.pdf#page=57)). The exact boundary between 7.5 and 9 m remains uncertain. The profile took over an hour to collect. It ends well above maximum lake depth.

## A year of change at the deep station

In a lake that mixes twice a year, spring wind can mix water of similar density through the basin. As the surface warms, wind mixes a shallower upper layer. Temperature changes rapidly in the **thermocline** below it. Isolated deeper water remains cool while respiration and decomposition consume oxygen. Oxygen can peak partway down in the light and then collapse. Surface cooling and wind deepen the mixed layer in fall. Ice limits wind mixing and allows colder water to sit above slightly warmer water.

These measurements show why temperature and oxygen deserve separate profiles. Each cell is **°C / mg/L** at a sampled depth. The 10 m sample is about 33 ft down, still well off the bed.

| Date | Surface | 5 m · 16 ft | 7 m · 23 ft | 10 m · 33 ft | What changes |
| --- | ---: | ---: | ---: | ---: | --- |
| Apr 21, 1988 | 6 / 11.6 | 6 / 11.4 | 6 / 11.4 | 6 / 11.4 | Spring mixing |
| Jun 14 | 21.2 / 9 | 17.5 / 8.6 | 11.5 / 7.7 | 7.5 / 7 | Deep water still oxygenated |
| Jul 25 | 25 / 7.8 | 20.7 / 6.6 | 10.9 / 9.35 | 8.2 / 0.75 | Strong summer separation |
| Oct 6 | 15.6 / 12.92 | 15.5 / 12.2 | 15.5 / 12.74 | 9.5 / 2.04 | Upper layer deepened, mixing incomplete |
| Oct 24 | 10.4 / 10.91 | 10.3 / 9.18 | 10.3 / 9.6 | 10.3 / 8.81 | Deep oxygen restored |
| Jan 5, 1989 | 0.9 / 13.68 | 2.9 / 8.03 | 2.5 / 4.14 | 2.2 / 1.12 | Ice cover, oxygen loss at depth |

Source — Lycott, [1991 diagnostic study, Appendix D](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=175) and [discussion of stratification and oxygen](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=44). The authors bracket fall turnover between visits. The appendix labels the earlier profile October 6, the narrative October 7. These are historical examples from one station. Neither the dates nor the exact gradients are annual constants.

### How much space was left for trout?

Lycott's [Table 21, printed p. 60](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=73) used **below 70°F and at least 5 mg/L DO** as a fisheries screening criterion. In 1988, the study estimated 99% of lake volume qualified on June 14, 30% on June 28, 42% on July 5, 19.6% on July 25 and 16.2% on August 11. That last interval ran from 7 to 9.5 m (23–31 ft). The table says August 11 while the appendix lists August 15. Keep those observations separate.

The volume can recover temporarily during summer. A narrow refuge can support holdovers even while the bottom is uninhabitable. This reconciles [MassWildlife's description](https://www.mass.gov/info-details/stockbridge-bowl) with the [town's 2022 draft watershed plan](https://www.stockbridge-ma.gov/media/636#page=29). The historical screen estimates **potential habitat**. It cannot identify a preferred feeding temperature, a mortality boundary or where fish actually were.

![West bank and east shelf with an illustrative summer trout layer](sections.svg)

I sampled the [game's depth grid](../../src/lake.js) every 2 m along two 200 m lines. The west line starts at (X −420, Z −190) and runs east. The east line starts at (+580, −300) and runs west. Both start in the water. Projecting the July 25 interval of 5–7.5 m horizontally, the first samples reaching its upper and lower boundaries are **20 and 38 m** from the west start, **178 and 198 m** from the east start. A 50 m traverse can cross the entire layer on one bank and never encounter it on the other. The surveyed geometry is real evidence. Extending one profile across the lake is an illustration that ignores local heating, inflows and tilted layers.

## Rain, wind and sunlight act on different clocks

| Situation | What can change | What remains uncertain |
| --- | --- | --- |
| A shower starts | Clouds and surface disturbance change light and contrast immediately. An exposed bank and shaded dock can become more alike. | Whether any tributary responds, whether feeding improves, and whether the change reaches fish at depth. |
| Sustained wind or cold weather | Mixing and surface heat loss can cool and deepen the upper layer. A strongly stratified basin can resist complete mixing. | Wind direction, fetch, prior stratification and duration matter. A [multi-lake storm study](https://www.usgs.gov/publications/extent-and-variability-storm-induced-temperature-changes-lakes-measured-long-term-and) found small mean surface-layer cooling and sometimes delayed maxima. |
| Several wet days | Runoff may carry suspended sediment, organic matter and food into a particular cove. The inflow can be warmer or colder than the lake. Visibility can stay low after skies clear. | Flow, particle size, settling, dilution and density determine plume extent, depth and persistence. A weekly rain total cannot establish any of them. |
| Clear cold afternoon | More light reaches exposed shallows. A sheltered shelf may warm over several hours. Check whether prey use it and whether a nearby drop offers retreat. | A sunlit wind-mixed shelf may have little thermal advantage. A fish in shade can still see prey against a bright background. |
| Bright day in winter | Open water, clear ice and snow-covered ice pass very different amounts of light and permit different mixing. [Winter lake synthesis](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2020JG006165) | Sunshine above snow may barely change underwater light. A warm air reading says little about water at 20 ft. Local ice and snow cover are unknown. |

The physical mechanisms have stronger support than the local biological predictions. Compare underwater light at fish depth, including sun angle, cloud, surface, overhead cover, water clarity and viewing direction. A Secchi depth measures disk visibility. It does not give the distance at which a fish detects a moving minnow. Falling light at dusk and rising light at dawn can coincide with different water temperatures and prey movements.

### Lily Brook after rain

The [watershed plan, printed p. 17](https://www.stockbridge-ma.gov/media/636#page=17) identifies **Lily Brook on the northeast shore**, fed in part by Marsh Brook, with two culverts and a sediment-holding area. The sheltered, vegetated southwestern **outlet**, Pagenstecher Reach, has a different flow path. Sediment accumulation over years tells us little about visibility this afternoon.

The [July 19, 1988 storm sampling](https://archives.lib.state.ma.us/server/api/core/bitstreams/46a1bc30-dbb8-4a6f-83d5-180e0d50d1b9/content#page=52) is a useful counterexample. A road drain carried 690 mg/L of suspended solids at just 0.02 cubic feet per second. At Lily Brook that day the investigators singled out a nitrogen measurement as unusual, without reporting an unusual sediment pulse there. A dirty drain can deliver little total material. Suspended solids in mg/L cannot be converted to optical turbidity in NTU without local measurements.

**Working comparison.** Examine the flowing core, slower boundary, a clear pocket behind vegetation and a matched cove outside the inflow. A cool, oxygenated, clear inflow with drifting prey could attract trout. Warm muddy flow in the same place could leave the clear margin more useful. A pickerel could stay in place behind cover and detect fewer prey. A crappie school could shift with prey while the core stays empty. These alternatives distinguish fish leaving from fish that remain but have trouble seeing a lure.

## What would improve confidence most?

1. Repeated current profiles at the deep station and a shallow reference, especially through July–September, turnover and ice cover. Record sensor depth, date, time, temperature, DO and clarity together. Compare multiple years before assigning typical dates.
2. Matched readings at Lily Brook, its margin and a control cove before and after rain, including flow, temperature difference, turbidity and recovery. Pair sunny and shaded water readings at equal depths through an afternoon.
3. A current vegetation survey with living canopy height and outside edge, winter water level and actual ice or snow state. [MassWildlife](https://www.mass.gov/info-details/stockbridge-bowl) notes winter drawdown. The game's fixed shoreline and summer plant traces cannot locate winter cover.

The [weather reader](../../src/weather.js) retains seven complete days of modeled air means, precipitation and available maximum winds alongside current conditions. When available, it also uses wind direction and completed hours of rain and showers since Eastern midnight. [Open-Meteo’s hourly fields](https://open-meteo.com/en/docs) report sums for the preceding hour. The simulation excludes future hours. The [simulation](simulation.md) estimates their effects. It lacks measured ice, water temperature, flow, oxygen, light penetration and local wind exposure.
