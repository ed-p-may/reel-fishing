# Reel Fishing · Stockbridge Bowl

Open **Stockbridge Bowl.html** in a recent desktop browser with WebGL 2. You can copy that one file to another computer. No login, server or installation is required. The game uses the browser clock in Eastern time. Only the weather request needs internet access. It sends fixed lake coordinates to Open-Meteo. Lincoln’s reference photos stay outside the game. The browser keeps catches locally, so changing browsers or moving the file may start a fresh log.

**Starting from a clone?** Follow [Development](#development) to generate the playable HTML. See [AGENTS.md](AGENTS.md) for working conventions and the [project map](context/README.md) for requirements, architecture and decisions.

## A first cast

Face across the lake from the starting dock. Hold Space for about half a second, then release. Let the spoon fall for three or four seconds. Hold Space to reel slowly and release to pause. Watch for the rod to dip and the amber strike prompt. Press Space again to set the hook. Mint means fish on. Release Space when the fish runs or the tension prompt turns coral. If the line breaks, the tip springs back and the loose end curls. On a successful landing, the camera follows the fish from the water into Lincoln’s hand. On a dock he can take a few steps along the boards to reach it. In a boat, he turns toward an open side to land and release the fish. Drag to look around the catch and scroll to zoom. The species, length and estimated girth stay on screen until you press **E** or tap **Release fish**. Repeated Space presses cannot dismiss a catch. The lake keeps moving, and any active contour view returns when you release the fish. Open **L** later and select a catch to rotate the model in the log.

| Control | Action |
|---|---|
| WASD | Walk, swim or steer |
| Shift + WASD | Jog or increase boat speed. Double-tap W and hold the second press to jog forward. |
| Option + W (Alt + W) | Sprint on land. Release Option to slow down or keep Shift held to ease into a jog. |
| Drag, right-drag, wheel | Aim, look around Lincoln, zoom |
| Arrows | Turn or tilt the camera. Hold ↑ or drag upward to look high into the sky. |
| Space or the cast prompt | Charge and cast, reel, set hook |
| T, R, F | Open tackle box, cycle retrieve, lift rod |
| E | Release a landed fish. Otherwise board the nearest boat, climb back aboard from the water or step ashore |
| C | Switch between sitting and standing on the dual-console with the line in |
| J | Jump into the water from a boat after retrieving your line |
| B or the contour icon | Toggle 5 ft contours, fishing notes and the live cast cross-section |
| G, M, L | Field guide, depth chart, catch log |
| I | Open or close Lake Ecology |
| Esc | Close a panel, bring line in, restore hidden controls |
| V | Take off or put on Lincoln’s hat, including while holding a fish |
| H, ? | Hide controls, open help |

Tap the speaker for synthesized water sounds. On touchscreens, push the circular control partway to walk, to the edge to jog or speed up a boat, or beyond the forward edge to sprint, drag the view to turn, and tap the action prompts. The chart reports approximate survey depth and straight-line distance at the pointer. On the chart (**M**), choose **Boat ramp** for the west approach, **Town Beach** for the east lawn, or **Fishing dock** to return to the opening float and recall the rowboat if needed. From either land start, walk straight down to the water before casting. Visiting a location reels in the line and leaves any boat behind. The 43 docks and 33 boats are gameplay additions. In-game movement does not establish real shoreline access.

Open **T** to see the six lures. Hover or move keyboard focus over a lure to turn it in the light. Select it to tie it on. The tackle box and the line use the same models. With reduced motion enabled or a second WebGL context unavailable, the tackle box uses still images of those models. The gold dot in lakebed view marks the lure so it stays visible at long range.

### Reading the water

Press **B**, then cast. The camera rises and the water clears to show the lakebed. Solid lines mark 10 ft intervals. Dashed lines mark the 5 ft steps in between. These contours use the same depth grid as the simulation, draped over the terrain mesh. Pale arches mark nearby fish in the cross-section. The gold marker moves to the simulated lure depth with a dashed line down to the bed. The cross-section runs from Lincoln along the cast. The gold dot follows the lure as it sinks and returns. The dashed segment shows clearance, green strokes indicate estimated vegetation, and the horizontal and vertical axes use different scales. This is a diagram of the line, without a physical simulation of slack, current or drag. Turn it off at any time with B.

### Fishing notes

At the opening dock, press **B** before casting. Tap the mint book over the drop-off. Compare the suggested fish and watch the gold dot change depth. The diagram cuts across the slope at the book. Green marks show plants. The depth is measured down from the surface. For a sinking lure, start counting when it splashes down and check the gold dot on the live profile.

Choose **Use this lure and retrieve** to set both controls. You still aim, cast, lift, pause and reel. The books disappear during a cast. Open **M** to read a lesson with the line out, then close it to resume. Changing tackle from a lesson requires bringing the line in first.

The chart has five lessons. Look for the dock drop-off, deep basin, Lily Brook inlet, island weed edge and south flat. Outside contour mode, choose **Show fishing notes** on the chart. Hide the books to inspect a boat or depth underneath. Reading a note keeps Lincoln where he is.

The suggestions use the season, light, available weather and simulated habitat when you open the note. Try another depth or move along the same contour if a spot is quiet. A book marks a place to learn from. It can be empty.

### Lake Ecology

Press **I** or choose **Lake Ecology** at the top of the Field Guide (**G**). Each fish in the guide also links to its illustrated account. On a small screen, tap **Contents** to browse or search. Follow links between articles or turn the page at the bottom. Close the book to return to your cast.

Start with **Life below the surface** to see how a summer trout layer meets the two sides of the Bowl. Then open **Temperature & oxygen** to compare that historical example with the simulated basin when you opened the book. The other chapters explain the seasons, runoff, plants, schools, spawning, the five Fishing Notes and how a fish decides whether to strike. **Evidence & limits** explains which observations informed the game. The book works offline.

On each species page, **Through the year** pairs four north-up lake maps with depth bars. Gold shows where that species concentrates within each season. The bars cover the middle half of simulated fish depths below the surface, across the whole main basin. A trout over a 40 ft bottom might be swimming only 20 ft down.

The book compares three midday samples per season under a light breeze and dry skies. Spring starts in March, summer in June, fall in September and winter in December. Use the Field Guide for today's conditions.

### Boats

Press **E** to board the green rowboat at the opening dock. **W** moves bow first, **S** reverses and **A/D** steer. Hold **Shift** to pull harder. On the motor rowboat, Shift switches from oars to outboard. Right-drag to watch from the side.

Open **M** and point at or tap a white dot to identify a boat and check how much water it needs. Gold squares mark docks. Berths change when you reload. The only dual-console fish/ski boat starts at least 580 m from the fishing dock.

- Both rowboats, the single-paddle canoe and the double-paddle kayak fish seated. Hold **Space** to stow the blades and cast. Sitting reduces casting distance by 28%. The kayak turns fastest and reaches the shallowest water.
- Stand on the bass boat for slow electric trolling or on the broad fishing pontoon. The fast dual-console lets you choose either stance with **C**.
- Retrieve your line before stepping ashore with **E** or jumping overboard with **J**. To change boats, land at another dock and walk up to the next boat.

See the [fleet table and Blender instructions](context/BOATS.md) for speeds, drafts and visual references.

### Wading and swimming

Lincoln can jog indefinitely. Sprinting drains a separate **20-second** reserve only while moving. Slowing down restores two seconds of sprint stamina per second. If the bar empties, Lincoln stops to catch his breath for **five seconds**. He can look around during the countdown. Movement, boarding and casting resume when the bar is full. If you keep holding the sprint keys, he sets off again automatically.

Lincoln is modeled at about 6 ft 2 in. He wears a knit hat and gray sweats from November through March and a navy cap and green-sleeved hoodie the rest of the year. Press **J** to jump into the water and **E** within 4.35 m of a boat to climb aboard. The boat stays where you left it. Lincoln wades at 0.87 to 1.68 m/s depending on depth, can still fish, and stows the rod automatically when the water exceeds 1.33 m. In deeper water, swimming or treading water drains a 90-second stamina reserve. Return to water shallower than 1.21 m, a dock or a boat to recover. A fully soaked outfit slows movement on foot by 38% initially and dries in 75 seconds out of water. At zero swimming stamina the game ends. Restart at the ramp with the catch log intact. These thresholds are game mechanics only.

## The two access areas

December field photos, camera locations and compass headings guide the paved launch, parking areas, fishing walk, beach, bathhouse and trees. These models approximate the views. Grades, signs, vehicles and furniture are illustrative. The hill elevations come from the existing terrain data.

On the development machine, open `reference_images/View references.html` to compare the game with the photos. Shadow lift affects the viewer only. The originals, position metadata, viewer and comparison renders stay outside Git and the standalone game. The game uses live lake time and weather independently of the fixed lighting used to compare views.

## What corresponds to the lake

- [MassWildlife's Stockbridge Bowl profile, launch photographs and species](https://www.mass.gov/info-details/stockbridge-bowl) and [survey map](https://www.mass.gov/doc/stockbridge-bowl/download) locate the Route 183 launch and eastern access. The model uses the lake in Stockbridge near Lenox. The opening dock is a gameplay float at the end of the concrete fishing walk north of the launch. It remains available year-round. No Street View imagery was incorporated.
- [MassGIS Inland Water Bathymetry](https://www.mass.gov/info-details/massgis-data-masswildlife-inland-water-bathymetry) supplies interpolated depths and shoreline, including the island. The source survey map reports 12,050 sonar soundings. The game's two-metre samples yield about 392 acres, mean 25.14 ft, maximum 51.48 ft. MassWildlife describes 398 acres, 25 ft and 52 ft. This difference is retained. Water level stays fixed and the surface remains playable year-round. Winter light and mixing are estimates. Do not use the game for navigation, ice conditions or access decisions.
- [USGS 3DEP](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) supplies elevations. [MassGIS building structures](https://www.mass.gov/info-details/massgis-data-building-structures-2-d) and [MassDOT roads](https://www.mass.gov/info-details/massgis-data-massachusetts-department-of-transportation-massdot-roads) supply simplified building locations and road alignments. Heights, architecture, local ramp details, vegetation, banks and distant forest are stylized. Buildings use oriented rectangles. NAIP aerial texture guides tree density. Distant tonal variation contains modified Copernicus Sentinel-2 data (2025).
- [Stockbridge Bowl Association](https://www.thesba.org/explore) documents the island, woods and Canada geese. Tree placement uses woodland cover and seasonal growth. Individual plants, flock behavior and game docks are illustrative.
- Cottage locations match mapped footprints, while porches, terraces, paths, and steps are added details. See [surface materials and sources](data/land/README.md) for textures.
- The [Association’s 2026 report](https://www.thesba.org/presidents-report-2026) includes GEI’s June milfoil study, water chestnut removal observations and white water lilies. The game approximates several dense milfoil patches and major observation clusters from that map. See the local coordinates in `src/habitat.js`. It combines these with slope, depth, the sheltered southern outlet, procedural variation and seasonal growth. The water lilies are representative. The game does not infer a current water chestnut bed from removal records. No live plant inventory is available in the game.
- [Stockbridge Town Beach](https://www.thesba.org/getting-to-the-bowl) is at the southeastern end. The game approximates the swimming enclosure from NAIP aerial imagery. June through August, buoy lines mark a boat exclusion area. Swimmers appear only in fair, warm daylight. Occasional anglers, paddlers and boaters use routes sampled against the depth grid. Their timing, weather cutoffs and routes are fictional. Winter has no visitor boats or swimmers.
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) calculates the sun and moon at Stockbridge Bowl (42.335° N, 73.318° W) every second, even offline. Both follow the date and time on your computer. The moon can appear in daylight or be below the horizon at night. Its lit side faces the sun. The hills, trees and simulated clouds can hide either disk. The stars turn with the sky, but the patterns are illustrative.
- [Open-Meteo forecast API](https://open-meteo.com/en/docs) supplies modeled near-surface air conditions every 15 minutes and seven previous local days. The guide compares the first three and last three daily means. A failed refresh uses the labeled cached reading for up to 24 hours. Without a usable reading the game uses moderate cloud cover, the guide uses season and sun angle, and weather shows as unavailable. There is no time or weather selector.

## Fishing assumptions

Open **G** to compare estimated temperatures and oxygen in the deep basin. The depths beside each species are starting points. On a hot day, a trout may be squeezed between warm water overhead and a cold bottom with little oxygen. Count a spoon down into the cooler layer, then retrieve before it sinks through. With **B** on, the profile estimates conditions at your lure. Pale arches show fish within two metres of the cast line. You can miss a suspended school by fishing underneath it.

Six species move through the lake even with your line in. Perch and crappie can arrive together and leave a spot quiet. Pickerel hold near cover. Bass may work up a slope on a mild fall afternoon. Small bluegill often stay in weeds. Runoff can cloud an inlet after rain stops. Vary the location, depth and retrieve. A short pause after a twitch can work. A lure left motionless loses appeal, and a fish that has already inspected it may ignore it. Some casts never come near a fish.

[Ecology notes](context/ecology/simulation.md) separate observations from estimates. Water temperature, oxygen, visibility, winter light, prey, fish numbers, behaviour and lure response are simulated. There are no live water readings or actual stocking records in play. The model does not predict real fishing conditions.

The fight, landing, release and log use six original 3D models with markings guided by [MassWildlife’s fish identification guide](https://www.mass.gov/info-details/freshwater-fishes-of-massachusetts). Each catch’s species and simulated total length determine its shape and markings, including when reopened from an older log. During play the fish is scaled in inches relative to Lincoln. The log fits each fish to the window, with a scale bar for the broadside view. Estimated girth comes from the largest elliptical body section, excluding fins. Proportions and swimming motions are illustrative.

Technique references include [MassWildlife trout tips](https://www.mass.gov/info-details/trout-identification-and-fishing-tips), [NYSDEC on crappie](https://dec.ny.gov/things-to-do/freshwater-fishing/learn-to-fish/tips-skills/fishing-for-crappie), [NYSDEC freshwater lure guidance](https://dec.ny.gov/sites/default/files/2024-01/nycfishnmap.pdf) and [Wisconsin DNR on perch and panfish](https://dnr.wisconsin.gov/topic/Fishing/outreach/hookyourcatch.html).

## Development

Use Node 24 and pnpm 10. Run `pnpm install --frozen-lockfile`, `pnpm test` and `pnpm build`. The build embeds Three.js, its license, the game code, compressed local terrain, shore textures, Lincoln’s rigged model and the boat library into the HTML. Optional `pnpm start` serves only that build on 127.0.0.1 port 4173. The data files are already included.

The level uses EPSG 26986 metres centered at E 50200, N 899900. Game X increases east and Z south. Y is relative to the 3DEP lake surface of 277.97 m. Local terrain transitions to the mapped waterline. Bilinear interpolation of the 2 m grid drives fishing and movement. Rendering uses a 4 m local mesh and 64 m hills. The two access areas use a 0.5 m mesh. The game blends the steep transition at the edge of the DEM into local ramp and lawn grades after interpolation. This leaves zero and negative heights unchanged. This adds no new survey measurements. The playable bounds extend about 1.38 km each way from the origin.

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

- Revisit the crank close-up. The fingers can still look cylindrical and overlap the handle internally. Try a lighter thumb-and-index grip and verify contact through a full crank revolution.
- Check the low bend of the left elbow during the fish hold. Preserve contact with the fish’s mouth throughout pickup and release.
- Refine the fixed right fist when the rod is stowed, particularly in swimming and climbing poses. Check oar and paddle contact before changing the wrist.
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
