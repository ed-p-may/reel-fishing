import * as T from 'three'
import ash from '../data/materials/ash.webp'
import bark from '../data/land/bark_brown_02.webp'
import barkNormal from '../data/land/bark_brown_02-n.webp'
import stone from '../data/land/old_stone_wall.webp'
import shingles from '../data/land/roof_slates_02.webp'
import turfNormal from '../data/land/grass_ground-n.webp'
import turf from '../data/land/grass_ground.webp'
import duffNormal from '../data/land/forest_leaves_02-n.webp'
import duff from '../data/land/forest_leaves_02.webp'
import washNormal from '../data/land/river_small_rocks-n.webp'
import wash from '../data/land/river_small_rocks.webp'
import sandNormal from '../data/land/sandy_gravel-n.webp'
import sand from '../data/land/sandy_gravel.webp'
import pavement from '../data/land/asphalt_02.webp'
import lichen from '../data/land/lichen_rock.webp'

// Both ground normals use only their horizontal components. Sharing a
// sampler keeps the survey and underwater shadows within 16 texture units.
function groundNormals(turf, duff) {
  const { width, height } = turf.image
  if (width !== duff.image.width || height !== duff.image.height)
    throw new Error('Grass and forest-floor normal maps must have the same dimensions')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  function pixels(map) {
    ctx.drawImage(map.image, 0, 0)
    return ctx.getImageData(0, 0, width, height).data
  }
  const data = pixels(turf), floor = pixels(duff)
  for (let i = 0; i < data.length; i += 4) {
    data[i + 2] = floor[i]
    data[i + 3] = floor[i + 1]
  }
  // Upload raw bytes so alpha is independent of the other components.
  const map = new T.DataTexture(new Uint8Array(data.buffer), width, height)
  map.flipY = map.generateMipmaps = true
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = turf.anisotropy
  map.needsUpdate = true
  return map
}

// esbuild embeds the WebP files as data URLs, including in the file:// build.
export async function landscapeMaps() {
  const loader = new T.TextureLoader()
  const files = {
    ash,
    bark,
    barkNormal,
    turfNormal,
    duffNormal,
    sandNormal,
    washNormal,
    stone,
    shingles,
    turf,
    duff,
    wash,
    sand,
    pavement,
    lichen,
  }
  const maps = {}
  await Promise.all(
    Object.entries(files).map(async ([key, url]) => {
      const map = await loader.loadAsync(url)
      map.wrapS = map.wrapT = key === 'ash' ? T.MirroredRepeatWrapping : T.RepeatWrapping
      map.anisotropy = ['turf', 'duff', 'sand', 'wash'].includes(key) ? 12 : 4
      if (!key.endsWith('Normal')) map.colorSpace = T.SRGBColorSpace
      maps[key] = map
    }),
  )
  maps.groundNormal = groundNormals(maps.turfNormal, maps.duffNormal)
  delete maps.turfNormal
  delete maps.duffNormal
  return maps
}
