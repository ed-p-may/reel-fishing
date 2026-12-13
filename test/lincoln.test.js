import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Group, Scene, Vector3, Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { docks, offset } from '../src/lake.js'
import { landingPose } from '../src/landing.js'
import { rowingRig } from '../src/motion.js'
import { lincoln } from '../src/models.js'

const bytes = await readFile(new URL('../data/lincoln.glb', import.meta.url))
// Node has no browser image decoder. Resolve the actual embedded PNG
// and check its header here. Chrome exercises decoding and UV placement.
function modelLoader() {
  return new GLTFLoader().register((parser) => ({
    name: 'embedded skin test',
    async loadTexture(index) {
      const { textures, images } = parser.json
      const source = images[textures[index].source]
      assert.equal(source.mimeType, 'image/png')
      const png = Buffer.from(await parser.getDependency('bufferView', source.bufferView))
      assert.equal(png.readUInt32BE(0), 0x89504e47)
      return new Texture({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) })
    },
  }))
}

async function load() {
  return (
    await modelLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      '',
    )
  ).scene
}

test('exported outfit has normalized skinning and functional expressions', async () => {
  const model = await load()
  // The runtime sleeve drivers must start on the exported joint pivots.
  // A stale export can still pass a constant-length motion test.
  for (const side of ['L', 'R']) {
    const pivot = (name) => model.getObjectByName(name + side).getWorldPosition(new Vector3())
    const shoulder = pivot('Upper')
    assert.ok(Math.abs(shoulder.y - 1.342) < 1e-5)
    assert.ok(Math.abs(shoulder.distanceTo(pivot('Fore')) - 0.376) < 1e-5)
  }
  const skin = model.getObjectByName('Complexion')
  assert.ok(skin.material.map.image.width >= 512 && skin.material.map.image.height >= 512)
  const uv = skin.geometry.attributes.uv
  assert.equal(uv.count, skin.geometry.attributes.position.count)
  assert.ok(uv.array.every((value) => value >= 0 && value <= 1))
  const indices = skin.geometry.index
  for (let i = 0; i < indices.count; i += 3) {
    const u = [0, 1, 2].map((j) => uv.getX(indices.getX(i + j)))
    assert.ok(Math.max(...u) - Math.min(...u) < 0.5, 'triangle crosses the skin texture seam')
  }
  const materials = new Set()
  model.traverse((mesh) => {
    if (!mesh.isMesh) return
    assert.ok(mesh.isSkinnedMesh, mesh.name)
    assert.ok(!materials.has(mesh.material), mesh.name)
    materials.add(mesh.material)
    const { position, skinWeight, skinIndex } = mesh.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(skinIndex.array.every((i) => i < mesh.skeleton.bones.length))
    for (let i = 0; i < position.count; i++) {
      const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i)
      assert.ok(Math.abs(sum - 1) < 1e-4, mesh.name)
    }
  })
  for (const [name, key] of [
    ['Complexion', 'Smile'],
    ['SmileDetail', 'Smile'],
    ['Eyes', 'Smile'],
    ['SleeveL', 'Flex'],
    ['SleeveR', 'Flex'],
    ['Eyes', 'Blink'],
    ['Eyes', 'Look'],
  ]) {
    const part = model.getObjectByName(name)
    const index = part.morphTargetDictionary[key]
    assert.ok(Number.isInteger(index), key)
    assert.ok(part.geometry.morphAttributes.position[index].array.some((v) => Math.abs(v) > 0.001))
  }
})

async function character(month) {
  // Only the sweatshirt lettering needs a 2D canvas.
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ fillText() {}, strokeText() {} }) }),
  }
  try {
    const scene = new Scene()
    const player = lincoln(scene, month, await load())
    const part = (name) => scene.getObjectByName(name)
    return { player, part }
  } finally {
    delete globalThis.document
  }
}

test('catch pose keeps each finger on the wrist and changing hats preserves the grin', async () => {
  for (const month of [1, 7]) {
    const { player, part } = await character(month)
    const hat = part(month === 1 ? 'Beanie' : 'LakeCap')
    assert.ok(hat.visible && !part('Fringe').visible)
    player.animate(
      1,
      0,
      0,
      0,
      { swimming: false, wet: 0, water: 0 },
      { state: 'caught', length: 19, elapsed: 3 },
      0.04,
      null,
      0,
      { reach: 1, lift: 1, hold: 1 },
    )
    player.toggleHat()
    assert.ok(!hat.visible && part('Fringe').visible)
    assert.ok(part('Complexion').morphTargetInfluences[0] > 0.8)
    const eyes = part('Eyes')
    assert.ok(eyes.morphTargetInfluences[eyes.morphTargetDictionary.Smile] > 0.75)
    const wrist = part('WristL').getWorldPosition(new Vector3())
    for (let i = 0; i < 4; i++) {
      const base = part('Base' + i).getWorldPosition(new Vector3())
      const tip = part('Tip' + i).getWorldPosition(new Vector3())
      assert.ok(base.distanceTo(wrist) < 0.09 && tip.distanceTo(base) < 0.04)
      assert.ok(tip.distanceTo(player.jaw.getWorldPosition(new Vector3())) < 0.085)
    }
  }
})

function pose(player, t, motion, wet = 0) {
  const pace = motion.pace
  player.animate(
    t,
    pace * Math.sin(t),
    0,
    0,
    { swimming: false, wet, water: 0 },
    { state: 'idle', elapsed: 2 },
    1 / 60,
    null,
    pace,
    null,
    t,
    motion,
  )
}

test('joggers stay joined at the waist and dry together through pace changes', async () => {
  const { player, part } = await character(1)
  const legs = [part('JoggerL'), part('JoggerR')]
  // Pair the centre seam by bind coordinates, independent of export order.
  const [left, right] = legs.map((mesh) => {
    const pos = mesh.geometry.attributes.position
    const edge = new Map()
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) < 1e-6) edge.set([pos.getY(i), pos.getZ(i)].join(','), i)
    }
    return edge
  })
  assert.ok(left.size > 2 && left.size === right.size)
  for (const [i, pace] of [0, 0.5, 1, 1, 0.5, 0].entries()) {
    const wet = i < 3 ? 1 : 0
    pose(player, i * 0.63, { pace }, wet)
    player.root.updateMatrixWorld(true)
    for (const mesh of legs) assert.equal(mesh.material.color.r < 1, !!wet)
    for (const [key, index] of left) {
      assert.ok(right.has(key))
      const a = legs[0].getVertexPosition(index, new Vector3())
      const b = legs[1].getVertexPosition(right.get(key), new Vector3())
      assert.ok(a.distanceTo(b) < 0.0001, 'seat seam separated')
    }
  }
})

for (const sprint of [0, 1]) {
  const gaitName = sprint ? 'sprinting' : 'jogging'
  test(
    gaitName + ' preserves leg lengths and alternates grounded support with flight',
    async () => {
      const { player, part } = await character(1)
      const at = (name) => part(name).getWorldPosition(new Vector3())
      pose(player, 0, { pace: 0 })
      const standing = at('Pelvis').y
      let lengths
      let airborne = false
      for (let i = 0; i < 120; i++) {
        pose(player, (i * Math.PI) / 30, { pace: 1, sprint })
        if (i < 60) continue
        const current = ['L', 'R'].flatMap((side) => {
          const knee = at('Shin' + side)
          return [knee.distanceTo(at('Thigh' + side)), knee.distanceTo(at('Boot' + side))]
        })
        lengths ??= current
        for (const [index, n] of current.entries())
          assert.ok(Math.abs(n - lengths[index]) < 0.002, 'leg changed length in swing')
        assert.ok(standing - at('Pelvis').y < 0.08, 'hips collapsed during the stride')
        if (i % 30 === 0) {
          const foot = player.shoes[i === 60 ? 1 : 0]
          assert.ok(
            Math.abs(foot.getWorldPosition(new Vector3()).y - 0.101) < 0.005,
            'missing foot contact',
          )
        }
        const heights = player.shoes.flatMap((ankle) =>
          [-0.18, 0.084].map((z) => ankle.localToWorld(new Vector3(0, -0.094, z)).y),
        )
        assert.ok(Math.min(...heights) > -0.006)
        if (Math.min(...heights) > 0.025) airborne = true
      }
      assert.ok(airborne)
    },
  )
}

for (const craft of ['skiff', 'canoe port', 'canoe starboard']) {
  test(craft + ' hands stay on the grips and wrists ease through transitions', async () => {
    const { player, part } = await character(1)
    const canoe = craft !== 'skiff'
    const boat = new Group()
    if (canoe) {
      const point = offset(docks[0], 8, craft === 'canoe port' ? -2.55 : 2.55)
      boat.rotation.y = -docks[0].yaw
      boat.position.set(point.x, 0, point.z)
    }
    const shafts = Array.from({ length: canoe ? 1 : 2 }, () => new Group())
    const rig = rowingRig(boat, shafts, canoe)
    const previous = []
    let time = 0
    function advance(frames, aboard, travel = 0, steer = 0, boost = false) {
      for (let frame = 0; frame < frames; frame++) {
        const rowing = rig.update(1 / 60, aboard, travel, steer, boost)
        time += 1 / 60
        pose(player, time, { rowing, pace: 0 })
        for (const [i, name] of ['WristL', 'WristR'].entries()) {
          const palm = part(name).parent
          if (previous[i])
            assert.ok(previous[i].angleTo(palm.quaternion) < 0.31, name + ' snapped at ' + time)
          previous[i] = palm.quaternion.clone()
          if (rowing.reach < 1) continue
          const grip = palm.localToWorld(
            i ? new Vector3(-0.005, -0.003, -0.065) : new Vector3(0, 0, -0.067),
          )
          grip.y += 0.41
          assert.ok(grip.distanceTo(rowing.grips[i]) < 0.003, name + ' missed handle')
        }
      }
    }
    advance(195, true, 1)
    assert.equal(rig.pose.reach, 1)
    if (canoe) assert.equal(rig.pose.axes[0].x < 0, craft === 'canoe port')
    advance(55, true, -1)
    advance(36, true, 0, -1)
    advance(43, true, 1, 0, true)
    advance(60, true, 1)
    advance(22, false)
    assert.equal(rig.pose.seat, 0)
  })
}

test('Lincoln’s arm lengths stay consistent as the elbows change direction', async () => {
  const { player, part } = await character(1)
  const position = (name) => part(name).getWorldPosition(new Vector3())
  function lengths() {
    return ['L', 'R'].flatMap((side) => {
      const elbow = position('Fore' + side)
      return [
        elbow.distanceTo(position('Upper' + side)),
        elbow.distanceTo(position('Wrist' + side)),
      ]
    })
  }
  pose(player, 0, { pace: 0 })
  const rest = lengths()
  const sleeve = part('SleeveL')
  const flex = new Set()
  assert.ok(rest[0] > rest[1] && rest[2] > rest[3])
  const rig = rowingRig(new Group(), [new Group()], true)
  function checkLengths(frame) {
    flex.add(Math.round(sleeve.morphTargetInfluences[sleeve.morphTargetDictionary.Flex] * 10))
    for (const [i, n] of lengths().entries()) {
      assert.ok(
        Math.abs(n - rest[i]) < 0.002,
        'arm segment ' + i + ' changed length at frame ' + frame,
      )
    }
  }
  for (let frame = 0; frame < 240; frame++) {
    if (frame < 60) pose(player, (frame * Math.PI) / 30, { pace: 1 })
    else pose(player, frame / 60, { pace: 0, rowing: rig.update(1 / 60, true, 1) })
    checkLengths(frame)
  }
  for (const caught of [false, true]) {
    let lastElbow
    for (let frame = 0; frame <= 180; frame++) {
      const t = frame / 60
      player.animate(
        t,
        0,
        caught ? 0 : Math.sin((Math.PI * frame) / 180),
        0,
        { swimming: false, wet: 0, water: 0 },
        { state: caught ? 'caught' : 'charge', elapsed: t, length: 17 },
        1 / 60,
        null,
        0,
        caught ? landingPose(t) : null,
      )
      checkLengths(frame)
      const elbow = position('ForeL')
      if (lastElbow) assert.ok(elbow.distanceTo(lastElbow) < 0.05, 'abrupt elbow movement')
      lastElbow = elbow
    }
  }
  assert.ok(flex.size >= 3, 'the fabric should bunch as the arm bends')
})

test('breaststroke mirrors the sweep, lifts to breathe, tucks both heels and glides', async () => {
  const { player, part } = await character(7)
  const point = name => part(name).getWorldPosition(new Vector3())
  function stroke(phase, effort = 1) {
    player.animate(phase * 1.8, 0, 0, 0,
      { swimming: true, wet: 1, water: 6, depth: 0, phase, effort },
      { state: 'idle', elapsed: 1 }, 1 / 60, null, 0)
    return { head: point('Head'), wrist: point('WristL'), foot: point('BootL'), hip: point('Pelvis') }
  }
  let elbow
  for (let i = 0; i <= 180; i++) {
    const { wrist, foot } = stroke(i / 180)
    for (const [left, right] of [[wrist, point('WristR')], [foot, point('BootR')]]) {
      assert.ok(left.distanceTo(right.setX(-right.x)) < 0.01)
    }
    const next = point('ForeL')
    if (elbow) assert.ok(next.distanceTo(elbow) < 0.08, 'elbow jump at ' + i)
    elbow = next
    assert.ok(Math.abs(next.distanceTo(wrist) - 0.299) < 0.003, 'stretch at ' + i)
    assert.ok(foot.y < -0.2, 'ankle rises too far at ' + i)
    if (i >= 75 && i <= 130) {
      player.root.updateMatrixWorld(true)
      const vertex = new Vector3()
      for (const name of ['LeatherL', 'LeatherR']) {
        const boot = part(name)
        for (let j = 0; j < boot.geometry.attributes.position.count; j++) {
          boot.getVertexPosition(j, vertex).applyMatrix4(boot.matrixWorld)
          assert.ok(vertex.y < -0.14, 'boot breaks the submerged recovery at ' + i)
        }
      }
    }
  }
  const glide = stroke(0.9)
  assert.ok(glide.wrist.z < glide.head.z - 0.3)
  // The boot toes point back along the shins on the glide.
  for (const ankle of player.shoes) {
    const toe = ankle.localToWorld(new Vector3(0, 0, -0.18))
    const shin = ankle.parent.getWorldPosition(new Vector3())
    const at = ankle.getWorldPosition(new Vector3())
    assert.ok(toe.sub(at).normalize().dot(at.sub(shin).normalize()) > 0.93)
  }
  assert.ok(stroke(0.22).wrist.x < -0.48)
  assert.ok(stroke(0.36).head.y > glide.head.y + 0.18)
  const tuck = stroke(0.54)
  assert.ok(tuck.foot.distanceTo(tuck.hip) < glide.foot.distanceTo(glide.hip) - 0.24)
  assert.ok(stroke(0.61).foot.x < glide.foot.x - 0.16)
  const idle = stroke(0, 0)
  assert.ok(idle.head.y > 0.1 && idle.wrist.y > -0.24 && idle.wrist.y < 0)
  assert.ok(idle.foot.distanceTo(idle.hip) < 0.7)
  assert.ok(stroke(0.25, 0).wrist.x < idle.wrist.x - 0.08)
  assert.ok(part('SwimHand').visible && !part('HandR').visible)
  pose(player, 0, { pace: 0 })
  assert.ok(!part('SwimHand').visible && part('HandR').visible)
})
