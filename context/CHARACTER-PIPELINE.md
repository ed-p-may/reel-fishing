# Lincoln’s character pipeline

Use this guide for Lincoln’s MPFB2 mesh, clothing, rig and cel shading. For animals, follow the [wildlife guide](WILDLIFE.md). The shared visual cues are broad planes of color, warm light, cooler shadows and sparse highlights.

## Why this approach replaced procedural polygon builds

The original `tools/lincoln.py` constructed every limb, garment, and facial feature from parametric math primitives on a custom 24-bone armature. While compact, procedural geometry struggled with anatomical joints, facial likeness, finger articulation, and natural cloth folds.

Switching to **MPFB2 (MakeHuman Community CC0 base mesh + 53-bone `game_engine` rig)** paired with **Breath-of-the-Wild-style cel shading** delivers:

- Clean anatomical topology, shoulder/hip/hand deformation, and 30 articulated finger bones out of the box.
- Built-in ARKit facial expressions (`Blink`, `Smile`, `LookLeft`, `LookRight`) without hand-sculpting corrective blend shapes.
- Stylized two-tone cel shading with custom smoothed face normals that stays warm and readable at both over-the-shoulder fishing distance and catch-portrait close-up, avoiding the uncanny valley of photorealistic PBR skin.
- A fully scriptable, reproducible Blender pipeline (`tools/lincoln.py` + `tools/lincoln_textures.py`) that ships a single ~11 MB GLB with no paid tools and no runtime Blender or asset-pack dependencies.

## Toolchain

| Step | Tool | Notes |
| --- | --- | --- |
| Base human, morphs, rig, cloth, export | Blender 5.3 + MPFB2 extension | CC0 MakeHuman base mesh, skin, eyes, eyebrows, hair, teeth, `game_engine` 53-bone rig |
| Procedural painterly textures | Python 3.11+ via `uv run` (`numpy`, `pillow`) | `tools/lincoln_textures.py` runs automatically inside a temp dir during `tools/lincoln.py` |
| Proportion calibration (optional, private) | macOS Apple Vision (`VNDetectFaceLandmarksRequest`) | Measures IPD-normalized facial ratios against private reference photos kept strictly outside Git |
| Real-time rendering & rig control | Godot 4.8 (.NET / C#, Forward+ Metal) | `godot/Angler.gdshader`, `godot/Angler.cs`, `godot/SwimPose.cs` |

## Repeatable build stages

### 1. Base proportions, likeness morphs, and targeted sculpting

1. Generate the human in MPFB2 with `TargetService.get_default_macro_info_dict()` (`gender`, `age`, `weight`, `muscle`, `height`, `proportions`, `race`) at `scale=0.1` (metres) and `feet_on_ground=True` so the character matches real world height (`~1.88 m` for 6'2") with **unit scale `(1, 1, 1)`** in Godot.
2. Apply likeness morphs with `TargetService.bulk_load_targets()` and bake them (`TargetService.bake_targets()`), then re-seat the lowest `body`-group vertex exactly at `Z = 0`.
3. Use direct vertex sculpting *before* adding the armature for silhouette features morph targets do not cover:
   - **Neck profile**. Soften the waist of the neck without making the sides parallel. Check the turn below the jaw and the join at the collar.
   - **Ear contour**. Shape only the `ears` group. Check that the upper helix remains visible above the outward curve of the lower rim.
   - **Jaw and chin**. Tune height separately from projection. Retain the natural fold below the lower lip. Extra depth sculpted into that fold and a dark painted crescent both exaggerated the chin in profile.

### 2. Proportion calibration (keep photos private)

Keep photos, measurements and overlays in ignored private studies. Never put them in the model, runtime data or public documentation.

1. Capture the exported app on Metal at rest and smiling, with the camera level in head space. Match lens, pose and lighting between builds. Compare the profile, three-quarter view, hats and play distance separately.
2. Use [Apple Vision](https://developer.apple.com/documentation/vision/vnfacelandmarks2d) locally. Convert face-relative points to image pixels and flip Y to measure down from the top. Set the origin halfway between the pupils. Project each point onto the pupil line and its perpendicular, then divide both coordinates by pupil spacing.
3. Compare eye corners and lid aperture, brow roots and tails, nose wings and base, lip corners, jaw outline and chin. Compare like expressions. Check the estimates against visible edges, especially brow masks and mouth corners. Keep one observation per original photo.
4. These are projected ratios. Camera distance, gaze, expression and head angle affect them. A measured profile needs a side reference or depth capture. Never infer millimetres from an unscaled portrait.

### 3. Face accessories, hair, and expressions

- **Eyes**: Load `high-poly.mhclo`, delete the outer cornea overlay faces (`U > 0.84` and `V < 0.25`) so cel shading never produces milky cornea glare, and paint stylized iris rings + twin specular catchlights directly into both UV quadrants of `eye_albedo.png`.
- **Eyebrows**. `fit_brows` projects the cards from the front onto body polygons. Their UVs map 72 mm from the centerline and −4 to 28 mm vertically from the eye center. Both sides use one tapered stroke. Keep the projection and texture extents in sync.
- **Hair and hats**. Fit the short02 hair mass first. Trim the hat copy before adding the swept fringe to the full hair. Check both temples, nape, cuff clearance and the UV wrap on the knit.
- **Braces & teeth**: Append both bracket-metal and ligature-tie materials to the mesh *before* calling `bm.to_mesh()` so glTF exports both primitives cleanly. Split the `Smile` shape key dynamically between upper and lower arches so upper brackets stay locked to upper teeth while the lower jaw opens.
- **Rest and expression**. Bake the relaxed lids, cheeks and slight corner lift into `Basis`. Build blink and both gaze targets from the same resting expression. Otherwise those keys can move the mouth. Check the catch smile with the braces visible, then the return to rest.

### 4. Cloth-simulated garments and hidden-skin stripping

1. Strip MPFB2 `HelperGeometry` / `JointCubes` (vertices not in the `body` group) *before* cloth simulation and weight transfer.
2. Build hoodies and pants around the posed body, using topologically welded ribbed cuffs/hems (`bmesh.ops.extrude_edge_only`) rather than floating separate rings, and seal hoodie collars cleanly with `head` bone weights removed so turning the head never drags the collar.
3. Transfer skeleton weights via `DATA_TRANSFER` (`POLYINTERP_NEAREST`), normalize all vertex groups, and assign deterministic fallback bones to any unweighted vertices.
4. Before trimming the body, run [lincoln_scuba.py](../tools/lincoln_scuba.py) through the main generator. Cut the wetsuit from the full weighted MPFB2 surface and keep overlap at the wrists. The pack follows `spine_03`. The two mask positions follow `head`, with a weighted hose between the valve and mouthpiece underwater. Bind each fin to its own foot. Export all four dive meshes hidden by default in the editable file.
5. Delete covered torso and leg polygons from `Lincoln_Body` (keeping head, neck, and hands) so skin can never poke through clothing during deep knee bends, rowing, or swimming.
6. Fit the boot collar to the shin at the trouser hem. Match its calf weight to the cuff (about 90%) and fade to the foot below the ankle. The sole follows the foot and toe. If the rig changes, remeasure the ankle-to-ball offset and sole depth in `Walker.Foot` and the tread allowance in `Angler.Leg`. Check the side view at heel strike, push-off and peak knee bend. The skin under the trousers ends above the boot, so a gap between these meshes exposes the background.

### 5. Stylized normals and compact BotW textures

- **Skin normals**. Blend the large facial planes toward an ellipsoid. Preserve more of the mesh normal on the nose and lips. The local `smoothstep` helper needs ascending edges, so use positive depth (`-co.y`) on the front of the head.
- **Albedo**. Keep broad midtones across the cheek and chin. Reserve local color changes for the lid crease, upper cheek, lip seam and inner ear.
- **Export**. Keep albedo textures, UVs, four normalized weights per vertex and the neutral rig. Disable tangents. The optional `--pbr` maps are for private material studies.

### 6. Godot BotW cel shader (`godot/Angler.gdshader`)

- Single `spatial` shader with `render_mode ambient_light_disabled, cull_disabled;` and `if (!FRONT_FACING) NORMAL = -NORMAL;` so solid meshes and double-sided hair/brow cards share one shader.
- Use exact mesh names for eyes and brows. A substring match on `Mat_Eye` also matches `Mat_Eyebrows` and bypasses alpha clipping, drawing solid cards. Check the actual override on Metal. Hair and brows use separate cutoffs. The skin, brows and hair get a small cool fill after dark.
- [Angler.cs](../godot/Angler.cs) sets `day_level` and `cloud_cover`. The [shader](../godot/Angler.gdshader) blends lit and shaded colors across a narrow band, softens the transition under cloud and gates the rim by the light direction. [SwimPose.cs](../godot/SwimPose.cs) drives `wet_amount` on fabric to darken it and strengthen highlights.

### 7. Hierarchical 53-bone runtime & animation handoff

- Keep `assets/Lincoln.blend` in standard Blender `-Y` forward so Blender front view (Numpad `1`) and external animation tools work without axis workarounds. Rotate the instantiated GLB `180°` around Y inside `Angler.cs` so game body space stays `Forward = -Z`, `Up = +Y`, `Left = -X`, `Right = +X`.
- **Preserve the 53-bone parent-child hierarchy** in `Skeleton3D` (do not flatten with `UnparentBoneAndRest`). Drive procedural IK top-down by tracking `poseGlobal[]` and converting desired global bone orientations into parent-local quaternions (`SetBonePoseRotation`), using bend-plane aim frames (`AimBone`) to eliminate forearm and thigh twist.
- In `SwimPose.cs`, open the knees outward in body space before applying the thigh and shin pitches. Check the tuck from above and treading from behind.
- Because the canonical 53-bone `game_engine` skeleton (`Root`, `pelvis`, `spine_01..03`, `neck_01`, `head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, 30 finger bones, `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`) and 4 starter NLA clips (`Idle_Relaxed`, `Fishing_Ready`, `Catch_Hold`, `Walk_Cycle`) remain intact in both `assets/Lincoln.blend` and `data/lincoln.glb`, dedicated keyframed animations (walking, jogging, sprinting, casting, reeling, rowing, paddling, swimming, diving, catch hold) can be authored directly on `Lincoln_Rig` and blended in Godot alongside procedural hand/tackle IK.

## Gotchas to remember on future characters

- **`math.copysign(delta, x)` drops negative signs on `delta`**: When pulling symmetric vertices inward or outward, multiply by `sgn = 1.0 if x >= 0.0 else -1.0` instead of `math.copysign(delta, x)`.
- **Check the UVs**. The MPFB2 skin face midline is at y = 1058.5 in the 2048 map. Head to chin runs along X. The brow cards have their own projection.
- **Filter BVH surface projections to `body` faces**: Before helper stripping, MPFB2 meshes include invisible `HelperGeometry` shells; build `BVHTree.FromPolygons` using only vertices with `body` group weight `> 0.5`.
- **Refresh the staged GLB.** After replacing a source model, run `tools/mac.sh import` for the editor or `tools/mac.sh export` for a new app. Check the staged input and the app you launched before investigating stale imports.
- **Verify zero `ERROR:` lines during import and headless launch**: `tools/mac.sh` fails on any `ERROR:` string in import, export, or headless launch logs. Keeping valid UVs on every mesh and `meshes/ensure_tangents=false` prevents tangent errors cleanly.
