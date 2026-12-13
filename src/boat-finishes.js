import * as T from 'three'

// Short carpet pile. Fade individual flecks once they are smaller than a pixel.
function carpetFinish(shader) {
  shader.vertexShader = 'varying vec2 floorPoint;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nfloorPoint = position.xz;')
  shader.fragmentShader = 'varying vec2 floorPoint;\n' + shader.fragmentShader.replace(
    '#include <map_fragment>', `#include <map_fragment>
      vec3 cell = fract(floor(floorPoint.xyx * 166.0) * vec3(0.1031, 0.1030, 0.0973));
      cell += dot(cell, cell.yzx + 33.33);
      float pile = fract((cell.x + cell.y) * cell.z);
      float fade = 1.0 - smoothstep(0.009, 0.024, length(fwidth(floorPoint)));
      diffuseColor.rgb *= 1.0 + (pile - 0.5) * 0.39 * fade;
      float pathWear = 1.0 - smoothstep(0.06, 0.39, abs(floorPoint.x + 0.125 * sin(6.1 * floorPoint.y)));
      diffuseColor.rgb *= 1.0 - 0.125 * pathWear;`)
}

// The lake has no environment map. Approximate the sky and dark shoreline
// reflected by the clear coat using the same lights as the rest of the lake.
function marineFinish(shader) {
  shader.vertexShader = 'varying vec3 boatPoint;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nboatPoint = position;')
  // Avoid self-shadow stripes across the pale bow at grazing sun angles.
  shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
    #if defined(BOAT_DECK) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vDirectionalShadowCoord[0].z -= 0.00038 * vDirectionalShadowCoord[0].w;
    #endif`)
  shader.fragmentShader = 'varying vec3 boatPoint;\n' + shader.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        #ifdef DECKING
          float pale = sampledDiffuseColor.g;
          diffuseColor.rgb = diffuse * vColor.rgb * vec3(1.1, 0.96, 0.87) * clamp(0.315 + 2.3*(pale-0.27), 0.14, 0.53);
        #else
        // Preserve ash grain after mip filtering.
        diffuseColor.rgb *= vec3(0.73, 0.55, 0.42) * clamp(1.0 + 3.1 * (sampledDiffuseColor.g - 0.27), 0.38, 1.65);
        #endif
      #endif`)
    .replace('#include <opaque_fragment>', `#if NUM_HEMI_LIGHTS > 0
      vec3 eye = normalize(vViewPosition);
      vec3 ray = reflect(-eye, normal);
      float elevation = dot(ray, hemisphereLights[0].direction);
      float sky = smoothstep(0.04, 0.23, elevation);
      float glaze = 1.0 - smoothstep(0.18, 0.36, roughnessFactor);
      float rim = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 4.0);
      vec3 reflection = hemisphereLights[0].skyColor * mix(vec3(0.012, 0.021, 0.023), vec3(0.24, 0.32, 0.4), sky);
      #if NUM_DIR_LIGHTS > 0
        reflection += directionalLights[0].color * 0.32 * pow(max(0.0, dot(ray, directionalLights[0].direction)), 9.0);
      #endif
      // A thin bright line at the horizon is visible on curved, wet edges.
      float horizon = 1.0 - smoothstep(0.0, 0.095, abs(elevation - 0.08));
      reflection += hemisphereLights[0].skyColor * horizon * (0.07 + 0.12 * glaze);
      // The vertex tint already includes shelter under seats and rails.
      #ifdef USE_MAP
        float grain = smoothstep(0.18, 0.48, sampledDiffuseColor.g);
        float polish = 1.0 - smoothstep(0.0, 0.19, abs(elevation - 0.49));
        // A broad satin lobe on the more exposed horizontal members.
        float up = smoothstep(0.68, 0.95, dot(normal, hemisphereLights[0].direction));
        float glint = (1.0 - smoothstep(0.0, 0.14, abs(elevation - 0.36))) * up;
        outgoingLight += hemisphereLights[0].skyColor * vec3(1.0, 0.81, 0.58)
          * glint * (0.017 + 0.047 * glaze) * smoothstep(0.12, 0.76, vColor.r);
        // The wet film reflects a narrower patch of cool overcast sky.
        float film = 1.0 - smoothstep(0.16, 0.25, roughnessFactor);
        outgoingLight += hemisphereLights[0].skyColor * vec3(0.63, 0.78, 1.0)
          * film * glint * glint * (0.018 + 0.045 * grain) * vColor.r;
        reflection += hemisphereLights[0].skyColor * polish * grain * (0.16 + 0.24 * glaze);
        reflection *= smoothstep(0.14, 0.9, vColor.r) * vec3(0.81, 0.47, 0.24);
      #else
        float sheen = smoothstep(0.1, 0.62, rim) * (1.0 - metalnessFactor);
        reflection += hemisphereLights[0].skyColor * sheen * (0.10 + 0.41 * glaze);
        float aboveWater = smoothstep(0.1, 0.33, boatPoint.y);
        // Keep saturated paint visible at grazing angles.
        vec3 tint = mix(clamp(6.0 * vColor.rgb, 0.06, 1.0), diffuseColor.rgb, 2.0 * metalnessFactor);
        #ifdef LACQUER
          // A glossy shell picks up the sky even over dark paint.
          tint = 0.46 * tint + vec3(0.085, 0.092, 0.112);
          reflection += hemisphereLights[0].skyColor * (0.45 + 0.57 * glaze)
            * (1.0 - smoothstep(0.0, 0.085, abs(elevation - 0.29)));
        #endif
        #ifdef VINYL
          float glint = 1.0 - smoothstep(0.0, 0.14, abs(elevation - 0.37));
          reflection += hemisphereLights[0].skyColor * glaze * glint * 1.8;
        #endif
        #ifdef ALUMINUM
          // Broad brushed highlight above a darker, tarnished waterline.
          float tarnish = 0.021 * sin(boatPoint.z*8.4) + 0.008 * sin(boatPoint.z*31.0);
          float waterline = smoothstep(0.036, 0.117, boatPoint.y + tarnish);
          float band = 1.0 - smoothstep(0.0, 0.71, abs(elevation - 0.39));
          float stain = smoothstep(0.035, 0.075, boatPoint.y) * (1.0 - waterline);
          outgoingLight *= vec3(1.0, 0.96, 0.74) * stain + (1.0 - stain);
          float brush = sin(boatPoint.y*437.0 + 0.7*sin(boatPoint.z*11.0));
          outgoingLight *= mix(vec3(0.48, 0.51, 0.42), vec3(1.0), waterline);
          outgoingLight += hemisphereLights[0].skyColor * waterline * (0.021 + band*0.094 + 0.0015*brush);
        #endif
        #ifdef FIBERGLASS
          float grain = sin(17.4*boatPoint.x + 10.5*boatPoint.z) * cos(13.0*boatPoint.z + 28.0*boatPoint.y);
          float polish = 1.0 - smoothstep(0.0, 0.15, abs(elevation - 0.34 + 0.008*grain));
          float edge = 1.0 - smoothstep(0.0, 0.09, abs(boatPoint.y - 0.56));
          float scuff = sin(41.0*boatPoint.x + 4.0*grain) * cos(57.0*boatPoint.z + grain);
          float stepArea = 1.0 - smoothstep(0.13, 0.49, abs(boatPoint.z - 0.68));
          float lockerEdge = smoothstep(2.61, 2.78, boatPoint.z);
          outgoingLight *= 1.0 - edge * (stepArea + lockerEdge) * 0.078 * smoothstep(0.25, 0.98, scuff);
          float film = 1.0 - smoothstep(0.19, 0.285, roughnessFactor);
          float cloud = 1.0 - smoothstep(0.0, 0.092, abs(elevation - 0.5 - grain * 0.014));
          outgoingLight += hemisphereLights[0].skyColor * vec3(0.74, 0.88, 1.0)
            * (0.03 + 0.155 * film) * cloud * aboveWater;
          outgoingLight += hemisphereLights[0].skyColor * (0.056 + 0.093 * glaze) * polish
            * (0.81 + 0.052 * grain) * (0.35 + 0.65 * aboveWater);
        #endif
        #ifdef GELCOAT
          float variation = sin(boatPoint.z * 9.1 + boatPoint.y * 42.0) * cos(boatPoint.z * 15.6);
          float stripe = 1.0 - smoothstep(0.0, 0.046, abs(elevation - 0.27 + 0.04 * variation));
          reflection += hemisphereLights[0].skyColor * (0.48 + 0.39 * variation) * stripe * (1.0 - 0.82 * smoothstep(0.65, 0.94, vColor.g));
          float rub = smoothstep(0.7, 0.95, variation) * (1.0 - smoothstep(0.0, 0.027, abs(boatPoint.y - 0.4)));
          outgoingLight += 0.043 * hemisphereLights[0].skyColor * rub;
        #endif
        #ifdef POLYMER
          // Speckled molded plastic and short scrapes along the rub strip.
          vec3 p = boatPoint;
          outgoingLight -= 0.84 * reflectedLight.directSpecular;
          float mottling = sin(47.0*p.y + 13.0*p.z) * cos(28.0*p.z + 67.0*p.x);
          float scuff = sin(p.y * 151.0 + 0.8 * sin(p.z * 8.2)) * cos(p.z * 32.0 + p.y * 14.0);
          float edge = max(smoothstep(1.32, 1.64, abs(p.z)), 1.0 - smoothstep(0.06, 0.14, p.y));
          float wear = smoothstep(0.71, 0.98, scuff) * edge;
          outgoingLight *= 1.0 + 0.045 * mottling;
          outgoingLight += hemisphereLights[0].skyColor * (vec3(0.039, 0.013, 0.004) * wear + 0.005 * rim);
        #endif
        reflection *= aboveWater * tint;
        outgoingLight = mix(reflectedLight.indirectDiffuse, outgoingLight, 0.65 + 0.35 * aboveWater);
      #endif
      outgoingLight += reflection * (0.043 + 0.105 * glaze + 0.28 * rim + 0.96 * metalnessFactor);
      #endif
      #include <opaque_fragment>`)
}

// Rain darkening is a multiplier in linear color space. Dry roughness comes
// from the export except for enamel and the texture-backed varnish.
const surfaces = {
  Decking: { wetTint: 0.46, wetRoughness: 0.36, define: 'DECKING', deck: true },
  Varnish: { wetTint: 0.19, roughness: 0.265 },
  Enamel: { wetTint: 0.36, roughness: 0.31 },
  Lacquer: { wetTint: 0.36, define: 'LACQUER' },
  Polymer: { wetTint: 0.89, wetRoughness: 0.27, define: 'POLYMER' },
  Gelcoat: { wetTint: 0.58, define: 'GELCOAT' },
  Fiberglass: { wetTint: 0.47, define: 'FIBERGLASS', deck: true },
  Vinyl: { wetTint: 0.56, define: 'VINYL' },
  Upholstery: { wetTint: 0.72, wetRoughness: 0.29, deck: true },
  Carpet: { wetTint: 0.52, wetRoughness: 0.8 },
  Aluminum: { wetRoughness: 0.24, define: 'ALUMINUM' },
  Hardware: { wetRoughness: 0.22 },
}

export function prepareFinishes(library, ash) {
  let varnish
  const finishes = new Map()
  library.traverse(part => {
    if (!part.isMesh) return
    const source = part.material
    if (finishes.has(source)) {
      part.material = finishes.get(source)
      return
    }
    const { name } = source
    if (name === 'Fabric') {
      // The woven seats and matte liners scatter light even when wet.
      part.material = new T.MeshLambertMaterial({ name, vertexColors: true, side: source.side })
    }
    finishes.set(source, part.material)
    const surface = surfaces[name]
    if (!surface) return
    const { wetTint, wetRoughness = 0.16, roughness, define } = surface
    Object.assign(source.userData, { wetTint, wetRoughness })
    if (roughness) source.roughness = roughness
    if (define) source.defines[define] = 1
    if (surface.deck) source.defines.BOAT_DECK = 1
    source.onBeforeCompile = name === 'Carpet' ? carpetFinish : marineFinish
    if (name === 'Varnish' || name === 'Decking') {
      if (name === 'Varnish') varnish = source
      source.map = ash ?? null
      source.bumpMap = source.map
      source.bumpScale = 0.017
    }
  })
  return varnish
}

// Copies share a material. Cache its dry state once, then change it only on transitions.
export function boatWeather(library) {
  const finishes = new Set()
  library.traverse(part => {
    if (!part.isMesh || part.material.transparent || part.material.name === 'Fabric') return
    part.material.userData.dryRoughness = part.material.roughness
    finishes.add(part.material)
  })
  let raining
  return wet => {
    if (wet === raining) return
    raining = wet
    for (const material of finishes) {
      const { wetRoughness = 0.22, dryRoughness, wetTint } = material.userData
      material.roughness = raining ? wetRoughness : dryRoughness
      if (wetTint) material.color.setScalar(raining ? wetTint : 1)
    }
  }
}
