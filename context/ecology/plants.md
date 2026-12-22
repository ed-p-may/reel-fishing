# Underwater plants and lakebed

Research notes · December 22, 2026 · Twelve species · [Distribution](../../godot/Flora.cs) · [Plant models](../../godot/PlantMesh.cs) · [Lakebed patches](../../godot/Benthos.cs)

The game grows each species where the lake gives it enough light, oxygen, warmth, shelter and the right sediment. No public survey maps every plant bed in Stockbridge Bowl. The species list and several locations come from local reports. The limits, abundances and monthly growth in `Flora.cs` are estimates tuned to those reports.

## What was observed

| Source | Used for |
| --- | --- |
| [Stockbridge Bowl watershed plan](https://www.stockbridge-ma.gov/media/636) | Dominant plants in 2009, plant growth to about 20 ft, muskgrass between Kwuniikwat Island and the outlet channel, lilies in the outlet, milfoil density by year, curly-leaf patches at the north end in 2022 and 11 ft of clarity |
| [MassDEP zebra mussel report, 2009](https://www.mass.gov/doc/phase-i-zebra-mussel-report-2009-0/download) | Clay, sand, gravel, cobble and boulders along most of the shore, muck in the outlet cove, about 80% plant cover there, hard water, mussels and snails, and the sharp loss of oxygen near 6.5 m |
| [Berkshire Planning watershed survey](https://berkshireplanning.org/wp-content/uploads/2020/08/Stock_Bowl_Watershed_Survey_Rept_Body__Appendix_A.pdf) | Lily pads between the island, Cove Lane and the outlet, and deep silt where Lily Brook enters |
| [Stockbridge Bowl Association 2026 report](https://www.thesba.org/presidents-report-2026) | Main milfoil beds, already mapped in [WaterMaps.cs](../../godot/WaterMaps.cs) |
| [Sheldon and Boylen, Lake George](https://dspace.rpi.edu/server/api/core/bitstreams/4d586e94-41ec-494c-9030-71f5094a1cdc/content) and a [2024 Lake George bay survey](https://apa.ny.gov/meeting/2024/06/Regulatory/P2023-0017-LGPC/5-P2023-0017-PlantSurvey.pdf) | Order of species with depth. Lake George is clearer, so its depths are scaled down. |

## Species

| Plant | Found in the Bowl | Where it grows in the game | Through the year |
| --- | --- | --- | --- |
| Muskgrass (*Chara*) | Yes | Firm marl, knee-deep to 23 ft, thickest from the island to the outlet | All year, crusted with marl |
| Stonewort (*Nitella*) | Regional | Dim, soft bottom from about 9 to 27 ft. The deepest plant. | All year |
| Fern pondweed (*Potamogeton robbinsii*) | Regional | Low bronze beds on soft bottom, about 9 to 24 ft | All year |
| Slender naiad (*Najas flexilis*) | Genus | Open sand and marl to 18 ft | Sprouts in May and dies in fall |
| Eelgrass (*Vallisneria americana*) | Yes | Bright shelves to 17 ft | Dies back to buried buds by December |
| Large-leaf pondweed (*Potamogeton amplifolius*) | Yes | 3 to 17 ft on soft bottom | Leaves turn brown from August |
| Eurasian milfoil (*Myriophyllum spicatum*) | Yes | The surveyed beds, with light growth elsewhere to 20 ft | Tops out in June. Short green shoots overwinter. |
| Coontail (*Ceratophyllum demersum*) | Yes | Sheltered muck | Sinks and thins in winter |
| Waterweed (*Elodea canadensis*) | Regional | Sheltered soft bottom to 20 ft | Stays green under ice |
| Curly-leaf pondweed (*Potamogeton crispus*) | Yes | Isolated patches at the north end | Peaks in May, gone by August, sprouts in fall |
| White water lily (*Nymphaea odorata*) | Yes | Outlet, island cove and Lily Brook to 7 ft | Pads from May, flowers June to September |
| Yellow pond lily (*Nuphar variegata*) | Genus | The same coves to 6 ft | Pads from late April |

“Regional” plants grow in lakes such as Lake George but are not named in the Bowl reports above. Change the `Surveyed` flag in `Flora.cs` if a survey confirms one.

## How the model places a plant

1. **Light** falls by half about every 1.4 m, from 11 ft of Secchi clarity (1.7 ÷ Secchi depth), and faster over the silty southern arms.
2. **Oxygen and temperature** come from the same [water column](water.md) the fish use, sampled at the bed on August 20. A plant bed records a season, so it does not move with the day's weather.
3. **Sediment** follows waves and slope. Open shallows wash down to sand and cobble. Muck settles in the outlet, at Lily Brook and in the basin. Marl covers the rest.
4. **Competition** splits `WaterMaps.Plants` among the tall species. The total never exceeds the cover used by the fish, the chart and the cast profile. Four low carpets grow underneath and thin where the canopy is dense. The lure passes over them.
5. **Patches** differ for each species because these plants spread by runners and fragments.

The model omits competition over several years, herbicide or harvesting, water-level drawdown and boat scars. Water chestnut is pulled by hand each summer, so it is left out. Plant heights and colors were set by eye from field descriptions.

## Checks

[FloraChecks.cs](../../native-tests/FloraChecks.cs) surveys the whole lake on a 12 m grid. It covers the order of depth limits, bare anoxic bottom, winter dieback, curly-leaf timing, milfoil in its mapped beds and the limit on total cover. Compare against a dated point-intercept survey before treating any single bed as real.
