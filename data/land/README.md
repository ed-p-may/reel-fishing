# Shore materials

Godot imports these WebP textures into the Mac app. All sources are from [Poly Haven](https://polyhaven.com/license) under CC0. These are generic surface samples. No private reference photographs are required to build or play.

| Source | Diffuse edge in px | OpenGL normal edge in px |
| --- | ---: | ---: |
| [Brown bark](https://polyhaven.com/a/bark_brown_02) | 1024 | 512 |
| [Grass](https://polyhaven.com/a/grass_ground) | 1024 | 768 |
| [Forest leaves](https://polyhaven.com/a/forest_leaves_02) | 1024 | 768 |
| [Small river rocks](https://polyhaven.com/a/river_small_rocks) | 1024 | 768 |
| [Sandy gravel](https://polyhaven.com/a/sandy_gravel) | 512 | 768 |
| [Lichen rock](https://polyhaven.com/a/lichen_rock) | 512 | — |
| [Stone wall](https://polyhaven.com/a/old_stone_wall) | 768 | — |
| [Slate roof](https://polyhaven.com/a/roof_slates_02) | 768 | — |
| [Asphalt](https://polyhaven.com/a/asphalt_02) | 768 | — |

Keep mipmap generation enabled for grass and forest leaves in [both import paths](../../tools/mac.sh). The ground shader samples these maps in two directions, with irregular offsets and lower contrast at a distance. Check winter banks from across the cove, where the leaf pattern is most visible.

To replace a map, start with the 1K JPEG for the listed channel. Use `cwebp -q 73 -resize N N source.jpg -o name.webp` with the edge length above. For normals use the `-n.webp` suffix and quality 82, except for bark at 73. Match the [shoreline loader](../../godot/Shoreline.cs) and [shader](../../godot/Shore.gdshader) when changing channels. Keep new source images in local scratch space. Check the exported app on Metal.
