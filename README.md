# Reel Fishing · Stockbridge Bowl

Open **Stockbridge Bowl.html** in a current desktop browser with WebGL 2. You can copy that single file to any computer with no login, server, or install. The game runs on Eastern time using your computer's clock. Only live weather connects to the internet, sending Stockbridge Bowl's fixed coordinates to Open-Meteo. Reference photos stay outside the game, and your catch log saves locally in your browser.

**Starting from a clone?** Follow [Development](#development) to build the standalone HTML file. See [AGENTS.md](AGENTS.md) for repo rules and the [project map](context/README.md) for requirements, architecture, and decisions.

## A first cast

Face the lake from the starting dock. Hold **Space** for half a second, then release to cast. Let the silver spoon sink for three or four seconds, then hold **Space** to reel slowly and release to pause. Watch for your rod tip to dip and the amber strike prompt, then press **Space** again to set the hook. Mint means fish on. Release **Space** when the fish runs or tension turns coral; too much tension snaps the line.

When you land a fish, the camera follows it into Lincoln's hand. On a dock he steps along the boards to reach it; in a boat he turns toward an open side. Drag to turn the catch and scroll to zoom. Species, length, and estimated girth stay on screen until you press **E** or tap **Release fish** (repeated Space presses will not dismiss a catch). Open **L** anytime to inspect past catches in 3D.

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
| C | Switch between sitting and standing on the dual-console boat (with line in) |
| J | Jump overboard from a boat (with line in) |
| B or contour icon | Toggle 5 ft lakebed contours, fishing notes, and cast profile |
| G, M, L | Field guide, depth chart, catch log |
| I | Open or close Lake Ecology |
| Esc | Close panel, bring line in, restore hidden HUD |
| V | Put on or take off Lincoln's hat (even while holding a fish) |
| H, ? | Hide HUD, open help |

Tap the speaker to turn lake sounds on or off. Listen for the line running out, the lure touching down and the reel changing speed. From the rowboat, each oar makes a splash on entry and drips as it comes up. Geese call as they pass. Walk inland among the trees in fair daylight for chickadees and robins. Opening a menu or switching tabs quiets the game.

On touchscreens, push the stick partway to walk, to the edge to jog or speed up a boat, or past the forward edge to sprint; drag the view to turn and tap the action buttons.

Open the chart (**M**) to check depths and straight-line distances under the pointer, or jump straight to the **Boat ramp** (west), **Town Beach** (east), or **Fishing dock** (starting float). Jumping brings your line in and leaves any boat behind. The 43 docks and 33 boats are placed for play and do not show real public shoreline access.

Open **T** to pick from six lures. Hover or focus a lure to turn it in the light, then select it to tie it on (reduced-motion mode or systems without a second WebGL context show static images instead). In contour view, the gold dot marks your lure so you can track its depth at long range.

### Reading the water

Press **B** and cast. The camera rises and the water clears to show 10 ft solid contours and 5 ft dashed contours draped over the survey bed. Pale fish arches mark nearby fish within two meters of your cast line, green strokes show estimated weeds, and the gold dot follows your lure with a dashed drop line down to the bottom. Horizontal and vertical scales differ on the cast profile, and the line path ignores current, slack, and wind bow. Press **B** again to turn contours off.

### Fishing notes

Before casting from the starting dock, press **B** and tap the mint book floating over the drop-off. Compare the suggested fish and watch the gold dot jump to each target depth. Each book diagram slices across the local slope at that spot, showing estimated weeds in green and target depth in gold from the surface down.

Tap **Use this lure and retrieve** to equip that setup (your line must be in first to swap lures). You still aim, cast, count down, lift, and reel. Books hide while your line is out, though you can still open **M** to check any of the five notes (**Dock drop-off**, **Deep basin**, **Lily Brook inlet**, **Island weed edge**, and **South flat**). Toggle **Show fishing notes** on the chart to inspect boats or depths underneath.

Notes check season, light, recent weather, and local habitat without peeking at live fish positions. If a spot stays quiet, shift a few feet up or down or work along the contour.

### Lake Ecology

Press **I** or click **Lake Ecology** inside the Field Guide (**G**) to read about Stockbridge Bowl and its six fish species. Tap **Contents** on narrow screens to browse or search offline.

Start with **Life below the surface** to see how a summer trout layer meets the steep west bank and shallow east shelf, then open **Temperature & oxygen** to inspect the deep basin right now. Species pages include **Through the year**, pairing four seasonal concentration maps with depth bars covering the middle 50% of simulated fish in the main basin at midday under light breeze and dry skies (spring starts in March, summer in June, fall in September, winter in December). Check the Field Guide for today's live weather.

### Boats

Press **E** to board the green rowboat with wooden benches at the starting dock. Use **W** to row forward, **S** to reverse, **A/D** to steer, and **Shift** to pull harder (or engage the outboard on motor rowboats). Right-drag to look from the side.

On the chart (**M**), hover or tap white dots to see each boat's drive, stance, and draft. Gold squares mark docks. Boat locations shuffle on reload, with the single fast fish/ski boat moored at least 580 m from the starting dock.

- Rowboats, the single-paddle canoe, and the double-paddle kayak cast seated (cutting cast distance by 28%). Hold **Space** to stow the blades and cast. The kayak turns tightest and floats in the shallowest water.
- Stand on the bass boat (electric trolling motor) or pontoon. Press **C** on the fish/ski boat to switch between sitting and standing.
- Bring your line in before stepping ashore with **E** or jumping overboard with **J**. To swap boats, pull up to another dock, step out, and walk to the next boat.

See [the fleet table and Blender notes](context/BOATS.md) for boat dimensions, speeds, and drafts.

### Wading, swimming and diving

Lincoln can jog indefinitely. Sprinting uses a separate **20-second** stamina bar while moving and recovers at two seconds per second when you slow down. Running stamina down to zero forces a **five-second** rest where Lincoln catches his breath before moving, boarding, or casting again (keep holding the sprint keys to resume automatically).

Hold **W** or push the stick forward to swim breaststroke. Stop at the surface to tread water. To dive, swim into water deeper than about 7 ft and tilt the camera down with **↓** or a downward drag. Level the view to swim across the lakebed. Look up with **↑** or drag up while swimming forward to surface. The speaker turns on splashes, the pull of each stroke and the muffled wash underwater.

Scroll in for a closer look over Lincoln’s shoulder. Try **X** or tap **Look closer** to watch a school swim by. The fish you see are the same ones you can catch. You can spot yellow perch by their dark vertical bars and orange lower fins. Look for broken rock ledges in clear water and gaps between the weeds in the murkier southern shallows. The camera moves in automatically if a rock wall blocks your view.

Watch for a column of bubbles rising from the same spot as you swim past. Follow it down to find a surprise. Start near the fishing dock. For a harder dive, look for the smallest loop inside the deepest contours on **M**. Approach the lock and press **E** or tap **Open chest**. It stays open until you reload the game. The underwater finds, light effects and passages are fictional.

The blue **Breath** bar gives you **20 seconds** underwater, even if you stop moving. It turns amber below five seconds. At zero, Lincoln clears any overhead rock, rises automatically and treads water to catch his breath. A full refill takes four seconds at the surface. The separate **90-second swim stamina** bar keeps running throughout the dive and recovery.

Lincoln stands about 6 ft 2 in tall, wearing a knit hat and gray sweats from November through March and a navy cap with a green-sleeved hoodie the rest of the year. You can wade and cast up to 1.33 m deep (0.87 to 1.68 m/s depending on depth); deeper water stows the rod and starts a 90-second swim timer. Reach water shallower than 1.21 m, a dock, or a boat (press **E** within 4.35 m) to recover. Soaked clothes slow walking speed by 38% at first and dry in 75 seconds out of water. Running out of swim stamina ends the run and restarts you at the boat ramp with your catch log saved.

## The two access areas

December field photos, camera locations, and compass headings guide the paved boat ramp, parking areas, fishing walk, Town Beach, bathhouse, and trees. Grades, signs, vehicles, and furniture approximate the real views using 3DEP terrain elevations.

On a development machine, open `reference_images/View references.html` to compare game views side by side with the reference photos. Originals and viewer files stay out of Git and the standalone HTML build.

## What corresponds to the lake

- [MassWildlife's Stockbridge Bowl profile, launch photos, and species list](https://www.mass.gov/info-details/stockbridge-bowl) and [survey map](https://www.mass.gov/doc/stockbridge-bowl/download) place the Route 183 boat ramp and eastern access. The starting dock sits at the concrete fishing walk just north of the ramp and stays open year-round. No Street View imagery was used.
- [MassGIS Inland Water Bathymetry](https://www.mass.gov/info-details/massgis-data-masswildlife-inland-water-bathymetry) provides the interpolated depth grid and shoreline (including Kwuniikwat Island) from 12,050 sonar soundings. The game's two-meter samples measure about 392 acres with a 25.14 ft mean depth and 51.48 ft max depth (MassWildlife reports 398 acres, 25 ft mean, and 52 ft max). Water level stays fixed and ice-free for play. Never use this game for navigation, ice safety, or shore access.
- [USGS 3DEP](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) supplies ground elevation, while [MassGIS building structures](https://www.mass.gov/info-details/massgis-data-building-structures-2-d) and [MassDOT roads](https://www.mass.gov/info-details/massgis-data-massachusetts-department-of-transportation-massdot-roads) supply simplified building footprints and roads. Building shapes, docks, and nearby trees are stylized using NAIP aerial imagery and modified Copernicus Sentinel-2 data (2025).
- [Stockbridge Bowl Association](https://www.thesba.org/explore) documents the island, shoreline woods, and Canada geese; individual trees, goose flocks, and residential docks are generated for play.
- Cottage locations match mapped footprints, while porches, terraces, paths, and steps are added details. See [surface materials and sources](data/land/README.md) for textures.
- The [Association's 2026 report](https://www.thesba.org/presidents-report-2026) includes GEI's June milfoil survey, water chestnut monitoring, and white water lilies. `src/habitat.js` places main milfoil beds from that survey alongside depth, slope, outlet shelter, and monthly growth. Water lilies are illustrative, water chestnut removals are not mapped, and live plant coverage is unmeasured.
- [Stockbridge Town Beach](https://www.thesba.org/getting-to-the-bowl) sits at the southeastern cove, with swim buoys placed from June through August based on NAIP imagery. Bathers appear only on warm, dry summer days, and visitor boats follow sampled depth-safe routes with fictional schedules and no winter traffic.
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) calculates sun and moon angles at Stockbridge Bowl (42.335° N, 73.318° W) every second offline from your computer's Eastern-time clock. Hills, trees, and clouds can hide the sun or moon; background stars rotate with the sky using illustrative patterns.
- [Open-Meteo forecast API](https://open-meteo.com/en/docs) fetches current weather every 15 minutes along with seven completed days of local history (the Field Guide compares the first three days against the last three). If a fetch fails, cached readings stay valid for 24 hours before falling back to seasonal averages.

## Fishing assumptions

Open **G** to check estimated basin temperatures and oxygen. On hot summer days, trout get pinched between warm surface water and oxygen-poor deep water, so count a spoon down into that band and reel slowly before it drops through. With **B** on, the cast profile shows estimated conditions at your lure and pale fish arches within two meters of your line.

All six species cruise along their own routes even while your line is wet. Perch and crappie schools can move through and leave a spot empty, pickerel hold beside weed gaps, bass slide shallower on mild fall afternoons, and small bluegill stay tight to stems. Pickerel spawn in very shallow weeds before most perch. Crappie tend to nest before bass, and bluegill can nest in waves through August. Try a jig just above crappie. Bluegill may investigate a big plug without taking the hook. Runoff can muddy an inlet while leaving it too warm for trout. Vary your depth, spot, and retrieve, watch for bites on the pause, and switch lures if fish look without committing.

[Ecology notes](context/ecology/simulation.md) document sources, modeled rules, and [field comparisons and remaining gaps](context/ecology/factual-audit.md). Water temperatures, oxygen, silt plumes, baitfish, fish counts, routes, and strike odds are simulated estimates and do not predict real fishing on Stockbridge Bowl.

Six 3D fish models follow [MassWildlife's fish identification guide](https://www.mass.gov/info-details/freshwater-fishes-of-massachusetts), scaled in inches from species and length both on the hook and in the catch log (girth comes from the widest elliptical body cross-section, excluding fins).

Lure tips draw on [MassWildlife trout tips](https://www.mass.gov/info-details/trout-identification-and-fishing-tips), [NYSDEC on crappie](https://dec.ny.gov/things-to-do/freshwater-fishing/learn-to-fish/tips-skills/fishing-for-crappie), [NYSDEC freshwater lure guidance](https://dec.ny.gov/sites/default/files/2024-01/nycfishnmap.pdf), and [Wisconsin DNR on perch and panfish](https://dnr.wisconsin.gov/topic/Fishing/outreach/hookyourcatch.html).

## Development

**Local Mac ZIP.** Quit Reel Fishing, double-click the ZIP in Finder and open the extracted `Reel Fishing.app`. Keep the previous app until you’ve checked your catches. Before an update, copy `~/Library/Application Support/Reel Fishing/catches.json` somewhere safe if it exists. This ad hoc build is for testing on the development Mac. It has no Developer ID signature or Apple notarization. If macOS blocks it, leave security settings in place and use the browser game.

**Mac preview.** On Apple Silicon, follow the [Mac build instructions](context/TECH-STACK.md#mac-preview) and double-click `dist/Reel Fishing.app`. Lincoln starts on the public dock. All six species are in the lake. The [seven boat types](context/BOATS.md) share 43 docks. The first rowboat stays put at launch and the other 32 boats change berths each game. Both versions use current Eastern time. The preview shows the age of cached weather and falls back to neutral conditions offline.

- Press **M** for the depth chart. Point at the lake to check depth, distance and weed cover or at a white dot to identify a boat. Travel with the chart buttons or press **1** for the fishing dock, **2** for the west boat ramp or **3** for Town Beach. Travel brings in your line and leaves your boat where it is. Walk straight ahead from the ramp or beach to cast from shore. Turn around to explore the parking lots, paths and picnic area.
- Listen for woodland birds and watch for geese. In fair weather you may see a passing boat. From June through August the buoys mark the swimming area at Town Beach. Look for swimmers on warm, calm days.

- Press **E** or click the boarding prompt beside a boat. **W / S** move forward or reverse and **A / D** steer. Hold **Shift** for more speed. On a motor rowboat, Shift stows the oars and starts the outboard.
- To try another boat, approach the open side of its dock and press **E** when **Step ashore** appears. Walk toward the other boat until its name appears, then press **E** again. Look at least 580 m from the starting dock for the single fish/ski boat.
- Hold **Space** to stow the blades and cast. Lincoln sits in rowboats, canoes and kayaks and stands on bass boats and pontoons. Press **C** on the fish/ski boat to sit or stand. Seated casts reach 72% of standing range. Bring the line in before moving, changing stance or stepping out.
- **T** opens the tackle box. Hover over a lure or use **Tab** to turn it in the light. Selecting a different lure brings in your line. **Hold Space** or press and hold the cast prompt, then release to cast. **B** shows the bed, nearby fish and lure depth during a retrieve. Fish move and can refuse a lure. Hold Space again to reel and release to pause. Use **F** to lift the rod, **R** to cycle the five retrieves and **Esc** to bring the line in. Losing focus cancels a charge or stops winding.
- At the dock, press **B** and click the mint book. Compare target depths and select **Use this lure and retrieve** with your line in. **M** lists all five fishing notes. Hide notes to check depths under the books.
- Press **G** for conditions and species tips, **I** for Lake Ecology or **?** for controls. Search by title or text. In a narrow window, open **Contents** first. The four maps on each fish page compare midday surveys through the seasons.
- Panels pause the game and quiet the lake. **Esc** returns to the lake. A lure already in the water stays out. Press Space again to resume reeling.
- When the prompt turns amber, release and press **Space** again to set the hook. Hold to reel, ease off during a surge and resume as tension falls. At the landing, drag or scroll to inspect the catch. **E** or **Release fish** returns it to the water. Space leaves it on display.
- **L** opens the Mac catch log. Select an entry, drag to turn the fish and scroll to zoom. Press **L** or **Esc** to return. The browser and Mac keep separate histories.
- **WASD** walks. Hold **Shift** to jog or double-tap and hold **W**. **Option + W** sprints for up to 20 seconds, followed by a five-second rest if exhausted. Walk back along the pier to reach dry land. Walk into the shallows to wade and keep going to swim. Wet clothes slow Lincoln down until they dry.
- In deep water with the line in, press **J** to jump from a boat. Swim back to the hull and press **E** at the surface to climb in.
- Hold **W** and aim down with **↓** to dive or up with **↑** to surface. Press **X** underwater to switch between Lincoln’s view and the chase camera. In tight spaces the camera moves in automatically. Press **E** at the treasure chest to open it.
- Watch both gauges. Surfacing restores **20 seconds of breath**. If you run out, Lincoln heads for open water and surfaces automatically. **90 seconds of swim stamina** runs down even while treading water. Rest on land or in a boat to recover. Exhaustion returns Lincoln to the ramp with the catch log intact.
- Drag to aim, right-drag to look around Lincoln, scroll to zoom or use the arrow keys. **V** toggles the hat, **B** raises the view and shows contours, **H** hides the controls and **Esc** restores them. Use **N** or click **Sound** to turn on footsteps, tackle, oars, hull sounds and swimming. **Command + Q** quits.
- **Tab** puts the line away and switches to the free camera. Drag to look, scroll or use **WASD** to fly, hold **Shift** for speed and use **Q / E** to dive or climb. **0** shows the overview. **1**, **2** and **3** visit the dock, ramp and beach. **Space** makes a ripple. Press **Tab** again to return to Lincoln.

### Browser reference

Use Node 24 and pnpm 10. Run `pnpm install --frozen-lockfile`, `pnpm test` and `pnpm build`. The build embeds Three.js, its license, the game code, compressed local terrain, shore textures, the [ash grain](context/BOATS.md#wooden-rowboat) shared by the fleet, picnic tables and beach chairs, Lincoln's rigged model and the boat library into the HTML. Optional `pnpm start` serves only that build on 127.0.0.1 port 4173. The data files are already included.

The level uses EPSG 26986 meters centered at E 50200, N 899900. Game X increases east and Z south. Y is relative to the 3DEP lake surface of 277.97 m. Local terrain transitions to the mapped waterline. Bilinear interpolation of the 2 m grid drives fishing and movement. Rendering uses a 4 m local mesh and 64 m hills. The two access areas use a 0.5 m mesh. The game blends the steep transition at the edge of the DEM into local ramp and lawn grades after interpolation. This leaves zero and negative heights unchanged. This adds no new survey measurements. The playable bounds extend about 1.38 km each way from the origin.

### Editing sound

The HTML includes the [sound bank](data/sounds.md). That page lists the recordings, credits and instructions for cutting new clips.

### Editing Lincoln

Run `pnpm build` after replacing `data/lincoln.glb`. The reference photos stay outside the build. Blender is only needed to change the model.

Open [Lincoln.blend](assets/Lincoln.blend) to edit the rig. Both hats are hidden in the Outliner so the hair is visible. Include both hats, the 24-bone armature, vertex colors, skin weights, UVs and shape keys when exporting a replacement GLB. Preserve the mesh and bone names. Three.js drives the joints, clothing, hats and expressions in `src/models.js`.

- Keep the jaw and neck connected on `Complexion` so the shading follows the head turn. Keep the packed `Lincoln skin` image and the `Skin` UV map on this mesh. Preserve `Smile` on `Complexion`, `SmileDetail` and `Eyes`, plus `Blink` and `Look` on `Eyes`.
- Keep `Flex` on `SleeveL` and `SleeveR` for elbow folds. The shoulder, elbow and wrist rest heights are 1.342, 0.966 and 0.666 m. If you move those pivots, update the binding offsets in `sleeveRig` and `hand`. The game targets 0.301 m upper arms and 0.299 m forearms after body scaling. These are visual proportions for the game.
- Keep the matching edges of `JoggerL` and `JoggerR` together at the waist and weight the shared seam to `Pelvis`. Running adjusts joint offsets for the nonuniform body scale, so preserve the hip, knee and ankle pivots.
- Keep the `Flow` UV map on `Nape` and `Fringe`. The hair shader follows those coordinates. Putting on either hat hides only `Fringe`.
- Preserve the `Pelvis` joint for hip rotation and the wrist and finger pivots for rod, paddle and catch contact. Run `pnpm test` against the exported GLB before rebuilding.

#### Character notes · December 12, 2026

Keep the lean standing build and current face as the baseline. The arm drawing helped identify a high sleeve cap and a low pivot. In the straight-arm study the sleeve top to elbow measures about 1.52 head lengths. The forearm measures 1.28. The figure is about 7.7 heads tall with boots, measured from the scalp under the hat. Check the silhouette in neutral front and profile views before changing the bones. A rear camera shortens the projected forearm. The fingers are sculpted around the tackle, with a separately articulated left hand for the crank and catch.

A stride is the distance from one footfall to the next landing of that same foot. On dry ground the previous run took about 253 steps per minute. The jog now covers 3 m per stride at 4.2 m/s (168 steps per minute). The sprint covers 4 m at 6.6 m/s (198 steps per minute). The extra distance comes primarily during flight. Keep the foot moving backward at ground speed through support. Simply raising the hips can make the planted boot float. Tune the foot path in `src/motion.js` and the corresponding shoulder rotation, arm swing and lean in `src/models.js`. Check both the side view and the trailing gameplay camera on flat boards and sloped paths.

#### Deferred character refinements

- Check boarding from the fishing dock. Lincoln dips below the dock edge before reaching the rowboat. Compare the transition from dry land with climbing in from the water.
- Revisit the crank close-up. The fingers can still look cylindrical and overlap the handle internally. Try a lighter thumb-and-index grip and verify contact through a full crank revolution.
- Check the low bend of the left elbow during the fish hold. Preserve contact with the fish's mouth throughout pickup and release.
- Refine the fixed right fist when the rod is stowed, particularly when climbing. Swimming mirrors the open left hand. Check oar and paddle contact before changing the wrist.
- Watch the overlap of the boots and thighs at sprint recovery on slopes. Check toe clearance, foot sliding and transitions into wading before adjusting stride or hip height again.

To regenerate the original rig from the project root, use the following command with Blender 5.3. **This overwrites both the Blender file and the GLB.** Save any manual edits separately first.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/lincoln.py
pnpm test
pnpm build
```

### Rebuilding the derived data

The optional preprocessing script `tools/terrain.py` reads these files from a scratch directory. Use an isolated Python 3.12 environment with numpy, scipy, rasterio, pillow, shapely and pyshp. It is unnecessary to download the original data for normal development.

- Unpack [dfwbathy.zip](https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/shapefiles/state/dfwbathy.zip) for InlandBathymetry.tif and DFWBATHY_ARC, PALIS_ID 21105.
- Use the 3DEP ImageServer exportImage operation at the origin above, input and output EPSG 26986, F32 TIFF. Use 3600 m square at 1200 px for 1800b.tif and 16000 m square at 1000 px for 8000.tif.
- Use [USGS NAIP](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) at the same origin, 3200 m square at 2000 px RGB JPEG as naip.jpg.
- Save Esri JSON results from layer 0 of [Building_Structures](https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Building_Structures/FeatureServer/0) and [MassDOTRoads_gdb](https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/MassDOTRoads_gdb/FeatureServer/0) as homes.json and roads.json. Query envelope 48500,898300,51800,901500 with intersects, inSR and outSR 26986, geometryPrecision 1 and OBJECTID only. This build used 701 structure features and 134 road features.
- For sentinel.bin use the green band of [Sentinel-2 tile S2C 18TXM, July 30, 2025](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/18/T/XM/2025/7/S2C_18TXM_20250730_1_L2A/TCI.tif). The script reads this remotely if a local TCI.tif is absent. It resamples the 16 km square to a raw 500 by 500 byte array. Live source services can change.
