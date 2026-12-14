# Reel Fishing project map

Start with [AGENTS.md](../AGENTS.md) for the local workflow. Choose a page by the question you need to answer.

| Question | Read |
| --- | --- |
| What should the game feel like and what can the player do? | [Product requirements](PRD.md) |
| Which module owns this behavior? How do units and state fit together? | [Architecture](ARCHITECTURE.md) |
| What do we know about fish behaviour, water temperature and oxygen? | [Stockbridge Bowl ecology research and six species briefs](ecology/README.md) |
| How are fish distributed, and which conditions do we check? | [Underwater simulation and acceptance cases](ecology/simulation.md) |
| How well does the simulation match observations? | [Calibration](ecology/factual-audit.md) and [independent field checks](ecology/field-validation.md) |
| How do lake sounds follow the action? | [Sound timing](ARCHITECTURE.md#sound-timing) and [recording credits](../data/sounds.md) |
| How do I build, test or replace an asset? | [Technical stack](TECH-STACK.md) |
| How do I review or upgrade one model or texture? | [Art direction and graphics review](GRAPHICS.md) and [`$reel-asset-upgrade`](../.agents/skills/reel-asset-upgrade/SKILL.md) |
| What can each boat do and how do I edit it? | [Fleet and visual references](BOATS.md) |
| Which choices have we settled and why? | [Decisions](DECISIONS.md) |
| How do I run the Mac game? | [Build and checks](TECH-STACK.md#mac-build) · [Migration record](../planning/archive/godot-port/STATUS.md) |
| How do I play? Which real-world sources informed the lake? | [Controls](../README.md#a-first-cast) and [source notes](../README.md#what-corresponds-to-the-lake) |

## Current handoff

Ed accepted the M1 Max build for local play. The [delivery check](TECH-STACK.md#delivery-and-recovery) on Lincoln’s Mac is deferred.

The [game](ARCHITECTURE.md#native-first-catch) opens with Lincoln beside the [wooden rowboat](ARCHITECTURE.md#boats-and-hand-contact). Press M for the depth chart, fishing notes and travel. Jump to the dock (1), ramp (2) or Town Beach (3), leaving your boat behind. The [shoreline](ARCHITECTURE.md#shore-detail) follows the seasons. All [33 boats](BOATS.md) are playable. Press E to board or go ashore and C to sit or stand on the fish/ski boat. Press J to jump overboard and hold W while aiming down to [dive](ARCHITECTURE.md#swimming-and-diving). Choose tackle with T, see the [notes and profile](ARCHITECTURE.md#native-field-guide) with B and revisit a catch with L. G opens the field guide, I opens Lake Ecology and N toggles sound. Tab switches to the free camera. See [player controls](../README.md#a-first-cast). Keep the current face and standing proportions as the baseline. [Character notes](../README.md#editing-lincoln) cover rig changes and deferred refinements.
