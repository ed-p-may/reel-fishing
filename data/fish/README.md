# Fish skins

The six colour sheets and the scale relief tile are original procedural artwork. The game uses the tracked WebPs offline. Rebuilding them is optional. From the repository root with the [pinned SDK](../../context/TECH-STACK.md#mac-build) and `cwebp` on PATH, run

```sh
dotnet run --file tools/FishSkins.cs
tools/mac.sh import
```

[FishSkins.cs](../../tools/FishSkins.cs) writes four 1024 × 512 side views per species, numbered 0–3 across the top row then the bottom row. Both sides use the same skin. The seed changes pigment, spot or bar placement and fine mottling. Colours are artistic variations within a species. They have no seasonal or gameplay meaning.

- Coordinates start at the nose and increase toward the tail in body lengths. The catch faces −X and the school faces +X. [Fish.gdshader](../../godot/Fish.gdshader) takes these coordinates before bending. Keep eye centres, lip, jaw, gill and height in sync with [FishProfile.cs](../../godot/FishProfile.cs). A mismatch moves the raised surface away from the painted edge.
- `scales.webp` is linear data. Red and green store the two signed slopes biased to 0.5. Blue controls glints and roughness. The shader tiles eight staggered rows at a time and fades relief with distance. Retain mipmaps during import.
- [FishMesh.cs](../../godot/FishMesh.cs) builds two resolutions from the same sections and fin curves. Use the side illustration grids below, with y increasing downwards. Divide offsets from the nose and horizontal axis by the grid length. For example, the pickerel eye at (78, 153) becomes (71, 2) / 525 in skin coordinates. Half widths are estimates from earlier models. Change the last sections and the root of fin 9 together to reshape a tail joint.
- The close mesh uses individual fin surfaces and the ray textures from the GLB. The school uses the UV margin above 0.9 on one indexed surface. Both are opaque for the underwater depth pass. Fin UV2 records position across the fan and a region number for tail, dorsal, anal, pelvic, pectoral or adipose. For bluegill the position is measured in ray intervals, so the two dorsal fans can have different spacing. Other species use a fraction of the full fan. Keep the region order in sync with the shader.

| Profile | Lower lip (x, y) | Axis y | Length | Eye centre (x, y) | Rear gill edge x |
| --- | --- | --- | --- | --- | --- |
| Rainbow trout | 11, 163 | 160 | 501 | 50, 149 | 112 |
| Yellow perch | 17, 178 | 155 | 511 | 65, 164 | 150 |
| Chain pickerel | 7, 166 | 155 | 525 | 78, 153 | 145 |
| Largemouth bass | 30, 162 | 160 | 369 | 73, 147 | 143 |
| Black crappie | 18, 150 | 145 | 492 | 68, 146 | 150 |
| Bluegill | 113, 479 | 458 | 1210 | 216, 446 | 424 |

Use the guide illustrations below scaled to 540 pixels wide for trout, perch, pickerel and crappie. The bass uses its separate supplied side view. The bluegill uses the supplied 1400 × 934 illustration at its original scale. The black ear flap extends to x ≈ 460, behind the gill edge. The long pectoral fin points back and up to (677, 453).

On the trout, distinguish the mouth opening from the end of the upper jaw. The upper lip starts at (13, 150.4), the opening closes at (38, 166.6) and the rounded end of the upper jaw reaches x ≈ 60 under the eye. The inner and outer gill plates reach x ≈ 91 and 112. Keep the crease in the shader aligned with the painted edge in the generator.

Check the upper and lower outline at 1% length intervals against an orthographic render. Align each pair at the same lip-to-tail length and horizontal axis. Individual body condition and fin motion will shift some edges.

## Visual references

The [Massachusetts identification guide](https://www.mass.gov/info-details/freshwater-fishes-of-massachusetts) covers the six local species. These links are for visual study. No photo pixels are included in the textures.

| Species | Swimming | Above water | Features to compare |
| --- | --- | --- | --- |
| Rainbow trout | [UC Davis](https://aggiehero.ucdavis.edu/blog/spring-fed-rivers-cold-waters-and-trout) | [FishUSA](https://www.fishusa.com/learn/fly-fishing-things-to-know-for-beginners/) | Silver belly, rose flank, dark freckles and spotted tail |
| Yellow perch | [RJL Photography](https://www.rjlmphoto.com/Wildlife/Fresh-Water-Fish/Yellow-Perch) | [Maryland Biodiversity Project](https://www.marylandbiodiversity.com/species/251) | Tapering bars and warm lower fins |
| Chain pickerel | [Field & Stream](https://www.fieldandstream.com/stories/fishing/freshwater-fishing/pickerel-fishing-complete-guide) | [Maryland Biodiversity Project](https://www.marylandbiodiversity.com/species/228) and [teeth](https://catchthemallnh.blogspot.com/2011/04/fish-9-chain-pickerel.html) | Narrow bill, eye bar and linked olive markings |
| Largemouth bass | [Eric Engbretson](https://www.divephotoguide.com/underwater-photography-special-features/article/photographer-week-eric-engbretson/) | [Fish-Field](https://fishfield.com/species.html) and the private lower-lip grip reference | Broken lateral stripe, broad chin and mouth opening |
| Black crappie | [Pottawattamie Conservation](https://www.pottconservation.com/blog/hardwater_fishing/) | [Maryland Biodiversity Project](https://www.marylandbiodiversity.com/species/260) | Irregular dark patches across silver flanks and fins |
| Bluegill | [PIXNIO](https://pixnio.com/de/tiere/fische/bluegill-fisch-unterwasser) | [FreeTimes line catch](https://blog.hp-improve.com/2009/09/000914.htm) | Dark ear flap, blue cheek and copper breast |

For trout, pickerel and bass, the shader bends the spine behind the gill plate. Skin and fins at the same station rotate together. Keep the snout fixed to the leader or lower-lip grip. The catch instance parameter `stroke` carries phase, lateral amplitude, vertical bow and tail twist. A zero amplitude preserves the original motion for log specimens and other species.

The paired fins fan independently of the travelling body bend. See the [trout station-holding study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10984278/) and [pelvic fin kinematics](https://pubmed.ncbi.nlm.nih.gov/18775930/) for motion references. Beat rates and amplitudes are animation choices.
