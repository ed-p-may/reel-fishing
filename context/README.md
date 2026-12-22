# Reel Fishing project map

Reel Fishing is a Godot 4.8 C# game for Apple Silicon Macs. The project uses .NET 10 and Forward+ on Metal. Work from the repository root using [tools/mac.sh](../tools/mac.sh). See [AGENTS.md](../AGENTS.md) for the local workflow.

## Where to start

- For a fresh checkout, follow [Mac setup](TECH-STACK.md#mac-build). Double-click [Play.command](../Play.command) to play from source. Run `tools/mac.sh test` for simulation checks.
- For gameplay, start at [Bowl.tscn](../godot/Bowl.tscn), [Bowl.cs](../godot/Bowl.cs) and [Fishing.cs](../godot/Fishing.cs). For a specific mechanic, use the [architecture map](ARCHITECTURE.md).
- Edit [runtime inputs](../data/) and [Blender sources](../assets/) in place. The generated `godot/data/` is disposable. The [coverage guide](../native-tests/README.md) distinguishes automated checks from play tests.
- For current work, read [planning status](../planning/STATUS.md). The archive records completed work. Its commands, tool versions and evidence apply to those builds.

## Reference

| Question | Read |
| --- | --- |
| What should the game feel like and what can the player do? | [Product requirements](PRD.md) |
| Which module owns this behavior? How do units and state fit together? | [Architecture](ARCHITECTURE.md) |
| What do we know about fish behaviour, water temperature and oxygen? | [Stockbridge Bowl ecology research and six species briefs](ecology/README.md) |
| Which plants grow where, and what is the evidence? | [Underwater plants and lakebed](ecology/plants.md) |
| How are fish distributed, and which conditions do we check? | [Underwater simulation and acceptance cases](ecology/simulation.md) |
| How well does the simulation match observations? | [Calibration](ecology/factual-audit.md) and [independent field checks](ecology/field-validation.md) |
| How do lake sounds follow the action? | [Sound timing](ARCHITECTURE.md#sound-timing) and [recording credits](../data/sounds.md) |
| How do I build, test or replace an asset? | [Technical stack](TECH-STACK.md) |
| How do I review or upgrade one model or texture? | [Art direction and graphics review](GRAPHICS.md) and [`$reel-asset-upgrade`](../.agents/skills/reel-asset-upgrade/SKILL.md) |
| How should wildlife look and move? | [Wildlife style, motion and model sources](WILDLIFE.md) · [Beaver reference](WILDLIFE.md#beaver-reference) |
| How do we build and shade Lincoln? | [Character pipeline](CHARACTER-PIPELINE.md) and [Editing Lincoln](../README.md#editing-lincoln) |
| What can each boat do and how do I edit it? | [Fleet and visual references](BOATS.md) |
| Which choices have we settled and why? | [Decisions](DECISIONS.md) |
| How do I package, update or recover the game? | [Build commands](TECH-STACK.md#mac-build) · [Delivery and recovery](TECH-STACK.md#delivery-and-recovery) |
| How do I play? Which real-world sources informed the lake? | [Controls](../README.md#a-first-cast) and [source notes](../README.md#what-corresponds-to-the-lake) |

## Play review

The M1 Max is the local test machine. The [delivery check](TECH-STACK.md#delivery-and-recovery) on Lincoln’s Mac is deferred. Check the [facial likeness](CHARACTER-PIPELINE.md) and preserve standing proportions when working on the [character rig](../README.md#editing-lincoln).
