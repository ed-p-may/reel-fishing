# Wildlife style and motion

Give wildlife the same warm, two-tone cel shading as [Lincoln](CHARACTER-PIPELINE.md). Use real animals for proportions, balance and timing. A player should recognize the species by its silhouette and movement from the boat. Up close, the face and the way the body meets the water should hold up.

The **Beaver was approved on 20 December 2026** as the visual and motion reference for the remaining wildlife. Match its level of detail and response to light. Choose the animal’s own proportions, markings and movement from species references. Check [model sources](#model-sources) before choosing what to reuse.

## Beaver reference

**Goal B** is the smooth chestnut beaver in the second carousel image. On the study machine open `_private/graphics-review/beaver-20261220/goal-06.html` for the original goal beside the approved game frame. The two files are `target.png` and `after-06.png`. The silent `motion.mp4` shows the full crossing. These private references stay outside the app and Git. A fresh checkout can render the approved model from the tracked inputs.

- **Shape.** A low, blunt muzzle flows into a rounded brow. A small folded ear sits close to the head. The neck blends into a heavy, gently arched rump. Keep the broad, thin paddle distinct from the back.
- **Color.** A warm chestnut upper coat, lighter tawny muzzle, deep brown lower flank and charcoal-brown tail. One broad shadow describes the underside. A few tapered points break the edge at the cheek and flank.
- **Detail.** A dark eye with a single glint, curved whiskers and a few narrow sunlit streaks along the crown and back. Group the paddle scales into shallow, irregular shapes. Avoid rows of dots, individual hair noise and glossy highlights across the whole coat.
- **Water.** The raised tail shows the paddle finish just before a slap. Use the glide footage below for the normal waterline. Keep the existing lake, shoreline and lighting. The redraw also changed reflections and submerged visibility.

Carry the treatment across species. Keep the moose’s long muzzle, the eagle’s white head and the goose’s cheek patch legible in their own colors. Group feathers into overlapping masses and separate the primaries where they affect the wing silhouette.

## Model sources

| Animal | Geometry and materials | Motion and checks |
| --- | --- | --- |
| Beaver, moose, eagle, bears, otter or snapper in a lake encounter | [Encounter rigs and rebuild](GRAPHICS.md#animal-rigs) · [EncounterModel.cs](../godot/EncounterModel.cs) | [EncounterShow.cs](../godot/EncounterShow.cs) poses the bones. Check [routes](ARCHITECTURE.md#lake-encounters), flotation, ground contact and pickup where applicable. |
| Raccoon at the rowboat | [Wildlife.blend](../assets/Wildlife.blend) · [raccoon.py](../tools/raccoon.py) via [wildlife.py](../tools/wildlife.py) | Check [hand contact and the interrupted turn](#raccoon-at-the-transom) on the shared export. |
| Other stillness visitors, including the kayak otter | [Wildlife.blend and rebuild](TECH-STACK.md#build-and-data-layout) · [wildlife.py](../tools/wildlife.py) | [Wildlife.cs](../godot/Wildlife.cs) rotates named parts around their pivots. Check [perch contact and departure](ARCHITECTURE.md#stillness-visits). |
| Canada geese | [GooseMesh.cs](../godot/GooseMesh.cs) builds one shared surface. [Goose.gdshader](../godot/Goose.gdshader) shades and flexes it. | [Traffic.cs](../godot/Traffic.cs) drives the V formation and individual wingbeats. [Visitors.cs](../godot/Visitors.cs) applies each pose. Check [flight from below and ahead](#canada-goose-flight-study). |

Lincoln’s [shader](../godot/Angler.gdshader) shows how to light the forms. It samples albedo and tint. The encounter skins rely on **vertex pigment multiplied by the shared coat atlas**. Preserve that color input, UVs, weights and custom normals when testing a cel shader. A direct swap to Lincoln’s shader would drop the pigment. Limit the first trial to the selected species and check another atlas user after any shared change.

## One animal at a time

1. **Capture and choose.** Follow [the asset review workflow](../.agents/skills/reel-asset-upgrade/SKILL.md) for a private baseline on Metal. Include the normal player view and a close view from a second angle. Record the camera, weather, time and animation phase. Reuse a chosen image. For a new study keep the pose and camera fixed across options, then record the selected image by appearance and filename. Stop at review if that is the requested deliverable.
2. **Study movement.** Find footage of the species performing the action. Save the source, timestamps and playback speed with the study. Watch at normal speed, then step through approach, a full cycle, transitions and exit. Track head height, body pitch, limb contacts and the order of lift and recovery. Mark hidden motion as inferred. A slow-motion clip needs a known speed before it can supply timings.
3. **Shape and shade.** Once implementation is requested, start with proportions, joint placement and silhouette. Check a flat-color pass at play distance. Use smooth normals and restrained local pigment. Let the live sun set the shadow edge, soften it under cloud and use cool sky fill in shade. Use short, light-dependent highlights for wet surfaces. Keep painted highlights and fixed cast shadows out of the base color.
4. **Test detail selectively.** Try a small bump or roughness change only where the surface still reads poorly in motion. The current beaver GLB has no tangents and [import](TECH-STACK.md#mac-build) disables tangent generation. Verify a tangent basis before relying on tangent-space normal maps. Reject detail that breaks up the shadow band or shimmers at fishing distance.
5. **Match motion and verify.** Compare the complete sequence with the footage. Check contact, wake, splash, reflection and sound together. Preserve encounter odds, player controls and fishing cues. Run focused checks, `tools/mac.sh test` and `tools/mac.sh export`. Recheck matched views, a second light condition and [performance](GRAPHICS.md#performance-checks) in the exported app. Use the [area checks](../native-tests/README.md) for the animal involved.

### Review each pass

Keep one fixed goal. For a new direction, show the current model and four or five options in the same pose. Label each with a name and letter on the image or beside it. Record the selected file by appearance because carousel order can differ from filenames. Once the goal is settled, use the same original for every comparison.

Save `before.png`, `target.png` and numbered `after-01.png` captures in a private study. Run the [comparison tool](../.agents/skills/reel-asset-upgrade/SKILL.md#compare-revise-and-hand-off) with `--goal` after each pass. Keep the previous game frame available for regression checks. Review in this order.

1. At play distance check silhouette, weight and contact with water, ground or perch. A small error in head height can hide the eyes.
2. At the same close camera, rank the largest visible differences. On the beaver they were the eyes and ears, direction of the fur, then highlights. Change one group at a time and recheck the opposite side. For birds inspect the bill, facial patches and overlap of the flight feathers.
3. Watch normal playback and a slow replay around contact. Compare the final packaged assets against the goal and the baseline. Show the goal beside the live game capture and identify any remaining differences. Record approval separately for each animal.

### After approval

Keep the original target, approved frame and their two-image goal viewer. Keep one short final clip for timing, the capture recipe and brief notes with the selected prompt, footage timestamps, build revision, conditions and checks. Verify the retained files open independently. Then retire this study’s rejected concepts, superseded viewers, image sequences, spare movies and temporary builds. Check the committed source and rebuild before retiring backups. Keep unique source material and unrelated studies intact.

### Beaver motion study

In [Pierre5018’s Québec footage](https://commons.wikimedia.org/wiki/File:Castor_canadensis,_Saint-Donat-de-Montcalm,_2017-06-04_item_1.webm), watch 0:55–1:02 for the low, steady head and widening wake. Around 1:02.8 the tail base rises with the tip trailing. The paddle straightens, strikes around 1:03.05 and the hindquarters roll through the splash. The feet are hidden. Use this sequence to check the glide height, tail flex and dive together. The rig blends from Tail to its child Paddle. The tip trails the root during lift, straightens at the top and meets the lake as the head goes under. Listen for one panned slap at impact and silence when muted.

### Moose feeding study

The **moose was approved on 20 December 2026** after five passes against **E · Walnut cel**. Open `_private/graphics-review/moose-20261220/goal-05.html` to compare `target.png` with `after-05.png` at 10.60 s, just before the turn. The silent `motion.mp4` shows the full visit. Look for the heavier shoulder, a lighter overhanging muzzle, a dark bell under the throat and broad antlers whose tines grow from a continuous palm. Check the space between the palms on the opposite side too. The rump and face need to remain separate from their reflection.

- Check a full side view outside the water. In [Jacob W. Frank’s Denali bull photograph](https://commons.wikimedia.org/wiki/File:Alces_alces_1.jpg), the rump flows into a broad thigh and the belly rises just ahead of it. The stifle angles forward, the hock back and the long lower leg returns toward the hoof. Compare the loaded and trailing legs. The waterline in the goal conceals most of this anatomy.
- In [Glacier National Park’s McDonald Creek footage](https://www.nps.gov/media/video/view.htm?id=5B8AF076-155D-451F-673F7A857D606197), watch 0:07–0:16 for the steady head above the water and 0:27–0:39 for the chest clearing the bank. The four-beat walk uses alternating hind and fore placements. The submerged steps are inferred.
- In [Frank M. Warren’s Isle Royale film](https://www.nps.gov/media/video/view.htm?id=485F3270-AE06-416E-840F-FBF6182D0EE5), watch 13:30–13:52 for the change in direction and 13:59–14:12 for the upright pause with trailing weeds. Use the silent film for poses. Its playback speed is uncertain.
- [MooseMotion.cs](../godot/MooseMotion.cs) samples the whole visit by age. Follow one hoof against a fixed patch of shore through the pivot. Holding its local offset would let it slide as the body turns. The rig samples the world position at mid-stance, moves to the next plant during recovery and uses the rendered bed height at the foot. During the pivot the moose takes shorter steps with a wider stance. Check the legs from below the surface as well. Only the reflection camera should clip submerged geometry. Look at the jaw and weeds together when the muzzle emerges. The plant joint follows the jaw and counter-rotates to hang down.

### Eagle fishing study

The **eagle was approved on 20 December 2026** after four passes against **A · Broad shapes**. Open `_private/graphics-review/eagle-20261220/goal-04.html` to compare `target.png` with `after-04.png` at 4.29 s. The silent `eagle-motion.mp4` shows the original and approved flight, a quarter-speed replay of the strike and a fixed view from the boat. At 21 m check the open V, white hood and the moment the silver catch clears the water. Up close check the hooked bill and the break between the long primaries and the single warm band along each leading edge. Keep the fish the size of the original. The redraw changes the shoreline and reflection.

- In the [fishing sequence](https://www.storyblocks.com/video/stock/slow-motion-bald-eagle-catches-fish-espc94z), step through 0:00–0:05 for the forward reach, rising wings and feet sweeping back through the water. Watch 0:05–0:12 for the wrist folding on recovery. The slow-motion factor is unknown. Use these poses for the order of movement.
- In the [U.S. Fish and Wildlife Service flight footage](https://commons.wikimedia.org/wiki/File:Bald_Eagle_%28Haliaeetus_leucocephalus%29_in_USA.webm), watch 0:33–0:37 for several beats followed by a glide and 0:37–0:46 for the bank. The game's cadence is an interpretation for the existing ten-second route.
- In [EagleMotion.cs](../godot/EagleMotion.cs) the feet and fish share the hip rotation. Check the reach from the side and the first downstroke head-on. The bird is still close to the water here. Test the wrist and the tips separately from the shoulder. A still at the top of the stroke can hide an underwater wingtip.

### Canada goose flight study

The **Canada goose was approved on 20 December 2026** after six passes against **E · Sunlit sweep**. Open `_private/graphics-review/canada-goose-20261220/goal-06.html` to compare `target.png` with `after-06.png`. The silent `goose-motion.mp4` compares the original and approved flights at full speed, then at quarter speed and from the water. Check the dark head, white chinstrap, buff breast and two narrow highlights along the wing against that frame. Keep the live shoreline and the rest of the flock. At boat distance watch the spacing through turns and the shift from beating to gliding.

- In the [side view](https://www.storyblocks.com/video/stock/canada-goose-honking-taking-flight-from-lake-to-woods-v2mwqqx), watch 0:10.3–0:11.3 for the long, steady neck as the body rises and falls. In the [slow flight sequence](https://www.storyblocks.com/video/stock/in-slow-motion-a-goose-is-seen-flying-in-the-air-towards-a-tree-347745894), compare the open power stroke at 0:08.5–0:10.5 with the lifting wrist and trailing tips at 0:11.5–0:14.5. Check the short tail and primary overlap in the [rear view](https://www.storyblocks.com/video/stock/in-super-slow-motion-a-goose-is-captured-flying-in-mid-air-showcasing-the-grace-and-beauty-of-its-flight-347776445) at 0:03–0:07.
- The slow footage has no known time scale. [Table 1 of the flight study](https://www.zoology.ubc.ca/~milsom/PDFs/CoordinationWingBeat.pdf#page=4) reports about 3.9 beats/s at 50 km/h. The game uses a nominal 3.8 beats/s with small differences between birds. The spacing, degree of bank and short glides are artistic choices.
- Match the leader’s position on the circuit when the speed changes. The old 54.31 s and new 7.87495 s put it at the same point. Keep the camera fixed for the still and use a following camera to examine a full beat. Replay from a stationary boat to judge speed. Check both wings from below for gaps where the primaries meet the wrist.

### River otter dock study

The **river otter was approved on 20 December 2026** after five passes against **B · Silver throat**. Open `_private/graphics-review/river-otter-20261220/goal-05.html` to compare `target.png` with `after-05.png` at 2.75 s. The silent `otter-motion.mp4` compares both dock visits at full speed, then replays the climb and dive at quarter speed. Check the cream cheek and throat, gray flank, curved whiskers and the gap between the tail and the planks. The kayak visitor uses a different rig.

- At normal speed in [Sarah Stierch’s swim footage](https://commons.wikimedia.org/wiki/File:Lontra_canadensis_-_August_2024_-_Sarah_Stierch.webm), watch the low head lift, widening wake and disappearance at 0:12–0:18. The submerged hind strokes are inferred.
- In the [San Juan Islands sequence](https://commons.wikimedia.org/wiki/File:Otter,_San_Juan_Islands_%2816650586538%29.webm), watch the tucked paws and curl at 0:01–0:17, then the reach, arched back and trailing tail at 0:19–0:26. The log obscures some contacts. In the [Seedskadee refuge footage](https://commons.wikimedia.org/wiki/File:Northern_river_otter_at_Seedskadee_National_Wildlife_Refuge_%2825955339017%29.webm), check the climb, pause, turn and return at 0:05–0:15. Both clips play at normal speed. The vertical dock catch and timing of the two half rolls are adaptations for the game.
- [OtterMotion.cs](../godot/OtterMotion.cs) measures travel from the end of the dock, with positive distance toward the water. Check the forepaws from 1.40 to 1.65 s, the inverted back at 4.2 s and the dive at 6.98 s. Watch from above and across the dock. A piling can hide foot slip. Sample the posed mesh in dock coordinates and compare its lowest inboard vertices to the 0.515 m deck. At the lip check horizontal overlap as well, since the hindquarters are still below deck height.

### Black bear crossing study

The **black bear family was approved on 20 December 2026** after four passes against **A · Charcoal**. Open `_private/graphics-review/black-bear-family-20261220/goal-04.html` to compare `target.png` with `after-04.png`. The silent `bear-motion.mp4` shows the crossing at normal speed and the climb in profile at half speed. At 30.46875 s the mother wades while both cubs swim. Look for a rounded hip, a broad sweep of graphite across the dark coat, cupped ears and a cinnamon muzzle. The cubs share the rig with a wider, shorter head and quicker strokes. Check the smaller cub’s nose against the waterline.

- In the [Taylor Creek footage](https://commons.wikimedia.org/wiki/File:American_black_bears_(Ursus_americanus).webm), step through 0:22–0:26 for the low muzzle and shoulder roll, then 1:11–1:16 for the transfer of weight downhill. Watch the head lower during the approach at 0:41–0:46 in the [trail camera clip](https://commons.wikimedia.org/wiki/File:Black_bear_-_trail_camera.webm). Use normal playback for the rhythm. Submerged strokes and cub timing are inferred.
- Compare the [Yellowstone profile](https://commons.wikimedia.org/wiki/File:American_Black_Bear_in_Yellowstone_National_Park.jpg) at the crest of the rump, back of the thigh and heel. Review the full stride broadside on dry ground at 46–47 m along the route. The hip should flow into the thigh as the foot pushes off. Check that the knee moves forward and the heel stays low during stance.
- [BearMotion.cs](../godot/BearMotion.cs) samples the rendered 4 m triangles with `Lake.Grade`. The half-metre patches end well away from the crossing. At 41 m the two height queries differ by about 33 cm. Test paw contact through both banks, especially where the slope changes. [EncounterModel.cs](../godot/EncounterModel.cs) removes body roll and pitch from the paw targets so weight shifts leave planted feet in place.

### Snapping turtle study

The **snapping turtle was approved on 20 December 2026** after five passes against **A · Mossback**. Open `_private/graphics-review/snapping-turtle-20261220/goal-05.html` to compare the original `target.png` with `after-05.png`. The silent `mossback-motion.mp4` shows the visit at normal speed and a step replay at half speed. Compare at 18.33 s from the right and at 15.45 s from the left. Check the low olive shell, scalloped rim, hooked bill, amber eye, lighter jaw and trailing tail under the green water. The smaller turtle that climbs the board by the pier has a separate rig.

- Watch 0:04–0:08 at normal speed in [HD Nature Footage’s underwater sequence](https://hdnaturefootage.net/video/snapping-turtle-swimming-bottom-bubbles-v15698/). Step through the outward reach, splayed claws and alternating recovery. The head stays relatively level. The swimming clip hides bottom contact.
- In the [Port Louisa refuge footage](https://commons.wikimedia.org/wiki/File:Common_snapping_turtle_in_Iowa.webm), compare the weight shift over the branch at 0:02–0:05 with the lower steps at 0:06–0:10. Follow the near elbow and the trailing tail at quarter-second intervals. The underwater stride length and foot timing are inferred.
- [SnapperMotion.cs](../godot/SnapperMotion.cs) holds the pads through the six-second look around. During the walk, compare one claw with a fixed stone through the full stance. Check that each rear push leaves silt at the print. Use the terrain triangles under the visitor for contact. The half-metre grid only covers two access areas. Recheck the initial blink at 2.33 s and the return of the plants as the encounter ends.

### Raccoon at the transom

Ed selected **A · Silver Birch** on 20 December 2026. The game pass is ready for review. Use `_private/graphics-review/raccoon-20261220/target.png` and the matching v20 camera at 3.73 s. Check the tapered muzzle above the near paw, ivory brow around the dark mask, curved digits and low ringed tail. Keep the boat, rocks and dawn light from the game. The concept shifts the paws and brightens the rail.

- In [Greenmars’ braced raccoon footage](https://commons.wikimedia.org/wiki/File:Raccoon_standing,_braced_against_a_shed,_while_eating.webm), watch the uneven timing of the paws and short head movements at 0:08–0:11. In [Uusijani’s rock study](https://commons.wikimedia.org/wiki/File:Raccoon_(Procyon_lotor)_investigating_a_crevice.webm), follow the low nose at 0:03–0:07 and the head, shoulders, hips and trailing tail at 0:13–0:18. Step through at quarter-second intervals. The rowboat reach and the timing of the retreat are inferred.
- Build the [shared library](TECH-STACK.md#build-and-data-layout) with the wildlife generator. The raccoon uses the encounter generator’s cross sections and skin weights. [Raccoon.gdshader](../godot/Raccoon.gdshader) reads the four mirrored strips of [raccoon.svg](../data/raccoon.svg) in order from head to torso, hind leg and foreleg. The unused UV corner selects vertex pigment for the remaining details.
- Check an undisturbed ten-second visit, then return during approach, reach and hold. Watch the two wrists against the moving stern, the hind feet against stationary ground and the tail along the slope. The 2.4-second retreat starts at the interrupted pose. Test both the normal camera and the reverse view. Compare the other six animals after a shared rebuild.

## Remaining wildlife

The six ordinary lake animals and the Canada goose have approved studies. The rubber duck is a prop. The [seven stillness visitors](../godot/Stillness.cs) have separate models in [Wildlife.blend](../assets/Wildlife.blend). They include the raccoon, chickadee, pier turtle, kayak otter, school of minnows, monarch and dragonfly. The dock otter and underwater snapper upgrades leave the kayak otter and pier turtle unchanged.

For the next visitor, follow [the stillness visit checks](ARCHITECTURE.md#stillness-visits) and capture the perch or point of contact as it moves. The [generator](../tools/wildlife.py) rebuilds the whole set, so compare the other six visitors before replacing the shared export.

## Worked example

The [approved beaver](#beaver-reference) took five refinement passes and a final capture from the packaged game. The first highlights formed a stripe. Splitting them into tapered shapes and checking the opposite side exposed a second bright streak near the spine. Separating the eye catchlight from the ear rim and whiskers stopped those details from glowing. Use the same comparison process for each species.

1. **Isolate the rebuild.** [encounter_rigs.py](../tools/encounter_rigs.py) writes relative to the current directory. For this generator, create empty `assets/` and `data/` directories in the study, change into that directory and run the [Blender command](GRAPHICS.md#animal-rigs) with the absolute script path. Compare the atlas and all sibling exports against the backed-up originals. Reopen both Blender projects and check mesh attributes, weights and rest bones before bringing the editable project and selected GLB back. Preserve unrelated manual edits.
2. **Keep material changes local.** The beaver uses one smooth weighted skin with a tawny muzzle and dark paddle. [Beaver.gdshader](../godot/Beaver.gdshader) keeps the atlas grain subtle, breaks the moving shadow at the cheek and flank and draws broad scales on the paddle UV island. Small glints follow the light. Test the actual material override in the exported pack. Add new shaders to [mac.sh](../tools/mac.sh). Check the reflection during submersion. Here the mirror needed to clip submerged geometry to prevent a second body appearing behind the animal.
3. **Separate motion from effects.** [BeaverMotion.cs](../godot/BeaverMotion.cs) returns a pose at any encounter age. [EncounterModel.cs](../godot/EncounterModel.cs) applies the local joint rotations. [EncounterShow.cs](../godot/EncounterShow.cs) places the body and triggers the splash once when the clock crosses impact. Keep route admission, interruption and cooldown separate. [EncounterChecks.cs](../native-tests/EncounterChecks.cs) samples the stroke, paddle tip and waterline at three frame rates. Update the test distances when the rig changes.
4. **Check the first and last strokes.** Look for feet drawing over the water as the animal enters. Fading the whole skin made submerged legs appear in front of the lake. The beaver surfaces nose first over 0.83 s with an opaque skin. Check contour view too. Its clear water exposes the submerged entry and exit, so the shader dithers those transitions. Fade the strength of the wake at a fixed width to keep the crests from rushing back toward the animal.
5. **Compare by action.** Record the same route and camera twice. Include side-by-side normal playback and a slow replay around contact. When timing changes, compare both at the same elapsed time and at corresponding poses. The beaver study uses the glide at 2.70 s, maximum lift at 5.86 s and impact at 6.00 s. Keep the camera height fixed relative to the water so a flotation change stays visible. Check a neighbor, the normal player camera, low sun and sound on and off. Keep the game window focused for audio checks.

Step through the frames immediately after a contact. At first the beaver's rising rump pulled the tip back above the water even though the middle of the paddle had landed. The test now follows the lower edge of the tip through the dive, including the last section's 4 mm half-thickness.

### Refining the face and coat

Start each review with the fixed goal beside the current game frame. Compare the eye diameter, muzzle, ear and waterline before changing shading. Crop the same area from both frames to check how the lid sits on the iris and where the whiskers enter the lip. Compare each new pass with the goal again. A previous version helps identify regressions. Keep the light, animation age, lens and camera offset fixed. A gameplay camera update can reset the field of view before capture.

For the beaver, [beaver-fur.svg](../data/encounters/beaver-fur.svg) describes one flank from nose to tail. The top edge follows the spine. Red shapes guide the shadow boundary, green warms groups of fur and blue controls where the wet coat can catch sunlight. These are linear masks. The [shader](../godot/Beaver.gdshader) mirrors them across the back and samples the shared undercoat separately. The sun, view angle and clouds control the highlights. Inspect both flanks in motion because paired streaks can look like a stripe from above.

The drawing follows the section order in [beaver()](../tools/encounter_rigs.py). Every 100 horizontal drawing units span one interval between adjacent rings in the source profile, starting at the nose. If you add or reorder sections, realign the drawing with the eye, shoulder and rump. Use a species' own landmarks when adapting the technique. The Blender rebuild leaves this drawing alone. Judge the complete material on Metal.

## Reference prompt

> Redraw only the [species] in this Reel Fishing frame. Keep the camera, scale, action, lake, weather and light direction. Use natural proportions, a clean silhouette, broad areas of local color, warm sunlight and one cooler cel-shaded shadow with a narrow transition. Group [fur or feathers] into simple shapes following the body. Keep [species landmarks] clear from the player’s viewpoint. Show [contact with water, ground or perch] and a few small highlights appropriate to the surface. No individual hair noise, exaggerated expression, new objects, text or reframing.
