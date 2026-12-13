# Ecological and Factual Audit Log

Audit date: December 13, 2026

These are questions from the copy review for a future calibration pass. The code references describe the model at review time. Verify the biological claims and local details against primary sources before changing the simulation. The suggested changes have not been applied.

## 1. Black crappie vs largemouth bass spawning order is reversed
- **Where:** `src/ecology.js:87-94` (`breeding()`), `src/ecology.js:45-46`, `context/ecology/black-crappie.md:16`
- **Current behavior:** `breeding()` sets spawning temperature thresholds (`start`) to `[0, 6, 6, 15, 17, 20]`, meaning largemouth bass (`id: 3`) start spawning at 15°C (59°F) while black crappie (`id: 4`) start later at 17°C (62.6°F). Meanwhile `profiles()` (`crappieShallow` vs `shallow`) moves crappie shallow earlier/cooler than bass, creating an internal contradiction.
- **Claim to verify:** In Massachusetts and New York, black crappie spawn earlier than largemouth bass (typically 14 to 18°C / 58 to 65°F, peaking around 60 to 65°F; NYSDEC's "high 60s" note is atypically warm compared to regional biology). Largemouth bass generally spawn slightly later as water reaches ~16 to 21°C (60 to 70°F).
- **Suggested fix:** Lower black crappie's `start` threshold below largemouth bass (for example ~14°C for crappie and ~16°C for bass) and align `black-crappie.md`.

## 2. Bluegill spawning cuts off in early July instead of running in summer waves
- **Where:** `src/ecology.js:91-93` (`breeding()`)
- **Current behavior:** `const temp = lake.top + 4 * (size - 0.5) + 5 * Math.max(0, lake.date - 7.05)` combined with `start[5] = 20` and a 5°C window (`20 to 25°C`) terminates bluegill nesting around July 1 (`date ~ 7.05`) even though surface water stays warm through August.
- **Claim to verify:** In Massachusetts, bluegill are protracted multiple-clutch spawners that nest in waves from late May or June through August in water from roughly 19 to 27°C (67 to 80°F), often peaking around full and new moons.
- **Suggested fix:** Allow bluegill (`id: 5`) to nest in summer waves into August (optionally modulated by lunar phase from `w.moon`) rather than cutting off via the `lake.date - 7.05` penalty.

## 3. Rainbow trout get warmwater cold-chase and travel penalties
- **Where:** `src/ecology.js:33,207`, `src/population.js:116,297`
- **Current behavior:** `cold = fade(14, 4, top)` drives `chase = action === 1 ? (1 - cold * (id === 2 ? 0.46 : 0.87)) : 1` in `weight()` and `(1 - s.cold * 0.42)` / `(1 - s.cold * 0.64)` in `Population`. At 4°C surface water, rainbow trout (`id: 0`) get an 87% fast-retrieve penalty (identical to largemouth bass and bluegill, and far worse than pickerel) and a steep cruising slowdown.
- **Claim to verify:** Rainbow trout are coldwater salmonids near peak feeding and swimming activity around 10 to 18°C (50 to 65°F) and remain active pursuers down to 4 to 7°C (39 to 45°F).
- **Suggested fix:** Give rainbow trout a coldwater thermal curve (`temp` at the fish rather than warmwater `cold = fade(14, 4, top)`) so they remain active pursuers in spring, fall, and winter cold water.

## 4. Winter crappie and bluegill "silty shallows" check reads rain-runoff silt (`site.silt`), which is zero in freezing weather
- **Where:** `src/ecology.js:162-164`, `src/water.js:50-52,94-101`, `src/ecology-book.js` (crappie/bluegill winter notes)
- **Current behavior:** `holding()` penalizes crappie and bluegill in winter via `(1 - winter * silt * 0.86)`. However, `water.js` computes `site.silt` strictly from rain runoff at the two northern/eastern inlets (`mouths`), filtering out precipitation when `temps[i] < 32°F`. In freezing winter, `site.silt` is 0 everywhere, and it never models organic muck in the shallow southern outlet.
- **Claim to verify:** Shallow organic silt beds in Stockbridge Bowl occur around the vegetated southern outlet and sheltered coves regardless of winter rainfall.
- **Suggested fix:** Either add a static substrate/organic-silt map (strongest in the southern outlet and shallow protected bays) separate from `site.silt` runoff plumes, or base winter shallow departure on depth, low oxygen, and plant dieback.

## 5. Bluegill oversized-lure behavior skips inspection completely
- **Where:** `src/ecology.js:190`, `src/population.js:253,338-340`
- **Current behavior:** `appeal[5]` is `0` for both the minnow jerkbait (`lure: 2`) and surface popper (`lure: 4`), and `0.02` for the soft worm (`lure: 3`). When `appeal === 0`, `response()` returns `0` and the fish never registers an inspection or peck.
- **Claim to verify:** Bluegill eagerly strike small poppers in summer and routinely peck at the tails of full-sized soft worms even when they fail to get hooked. (Note that the in-game popper in `src/lures.js` is 87 mm / bass-sized, so low hookup odds make sense, whereas zero reaction to a popper does not.)
- **Suggested fix:** Separate attraction/inspection from hookup fit (for example small non-zero appeal on poppers and worms paired with low size-fit hookup weight for small-mouthed bluegill).

## 6. Winter surface dissolved oxygen saturation is ~1.3 mg/L too low
- **Where:** `src/water.js:119`
- **Current behavior:** `const surfaceDO = 12.8 - 0.2 * lake.top` yields `12.6 mg/L` at `1°C`.
- **Claim to verify:** Freshwater oxygen saturation at ~278 m elevation and 1°C is roughly 13.8 to 14.0 mg/L. Lycott measured `13.68 mg/L` at the surface of Stockbridge Bowl on January 5, 1989 (`context/ecology/water.md`).
- **Suggested fix:** Use standard nonlinear oxygen saturation (or increase the cold-water intercept/slope) so `1°C` surface DO reaches ~13.7 to 14.0 mg/L while keeping summer surface DO around 8 to 8.5 mg/L.

## 7. Crappie have a hard zero-strike cliff 10.2 inches below them
- **Where:** `src/population.js:240` (`response()`)
- **Current behavior:** `if (Math.abs(gap) > vertical || (id === 4 && gap > 0.85)) return 0` cuts crappie strike probability immediately to zero whenever a lure is more than 0.85 ft (~10.2 in) below `fish.feet`.
- **Claim to verify:** Black crappie strongly favor lures at or above eye level because of their upturned mouth and upward gaze, yet they will occasionally dip 1 to 2 ft downward for a close, slow bait rather than obeying a sharp 10-inch cutoff.
- **Suggested fix:** Replace the hard `gap > 0.85` cliff with a steep smooth falloff (for example `fade(2.0, 0.2, gap)` when `gap > 0`).

## 8. Lily Brook inflow temperature uses 7-day air temperature as a constant cold-refuge proxy
- **Where:** `src/water.js:76,118`, `src/ecology.js:114`
- **Current behavior:** `inletTemp` equals the 7-day average air temperature (`w.mean`), and `holding()` allows rainbow trout (`id: 0`) to form a shallow thermal refuge at the inlet whenever `lake.inletTemp < lake.top`.
- **Claim to verify:** Lily Brook drains shallow wetlands and Lily Pond (plus Marsh Brook) across the northeast watershed (`context/ecology/water.md`). In midsummer, shallow pond/wetland outflow can run as warm as or warmer than the lake surface, unlike a cold groundwater spring creek. Cool summer weeks can still bring modest cooling, though it is not guaranteed.
- **Suggested fix:** Cap or bias `inletTemp` realistically for a wetland-fed tributary in summer, or verify local stream temperature characteristics before treating Lily Brook as a summer trout refuge.

## 9. Compressed lakewide population totals for panfish and bass
- **Where:** `src/population.js:11`
- **Current behavior:** `abundance = [800, 5500, 360, 520, 4000, 5200]` across ~392 acres corresponds to roughly 14 yellow perch/acre, 13 bluegill/acre, 10 black crappie/acre, 1.3 largemouth bass/acre, and 0.9 chain pickerel/acre.
- **Claim to verify:** In a productive ~395-acre mesotrophic Massachusetts lake, panfish (yellow perch, bluegill, black crappie) typically number in the tens to hundreds of thousands, and adult largemouth bass densities are commonly ~5 to 15+ per acre (though 800 to 1,300+ trout matches stocking scale).
- **Suggested fix:** Review whether `abundance` intentionally throttles visible 3D swimmers/encounter density for gameplay pacing (if so, document it purely as a gameplay tuning parameter rather than a biological estimate).

## 10. Local Stockbridge Bowl hydrology and species details to verify
- **Stocked trout species (`context/ecology/rainbow-trout.md`):** MassWildlife stocks both **rainbow trout** and **brown trout** (plus brook trout in some years/regions) in Stockbridge Bowl, and brown trout produce major multi-year holdovers. Only rainbow trout are currently modeled.
- **Outlet naming (`context/ecology/water.md`):** The southern outflow stream leaving Stockbridge Bowl is officially **Larrywaug Brook**, which flows past **Pagenstecher Park** in Interlaken. Verify whether the 2022 Stockbridge Bowl watershed plan actually calls the shallow southern outlet cove "Pagenstecher Reach" or if that conflates the stream/park name.
- **Chain pickerel vs yellow perch spawning curves (`src/ecology.js:92,153`):** Both species share identical `start = 6°C` and `fade(14, 3, bed)` spawning curves. In reality, chain pickerel spawn earlier right around ice-out (4 to 10°C / 40 to 50°F) in very shallow flooded weeds (1 to 3 ft), while yellow perch spawn slightly later (7 to 11°C / 45 to 52°F) and frequently spawn deeper (2 to 10+ ft) in clear lakes.
- **Winter water level (`src/lake.js`, `context/ecology/water.md`):** Stockbridge Bowl undergoes a regulated winter drawdown (historically capped around ~2.9 ft by MassWildlife NHESP to protect the state-listed Boreal Marstonia snail after a 5.5 ft drawdown proposal was blocked). The game keeps summer water level fixed year-round.
- **Black crappie lure appeal (`src/ecology.js:189`):** Crappie have >3x higher appeal for the 79 mm perch crankbait (`0.42`) than the 116 mm minnow jerkbait (`0.13`), whereas real crappie more readily take slender minnow profiles than deep-bodied perch plugs (and strongly favor small 1 to 2 inch jigs).
