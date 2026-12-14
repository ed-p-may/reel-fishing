# Stockbridge Bowl fleet

Use the [boat controls](../README.md#boats) and [hand contact notes](ARCHITECTURE.md#boats-and-hand-contact) with this table. Speeds in m/s and minimum water depths in feet are game tuning from [fleet.js](../src/fleet.js). The linked boats are visual references. Their performance and construction may differ from the playable designs.

| Boat | Count | Drive | Fishing | Normal / Shift | Min. ft | Reference |
| --- | ---: | --- | --- | ---: | ---: | --- |
| Rowboat | 6 | Oars only | Seated | 2.65 / 3.6 | 0.55 | [Shaw & Tenney Whitehall](https://shawandtenney.com/products/shaw-tenney-whitehall) |
| Motor rowboat | 6 | Oars and outboard | Seated | 2.85 / 10.2 | 0.95 | [Lund WC-14](https://www.lundboats.com/us/en/boats/jon-and-utility/wc/wc-14) |
| Bass boat | 4 | Electric trolling motor | Standing | 2.15 / 3.45 | 1.25 | [Tracker Pro Team 175 TXW](https://www.trackerboats.com/bass/pro-team-175-txw.html) |
| Canoe | 6 | Single paddle | Seated | 2.75 / 4.25 | 0.43 | [Old Town Discovery 119](https://oldtownwatercraft.johnsonoutdoors.com/us/shop/canoes/recreation/discovery-119) |
| Kayak | 7 | Double paddle | Seated | 3.12 / 4.9 | 0.30 | [Old Town Sportsman 106](https://bobsoutfitters.com/products/old-town-sportsman-106) |
| Dual-console fish/ski | 1 | Outboard | Sit or stand | 6.8 / 18.5 | 1.48 | [Ranger Reata 1850MS](https://www.rangerboats.com/fiberglass/fish-and-play/reata/1850ms.html) |
| Fishing pontoon | 3 | Low-speed motor | Standing | 1.9 / 3.05 | 1.20 | [Sun Tracker Fishin’ Barge 20 DLX](https://www.suntrackerboats.com/fishing-pontoons/fishin-barge-20-dlx.html) |

The starting rowboat stays at the fishing dock when the game loads. Other berths are randomized, with the single dual-console at least 580 m from the start. The 38 additional piers use estimated positions near mapped homes. The local photo guide at `reference_images/boats/index.html` pairs the seven game views with 26 reference photos and credits. Keep it outside the bundle and Git.

[FleetModels.cs](../godot/FleetModels.cs) shares the imported hull meshes and finishes between berths. It builds the moving oars, single and double paddles and routes the moorings to the matching cleats. [Marine.gdshader](../godot/Marine.gdshader) uses the exported vertex colors and mirrored ash for varnish and decking, with separate rain response by finish. Glass, matte and fabric retain their imported materials. See [native hand contact](ARCHITECTURE.md#boats-and-hand-contact) and the [fleet checks](../planning/refactor/godot-port/STATUS.md#phase-06-results).

## Editing the fleet

Open [Boats.blend](../assets/Boats.blend) for the editable parts. [boats.py](../tools/boats.py) builds them, saves the scene, then combines meshes for [boats.glb](../data/boats.glb). Preserve the seven root names in fleet.js, the sliding `HelmSeat`, the waterline and hull origins. Oars, paddles and contact targets live in the game. Check their clearance after changing the hull.

Regeneration with Blender 5.3 **overwrites both files**. Back up hand edits first. From the project root on macOS run

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/boats.py
pnpm test
pnpm build
```

Compare the types in the [browser checks](TECH-STACK.md#verification-by-area). For a placement change test departures from both sides of a dock, approaching a parked boat, and switching to the other boat. Collision checks must agree on clearance whichever hull is active.

### Hulls and moving parts

- [powerboats.py](../tools/powerboats.py) supplies the level casting decks, fitted lockers, rounded upholstery and trolling motor. On the fish/ski boat, keep both instruments and consoles in the fixed hull. Only the seat and pedestal move along the 620 mm track. Leave the pontoon’s center boarding paths open on both sides.
- [The rig](../src/motion.js) lifts the oars over the gunwales and the double paddle above the kayak backrest before turning it. Test pickup and stow as well as full strokes. Match each mooring in [models.js](../src/models.js) to the handles and cleats in the exported model.
- [boat-finishes.js](../src/boat-finishes.js) binds the shared materials before cloning the fleet. The exporter groups fittings by finish and bakes color and soft contact shading into vertices. It keeps the screen transparent. The game adds view-dependent highlights from the lake lights. The `boatWeather` updater changes roughness and tint once per shared material when rain starts or stops. Check the pale decks for shadow bands and the fence ribs for shimmer at a distance.
- Both rowboats, the canoe, their moving blades and the pontoon deck share [one ash image](#wooden-rowboat) for color and bump. The pontoon uses a paler, rougher finish. The [texture loader](../src/textures.js) embeds the map once with mirrored wrapping. The exported GLB alone shows the tint without the grain.

## Wooden rowboat

[Rowboat construction](../tools/rowboat.py) runs inside the fleet generator above. It builds only the six `Row` hulls’ common model. The motor rowboat is `Utility`. Stations run from −1 at the stern to +1 at the bow. Keep floorboards inside the frames, fit bench ends to the changing beam and check the blade sweep against the knees. The bow cleat carries the mooring. The oarlock centers match [the rig pivots](../src/motion.js) after converting Blender +Y to game −Z.

- **Editable model.** Open the packed ash material in Blender’s material preview. Each member has its own grain direction and offset. One repeat spans 450 mm. The three wood tints share the same image.
- **Game.** The four rowboat hull finishes are Varnish, Enamel, Hardware and Matte. Compare the moving oars with the stationary thwarts in dry weather and rain. The shared [ash.webp](../data/materials/ash.webp) supplies both wood grain and relief.
- **Source.** Original text-only Nano Banana generation, 13 December 2026, via the signed-in Antigravity image generator. The tool did not identify the image model version. The brief called for 450 mm of continuous honey-toned white ash with horizontal grain, diffuse color only. The original JPEG stays private. The tracked 1024² WebP is the rebuild input. To repeat the conversion from that original use `cwebp -q 87 -m 6 -metadata none "$source" -o data/materials/ash.webp`. No generation account is required to build or play.

Run `node --test test/fleet.test.js test/motion.test.js` for UV direction, hull clearance, oar deployment and stowing. Check the full stroke in the browser. Compare an unmodified hull and its finishes before accepting a new shared export.
