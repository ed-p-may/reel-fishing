# What the port must preserve

- DATE: 2026-12-14
- STATUS: Complete
- AUTHOR: Codex
- ISSUE: none (local planning request, no migration issue filed)

Archived December 14. The original scope below records the migration plan. See [Phase 11](STATUS.md#phase-11-results) for the approved change to device testing and the [current build](../../../context/TECH-STACK.md#mac-build) for development.

The scope is the single-player [Stockbridge Bowl game](../../../context/PRD.md) and the [player guide](../../../README.md) at the agreed reference revision. Change the delivery format to one private macOS app. Preserve the quiet pace, recognizable terrain, difficulty, controls and reward of seeing the catch in Lincoln's hand. Treat visual improvements as follow-up work unless they fix a difference introduced by the port.

## Proposed technical choices

- **Godot 4.8, Forward+ and Metal on Apple Silicon.** Phase 01 targets the M1 Max. Verify Lincoln’s actual chip, macOS version, display, input devices and transfer method before accepting delivery.
- **C# for gameplay and simulation.** [The tested toolchain](../../../context/TECH-STACK.md#mac-build) supports desktop export, Astronomy Engine and independent numerical tests. Use Godot shaders for graphics. The disposable GDScript study remains reference material only.
- **Keep state independent of drawing.** Start with plain lake, clock, water, fish and casting calculations. The scene owns input, camera, visuals, audio and UI. All displays and actions read the same simulation state. Keep the real-time clock separate from elapsed play time, including menu pauses, focus changes and resume. Preserve existing behavior before considering physics replacements.
- **One asset pipeline.** Keep `data/` as the source of runtime files and `assets/` for editable Blender projects. Before import, stage an explicit allowlist under `godot/` using a repeatable local command with checksum and stale-file checks. Ignore generated copies and cache files. Retain necessary import settings and stable resource references. Verify [non-resource export filters](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) for binary grids and JSON. Never stage the repository recursively. Fresh builds must work without Blender, raw surveys, private studies or the old JS build.
- **One private application.** Provisional name `Reel Fishing.app`. Keep its bundle identity and [user data location](https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html) stable from the first export. Use separate save locations for tests. Allow the weather request only. Require no developer tools, network login, server, browser or external runtime installation on Lincoln's Mac.

## Observable acceptance

| Area | Invariant |
| --- | --- |
| Lake | Follow [coordinates and units](../../../context/ARCHITECTURE.md#coordinates-and-units). Metres east/up/south, north along −Z, water at Y = 0. Depth and lure travel below the surface use positive feet, dive depth uses metres and fish length uses inches. The bed, profile, chart, fish and casts share the survey. Scenery and discovery collisions never rewrite it. |
| Conditions | Current time at the lake, including daylight saving changes away from the host time zone. Correct sun, moon, shadows and reflections. Seven-day weather history and a labeled fallback younger than 24 hours. No weather still permits play. |
| Fishing | Preserve the six species, six lures, five retrieves, charge timing, rod lift, seated range, sink and dive behavior, misses, fight and line break. The same resident can be seen, marked on a profile and hooked. An empty or badly fished spot can repeatedly produce no catch. |
| Character and boats | Preserve Lincoln's likeness, proportions, hats, movement, grip, hold and release. Retain 43 docks, 33 playable boats, the starting rowboat, draft limits, rowing, paddle and motor behavior and both dual-console stances. |
| Exploration | All three starts, chart travel, walking, jogging, sprint recovery, wading, swimming, dives, rescue, discoveries, reboarding, seasonal traffic, shore detail and timed sound. Breath and swim stamina remain separate. |
| Learning and control | Keyboard, mouse and trackpad controls, clickable prompts, help, hide HUD, pause, focus return, reduced motion, five fishing notes, contours, cast profile, chart, guide, searchable offline ecology book, 3D tackle and log inspection. Proposed macOS scope omits a separate touchscreen joystick. Record any approved omission explicitly. |
| Persistence | Each landed fish creates exactly one record. Preserve old catch names, date text, length, lure, action and depth. Confirm records survive release, failure, relaunch and replacing the app. Never silently discard a bad file or overwrite browser storage. |

Out of scope are another lake, new gameplay, automatic updates, public distribution, asset redesign, ecological recalibration and fixing every pre-existing character issue. Keep existing research, licenses, editor recipes and model sources usable throughout.
