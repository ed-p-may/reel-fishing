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

## Editing the fleet

Open [Boats.blend](../assets/Boats.blend) for the editable parts. [boats.py](../tools/boats.py) builds them, saves the scene, then combines meshes for [boats.glb](../data/boats.glb). Preserve the seven root names in fleet.js, the sliding `HelmSeat`, the waterline and hull origins. Oars, paddles and contact targets live in the game. Check their clearance after changing the hull.

Regeneration with Blender 5.3 **overwrites both files**. Back up hand edits first. From the project root on macOS run

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python tools/boats.py
pnpm test
pnpm build
```

Compare the types in the [browser checks](TECH-STACK.md#verification-by-area). For a placement change test departures from both sides of a dock, approaching a parked boat, and switching to the other boat. Collision checks must agree on clearance whichever hull is active.
