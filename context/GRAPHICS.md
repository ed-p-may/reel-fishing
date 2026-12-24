# Graphics review and asset upgrades

Use [`$reel-asset-upgrade`](../.agents/skills/reel-asset-upgrade/SKILL.md) for one asset at a time. Keep the approved image, measurements and review captures in the private study. A new checkout can rebuild the game from tracked inputs.

## Art direction

Keep silhouettes clear and choose a few colors that remain distinct across the lake. The place should still feel quiet.

For **wildlife upgrades**, match the warm cel shading of [Lincoln](CHARACTER-PIPELINE.md). Follow the [wildlife guide](WILDLIFE.md) for animal targets, footage and movement.

For **boats, equipment and scenery**, use the everyday realism of the [green rowboat study](BOATS.md#wooden-rowboat) approved on 13 December 2026.

- **Build to scale.** Show how things fit and what supports them. A narrow highlight on an eased edge, a joint and a shadow under a seat do more at fishing distance than hundreds of tiny fasteners.
- **Give each surface its own finish.** Preserve grain direction, a stable physical texture scale and differences in sheen. Use rich, restrained paint, warm timber and small metal highlights. Reserve stronger contrast for places the player needs to read.
- **Show use where it happens.** Look for rubbing along rails, wear at grips and floors, and a damp edge at the waterline. Keep maintained equipment in good repair. Avoid uniform scratches, orange wood stripes and plastic-looking gloss.
- **Let the lake supply the light.** Check the same asset in motion under daylight, low sun and rain. Keep direct light, reflections and cast shadows responsive. Use subtle local occlusion where pieces meet. Keep the weather, survey and fishing cues intact.

The [rowboat](BOATS.md#wooden-rowboat) is the first worked example. Its reference also changed the dock, reflections and shadows. Those were outside the boat pass. Its invented fitting on the hull covered a protruding board in the original. Check the mesh before adopting a detail from a redraw.

## Hidden Metal tests

Keep all automated graphics work off Ed’s desktop. Use `tools/mac.sh test` and the headless startup check in `tools/mac.sh export` for logic and loading. Godot’s `--headless` disables rendering. For images, motion and timings use [hidden-metal.sh](../tools/hidden-metal.sh) with the local ad hoc export or a private copy. Only open the game visibly for Ed’s live review or manual play.

From the repo root, capture a short sequence in one launch. Use a fresh output folder. Godot writes numbered PNGs and a WAV beside them.

```sh
mkdir -p _private/graphics-review
shots=$(mktemp -d "$PWD/_private/graphics-review/metal.XXXXXXXX")
tools/hidden-metal.sh "dist/Reel Fishing.app" --fixed-fps 60 --quit-after 8 \
  --write-movie "$shots/frame.png"
```

For a private replay, save the absolute launcher path before changing directories. Replace any direct game executable or `open` call in a reused script. The helper supplies silent audio, an isolated home and a 300-frame default limit. Pass the study’s own output variables and allow enough frames for the full route.

```sh
launcher="$PWD/tools/hidden-metal.sh"
# After preparing the private app and output folder
RF_OUT="$shots" "$launcher" "$work/Reel Fishing.app" \
  --resolution 1600x1000 --fixed-fps 60 --quit-after 1600
```

Batch cameras, lighting and animation phases in one process per build where possible. For a scripted study, draw with `RenderingServer.ForceDraw(false)` after posing and read the viewport on the next frame. Check the Metal Forward+ log, actual dimensions, landmarks and frame progression. Keep any focus handling needed for the replay in the private copy. Save frames for review in chat. If the guard fails or frames are blank, diagnose the hidden run without opening a window.

The [Mac helper](../tools/hidden-metal.m) compiles with Apple Clang into a temporary directory. It suppresses Godot 4.8’s launch activation and window ordering before the first scene, only in the test process. The launcher checks the engine version and guard headlessly first. It leaves the exported bundle and normal play unchanged. Recheck these assumptions when updating the Mac template.

Once Ed approves a study, follow the [wildlife retention steps](WILDLIFE.md#after-approval) for any subject. Commit the source behind each build, record the commit and confirm it rebuilds. Then delete that study’s private app copies. Each takes about 300 MB.

## Performance checks

Compare exported apps built with `tools/mac.sh export`. Run both through the same hidden launcher without movie encoding or frame readback during timing. Hidden presentation and background scheduling can change frame pacing. Record the launch mode and reserve foreground pacing checks for manual play. Use the same device, Metal renderer, Godot version, framebuffer size, route, clock and weather on both builds. Retain the old build until the change is approved and record checksums. Test a typical encounter and a busy view with shared assets. Measure real frame intervals independently of the simulation step. Include all render passes. Keep initial load and first appearance separate from warmed samples. Verify depth cues, controls and motion while playing.

For the rowboat, the repeatable route starts at the fishing dock, boards with E, then holds W. Test the normal departure and seven extra visual hulls ahead. Run each twice in reverse order, measure 240 warmed frames per run at 1920 × 1080 and compare p95 frame intervals, slow frames above 25 ms and GPU time. A 60 Hz cap can hide a GPU regression. Inspect texture count, decoded bytes, draw calls, triangles and app size too. Treat these as comparisons on the measured machine. Recheck the finished model after synthetic load tests.

## Where to make a change

| Asset | Follow the source through to the game | Protect |
| --- | --- | --- |
| Boats | [Fleet and export](BOATS.md#editing-the-fleet) → [hand contact](ARCHITECTURE.md#boats-and-hand-contact) | Other hulls in the shared export, origins, waterlines, boarding and grips |
| Sky and wetlands | [Sightings](ARCHITECTURE.md#sky-and-wetland-sightings) | Compare opposite views, ridge and canopy occlusion, the mirror and weather fades. Check the full shower and measure the dense reed bank on Metal. |
| Lake encounters | [Animal rigs](#animal-rigs) → [animation](ARCHITECTURE.md#lake-encounters) | Weighted joints, contact with the deck and bed, waterline, fish pickup and the shared coat texture |
| Canada geese | [Shared mesh](../godot/GooseMesh.cs) → [flight and shading](../godot/Goose.gdshader) | [Chinstrap, primary overlap and wrist recovery](WILDLIFE.md#canada-goose-flight-study), formation through turns, visibility from the water |
| Stillness visits | [Articulated models](../tools/wildlife.py) → [animation](ARCHITECTURE.md#stillness-visits) | Check approach, perched contact during idle motion and departure under input. Compare both kayak sides and the turtle above and below water. |
| Underwater finds | [Blender export](TECH-STACK.md#build-and-data-layout) → [placement and shading](ARCHITECTURE.md#underwater-discoveries) | Scale, contact with the bed, clearances, hinges and regional visibility |
| Lakebed | [Sediment](../godot/Relief.gdshader), [patches](../godot/Benthos.cs) and [stone](../godot/Stone.gdshader) → [dive pass](../godot/Dive.gdshader) | Survey grade, contact across 8 m patch boundaries, day and rain, plant motion and shadows |
| Underwater plants | [Species and evidence](ecology/plants.md) → [distribution](../godot/Flora.cs) → [clumps](../godot/PlantMesh.cs) → [growth, sway and leaves](../godot/Weeds.gdshader) | Fishing cover, real leaf sizes, the handoff to simple clumps at 6 m for carpets and 9.5 m for tall plants, canopy at the surface, all four seasons and frame time in the milfoil and outlet beds |
| Water and bubbles | [Surface](../godot/Water.gdshader), [dive pass](../godot/Dive.gdshader) and [bubbles](../godot/Bubbles.gdshader) | Clear and turbid water, overcast surface, occlusion behind the swimmer and the above-water clue |
| Fish | [Baked models](../data/angling.glb), [sections and fin outlines](../godot/FishProfile.cs), [mesh builder](../godot/FishMesh.cs) and [skin sheets and references](../data/fish/README.md) → [instances](../godot/Specimens.cs) → [swimming animation](../godot/Fish.gdshader) | Compare all six species, including fin motion, at simulated lengths. Check the catch model separately if changing shared sections or skin. |
| Lincoln | [Character pipeline](CHARACTER-PIPELINE.md) · [Rig and export](../README.md#editing-lincoln) → [existing follow-ups](../README.md#deferred-character-refinements) | Likeness, proportions, 53-bone hierarchy, BotW cel shading, poses and equipment contact |
| Shoreline | [Scenery ownership](ARCHITECTURE.md#shore-detail) → [texture inventory](../data/land/README.md) | Ground elevations, paths, seasonal response and texture provenance |

Check the runtime material before adding geometry. An export may combine finishes or replace them with vertex colors. Look for mismatches in silhouette, contact shadows, highlights, roughness, wear and scale of texture detail. Judge fine detail at the original game resolution. Compare frame time from the same view and device, and note changes in delivered bytes when adding maps or meshes.

## Animal rigs

For a model or motion pass, [identify the animal's source](WILDLIFE.md#model-sources) first. This rebuild covers the lake encounter rigs only.

[Encounters.blend](../assets/Encounters.blend) holds nine editable armatures and their skinned meshes. Each rig is offset in Blender for inspection. Each [runtime GLB](../data/encounters/) has its root at the origin. The rubber duck and the stillness visitors have separate exports. The [kayak otter](../tools/kayak_otter.py) reuses the encounter generator’s `otter_body()` weights and UVs. Only its material enables the `kayak` brow and wet highlights in [Otter.gdshader](../godot/Otter.gdshader). Recheck the dock otter when changing either shared source.

To regenerate the nine rigs from the repository root, protect manual changes first. This overwrites the Blender project, all nine GLBs and their shared texture.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/encounter_rigs.py
tools/mac.sh export
```

The [generator](../tools/encounter_rigs.py) builds original cross sections, skin weights and UVs in metres. Blender +Y faces forward, which becomes Godot −Z. The rest bones point along Blender +Z, so local rotations in Godot start at identity. The nine rigs use the same weight and UV checks as Lincoln. Each mesh combines vertex pigment with one 1024 × 1024 sRGB texture generated locally with Blender’s NumPy. It contains short undercoat marks, mottled skin, feather vanes and paddle scales. The [beaver](WILDLIFE.md#worked-example) and [moose](WILDLIFE.md#moose-feeding-study) use smooth lofts and separate mirrored fur masks in their cel shaders. The moose mask runs from rump to nose. Keep the loft stations aligned with the drawing when changing the shoulder or muzzle. Both rigs reserve tile 2 for the coat. Tile 3 carries the paddle or antlers. The [dock otter](WILDLIFE.md#river-otter-dock-study) uses one continuous tile 2 surface from nose to tail. In [otter-fur.svg](../data/encounters/otter-fur.svg), each 100 units across the drawing corresponds to one loft interval. Red controls silver pigment, green the warm locks and blue their response to sunlight. Tile 3 maps the legs into the lower right inset beneath the tail. Keep that area clear on the main coat. [Otter.gdshader](../godot/Otter.gdshader) reads this 2048 × 512 mask as linear data with mipmaps and clamped edges.

The [bear family](WILDLIFE.md#black-bear-crossing-study) uses tile 2 for the continuous coat and tile 3 for the limbs. In [bears-fur.svg](../data/encounters/bears-fur.svg), each 100 horizontal units spans a section starting at the nose. Red marks the muzzle, green shapes the locks and blue controls sky highlights.

The [snapping turtle](WILDLIFE.md#snapping-turtle-study) maps the dome into tile 2 in plan. [Snapper.gdshader](../godot/Snapper.gdshader) uses these coordinates for staggered plate seams and a tapered highlight that follows the light. Keep the lip geometry aligned with the plate boundary when changing the dome. Tile 3 follows the leg lofts for the broad overlapping scales. The skin, eyes and claws use the shared atlas without a fur mask.

On groomed mammals, guard hairs grow from the subdivided skin and share its neck weighting. Keep their custom normals when editing the mesh. Recalculating those normals gives each narrow tuft a dark edge. The image is packed in the editable project. Godot binds the shared PNG once imported. Keep the atlas out of individual GLBs.

[EncounterModel.cs](../godot/EncounterModel.cs) binds the bones used by [EncounterShow.cs](../godot/EncounterShow.cs). Check the snapper’s closed eyelids, the [eagle’s wrist bend and fish](WILDLIFE.md#eagle-fishing-study), the beaver’s tail pivot, both cubs’ waterlines, the moose’s dipped neck and the otter’s inverted pose after editing. The export gate loads each rig in a headless app. Play loads only the selected rig. On outings eligible for ordinary encounters, the game requests the [eagle](../godot/Eagle.gdshader), [otter](../godot/Otter.gdshader), [bear](../godot/Bears.gdshader) and [snapper](../godot/Snapper.gdshader) shaders in the background during the initial wait. Test first appearance with a fresh shader cache and time the lead-in too.

Sasquatch uses the mammal grooming pass with vertical sections and a downward comb. The two front limb joints drive the long arms. Check the final stride from the water against the evergreen trunks. [Crests.gdshader](../godot/Crests.gdshader) clips the three dorsal arcs at lake level in both cameras. Without the clip, the mirror shows the cut bases. [BassShadow.gdshader](../godot/BassShadow.gdshader) draws the skinned tail and a partial body on layer 2 over the surface tint. Keep the moving shape depth-tested against the hull and out of the mirror. Check the normal helm camera before judging its scale.

## Google handoff

The December 13, 2026 snowmobile pilot used the existing Google Antigravity sign-in. No Gemini Developer API key was needed. This is a development tool only. It adds no game service, build dependency or runtime download.

- **Gemini** can inspect PNGs and describe differences. The installed `gemini_exec.py` normally runs a read-only review and blocks the image handoff. The skill helper adapts one invocation of its local `run_once` interface. Recheck that interface if the shared runner changes.
- **Nano Banana** produced a reference edit through `gemini-4-neon-high` → `invoke_subagent` → `TypeName: image-generator`. The controller had no direct `generate_image` tool. The image generator received the screenshot via `ImagePaths` and returned a local JPEG under `~/.gemini/antigravity-cli/brain/`. The controller name does not identify the image model. [Google’s rollout announcement](https://antigravity.google/blog/nano-banana-3/) describes this route. The pilot did not return a version.
- **Limits** depend on the signed-in account and current CLI. `agy models` lists controllers. `agy usage` showed Gemini allowance windows, with no reliable per-image count. Verify subscription routing before sending. Never infer the remaining number of redraws from a percentage. If the CLI route is unavailable, Ed can supply a [Gemini Apps edit](https://support.google.com/gemini/answer/14286560?hl=en) for the same local comparison.

### Optional Gemini critique

For an authorized second opinion without a redraw, use the installed Gemini skill. Put only the reviewed PNGs in a fresh `$study/review-input` folder. In `$study/review.txt`, give their absolute paths and ask which changes are visible at gameplay scale, which landmarks moved and what remains uncertain. The following produces a written `report.md` in a fresh output directory. The standard runner can retry a denial or error once. Check the claims against the actual images.

```sh
python3 -I "$HOME/.claude/scripts/gemini_exec.py" --model gemini-4-neon-high \
  --no-repo --add-dir "$study/review-input" --prompt-file "$study/review.txt" \
  --out "$study/critique-$(date +%Y%m%d-%H%M%S)"
```

## Snowmobile pilot

On the original machine, open `_private/graphics-review/snowmobile-2026-12-13/compare.html`. Choose **Game / Ed’s redraw** for the supplied pair (`game.png` and `ed.webp`). The default view compares the game with the independent CLI redraw (`test.jpg`). The saved `prompt.txt` belongs to that CLI edit. A fresh checkout can run the skill without these private files.

The source was 1200 × 740 and the CLI result was 1248 × 832 despite instructions to preserve the frame. Both redraws kept the sled recognizable and gave the skis and track more convincing contact with the bed. They separated clear glass, faded paint, rubber and metal. They differed in damage and light shafts. Pixel differences against either redraw would confound surface changes with reframing.

At the time of the study, [the exporter](../tools/relics.py) grouped finishes into Patina and Glimmer and [the runtime](../godot/DiveWorld.cs) gave most vehicle parts one patina. The later sled upgrade separates those finishes. Use the pilot image to judge contact, scale and material contrast. Compare the two in-game sites for regional haze and check the top of the saddle from behind.

## Hidden places

[HiddenPlaces.cs](../godot/HiddenPlaces.cs) places the flyer and fictional camp relative to the ramp and an existing pier. The picture in `data/bronco-memory.png` is a dry-land render of the same Bronco in the relic library. Keep the lettering on the board and check it at walking height. The canoe rack stays when the boats come out of storage in June and when they return to storage in September.

Keep cabin openings, bunks and steps in [places.py](../tools/places.py) aligned with Lake.BunkLocal, Walker.Floor and the chase camera. Check entry and exit from the pier and the top bunk in daylight. DiveWorld takes the foundation from the same library and applies the submerged relic shader. Its collision boxes in Discoveries leave the roof open for automatic ascent. Keep all three sites unmarked.
