# Reel Fishing for Mac

- DATE: 2026-12-14
- STATUS: Complete
- AUTHOR: Codex
- ISSUE: none (local planning request, no migration issue filed)

Archived December 14. The original scope below records the migration plan. See [Phase 11](STATUS.md#phase-11-results) for the approved change to device testing and the [current build](../../../context/TECH-STACK.md#mac-build) for development.

**Keep the existing private repository. Build Godot alongside the playable browser game, then remove the browser implementation in one final change.** A new checkout after that change should have exactly one way to build and play Reel Fishing.

Read [current status](STATUS.md) first when resuming. The [requirements](PRD.md) define what must survive. The [phase plan](PLAN.md) gives the work and checks in order. The [cutover checklist](CUTOVER.md) separates accepting the Mac app from retiring the old game.

## What Ed can try after each phase

| Phase | Result to inspect |
| --- | --- |
| [00](PLAN.md#00-reference) | A reproducible browser reference, recorded routes and a tested recovery path |
| [01](PLAN.md#01-mac-build) | Double-click a private Mac build and fly over the surveyed lake |
| [02](PLAN.md#02-water-and-sky) | Inspect reflections, contours, changing light and both sides of the waterline |
| [03](PLAN.md#03-first-cast) | Walk Lincoln onto the dock, cast a spoon and watch it sink |
| [04](PLAN.md#04-first-catch) | Find, hook, land, log and release a real resident fish, or go home empty-handed |
| [05](PLAN.md#05-rowboat) | Board the wooden rowboat, row out, fish seated and return |
| [06](PLAN.md#06-fleet) | Find and fish from all seven kinds of boat |
| [07](PLAN.md#07-swimming-and-diving) | Jump in, swim, explore the wreck and passages, resurface and reboard |
| [08](PLAN.md#08-shoreline) | Recognize both access areas, explore seasonal shores and hear visitors |
| [09](PLAN.md#09-learning-the-lake) | Read the lake, switch tackle, study a species and reopen past catches |
| [10](CUTOVER.md#10-accept-the-mac-app) | Launch, update and play the complete app on the intended laptop |
| [11](CUTOVER.md#11-retire-the-browser-game) | Build and play from a clean Godot-only checkout |

## Why keep this repository?

| Approach | Consequence |
| --- | --- |
| **Keep history and replace the active files** | Normal browsing, source searches and onboarding see only Godot after cleanup. A named Git tag can recover the browser build. Existing issues, commit links, art provenance and research stay connected. |
| New private repo plus an archived original | Gives a shorter history but splits issues, asset revisions and source links across two locations. It also leaves two projects to find. Consider only if ownership or access must diverge. |
| Delete the repo or rewrite its history | Discards useful recovery and attribution paths. It does nothing extra to simplify the current file tree. Reject for this migration. |

At scoping, `main` had 57 reachable commits. [Field validation #7](https://github.com/ed-p-may/reel-fishing/issues/7) already points to an earlier calibration revision. [Scenery #10](https://github.com/ed-p-may/reel-fishing/issues/10) records unfinished measurements. Preserve those records. The [optional discovery #9](https://github.com/ed-p-may/reel-fishing/issues/9) is outside parity unless it ships before the reference is frozen.

## How the two versions coexist

- Keep `main` playable. Use short, reviewable branches such as `codex/godot-03-first-cast` from the latest accepted main. Integrate each verified step under the normal Git workflow. Avoid a months-long fork, a second repository or a permanent browser branch.
- Keep the current browser paths intact during the port. Start Godot at `godot/project.godot` and leave it there after cutover. This keeps private files and editable Blender sources outside the game import root and avoids two rounds of file moves.
- Freeze browser features at the baseline. Keep any necessary compatibility, save-export or critical fixes small, record each change and rerun affected comparisons. Reconcile concurrent art or feature work before touching shared inputs. Keep a single tracked copy of each source asset.
- After each phase, demonstrate the result, record checks and any differences in [status](STATUS.md), and stop at that boundary. A failed phase leaves the last accepted game available. Revert the isolated change if needed and keep any unrelated work intact.
- After Phase 10, the Mac app is the candidate for replacement. Remove the old game only after acceptance. Git history is the archive. No `legacy/` directory, alternate launcher, second build target or embedded browser.
