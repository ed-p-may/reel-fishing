# Acceptance and retirement

- DATE: 2026-12-14
- STATUS: Complete
- AUTHOR: Codex
- ISSUE: none (local planning request, no migration issue filed)

Ed approved the M1 Max build for local cutover on December 14 and deferred Lincoln’s device check. The original acceptance criteria below distinguish the remaining delivery checks from completed work. See [results](STATUS.md#phase-11-results).

Use two separate changes. Ship the accepted native build first. Retire the browser game only when the evidence below is recorded in [status](STATUS.md) and Ed confirms the switch. No deletion is part of planning.

## Catch history

Ed confirmed on December 14 that there are no browser catches to transfer. Phase 10 used synthetic history. If browser catches are added before switching, follow the steps below.

- Inventory the browsers and locations actually used, including a directly opened HTML file and the loopback URL. They can hold different `bowl.log` arrays. Keep the original path available. Do not assume a renamed copy can see the log.
- Provide a one-time JSON export from the original browser context, with a visible count and source label. Store originals privately outside the checkout and app. Never ship them in a build or extract unrelated browser data. If there is no history, record that finding.
- Validate against `src/ui.js`. Preserve newest-first order, name-based species lookup, original date string, length, lure, action and depth. Preserve older missing fields without inventing values. Preview unknown or malformed records and keep their originals for reconciliation. Use a versioned native format and a backup before atomic replacement.
- Reimporting an identical export must add nothing. Test a longer export after more catches and overlapping logs from different locations. Preserve two legitimate identical catches. Ask which records to keep if overlap is ambiguous. Reconcile the counts and sample the oldest and newest entries in 3D. Report a failed write visibly and preserve the previous good save.
- Transfer the final delta before retiring the file. Verify persistence after relaunch and update. Treat the weather cache as disposable. After cutover, browser rollback cannot read new native catches. Back up both before any rollback and retain the native file for recovery.

## 10 Accept the Mac app

[Local results and checksums](STATUS.md#phase-10-results) cover the M1 Max and a local ZIP. The tested native source is recorded by Git tree and base commit while the port remains uncommitted. Record a release commit before distribution. Ed deferred the intended Mac and requested no Apple submission. Gatekeeper rejected the local ad hoc build.

- [x] From a clean checkout, build the complete release candidate with matching export templates. Record commit, app version, artifact checksum, bundle ID, save location, renderer and tool versions. Do a clean rebuild with browser inputs unavailable to the native build.
- [x] Inspect packaged contents and acknowledgments. Include approved runtime assets, sound and texture credits and applicable engine and library notices. Exclude reference photos, personal data, raw recordings, developer overrides, test fixtures, credentials, browser bundles, editor files and private captures.
- [ ] Agree on how Ed will transfer the app. Test the actual route to the intended Mac, including [macOS signing and notarization](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_macos.html) where required. A local editor run does not establish first-launch behavior on a second Mac. Document any setup Ed must perform. Do not rely on disabling system protections.
- [ ] With a clean account and no development tools, confirm normal Finder and Dock launch, offline startup, audio, current Eastern time, weather recovery, window switching, sleep and resume, and quit. Test replacement with a newer build using the same identity, then open an earlier catch. No command file or editor should be needed to play.
- [ ] Complete a normal outing and the controlled reference routes on the target Mac. Include the full fleet, populated shoreline, surface and underwater transitions, chest, failed and successful fishing, map travel and offline reading. Compare against the agreed budget and log device, render size, stalls and memory after repeated trips. Record Ed's play review or any specifically accepted differences.
- [x] Account for every row of the browser verification table, the new native tests, the final save reconciliation and all unresolved regressions. Confirm there is a verified fallback for both app and saves. If any required evidence is missing, keep the browser version playable and list the exact gap.

## 11 Retire the browser game

**Before removal.** Verify Phase 10 acceptance and explicit authorization for cleanup. Check Git status, worktrees and any unmerged changes. Preserve a final annotated `browser-final` tag at the last revision that builds the complete browser game, including any save-export fix. Verify it can be recovered from the private remote and run separately. Never force-move a reference tag. Leave unrelated branches and worktrees alone.

| Remove from the active checkout | Keep or replace first |
| --- | --- |
| Browser runtime under `src/`, HTML, CSS, WebGL shaders, DOM, Canvas and Web Audio implementation | Native game, authored article content, procedural meshes, controls, credits and replay data verified independently |
| Browser-only `test/*.test.js` and comparison harnesses | Native behavior and import tests, portable expected values, local graphics protocol and field-validation tools |
| `tools/build.mjs`, `tools/serve.mjs`, obsolete seasonal and ecology scripts, Node manifest, lockfile and pnpm policy when unused | Independent ecology and figure generation, Godot build commands, Blender and GIS generators, sound recutting and any still-required tools. Verify no remaining consumers first |
| Browser launch instructions, old shortcuts and obsolete tooling references | Rewrite README, AGENTS, architecture, product, stack, decisions, fleet, graphics skill, ecology and data guides for Godot. Preserve sources, caveats and deferred character notes |
| Known disposable HTML outputs and development cache from this checkout after authorization | Preserve live saves, external backups and personal files. The untracked HTML is outside Git. Remove its actual launcher separately after migration. Discard the private prototype only once its useful settings and checks have replacements |

**Final proof.** Inspect the deletion diff, tracked files, active docs, scripts and exported contents. Resolve remaining active browser paths or dependencies. Archive this plan by slug and update the index. From a fresh checkout without Node, pnpm, Three.js, the private prototype or the browser source, import, test, export and repeat the offline launch, catch, save and update checks. The current tree should contain one game, one player guide and one build path.

**Rollback.** If cleanup breaks anything, revert that isolated change while preserving later work. For a player regression restore the previous accepted app and compatible backup, or use the tagged HTML at its original location if still needed. Keep newer native saves separate. Recover older sources from the tag only when needed. No browser copy remains in the normal checkout.

## Historical recovery

Restore the private annotated tag outside the active checkout. Run these commands from a separate parent directory with Node 24 and pnpm 10.

```sh
git clone --single-branch --branch browser-final https://github.com/ed-p-may/reel-fishing.git bowl-recovery
cd bowl-recovery
pnpm install --frozen-lockfile
pnpm test
pnpm build
shasum -a 256 "Stockbridge Bowl.html"
```

The original standalone SHA-256 is `805bfa124d9149da8da177eeb9851930824bde7dab8953826a5868017dbc46a7`. The archived `tools/export-catches.js` reads only the original tab’s catch log. There was no history to transfer at cutover.

To reconstruct the baked assets in this separate clone, install Chrome and point `PLAYWRIGHT_MODULE` at a local Playwright ESM entry point. Run `node tools/export-fish.mjs` to write `data/angling.glb` there. Run `node tools/export-shore.mjs /tmp/shore-candidate.bin` to bake the fixed scenery using `tools/shore-scene.js`. For changed survey or GIS inputs, supply matching inputs in the isolated clone first. Inspect placement, names, rigging and material assignments before replacing anything in the active game. Run the native tests and compare both access areas, seasonal views and catch inspection.
