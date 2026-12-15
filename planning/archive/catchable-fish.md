# Make fish catchable and lively

- DATE: 2026-12-15
- STATUS: Merged to main
- AUTHOR: Claude
- ISSUE: none (related [catch-rate validation](https://github.com/ed-p-may/reel-fishing/issues/7))

All three phases are built, tested and on `main`. Further tuning depends on play. [Results](#results) come first. The diagnosis below describes the game before the change.

## Results

Beginner, start dock / lakewide, from 12 and 17 sessions. "Saved" is Dec 14, 11 pm. Speeds are for fish visible from above.

| Conditions | Bites per cast before | Bites per cast now | Bite within 5 min now |
| --- | --- | --- | --- |
| Saved, 11 pm | 0.00 / 0.00 | 0.11 / 0.12 | 75% / 71% |
| Saved, noon | 0.02 / 0.07 | 0.20 / 0.27 | 100% / 82% |
| May noon | 0.07 / 0.11 | 0.39 / 0.32 | 100% / 82% |
| Jul noon | 0.09 / 0.09 | 0.32 / 0.21 | 100% / 76% |
| Jul 8 pm | 0.03 / 0.04 | 0.33 / 0.23 | 100% / 94% |
| Oct noon | 0.07 / 0.12 | 0.27 / 0.35 | 75% / 94% |
| Oct 7 pm | 0.00 / 0.01 | 0.06 / 0.15 | 58% / 82% |

- **Target met** at midday in every season except May at the start dock, which is a little easier. At 60 steps per second the saved night gives 0.07 / 0.13.
- **Movement**: on the saved night 19% of visible fish swim under 5 cm/s, down from 93%. Median speed rose from 1.5 to 7 cm/s. July speed and drift for the visible group are about the same as before. Perch, crappie and trout travel further.
- **Field book**: suggestions now rank species by the chance that a school holds at the spot. At the start dock on the saved night that plan went from 0.00 to 0.09 bites per cast.
- **Not done**: no extra winter fish near the start dock. The target was met without them, and adding them would change the seasonal census and maps.
- **Fixtures recaptured**: night activity (F0, F1), one trout position and the July dock replays. Every other census hash, the trout turn and the seasonal maps are unchanged.
- **Cost**: a weather refresh takes 4.3 ms, up from 3.4 ms. A normal frame is about the same.

## Method

`tools/mac.sh ecology bites [weather.json]` runs three simulated anglers through the game's own casting and fish code:

- **Beginner**: README first cast. Silver spoon, 3.5 s sink, slow reel.
- **Guided**: the field book's plan for the water 25 m out.
- **Sighted**: casts just past a visible fish with its best sinking lure.

Each session is 10 minutes. The full run covers 20 sessions at the starting dock and 27 stands lakewide (docks plus the five note sites). The variant runs below used 12 and 17.

## Findings

Bites per cast, full run. "Saved" is the weather file from Dec 14, 11 pm.

| Conditions | Beginner, start dock | Beginner, lakewide | Sighted, start dock | Sighted, lakewide |
| --- | --- | --- | --- | --- |
| Saved, 11 pm | 0.00 (0 of 480) | 0.00 | 0.01 | 0.12 |
| Saved, noon | 0.02 | 0.07 | 0.21 | 0.42 |
| May noon | 0.07 | 0.11 | 0.70 | 0.58 |
| Jul noon | 0.09 | 0.09 | 0.67 | 0.51 |
| Jul 8 pm | 0.03 | 0.04 | 0.22 | 0.24 |
| Jul 11 pm | 0.02 | 0.00 | 0.02 | 0.07 |
| Oct noon | 0.07 | 0.12 | 0.72 | 0.58 |
| Oct 7 pm | 0.00 | 0.01 | 0.00 | 0.10 |

Before the ecology change (`6bb5533^`), the same beginner got 0.90 to 1.00 in December and July, day and night.

1. **Darkness counts twice.** It shrinks notice distance (slow spoon at 8 ft: trout 5.6 m to 1.0 m, perch 2.8 m to 0.23 m, bluegill 2.2 m to 0.16 m) and also cuts activity by 41 to 82% for five species, 20% for crappie.
2. **Fish never approach a lure.** They follow fixed loops, so a bite depends on the lure passing very close. At the start dock on a July noon 97% of beginner casts come within notice distance and 9% get a bite.
3. **The start dock is poor in winter.** Median closest fish is 3.3 m in December and 0.8 m in July.
4. **Fish barely move when cold or dark.** On the saved night 93% of fish visible from above swim under 5 cm/s, median 1.5 cm/s. At noon that day it is 79%. In July it is 7%, at about half a body length per second, but fish still end a minute only about 4 m from where they began.
5. **The field book is no better than the beginner recipe at the start dock on winter nights.** It suggests a jiggled jig for crappie, which rarely hold there, and each cast takes about a minute.

## Variants tried in a scratch copy

Beginner bites per cast, start dock / lakewide.

| Variant | Saved 11 pm | Saved noon | Jul noon | Jul 8 pm | Oct 7 pm |
| --- | --- | --- | --- | --- | --- |
| Current | 0.00 / 0.00 | 0.02 / 0.08 | 0.10 / 0.06 | 0.03 / 0.04 | 0.00 / 0.00 |
| Bite odds x3 | 0.00 / 0.01 | 0.08 / 0.15 | 0.22 / 0.17 | 0.10 / 0.08 | 0.00 / 0.01 |
| Night vision (contrast floor 0.5, half the dark penalty) | 0.00 / 0.01 | 0.02 / 0.08 | 0.10 / 0.06 | 0.05 / 0.05 | 0.00 / 0.03 |
| Approach | 0.00 / 0.01 | 0.15 / 0.18 | 0.31 / 0.23 | 0.11 / 0.13 | 0.00 / 0.02 |
| Approach + night vision | 0.01 / 0.06 | 0.15 / 0.20 | 0.30 / 0.23 | 0.20 / 0.13 | 0.02 / 0.07 |
| Approach + night vision + 1.5x notice distance | 0.05 / 0.12 | 0.21 / 0.30 | 0.48 / 0.35 | 0.39 / 0.27 | 0.07 / 0.13 |

"Approach" turns a fish that notices the lure toward it at up to 0.8 m/s, and it loses interest after 5 s. The prototype ignored weeds and the bed between fish and lure.

Swimming 2.5x faster removed the frozen look but fish only lapped the same loops: July drift fell from 4.3 to 2.5 m a minute. Trout reached 3.4 body lengths a second, which is too fast. Wider routes are needed as well.

## Proposal

One phase at a time, each measured with the command above.

1. **Approach and night vision.** Noticed fish turn, follow and either take the lure or turn away. Respect weeds, bed, nests and unsuitable water. Soften the double night penalty, keeping crappie, bass and trout ahead at night. Set a higher notice distance in dark water first, so July noon does not become too easy.
2. **Livelier fish.** Set a minimum cruising pace in cold and dark, then add slow roaming so schools leave their loops. Keep pickerel mostly still. Untested.
3. **Field book and start dock.** Suggest species that are likely at the spot. Consider holding a few more winter fish near the starting dock.

Proposed target for a beginner: a bite every 3 to 5 casts at midday, and a bite within 5 minutes about half the time on a winter night. The third "approach" row gives 42% at the start dock and 65% lakewide for that night case.

## Tests affected

Tried one at a time. Bite odds, the contrast floor and a minimum pace pass every existing check. The softer dark penalty changes a night census hash (F0). Notice distance and approach change the July dock replay. Faster swimming changes that replay and the trout turn fixture. Update those fixtures on purpose, with the reason recorded.

## Limits

- The simulated angler never misses a hook set, so bites are the fair measure.
- Start dock sessions share one layout of fish. Variant runs are small: 42% means 5 of 12 sessions (95% interval 19 to 68%).
- A 60 steps per second check covered July noon at the start dock only and agreed within sampling noise (21 bites against 28).
- Nothing has been checked in the app. Targets are for play. No local catch data supports an absolute rate.
