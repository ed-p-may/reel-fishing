# Active work

- DATE: 2026-12-23
- STATUS: Merged to main
- AUTHOR: Codex, Claude
- ISSUE: #11

| Item | State | Issue | Plan |
| --- | --- | --- | --- |
| Lure builder | Scoped | none | [lure-builder](features/lure-builder.md) |
| Town Beach scuba kit | Merged to main | [#11](https://github.com/ed-p-may/reel-fishing/issues/11) | [Character pipeline](../context/CHARACTER-PIPELINE.md#4-cloth-simulated-garments-and-hidden-skin-stripping) |
| Hidden places and night lights | Merged to main | [#17](https://github.com/ed-p-may/reel-fishing/issues/17), [#16](https://github.com/ed-p-may/reel-fishing/issues/16), [#14](https://github.com/ed-p-may/reel-fishing/issues/14), [#18](https://github.com/ed-p-may/reel-fishing/issues/18) | [Scenery](../context/GRAPHICS.md#hidden-places) |
| Lake mysteries | Merged to main | [#12](https://github.com/ed-p-may/reel-fishing/issues/12), [#13](https://github.com/ed-p-may/reel-fishing/issues/13), [#15](https://github.com/ed-p-may/reel-fishing/issues/15) | [Encounters](../context/ARCHITECTURE.md#lake-encounters) |
| Wildlife and drifting duck | Merged to main with six skinned [animal rigs](../context/GRAPHICS.md#animal-rigs) | [#38](https://github.com/ed-p-may/reel-fishing/issues/38), [#24](https://github.com/ed-p-may/reel-fishing/issues/24), [#23](https://github.com/ed-p-may/reel-fishing/issues/23), [#22](https://github.com/ed-p-may/reel-fishing/issues/22), [#21](https://github.com/ed-p-may/reel-fishing/issues/21), [#20](https://github.com/ed-p-may/reel-fishing/issues/20), [#19](https://github.com/ed-p-may/reel-fishing/issues/19) | [Encounters](../context/ARCHITECTURE.md#lake-encounters) |
| Sky and wetlands | Merged to main | [#30](https://github.com/ed-p-may/reel-fishing/issues/30), [#29](https://github.com/ed-p-may/reel-fishing/issues/29), [#28](https://github.com/ed-p-may/reel-fishing/issues/28), [#27](https://github.com/ed-p-may/reel-fishing/issues/27), [#26](https://github.com/ed-p-may/reel-fishing/issues/26), [#25](https://github.com/ed-p-may/reel-fishing/issues/25) | [Sightings](../context/ARCHITECTURE.md#sky-and-wetland-sightings) |
| Stillness visits | Merged to main | [#37](https://github.com/ed-p-may/reel-fishing/issues/37), [#36](https://github.com/ed-p-may/reel-fishing/issues/36), [#35](https://github.com/ed-p-may/reel-fishing/issues/35), [#34](https://github.com/ed-p-may/reel-fishing/issues/34), [#33](https://github.com/ed-p-may/reel-fishing/issues/33), [#32](https://github.com/ed-p-may/reel-fishing/issues/32), [#31](https://github.com/ed-p-may/reel-fishing/issues/31) | [Stillness visits](../context/ARCHITECTURE.md#stillness-visits) |
| Unmarked lakebed finds | Merged to main | [#41](https://github.com/ed-p-may/reel-fishing/issues/41), [#40](https://github.com/ed-p-may/reel-fishing/issues/40), [#39](https://github.com/ed-p-may/reel-fishing/issues/39) | [Underwater discoveries](../context/ARCHITECTURE.md#underwater-discoveries) |
| Underwater plants and lakebed | Released in 0.13.0 | [PR 62](https://github.com/ed-p-may/reel-fishing/pull/62) | [Plants and evidence](../context/ecology/plants.md) |
| Let fish travel and flee | Released in 0.14.0 | [PR 63](https://github.com/ed-p-may/reel-fishing/pull/63) | [travelling-fish](archive/travelling-fish.md) |
| Make fish catchable and lively | Merged to main | none | [catchable-fish](archive/catchable-fish.md) |

The [Godot game](../context/README.md) is on `main`. See the [migration archive](archive/godot-port/STATUS.md#phase-11-results) for historical checks.

## Mac delivery · December 23, 2026

Apple notarized 0.14.0 build 15, built from commit dfb2375 with the traveling and fleeing fish. Gatekeeper accepted the signed DMG and a copy of the app taken from it, and that copy loaded headlessly on the M1 Max. Both signed-out downloads from the printed pass matched the archived DMG byte for byte. The app in Applications on the development Mac was then updated to this build, and the catch log was unchanged. The [delivery test on Lincoln’s Mac](../context/TECH-STACK.md#delivery-and-recovery) remains open.

## Mac delivery · December 22, 2026

Apple notarized 0.13.0 build 14, built from commit 395e016 with the new underwater plants and lakebed. Gatekeeper accepted the signed DMG and the installed app. The installed game loaded headlessly on the M1 Max and the catch log was unchanged. Both signed-out downloads from the printed pass matched the archived DMG byte for byte. The [delivery test on Lincoln’s Mac](../context/TECH-STACK.md#delivery-and-recovery) remains open.

## Mac delivery · December 21, 2026

All 14 wildlife studies are approved. Apple notarized 0.12.0 build 13. Gatekeeper accepted the signed DMG and the installed app. The installed game loaded offline on the M1 Max and read the existing catch log. Both signed-out downloads from the printed pass matched the archived DMG byte for byte. The [delivery test on Lincoln’s Mac](../context/TECH-STACK.md#delivery-and-recovery) remains open.
