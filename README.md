# Reel Fishing · Stockbridge Bowl

On an Apple Silicon Mac running macOS 13 or later, open the **Reel Fishing** disk image, drag **Reel Fishing** into **Applications** and eject the image. Open the game from Applications.

Start at the public dock on Stockbridge Bowl. You can play offline. The lake follows Eastern time and uses current weather when available. Press **?** for controls or **Command + Q** to quit.

For a local ZIP or a fresh checkout, see [Development](#development). Reel Fishing uses Godot 4.8, C# and .NET 10 on Apple Silicon. The [project map](context/README.md) covers the simulation, art and build process.

## A first cast

Face the lake from the starting dock. Hold **Space** for half a second, then release to cast. Let the silver spoon sink for three or four seconds, then hold **Space** to reel slowly and release to pause. Watch for your rod tip to dip and the amber strike prompt, then press **Space** again to set the hook. Mint means fish on. Release **Space** when the fish runs or tension turns coral. Too much tension snaps the line.

When you land a fish, the camera follows Lincoln as he lifts it. He holds largemouth bass of 12 inches or more by the lower lip. Other catches hang from the line, with extra space above a chain pickerel. On a dock he steps along the boards to reach it. In a boat he turns toward an open side. Watch the pickerel roll, the trout arch and the bass bend with little twist. Give them a few seconds to settle, then drag to turn the catch or scroll to zoom. Species, length, and estimated girth stay on screen until you press **E** or click **Release fish** (repeated Space presses will not dismiss a catch). Open **L** anytime to inspect past catches in 3D.

| Control | Action |
|---|---|
| WASD | Walk, swim, or steer |
| W + ↓ / ↑ while swimming | Dive / surface in deep water. You can also drag the view down or up. |
| X underwater | Switch between Lincoln’s view and the chase camera |
| Shift + WASD | Jog or boost boat speed. Double-tap W and hold to jog forward. |
| Option + W (Alt + W) | Sprint on land. Release Option to slow down, or hold Shift to drop to a jog. |
| Drag, right-drag, wheel | Aim, look around Lincoln, zoom |
| Arrows | Turn or tilt camera (hold ↑ or drag up to look skyward) |
| Space or cast prompt | Charge and cast, reel, set hook |
| T, R, F | Open tackle box, cycle retrieves, lift rod |
| E | Release a fish, board a boat, climb back in, step ashore or open a chest underwater |
| Click a drifting duck or press E | With the line in, lift it within reach. Drag sideways to see underneath. Click again or press E or Esc to set it afloat. Click the duck when E offers boarding or a step ashore. |
| C | Switch between sitting and standing on the dual-console boat (with line in) |
| J | Jump overboard from a boat (with line in) |
| B or contour icon | Toggle 5 ft lakebed contours, fishing notes, and cast profile |
| G, M, L | Field guide, depth chart, catch log |
| I | Open or close Lake Ecology |
| Esc | Close panel, bring line in, restore hidden HUD |
| V | Put on or take off Lincoln's hat (even while holding a fish) |
| H, ? | Hide HUD, open help |
| N | Toggle sound |
| 1, 2, 3 | Travel to the fishing dock, west ramp or Town Beach |
| Tab | Switch to or from the free camera when no panel is open |

Press **N** or click **Sound** to turn lake sounds on or off. You can hear the line running out, the lure touching down and the reel changing speed. Listen for the breeze in the trees and small waves along the bank. When you stop rowing, the wake gives way to water lapping against the hull. Each oar splashes on entry and drips as it comes up. Geese call as they pass. Walk inland among the trees in fair daylight for chickadees and robins. Opening a menu or switching apps quiets the game.

**Tab** puts the line away and switches to the free camera. Drag to look, scroll or use **WASD** to fly, hold **Shift** for speed and use **Q / E** to dive or climb. **0** shows the overview. **1**, **2** and **3** visit the dock, ramp and beach. **Space** makes a ripple. Press **Tab** again to return to Lincoln.

Open the chart (**M**) to check depths and straight-line distances under the pointer, or jump straight to the **Boat ramp** (west), **Town Beach** (east), or **Fishing dock** (starting float). Jumping brings your line in and leaves any boat behind. The 43 docks and 33 boats are placed for play and do not show real public shoreline access.

Menus pause play and quiet the lake. Press **Esc** to return. A lure in the water stays out. Hold **Space** again to resume reeling. Losing focus cancels a charge or stops winding.

Open **T** to pick from six lures. Hover or focus a lure to turn it in the light, then select it to tie it on. In contour view, the gold dot marks your lure so you can track its depth at long range.

### Reading the water

With the lure in the water, tap **F** for a short lift or hold it to raise the rod. The tip flexes and settles when you let go. Watch for a sharp dip at a bite. Larger fish pull a deeper arc into the rod, especially on a run. Use the tension meter to judge when to ease off.

Near shore, watch the waves wash over the gravel and around the stones and rushes. These details are scenery. The depth readout, wading limits and fishing model use the fixed lake level.

Press **B** and cast. The camera rises and the water clears to show 10 ft solid contours and 5 ft dashed contours draped over the survey bed. Pale fish arches mark nearby fish within two meters of your cast line, green strokes show estimated weeds, and the gold dot follows your lure with a dashed drop line down to the bottom. Horizontal and vertical scales differ on the cast profile, and the line path ignores current, slack, and wind bow. Press **B** again to turn contours off.

### Fishing notes

Before casting from the starting dock, press **B** and click the mint book floating over the drop-off. Compare the suggested fish and watch the gold dot jump to each target depth. Each book diagram slices across the local slope at that spot, showing estimated weeds in green and target depth in gold from the surface down.

Click **Use this lure and retrieve** to equip that setup (your line must be in first to swap lures). You still aim, cast, count down, lift, and reel. Books hide while your line is out, though you can still open **M** to check any of the five notes (**Dock drop-off**, **Deep basin**, **Lily Brook inlet**, **Island weed edge**, and **South flat**). Toggle **Show fishing notes** on the chart to inspect boats or depths underneath.

Notes check season, light, recent weather, and local habitat without peeking at live fish positions. If a spot stays quiet, shift a few feet up or down or work along the contour.

### Lake Ecology

Press **I** or click **Lake Ecology** inside the Field Guide (**G**) to read about Stockbridge Bowl and its six fish species. Click **Contents** on narrow screens to browse or search offline.

Start with **Life below the surface** to see how a summer trout layer meets the steep west bank and shallow east shelf, then open **Temperature & oxygen** to inspect the deep basin right now. Species pages include **Through the year**, pairing four seasonal concentration maps with depth bars covering the middle 50% of simulated fish in the main basin at midday under light breeze and dry skies (spring starts in March, summer in June, fall in September, winter in December). Check the Field Guide for today's live weather.

Try standing still for a little while on a sunny dock, in the shallows or aboard a quiet boat. Once in a while a visitor comes close. You can keep fishing. On calm mornings, watch the open water beyond the dock. When the boat drifts, look down beside the hull. While you’re sitting still, watch for a low wake crossing the bow and listen for a slap.

Look up when the rain clears or linger by the southern reeds at dusk. On a clear night, try watching one patch of sky for a few minutes.

### Boats

Press **E** once to board from a dock or bank. Lincoln walks to the edge, steps across and takes his place. Allow about two seconds from the starting dock. Press **E** again near land to step ashore. Use **W** to row forward, **S** to reverse, **A/D** to steer, and **Shift** to pull harder (or engage the outboard on motor rowboats). Right-drag to look from the side.

On the chart (**M**), point at white dots to see each boat's drive, stance, and draft. Gold squares mark docks. Boat locations shuffle on reload, with the single fast fish/ski boat moored at least 580 m from the starting dock.

- Rowboats, the single-paddle canoe, and the double-paddle kayak cast seated (cutting cast distance by 28%). Hold **Space** to stow the blades and cast. The kayak turns tightest and floats in the shallowest water.
- Stand on the bass boat (electric trolling motor) or pontoon. Press **C** on the fish/ski boat to switch between sitting and standing.
- Bring your line in before stepping ashore with **E** or jumping overboard with **J**. To climb back in, surface beside the boat and press **E**. Lincoln reaches for the rail and pulls himself aboard. To swap boats, pull up to another dock, step out, and walk to the next boat.

See [the fleet table and Blender notes](context/BOATS.md) for boat dimensions, speeds, and drafts.

### Wading, swimming and diving

Lincoln can jog indefinitely. Sprinting uses a separate **20-second** stamina bar while moving and recovers at two seconds per second when you slow down. Running stamina down to zero forces a **five-second** rest where Lincoln catches his breath before moving, boarding, or casting again (keep holding the sprint keys to resume automatically).

Hold **W** to swim breaststroke. Stop at the surface to tread water. To dive, swim into water deeper than about 7 ft and tilt the camera down with **↓** or a downward drag. Level the view to swim across the lakebed. Look up with **↑** or drag up while swimming forward to surface. Sound adds splashes, the pull of each stroke and the muffled wash underwater.

The plants change with depth and season. Look for eelgrass on the bright shelves, tall milfoil in the northeast, water lilies near the outlet and a dim carpet of stonewort around 20 ft. Below about 30 ft the bottom is bare mud. Visit in May for curly-leaf pondweed at the north end, and in winter for the few plants that stay green.

Scroll in for a closer look over Lincoln’s shoulder. Try **X** to watch a school swim by. The six game fish belong to the same population you fish for. The tiny minnows in the shallows leave your lure alone. You can spot yellow perch by their dark vertical bars and orange lower fins. Look for broken rock ledges in clear water and gaps between the weeds in the murkier southern shallows. The camera moves in automatically if a rock wall blocks your view.

Some surprises are always there. Look closely around the launch, along the shore and on the lakebed. There’s no checklist.

Watch for a column of bubbles rising from the same spot as you swim past. Follow it down to find a surprise. Start near the fishing dock. For a harder dive, look for the smallest loop inside the deepest contours on **M**. Approach the lock and press **E**. It stays open until you reload the game. If you see a shadow out of the corner of your eye down there, good luck getting a second look. Some surprises have no bubbles above them. Try **X** to look among the weeds, and turn on sound with **N**. The underwater finds, light effects and passages are fictional.

If you spot a door left ajar, press **E** to open it. Press **E** again to take the scuba kit and put it on. Lincoln clips on the regulator and slips into his fins as he starts swimming. Release **W** to coast to a hover. You can stay down as long as you like. To fish again, stow the kit in **T**. Change on dry land, on a dock or in a stopped boat with the line in. The kit stays in the tackle box between outings.

Without scuba gear, the blue **Breath** bar gives you **20 seconds** underwater, even if you stop moving. It turns amber below five seconds. At zero, Lincoln clears any overhead rock, rises automatically and treads water to catch his breath. A full refill takes four seconds at the surface. The separate **90-second swim stamina** bar keeps running throughout the dive and recovery.

Lincoln stands about 6 ft 2 in tall, wearing a knit hat and gray sweats from November through March and a navy cap with a green-sleeved hoodie the rest of the year. You can wade and cast up to 1.33 m deep (0.87 to 1.68 m/s depending on depth); deeper water stows the rod and starts a 90-second swim timer unless you have scuba gear on. Reach water shallower than 1.21 m, a dock, or a boat (press **E** within 4.35 m) to recover. Soaked clothes slow walking speed by 38% at first and dry in 75 seconds out of water. Running out of swim stamina ends the run and restarts you at the boat ramp with your catch log saved.

## The two access areas

December field photos, camera locations, and compass headings guide the paved boat ramp, parking areas, fishing walk, Town Beach, bathhouse, and trees. Grades, signs, vehicles, and furniture approximate the real views using 3DEP terrain elevations.


## What corresponds to the lake

- [MassWildlife's Stockbridge Bowl profile, launch photos, and species list](https://www.mass.gov/info-details/stockbridge-bowl) and [survey map](https://www.mass.gov/doc/stockbridge-bowl/download) place the Route 183 boat ramp and eastern access. The starting dock sits at the concrete fishing walk just north of the ramp and stays open year-round. No Street View imagery was used.
- [MassGIS Inland Water Bathymetry](https://www.mass.gov/info-details/massgis-data-masswildlife-inland-water-bathymetry) provides the interpolated depth grid and shoreline (including Kwuniikwat Island) from 12,050 sonar soundings. The game's two-meter samples measure about 392 acres with a 25.14 ft mean depth and 51.48 ft max depth (MassWildlife reports 398 acres, 25 ft mean, and 52 ft max). Water level stays fixed and ice-free for play. Never use this game for navigation, ice safety, or shore access.
- [USGS 3DEP](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) supplies ground elevation, while [MassGIS building structures](https://www.mass.gov/info-details/massgis-data-building-structures-2-d) and [MassDOT roads](https://www.mass.gov/info-details/massgis-data-massachusetts-department-of-transportation-massdot-roads) supply simplified building footprints and roads. Building shapes, docks, and nearby trees are stylized using NAIP aerial imagery and modified Copernicus Sentinel-2 data (2025).
- [Stockbridge Bowl Association](https://www.thesba.org/explore) documents the island, shoreline woods, and Canada geese; individual trees, goose flocks, and residential docks are generated for play.
- Cottage locations match mapped footprints, while porches, terraces, paths, and steps are added details. See [surface materials and sources](data/land/README.md) for textures.
- The [Association's 2026 report](https://www.thesba.org/presidents-report-2026) includes GEI's June milfoil survey, water chestnut monitoring, and white water lilies. `godot/WaterMaps.cs` places main milfoil beds from that survey alongside depth, slope, outlet shelter, and monthly growth. Underwater, twelve plant species share those beds by light, oxygen, temperature, sediment, shelter and month. Nine come from local reports and three from other lakes in the region. Exact patches are generated. See [plants and evidence](context/ecology/plants.md). Water chestnut removals are not mapped, and live plant coverage is unmeasured.
- [Stockbridge Town Beach](https://www.thesba.org/getting-to-the-bowl) sits at the southeastern cove, with swim buoys placed from June through August based on NAIP imagery. Bathers appear only on warm, dry summer days, and visitor boats follow sampled depth-safe routes with fictional schedules and no winter traffic.
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) calculates sun and moon angles at Stockbridge Bowl (42.335° N, 73.318° W) every second offline from your computer's Eastern-time clock. Hills, trees, and clouds can hide the sun or moon; background stars rotate with the sky using illustrative patterns. Occasional sky displays are fictional and follow conditions in the game.
- [Open-Meteo forecast API](https://open-meteo.com/en/docs) fetches current weather every 15 minutes along with seven completed days of local history (the Field Guide compares the first three days against the last three). If a fetch fails, cached readings stay valid for 24 hours before falling back to seasonal averages.

## Fishing assumptions

Open **G** to check estimated basin temperatures and oxygen. On hot summer days, trout get pinched between warm surface water and oxygen-poor deep water, so count a spoon down into that band and reel slowly before it drops through. With **B** on, the cast profile shows estimated conditions at your lure and pale fish arches within two meters of your line.

All six species cruise even while your line is wet, and schools travel from spot to spot over several minutes. Where they go depends on the species, water temperature, light, season and recent weather. Fish swim faster in summer than in winter. If Lincoln wades, swims or dives within about four feet, nearby fish bolt and ignore lures until they settle, so hold still to watch them up close or fish from a dock or boat. A fish that notices your lure turns and follows it, then bites or loses interest. Perch and crappie schools can move through and leave a spot empty, pickerel hold beside weed gaps, bass slide shallower on mild fall afternoons, and small bluegill stay tight to stems. Pickerel spawn in very shallow weeds before most perch. Crappie tend to nest before bass, and bluegill can nest in waves through August. Try a jig just above crappie. Bluegill may investigate a big plug without taking the hook. Runoff can muddy an inlet while leaving it too warm for trout. Vary your depth, spot, and retrieve, watch for bites on the pause, and switch lures if fish look without committing.

[Ecology notes](context/ecology/simulation.md) document sources, modeled rules, and [field comparisons and remaining gaps](context/ecology/factual-audit.md). Water temperatures, oxygen, silt plumes, baitfish, fish counts, routes, and strike odds are simulated estimates and do not predict real fishing on Stockbridge Bowl.

The swimming fish and catch portraits share six profiles based on [MassWildlife's fish identification guide](https://www.mass.gov/info-details/freshwater-fishes-of-massachusetts). The catch log estimates girth from the widest oval body section at the recorded length, excluding fins. Each species has [four sets of markings](data/fish/README.md). Look for the same pattern underwater, in Lincoln’s hand and when you turn the fish in the catch log.

Lure tips draw on [MassWildlife trout tips](https://www.mass.gov/info-details/trout-identification-and-fishing-tips), [NYSDEC on crappie](https://dec.ny.gov/things-to-do/freshwater-fishing/learn-to-fish/tips-skills/fishing-for-crappie), [NYSDEC freshwater lure guidance](https://dec.ny.gov/sites/default/files/2024-01/nycfishnmap.pdf), and [Wisconsin DNR on perch and panfish](https://dnr.wisconsin.gov/topic/Fishing/outreach/hookyourcatch.html).

## Development

**Play from source.** Double-click [Play.command](Play.command) in Finder or run `./Play.command` from the project root. The first launch prepares the lake and imports the assets. Later launches build your latest C# changes and reuse current data. Quit with **Command + Q** and launch again after editing. The game uses your usual catch log. See [Mac setup](context/TECH-STACK.md#mac-build) for prerequisites.

**Local Mac ZIP.** Quit Reel Fishing, double-click the ZIP in Finder and open the extracted `Reel Fishing.app`. Keep the previous app until you’ve checked your catches. Before an update, copy `~/Library/Application Support/Reel Fishing/catches.json` somewhere safe if it exists. This ad hoc build is for testing on the development Mac. It has no Developer ID signature or Apple notarization. If macOS blocks it, leave the security settings intact and check the signing and transfer route.

**Build from source.** Follow the [Mac build instructions](context/TECH-STACK.md#mac-build). Run `tools/mac.sh export` from the project root, then double-click `dist/Reel Fishing.app`. Run `tools/mac.sh package` to make a local ZIP. Both include the runtime, reader and sound bank.

**USB or download.** Use the signed, notarized DMG in `dist/releases/`. See [release setup and verification](context/TECH-STACK.md#delivery-and-recovery) before running `tools/mac.sh release`. This command submits the build to Apple. Sharing the resulting file is a separate step.

### Editing sound

The app includes the [sound bank](data/sounds.md). That page lists the recordings, credits and instructions for cutting new clips.

### Editing Lincoln

Run `tools/mac.sh export` after replacing `data/lincoln.glb`. The reference photos stay outside the build. Blender (with the MPFB2 extension) and `uv` are only needed to regenerate the model. See [context/CHARACTER-PIPELINE.md](context/CHARACTER-PIPELINE.md) for the full MPFB2 + BotW cel-shading build playbook.

Open [Lincoln.blend](assets/Lincoln.blend) to edit the rig. Alternate outfits and hats (`Beanie_Winter`, `Cap_Summer`, `Hair_UnderHat`, `Hoodie_Summer`, `Pants_Summer`) are hidden in the Outliner so winter Lincoln with full hair is visible by default. Include all 20 meshes, the 53-bone `game_engine` armature (`Lincoln_Rig`), skin weights, UVs, packed albedo textures, and shape keys (`Blink`, `Smile`, `LookLeft`, `LookRight`) when exporting a replacement GLB in neutral rest pose (`-Y` forward in Blender). [Angler.cs](godot/Angler.cs) and [SwimPose.cs](godot/SwimPose.cs) preserve the 53-bone hierarchy, apply [Angler.gdshader](godot/Angler.gdshader), and drive limbs, fingers, clothing, hats, wetness, and expressions.

- Preserve the mesh names (`Lincoln_Body`, `Eyes`, `Eyebrows`, `UpperLash`, `Teeth`, `Tongue`, `Braces`, `Hair_Full`, `Hair_UnderHat`, `Hoodie_Winter`, `Hoodie_Summer`, `Pants_Winter`, `Pants_Summer`, `Beanie_Winter`, `Cap_Summer`, `Boots`, `DiveSuit`, `DivePack`, `DiveDry`, `DiveWet`) and `game_engine` bone names (`Root`, `pelvis`, `spine_01`–`03`, `neck_01`, `head`, `clavicle/upperarm/lowerarm/hand_l/r`, 30 finger bones, `thigh/calf/foot/ball_l/r`).
- Keep `Blink`, `Smile`, `LookLeft`, and `LookRight` on `Lincoln_Body`, `Blink` + `Smile` on `UpperLash`, and `Smile` on `Eyebrows`, `Teeth`, and `Braces` (with `Braces` preserving both metal and ligature-tie material primitives).
- Keep all four starter NLA actions (`Idle_Relaxed`, `Fishing_Ready`, `Catch_Hold`, `Walk_Cycle`) or add new clips directly on `Lincoln_Rig`; leave the armature in neutral rest pose on glTF export (`export_tangents=False`, `export_all_influences=False`).
- Seasonal swaps toggle `Hoodie_Winter` + `Pants_Winter` (Nov–Mar) vs `Hoodie_Summer` + `Pants_Summer` (Apr–Oct). Pressing **V** toggles `Beanie_Winter` / `Cap_Summer` + `Hair_UnderHat` against `Hair_Full`.
- Run `tools/mac.sh test` and `tools/mac.sh export` to verify bone presence, proportions, normalized skin weights, UVs, and expressions in the exported app.

#### Character notes · December 12, 2026

Keep the lean standing build. For facial proportions and the relaxed expression, follow the [character pipeline](context/CHARACTER-PIPELINE.md). The arm drawing helped identify a high sleeve cap and a low pivot. In the straight-arm study the sleeve top to elbow measures about 1.52 head lengths. The forearm measures 1.28. The figure is about 7.7 heads tall with boots, measured from the scalp under the hat. Check the silhouette in neutral front and profile views before changing the bones. A rear camera shortens the projected forearm. The fingers are sculpted around the tackle, with a separately articulated left hand for the crank and catch.

A stride is the distance from one footfall to the next landing of that same foot. On dry ground the previous run took about 253 steps per minute. The jog now covers 3 m per stride at 4.2 m/s (168 steps per minute). The sprint covers 4 m at 6.6 m/s (198 steps per minute). The extra distance comes primarily during flight. Keep the point touching the ground moving backward at ground speed through support. The heel lands first. As it rises, the ball joint bends to keep the forefoot planted until push-off. The free wrist follows the forearm while the other hand carries the rod. The sole dimensions in `Walker.Foot` come from `build_boots` in `tools/lincoln.py`. Simply raising the hips can make the planted boot float. Tune travel in `godot/Walker.cs`, leg pose and the corresponding shoulder rotation, arm swing and lean in `godot/Angler.cs`. Check both the side view and the trailing gameplay camera on flat boards and sloped paths.

#### Deferred character refinements

- Keep one hand on the kayak paddle until it rests alongside the hull during the switch to casting. The hands currently start reaching for the rod while the blade is still moving.
- Check boot clearance on oblique approaches near pilings and seats. The step targets follow deck and bank heights without testing individual fittings.
- Revisit the crank close-up. The fingers can still look cylindrical and overlap the handle internally. Try a lighter thumb-and-index grip and verify contact through a full crank revolution.
- Check the low bend of the left elbow during the fish hold. Check the thumb against the lower lip on a bass and the line between the fingers on smaller catches.
- Check finger contact on narrow gunwales. The climb opens both hands and braces the wrists against the rocking hull. The fingers still use a shared curl across hull shapes.
- Check toe clearance and sliding on slopes and through the transition to wading. Each boot still samples one ground height for both heel and toe.

To regenerate the current rig from the project root, use the following command with Blender 5.3. **This overwrites both the Blender file and the GLB.** Save any manual edits separately first.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/lincoln.py
tools/mac.sh test
tools/mac.sh export
```

### Rebuilding the derived data

The optional preprocessing script `tools/terrain.py` reads these files from a scratch directory. Use an isolated Python 3.12 environment with numpy, scipy, rasterio, pillow, shapely and pyshp. It is unnecessary to download the original data for normal development.

- Unpack [dfwbathy.zip](https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/shapefiles/state/dfwbathy.zip) for InlandBathymetry.tif and DFWBATHY_ARC, PALIS_ID 21105.
- Use the 3DEP ImageServer exportImage operation at the origin above, input and output EPSG 26986, F32 TIFF. Use 3600 m square at 1200 px for 1800b.tif and 16000 m square at 1000 px for 8000.tif.
- Use [USGS NAIP](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) at the same origin, 3200 m square at 2000 px RGB JPEG as naip.jpg.
- Save Esri JSON results from layer 0 of [Building_Structures](https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Building_Structures/FeatureServer/0) and [MassDOTRoads_gdb](https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/MassDOTRoads_gdb/FeatureServer/0) as homes.json and roads.json. Query envelope 48500,898300,51800,901500 with intersects, inSR and outSR 26986, geometryPrecision 1 and OBJECTID only. This build used 701 structure features and 134 road features.
- For sentinel.bin use the green band of [Sentinel-2 tile S2C 18TXM, July 30, 2025](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/18/T/XM/2025/7/S2C_18TXM_20250730_1_L2A/TCI.tif). The script reads this remotely if a local TCI.tif is absent. It resamples the 16 km square to a raw 500 by 500 byte array. Live source services can change.
