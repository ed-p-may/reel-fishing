# Lure builder

- DATE: 2026-12-23
- STATUS: Scoped
- AUTHOR: Claude
- ISSUE: none (open one when Ed approves the plan)

Let Lincoln build his own lures from a kit of parts, keep as many as he likes in a tackle box, and choose six for quick changes. His color choices slightly change how far away fish notice a lure.

Phases 1 and 2 are ready for review. Phases 3 and 4 record the rest of Ed's request and need their own plans. No game code has been written.

## Decisions

| Topic | Decision |
| --- | --- |
| Effect on fishing | Ed chose a subtle effect on December 23, 2026. |
| Box size | No limit on saved lures. |
| Quick change | Always six, picked from the box. Ed chose on December 23, 2026 to keep them where the six lures are now, on the tackle page (**T**), and to keep choosing them the same way. Hover or Tab turns a lure in the light. Selecting it ties it on and closes the page. |
| Original lures | The six originals stay in the box and cannot be edited or deleted. Fishing notes recommend them by name. "Duplicate" makes an editable copy. |
| Saves | Local and offline, like the catch log. |

## What Lincoln can do

1. Press **T**. The quick six look and work as the six lures do today. The whole box is below them. On first use the quick six are the originals.
2. Choose **Build a lure**, pick one of the six bodies, then change its parts. A large 3D preview turns as he works.
3. Name it and save it. It goes into the box, and he can swap it into any of the six quick slots.
4. Catch a fish. The log shows the lure's name, even if he later renames or deletes it.

Deleting asks first. If the lure was in the quick six, an original that is not already there takes its slot.

### Kit for the six current bodies

| Body | Colors | Pattern or texture | Parts |
| --- | --- | --- | --- |
| Spoon | Base, accent | Stripe, spots or plain. Smooth or hammered. | Plain or feathered hook |
| Crankbait | Back, sides, belly | Bars, spots, scales or plain. Matte, gloss or glitter. | Eye color, plain or feathered rear hook |
| Jerkbait | Back, sides, belly | Bars, spots, scales or plain. Matte, gloss or glitter. | Eye color, plain or feathered rear hook |
| Soft worm | Body, rings | Plain or glitter flake | Head color |
| Popper | Face, body | Bars, spots or plain. Matte, gloss or glitter. | Eye color, tail feather colors |
| Marabou jig | Head, collar | Matte, gloss or glitter | Eye color, up to four feather colors |

Use about 20 named tackle colors, including silver, gold, copper, perch green, chartreuse, white, black and orange. Parts in phase 1 change appearance only. A different lip or weight would change depth, so that waits for phase 3.

## Phase 1: Box, builder and quick six

Fish behave exactly as they do today.

- **Lure record.** Add a plain C# record with an ID, name, body (0 to 5) and finish. [Casting.cs](../../godot/Casting.cs) keeps using the body number for sink, dive and motion.
- **Identity.** The tackle page and `Inspect` in [Population.cs](../../godot/Population.cs) compare body numbers. Compare lure IDs instead, so swapping between two custom crankbaits counts as changing lures.
- **Save.** Store lures and the six slots in `user://tackle.json`. Follow the safe write, backup and conflict checks in [CatchBook.cs](../../godot/CatchBook.cs). A damaged file is preserved and the originals still work. Leave `catches.json` at version 1. Its lure field is already text.
- **Paint.** Three hard bodies and the spoon have patterns baked into vertex colors, and the spoon's stripe has jagged edges. Paint custom bodies with a new shader based on position along and around the body. The other parts are separate meshes that can be recolored. Original lures keep their current materials.
- **Feathered hooks.** Reuse the popper's tail feathers from `angling.glb`. This phase needs no new Blender models.
- **Large boxes.** Each preview on the page renders in its own 840 × 460 viewport. Render only the previews on screen, so a big box does not use up graphics memory.

**Done when**
- Fifty lures survive a restart, along with the quick six. Tests cover a damaged file, a failed write, deleting a slotted lure and an unknown finish.
- All existing ecology, casting and catch checks pass with their fixtures unchanged.
- Hidden Metal captures show every body and pattern in the builder and on the line, above and below water.
- The player guide, architecture page and update checklist describe the box, and the checklist backs up `tackle.json` beside `catches.json`.
- With the original six in place, choosing a lure takes the same steps as today, including bringing the line in when switching.
- The page works by keyboard, pointer and trackpad, and opening it with 50 lures does not stall.

## Phase 2: Color affects sight

Color changes only the distance at which a fish notices a lure. It does not change species appeal, retrieve, hook fit or depth. The game works out a lure's look from its colors and finish. Lincoln sees a plain hint such as "Shows up well in murky water", never a score.

| Look | Helps | Hurts |
| --- | --- | --- |
| Natural | Clear, bright water | Murky water |
| Flashy metal | Clear, bright water | Low light |
| Bright, such as chartreuse or orange | Murky water | Clear, bright water |
| Dark | Low light | Slightly in clear, bright water |

Color guides support natural colors in clear water and bright colors in murky water. The metal and dark rows are our own estimates. None of this is Stockbridge Bowl data. The model already has light and silt at each fish. The new factor belongs in `Detection` in [Population.cs](../../godot/Population.cs), which both following and biting use.

- **Originals stay neutral.** Their factor is always exactly 1, so current results and fixtures hold. A duplicate keeps the original paint and stays neutral until its color or finish changes.
- **One look per lure.** A silver, gold or copper finish counts as flashy metal. Otherwise the largest color area decides.
- **Budget.** In any one condition, the best and worst looks each stay within about 15% of the neutral bite rate. Start with a 6% change in sight distance and tune from the measured result, since a small change in distance can move bites by more.
- **Measurement.** Extend [BiteChecks.cs](../../native-tests/BiteChecks.cs) to run each look with matching seeds and pool the scenes. One dock run is too small to show a 15% difference.
- **Notes.** Update [simulation.md](../../context/ecology/simulation.md), which lists lure contrast as a known simplification.

**Done when**
- The measured effect is inside the budget, and no single look is best in clear, murky and dim water alike.
- At the starting dock, the best custom look stays under the limit of about one bite every two casts in [DECISIONS.md](../../context/DECISIONS.md). The usual beginner check uses the neutral silver spoon, so it cannot show this.

## Later phases

**Phase 3: New lure types.** Inline spinner, spinnerbait, paddletail swimbait and weedless frog, plus parts that change depth or weight. Each needs a model, motion and tuning for six species.

**Phase 4: Drop-shot and three-way rigs.** Ed asked for a weight, leader and lure joined in a Y at a swivel. That is a three-way rig. A drop shot usually ties the hook in line above the weight. Offer both. The game currently tracks one point at one depth, so a rig needs a weight that finds the bottom, a lure held above it, and new line, cast profile and landing views. Leader length would matter: perch holding near the bottom lose interest as a lure rises from 1 to 4 ft off the bottom.

[Massachusetts bans](https://law.cornell.edu/regulations/massachusetts/321-CMR-4-01) lead sinkers and lead jigs under 1 oz in inland waters. Describe weights as tungsten or steel.

## Delivery

One pull request per phase. Phase 1 can ship alone. Check phase 1 in play before starting phase 2. Packaging a new build for Lincoln is a separate step.
