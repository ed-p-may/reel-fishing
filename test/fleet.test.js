import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { landFish } from '../src/landing.js'
import { Box3, Group, PerspectiveCamera, Raycaster, Scene, ShaderLib, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { boatWeather } from '../src/boat-finishes.js'
import { boats } from '../src/models.js'
import { fleetTypes, placements, canSail } from '../src/fleet.js'
import { offset, initLake, siteDocks, random, start, depth } from '../src/lake.js'
import { Fishing, castRange } from '../src/fishing.js'
import { jumpTarget } from '../src/swimming.js'

initLake(Buffer.concat(
  ['bowl', 'hills', 'cover', 'sentinel'].map(name => readFileSync('data/' + name + '.bin')),
).buffer)
siteDocks()
const bytes = readFileSync('data/boats.glb')
const { scene } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '',
)
const ash = new Texture()
const fleet = boats(new Scene(), scene, ash)
const open = { x: -150, z: -110 }
const get = kind => fleet.find(b => b.name === kind)

test('each editable hull exports at game scale, with paint and a waterline', () => {
  for (const [kind, spec] of Object.entries(fleetTypes)) {
    const hull = scene.getObjectByName(kind)
    const box = new Box3().setFromObject(hull)
    const size = box.getSize(new Vector3())
    assert.ok(Math.abs(size.x - spec.beam) < 0.22, kind)
    assert.ok(size.z >= spec.length * 0.97 && size.z < spec.length + 1, kind)
    assert.ok(box.min.y < 0 && box.max.y > spec.deck - 0.02, kind)
    hull.traverse(m => {
      if (m.isMesh) assert.ok(m.geometry.attributes.color)
    })
  }
})

test('the installed shader accepts each fleet finish and wet settings stay shared', () => {
  const finishes = new Set()
  scene.traverse(({ material }) => {
    if (!material || ['Matte', 'Glass', 'Fabric'].includes(material.name)) return
    finishes.add(material.name)
    const shader = { ...ShaderLib.standard }
    material.onBeforeCompile(shader)
    if (material.name === 'Carpet') {
      assert.match(shader.fragmentShader, /float pile =/)
      assert.match(shader.vertexShader, /floorPoint = position.xz/)
    } else {
      assert.match(shader.vertexShader, /boatPoint = position/)
      assert.match(shader.fragmentShader, /outgoingLight \+= reflection/)
      if (material.map) assert.match(shader.fragmentShader, /sampledDiffuseColor\.g/)
    }
    assert.ok(material.userData.wetRoughness < material.roughness)
  })
  assert.deepEqual(finishes, new Set([
    'Varnish', 'Hardware', 'Enamel', 'Lacquer', 'Gelcoat', 'Polymer', 'Carpet',
    'Fiberglass', 'Vinyl', 'Upholstery', 'Decking', 'Aluminum',
  ]))
  for (const boat of fleet) {
    const name = boat.name + 'Hull'
    const source = scene.getObjectByName(name)
    const clone = boat.getObjectByName(name)
    source.children.forEach((mesh, i) => {
      assert.equal(clone.children[i].material, mesh.material)
      assert.equal(clone.children[i].geometry, mesh.geometry)
    })
  }
})

test('rain changes shared boat finishes and clearing skies restore dry values', () => {
  const rain = boatWeather(scene)
  const dry = new Map()
  for (const boat of fleet) {
    boat.getObjectByName(boat.name + 'Hull').traverse(({ material }) => {
      if (material) dry.set(material, [material.roughness, material.color.clone()])
    })
  }
  rain(true)
  for (const [material, [roughness, color]] of dry) {
    if (material.name === 'Fabric' || material.transparent) {
      assert.equal(material.roughness, roughness)
      assert.ok(material.color.equals(color))
    } else {
      assert.ok(material.roughness < roughness)
      if (material.name === 'Varnish' || material.name === 'Decking')
        assert.ok(material.color.r < color.r)
    }
  }
  rain(false)
  for (const [material, [roughness, color]] of dry) {
    assert.equal(material.roughness, roughness)
    assert.ok(material.color.equals(color))
  }
})

test('the pontoon has continuous deck support on both boarding paths', () => {
  const hull = scene.getObjectByName('PontoonHull')
  for (const side of [-1, 1]) {
    const ray = new Raycaster(new Vector3(side * 2, 0.89, 0), new Vector3(-side, 0, 0))
    assert.equal(ray.intersectObject(hull).length, 0)
    for (let i = 0; i < 11; i++) {
      ray.set(new Vector3(side * (i + 0.5) * 0.108, 2, 0), new Vector3(0, -1, 0))
      const [hit] = ray.intersectObject(hull)
      assert.equal(hit.object.material.name, 'Decking')
      assert.ok(Math.abs(hit.point.y - fleetTypes.Pontoon.deck) < 0.001)
    }
  }
})

test('the wood finish is shared across wooden parts and follows each board', () => {
  const wood = []
  for (const boat of fleet) {
    boat.traverse(part => {
      if (part.material?.map !== ash) return
      assert.ok(['Row', 'Utility', 'Canoe', 'Pontoon'].includes(boat.name))
      wood.push(part)
      const { uv, position } = part.geometry.attributes
      assert.equal(uv.count, position.count)
      assert.ok(uv.array.every(Number.isFinite))
    })
  }
  assert.equal(wood.length, 12 * 3 + 6 * 2 + 3) // rowboats, canoes and pontoon decks
  assert.equal(new Set(wood.map(part => part.material)).size, 2) // worn deck and varnished members
  assert.ok(wood.every(part => part.material.bumpMap === ash))
  assert.equal(new Set(wood.map(part => part.geometry)).size, 6) // four hulls, oars and paddle
  const boards = get('Row').getObjectByName('RowHull').children
    .find(part => part.material.map === ash).geometry.attributes
  // A point on either end of the same thwart should advance along U, not across the grain.
  const ends = []
  for (let i = 0; i < boards.position.count; i++) {
    const p = new Vector3().fromBufferAttribute(boards.position, i)
    if (Math.abs(p.y - 0.4) < 1e-5 && Math.abs(p.z - 0.045) < 1e-5)
      ends.push([boards.uv.getX(i), boards.uv.getY(i)])
  }
  assert.ok(ends.length >= 2)
  assert.ok(Math.max(...ends.map(x => x[0])) - Math.min(...ends.map(x => x[0])) > 2)
  assert.ok(ends.every(x => Math.abs(x[1] - ends[0][1]) < 1e-4))
})

test('painted hull encloses floorboards and bench ends on both sides', () => {
  const hull = scene.getObjectByName('RowHull')
  for (const side of [-1, 1]) {
    for (const [height, z] of [[0.09, -1.47], [0.09, -1.35], [0.37, -1.19], [0.37, 1.19]]) {
      const ray = new Raycaster(new Vector3(side * 2, height, z), new Vector3(-side, 0, 0))
      assert.equal(ray.intersectObject(hull)[0]?.object.material.name, 'Enamel')
    }
  }
})

for (const kind of ['Row', 'Utility']) test(kind + ' oars clear the hull, deploy and stow', () => {
  const row = get(kind)
  const { details, rig } = row.userData
  const oars = details.children.filter(part => part.isGroup)
  assert.equal(oars.length, 2)
  const hull = scene.getObjectByName(kind + 'Hull')
  const sweep = new Raycaster()
  const checkSweep = () => {
    for (const oar of oars) {
      oar.updateMatrix()
      for (const edge of [-0.07, 0, 0.07]) {
        const from = new Vector3(edge, 1.42, 0).applyMatrix4(oar.matrix)
        const to = new Vector3(edge, 1.82, 0).applyMatrix4(oar.matrix)
        sweep.far = from.distanceTo(to)
        sweep.set(from, to.sub(from).normalize())
        assert.equal(sweep.intersectObject(hull).length, 0, 'blade crossed hull during swing')
      }
    }
  }
  const start = row.position.clone()
  row.position.set(open.x, 0, open.z)
  try {
    const checkStow = () => {
      for (const oar of oars) {
        oar.updateMatrix()
        const blade = new Vector3(0, 1.65, 0).applyMatrix4(oar.matrix)
        assert.ok(Math.abs(blade.x) + 0.078 < 0.51)
        assert.ok(blade.y > 0.4 && blade.y < 0.45)
      }
    }
    checkStow()
    const wet = new Set()
    for (let i = 0; i < 170; i++) {
      rig.update(1 / 60, true, 1, 0, false, j => wet.add(j))
      if (i < 35) checkSweep()
      if (i <= 45) continue
      for (const oar of oars) {
        const { x, y, z } = oar.position
        assert.ok(Math.abs(Math.abs(x) - 0.713) < 1e-5 && y === 0.59 && z === 0.34)
      }
    }
    assert.equal(wet.size, 2)
    if (kind === 'Utility') {
      for (const boost of [true, false]) {
        for (let frame = 0; frame < 30; frame++) {
          rig.update(1 / 60, true, 1, 0, boost)
          checkSweep()
        }
        if (boost) checkStow()
        assert.equal(rig.pose.seat, 1)
      }
    }
    for (let i = 0; i < 20; i++) {
      rig.update(1 / 60, false)
      checkSweep()
    }
    checkStow()
    assert.equal(rig.pose.seat, 1)
  } finally {
    row.position.copy(start)
    rig.stow()
  }
})

test('canoe frames stay inside the shell and the stowed paddle clears the rails', () => {
  const hull = scene.getObjectByName('CanoeHull')
  for (const side of [-1, 1]) {
    for (let rib = -6; rib <= 6; rib++) {
      for (const height of [0.19, 0.28, 0.36]) {
        const ray = new Raycaster(new Vector3(side, height, rib * 0.28), new Vector3(-side, 0, 0))
        assert.equal(ray.intersectObject(hull)[0]?.object.material.name, 'Lacquer')
      }
    }
  }
  const paddle = get('Canoe').userData.details.children.find(part => part.isGroup)
  paddle.updateMatrix()
  for (const offset of [-0.098, 0, 0.098]) {
    const root = new Vector3(offset, 1.42, 0).applyMatrix4(paddle.matrix)
    const end = new Vector3(offset, 1.72, 0).applyMatrix4(paddle.matrix)
    const ray = new Raycaster(root, end.clone().sub(root).normalize(), 0, root.distanceTo(end))
    assert.equal(ray.intersectObject(hull).length, 0)
  }
})

test('bass boat locker lids stay above the carpet and clear the casting stance', () => {
  const hull = scene.getObjectByName('BassHull')
  const deck = fleetTypes.Bass.deck
  const top = (x, z) => new Raycaster(new Vector3(x, 2, z), new Vector3(0, -1, 0)).intersectObject(hull)[0]
  for (const [x, z] of [[0.39, 1.99], [-0.39, 1.99], [0.39, -0.37], [-0.39, -0.37],
    [0, -1.239], [0.155, -1.682], [0.164, -2.164]]) {
    const lid = top(x, z)
    assert.equal(lid.object.material.name, 'Carpet')
    assert.ok(lid.point.y > deck && lid.point.y < deck + 0.01)
  }
  assert.ok(Math.abs(top(0, 0).point.y - deck) < 0.001)
})

test('each deal starts with oars, a single distant fish/ski boat and free piers', () => {
  const rare = new Set()
  for (let seed = 1; seed <= 36; seed++) {
    const berths = placements(random(seed))
    assert.equal(berths.length, 33)
    assert.equal(new Set(berths.map(b => b.dock)).size, 33)
    assert.equal(berths[0].kind, 'Row')
    assert.equal(berths[0].dock, start)
    assert.equal(new Set(berths.map(b => b.kind)).size, 7)
    const dual = berths.filter(b => b.kind === 'Dual')
    assert.equal(dual.length, 1)
    const d = dual[0].dock
    assert.ok(Math.hypot(d.x - start.x, d.z - start.z) >= 580)
    rare.add(d)
    for (const { dock, side, kind } of berths) {
      const boat = get(kind)
      for (let s = 8; s <= 40; s += 0.5)
        assert.ok(canSail(offset(dock, s, side * 2.7), dock.yaw, boat, [boat], 7), kind)
    }
  }
  assert.ok(rare.size > 1)
})

test('ships clear the dock, can be reboarded after jumping and respect their draft', () => {
  for (const boat of fleet) {
    const side = jumpTarget(boat, fleet)
    const reach = Math.hypot(side.x - boat.position.x, side.z - boat.position.z)
    assert.ok(reach > boat.userData.spec.beam / 2 && reach <= 4.35)
    assert.ok(canSail(boat.position, -boat.rotation.y, boat, fleet, 7))
  }
  const kayak = get('Kayak')
  let found = false
  for (let z = -950; z <= 950 && !found; z += 2)
    for (let x = -820; x < 720; x += 2) {
      if (depth(x, z) >= 0.43 || depth(x, z) < 0.30) continue
      if (!canSail({ x, z }, 0, kayak, [kayak], 7)) continue
      assert.ok(!canSail({ x, z }, 0, get('Canoe'), [], 7))
      found = true
      break
    }
  assert.ok(found)
})

test('both blades dip and Lincoln stays seated when the paddle is put away', () => {
  const { rig, details } = get('Kayak').userData
  const hull = scene.getObjectByName('KayakHull')
  const shaft = details.children.find(part => part.isGroup)
  const checkClearance = () => {
    shaft.updateMatrix()
    for (const end of [-1, 1]) {
      for (const edge of [-0.075, 0, 0.075]) {
        const root = new Vector3(edge, edge ? 0.98 * end : 0, 0).applyMatrix4(shaft.matrix)
        const tip = new Vector3(edge, 1.24 * end, 0).applyMatrix4(shaft.matrix)
        const ray = new Raycaster(root, tip.clone().sub(root).normalize(), 0, root.distanceTo(tip))
        assert.equal(ray.intersectObject(hull).length, 0, 'double paddle crossed the kayak')
      }
    }
  }
  checkClearance()
  const dips = new Set()
  for (let i = 0; i < 180; i++) {
    const pose = rig.update(1 / 60, true, 1, 0, false, j => dips.add(j))
    checkClearance()
    if (i < 50) continue
    assert.equal(pose.seat, 1)
    assert.ok(Math.abs(pose.grips[0].distanceTo(pose.grips[1]) - 0.69) < 0.0001)
  }
  assert.equal(dips.size, 2)
  for (let i = 0; i < 35; i++) {
    rig.update(1 / 60, false)
    checkClearance()
  }
  assert.equal(rig.pose.seat, 1)
  assert.equal(rig.pose.driving, 0)
  for (let i = 0; i < 100; i++) {
    rig.update(1 / 60, i < 80, -1, 0, true)
    checkClearance()
  }
  rig.stow()
})

test('same charge gives shorter seated casts, stays outside each bow and agrees with HUD', () => {
  for (const kind of Object.keys(fleetTypes)) {
    const { userData } = get(kind)
    for (const seated of userData.spec.adjustable ? [true, false] : [userData.seated]) {
      const sim = new Fishing({}, () => {})
      sim.press()
      sim.tick(0.68, open)
      sim.release(open, 0, { spec: userData.spec, seated })
      assert.equal(sim.state, 'flight')
      assert.equal(sim.range, castRange(sim.charge, seated))
      assert.ok(sim.landing > userData.spec.length / 2)
      if (seated) assert.ok(sim.range < castRange(sim.charge, false))
    }
  }
})


test('fish/ski carpet meets the standing height and the side treads stay matte', () => {
  const hull = scene.getObjectByName('DualHull')
  for (const side of [-1, 1]) {
    const down = new Vector3(0, -1, 0)
    const [mat] = new Raycaster(new Vector3(side * 0.17, 2, 0), down).intersectObject(hull)
    assert.equal(mat.object.material.name, 'Carpet')
    assert.ok(Math.abs(mat.point.y - fleetTypes.Dual.deck) < 0.01)
    const [tread] = new Raycaster(new Vector3(side * 0.803, 2, 1.237), down).intersectObject(hull)
    assert.equal(tread.object.material.name, 'Fabric')
  }
})

test('fish/ski swivel seat and catch camera track both fishing heights', () => {
  const boat = get('Dual')
  const rig = boat.userData.rig
  const seat = new Box3().setFromObject(boat.getObjectByName('HelmSeat').clone())
  assert.ok(seat.min.z > -0.25 && seat.max.x < 0.27, 'the display must stay on the dash')
  const camera = new PerspectiveCamera(54, 1.6, 0.075, 100)
  const root = new Group()
  root.position.set(open.x, boat.userData.spec.deck, open.z)
  const jaw = new Group()
  root.add(jaw)
  for (const seated of [true, false]) {
    boat.userData.seated = seated
    for (let i = 0; i < 60; i++) rig.update(1 / 60, false)
    assert.equal(rig.pose.seat, +seated)
    assert.equal(boat.getObjectByName('HelmSeat').position.z, seated ? 0 : 0.62)
    const shoulder = seated ? 1.26 : 1.62
    jaw.position.set(-0.16, shoulder, -0.53)
    const landing = landFish(
      new Scene(), { length: 16, range: 3.5, yaw: 0 }, open, { root, jaw },
      { landed() {}, showCatch() {} }, { splash() {} },
      { fish: new Group(), form: { lip: 0 }, animate() {} }, boat,
    )
    for (let i = 0; i < 95; i++) landing.advance(1 / 30)
    landing.update(camera, 3.2)
    camera.updateMatrixWorld()
    const face = root.localToWorld(new Vector3(0, shoulder + 0.1, 0)).project(camera)
    const tail = root.localToWorld(new Vector3(-0.16, shoulder - 0.4, -0.53)).project(camera)
    assert.ok(Math.abs(face.y) < 1 && Math.abs(tail.y) < 1)
  }
})

test('switching boats cannot strand the larger boat in a one-sided collision', () => {
  const a = new Group(), b = new Group()
  a.userData.spec = fleetTypes.Kayak
  b.userData.spec = fleetTypes.Pontoon
  b.position.set(-150, 0, -110)
  for (const yaw of [0, 0.38, Math.PI / 2]) {
    a.rotation.y = -yaw
    for (let gap = 3; gap <= 6; gap += 0.125) {
      a.position.set(-150, 0, -110 + gap)
      const clear = canSail(a.position, yaw, a, [a, b], 7)
      assert.equal(clear, canSail(b.position, 0, b, [a, b], 7))
      if (gap >= 5.5) assert.ok(clear)
      if (gap < 3.5) assert.ok(!clear)
    }
  }
})
