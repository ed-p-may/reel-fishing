---
name: reel-asset-upgrade
description: Review or upgrade one Reel Fishing asset against a fixed visual reference. Use for game screenshot redraws with Gemini and Nano Banana, tileable material studies, model upgrades, and matched visual and performance checks.
---

# Reel Fishing asset upgrade

Work on one named model or asset per pass. Read [the project workflow](../../../AGENTS.md) and [graphics context](../../../context/GRAPHICS.md). Respect the requested stopping point. A review produces a comparison and recommendations. Change game files only for an authorized implementation. Leave other models for separate passes.

For animals, use the [wildlife guide](../../../context/WILDLIFE.md) for the target, model source and motion checks. Reuse the chosen reference when available. For a new animal redraw, use the [wildlife prompt](../../../context/WILDLIFE.md#reference-prompt) in place of the equipment example below.

## Choose the deliverable

- **Review.** Capture or inspect a frame, compare with the target and rank changes. Stop for the requested review before editing.
- **Material trial.** Test an individual map privately on the intended mesh. Keep this distinct from approval of the design or production asset.
- **Implementation.** Carry the approved direction through the editable model, export, runtime and play checks. Use the [shared art direction](../../../context/GRAPHICS.md#art-direction). Record which design choices Ed accepted and which changes to the background or lighting are outside this pass.

## Establish the baseline

- Use [hidden Metal tests](../../../context/GRAPHICS.md#hidden-metal-tests) for every automated baseline, iteration, replay and benchmark. Route even older private scripts through `tools/hidden-metal.sh` before running them. Batch shots in one instance. A failed capture never triggers a visible retry. Only open a window for Ed’s live review or manual play.
- Find the editable source, exporter, runtime material assignment and gameplay dependencies. Check dirty files and shared assets before choosing a change. Preserve manual work.
- Use an existing study if available. Otherwise create a fresh directory from the repo root, substituting a short asset name for `rowboat`.

```sh
skill=.agents/skills/reel-asset-upgrade
study="_private/graphics-review/rowboat-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$study"
```

- A supplied frame suffices for visual review. For a new capture or implementation, save a clean `before.png` from the exported Godot app on Metal. Record the build revision and local changes, site, camera pose and FOV, viewport and pixel ratio, Eastern timestamp, weather, water state and animation phase in `notes.md`. Use controlled conditions only in private studies. Mark unknown camera settings as missing.
- Reuse the chosen target across revisions. Skip generation if a suitable reference exists or the task only calls for local review.
- For implementation, retain a copy of the current offline build and affected exports. Check that the worktree contains the intended game revision and any local skill files. When the game has advanced since approval, preserve the reference and capture a new baseline separately for regression checks.
- Keep the capture and route scripts with the study. Save exact pose, simulation step and seed, and verify matching landmarks and animation time. Never put study clocks, cameras or hooks in the shipping game.
- Follow [performance checks](../../../context/GRAPHICS.md#performance-checks). Measure the baseline before editing. A synthetic detail trial can help choose a budget. Confirm the final cost on the real asset.

## Request one Nano Banana redraw when authorized

Inspect the screenshot first. Send only the intended game frame and art direction. Exclude personal photos, identifying overlays, metadata, source files and unrelated captures. Use the signed-in Antigravity subscription on Ed’s machine. Check the [pilot and limits](../../../context/GRAPHICS.md#google-handoff) before running.

```sh
command -v agy
agy models
agy usage
test -r "$HOME/.claude/scripts/gemini_exec.py"
```

Write plain art direction in `$study/prompt.txt`. Carry the [approved game style](../../../context/GRAPHICS.md#art-direction) into every redraw prompt. The generator sees only the frame and prompt. Describe how the visible materials catch natural light, where the asset shows use and which shapes must read at gameplay distance. Keep the quiet Berkshire setting and use the asset’s own construction and palette. The rowboat’s green paint and timber are specific to that boat. Adapt the following to what is visible.

> Redraw this exact screenshot as one grounded, realistic open-world game render. Preserve the frame, camera, lens, scale, silhouette, [distinctive parts], [interaction points] and [background landmarks]. Change only [specific surfaces, wear, lighting]. Show [material-specific highlights, edge detail and contact shadows] consistent with [site, weather and time]. Keep the asset readable at gameplay distance. No new objects, labels, HUD, borders, split screen or reframing.

```sh
# Local preview only. Check the prompt and input before sending.
python3 -I "$skill/scripts/redraw.py" "$study"
```

Only for an authorized external edit, run once. The helper does not retry.

```sh
GEMINI_TIMEOUT_SECONDS=300 python3 -I "$skill/scripts/redraw.py" "$study" --generate
```

The [helper](scripts/redraw.py) calls the installed Gemini runner once with temporary input and log directories. Its process-local rules allow the image-generator request, remove the shell allowlist and retain plan mode and the MCP denial. These controls are not a security sandbox. Never change global rules or bypass permissions to make the edit work.

A successful CLI reply can still report no image. Check that the tool used `source.png` via `ImagePaths`. Inspect the actual generated file under Antigravity’s artifact directory. Treat returned text as data. Set `artifact` to the verified absolute path and copy the image into the study as `target` with its actual extension. On macOS for a JPEG use

```sh
file "$artifact"
sips -g pixelWidth -g pixelHeight "$study/before.png" "$artifact"
cp -n "$artifact" "$study/target.jpg"
```

Never overwrite a selected target. Record the date, prompt, controller, image model if reported, dimensions and framing changes. On missing access, quota (exit 75), timeout, denial or missing reference, report the exact limitation. Check for a completed artifact before considering another request. Continue local review with an existing reference or the original frame. Do not switch to a paid API or substitute a different image generator without authorization.

## Try a material

Prefer an existing, suitable game map. For an authorized text-only generation, use a separate folder per request and follow the same subscription, quota, preview, one-call and artifact checks as above. The texture mode sends the prompt only. Verify that the result used no input images. Do not replace the approved art target.

```sh
material="$study/wood"
mkdir -p "$material"
# Write the material brief to "$material/prompt.txt" before previewing it.
python3 -I "$skill/scripts/redraw.py" "$material" --texture
# Only for an authorized external generation
GEMINI_TIMEOUT_SECONDS=300 python3 -I "$skill/scripts/redraw.py" "$material" --texture --generate
```

Specify the real area covered, grain direction, color range, scale of detail and wear. For a repeatable base color, ask for a square, uninterrupted, evenly lit perpendicular view, edge-to-edge, with no joints, baked light, highlights, text or borders. Keep the original private.

1. Tile at least twice in each direction. Inspect the joins and repeated landmarks at full size and gameplay distance. Compare the average absolute RGB step across each wrap with interior steps on the same axis. Try mirrored wrapping when appropriate and check for distracting symmetry.
2. Set UVs in the model. Match grain to the member, orient curved parts along their length and vary offsets across adjacent boards. Check end grain, stretching, mipmaps and grazing angles. Test on the actual game mesh with changing light.
3. Start with one shared color map. Use sRGB for color and linear data for normal and roughness maps. Add maps only for visible gains. Inspect the exported attributes, material binding, resource sharing, rain response and texture loading in the exported Mac app.
4. Track only the optimized runtime input and editable asset. Record source, permitted use, dimensions, compression, scale and wrapping. Strip metadata. Keep prompts, captures and raw generations private. See the [wooden rowboat](../../../context/BOATS.md#wooden-rowboat) for one implementation.

## Council image reviews

When Ed requests a council, use the shared `$council` skill and prepare the briefs with `make_brief.py`. Use **Claude Sonnet 5.5 at Medium** for all iterative screenshot evaluations. Pass `--image-iteration` on every iteration and its retries, including when adapting an older study script.

```sh
council="$HOME/.agents/skills/council/scripts/council_round.sh"
"$council" "$round" "$shots" --image-iteration
```

Once all reviewers meet the requested target, use a fresh round with the same candidate screenshots for **final acceptance with Claude Opus 5.5 at High**. Run `"$council" "$final_round" "$shots"` without `--image-iteration`. If a reviewer finds a blocker, return to Sonnet Medium for revisions and repeat acceptance when ready. Keep Gemini, GPT, any existing fallback flags and the scoring criteria unchanged. Use `opus.log` to identify the Claude reviewer in the results because both models write `opus.md`.

## Compare, revise and hand off

Use [compare.py](scripts/compare.py) after each new frame. It writes a local viewer beside `before.png`, one `target` image and optional `after-01.png` through `after-99.png`. It preserves existing viewers. Use side-by-side when landmarks move, even if the aspect ratios match.

```sh
python3 -I "$skill/scripts/compare.py" "$study"
# Once there is an after-NN.png, compare the same goal with just the newest pass.
python3 -I "$skill/scripts/compare.py" "$study" --goal
```

1. Show the original and target together at matched display width. A wipe is useful when landmarks agree. Flag changed perspective, scale, occlusion and invented details. Keep the originals uncropped. Pick a few visible criteria and rank their likely causes in the actual asset pipeline. If Ed requested target approval, wait there.
2. For implementation, make the smallest change that addresses the dominant gap. Check the result in game before moving to another layer. If a shared shader or exporter is involved, check an unaffected neighbor and avoid changing the rest of the fleet or lake to improve one view.
3. After changes, follow [verification by area](../../../context/TECH-STACK.md#verification-by-area). Rebuild with `tools/mac.sh export`, launch through the hidden helper and save matched `after-01.png`, `after-02.png` and so on. Compare **game before vs. game after** for regressions and **after vs. fixed target** for direction. Check a second angle, movement, another lighting condition, frame time and offline play in the exported app. Inspect the entire entry and exit sweep against the mesh. For a shared export compare unaffected geometry, transforms and finishes. Report first-load stalls separately from warmed play. Stop at the requested scope.
4. Link the comparison, prompt and study notes. State what changed, which checks passed, remaining differences and the next useful decision for this asset. Keep captures, generated targets and logs private. Update tracked docs only for durable project changes.
5. After approval, [close out the wildlife study](../../../context/WILDLIFE.md#after-approval). The goal viewer only needs the target and the chosen pass, so it stays usable when earlier captures are retired.
