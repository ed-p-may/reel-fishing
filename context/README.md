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
| How do I play? Which real-world sources informed the lake? | [Controls](../README.md#a-first-cast) and [source notes](../README.md#what-corresponds-to-the-lake) |

## Current handoff

As of December 13, 2026, Stockbridge Bowl is playable from the fishing dock, west ramp and east Town Beach. [The sun and moon](ARCHITECTURE.md#sky-and-lake-time) follow the current sky at the lake, including lunar phase. Lincoln can [swim breaststroke and dive](../README.md#wading-swimming-and-diving). [Underwater discoveries](ARCHITECTURE.md#underwater-discoveries) include swim-throughs and a working treasure chest. Surface recovery restores breath while swim stamina continues to drain. Keep the current face and standing proportions as the baseline. [Character notes and open refinements](../README.md#editing-lincoln) cover the rig, hand contact and footwork.

Seven Blender boats are playable. The [wooden rowboat](BOATS.md#wooden-rowboat) is the first in-game example of the [approved visual direction](GRAPHICS.md#art-direction). Start with [boat dependencies](ARCHITECTURE.md#boats-and-hand-contact) for changes to the seats, contact points or dock clearances. For the shoreline pass, see [scenery ownership](ARCHITECTURE.md#shore-detail) and the [texture inventory](../data/land/README.md). Five optional [fishing notes](../README.md#fishing-notes) teach casting depth and lure choice on the chart and in contour view. The [Lake Ecology reference](../README.md#lake-ecology) opens from the Field Guide or with **I** and explains the model behind those suggestions. Each species page compares [seasonal locations and depths](ARCHITECTURE.md#seasonal-diagrams). The [underwater simulation](ecology/simulation.md) covers the water column, six species and field checks.
