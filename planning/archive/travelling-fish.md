# Let fish travel and flee

- DATE: 2026-12-22
- STATUS: Merged to main
- AUTHOR: Claude
- ISSUE: none (follows [catchable-fish](catchable-fish.md))

Ed noticed that fish looked stationary and asked whether winter was the cause. It was only part of it. Every school circled a fixed home in all seasons, and nothing in the game told fish where Lincoln was. The [simulation notes](../../context/ecology/simulation.md#how-the-simulation-works) describe the current rules.

## Movement

Medians for fish within 26 m of 12 docks at noon, visible from above, over ten minutes.

| | December before | December now | July before | July now |
| --- | --- | --- | --- | --- |
| Speed (m/s) | 0.070 | 0.095 | 0.098 | 0.204 |
| Furthest from where they started (m) | 1.9 | 16.2 | 6.1 | 36.0 |

- Bass average 0.90 body lengths a second in July and 0.45 in December. The [Ontario tracking study](../../context/ecology/largemouth-bass.md#seasonal-patterns) found 0.89 in September and 0.34 in December.
- The number of fish near a dock now rises and falls as schools pass, between about 8 and 38 in July. The average stays near its former level except in October, when it drops from 26 to 19.
- Trout beside a bank swim much faster than before. Their speed no longer shrinks with the size of the loop: the October median rose from 0.05 to 0.52 m/s.
- Light and weather clearly shift bass and crappie, by about 1 to 3 ft of bed depth between dusk, noon and a cold front. Trout shift at dusk in fall. Pickerel, perch and bluegill barely shift.
- A normal frame of fish simulation takes 0.2 ms and a weather refresh 3 ms on the M1 Max, close to the previous build.

## Bites

`tools/mac.sh ecology bites` with the saved weather of December 22, about 5 pm. Beginner bites per cast, then sessions with a bite within five minutes.

| Conditions | Start dock before | Start dock now | Lakewide before | Lakewide now |
| --- | --- | --- | --- | --- |
| Saved, 5 pm | 0.10, 85% | 0.17, 95% | 0.12, 74% | 0.11, 59% |
| Saved, noon | 0.18, 100% | 0.33, 100% | 0.26, 78% | 0.24, 93% |
| May noon | 0.39, 100% | 0.37, 100% | 0.36, 96% | 0.34, 96% |
| Jul noon | 0.34, 100% | 0.37, 100% | 0.21, 81% | 0.25, 100% |
| Jul 8 pm | 0.31, 100% | 0.27, 95% | 0.24, 93% | 0.27, 81% |
| Oct noon | 0.28, 85% | 0.44, 100% | 0.33, 96% | 0.32, 96% |
| Oct 7 pm | 0.06, 60% | 0.25, 95% | 0.17, 74% | 0.18, 74% |

Each figure covers 20 sessions at the start dock or 27 lakewide, so differences of 15 points are within noise. The start dock sessions share one layout of fish. Lakewide midday rates stay near the [target](../../context/DECISIONS.md) of a bite every three to five casts. The start dock is now easier than that at midday, most of all in October. Ed chose to keep it easy. The run predates the final escape tuning, which does not affect a dock. It does not cover casting while wading, where fish at Lincoln's feet now flee.

## Fixtures

The lakewide census, calibration and field comparisons are unchanged, because schools start at home and a census advances no time. The trout turn, first dock trout, dock replays and dragonfly strike were recaptured. The empty retrieve now uses refused strikes, since schools cross every bearing from the start dock.

## Limits

- Alarm distances, escape speeds, travel ranges and stays are estimates for play.
- Schools swim straight legs and do not steer round a point.
- Nobody has judged the feel in live play. Hidden captures cover a diver approaching perch, bluegill and pickerel, a school's trip between spots and a frightened school's return, all in July.
- A spawning school that cannot swim straight home stays where it is. In a test of the April run that was 11 of 47 fish.
