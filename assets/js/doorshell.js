// Inner shell of a door for the 124 Spider Abarth, called by carinterior.js.
// scene.gltf has only the painted outer skin. The shell starts on that skin's own boundary loop, so
// the two always meet, and ends on the edge of the trim card: folded edge, flange, a step carrying
// the rubber seal, then the painted box wall. Reference: photos of a bare 2017-2020 driver's door.
// Everything is worked out in car space (metres, x = driver's side, y = up, z = front), doors shut.
import * as THREE from 'three'

const HEIGHTS = { hinges: [0.387, 0.696], boot: 0.486, check: 0.565, latch: 0.61, pocket: 0.435, bumper: 0.70 }
// The upright line both doors turn about. It clears the box wall at both hinges, and lets the skin's front
// edge pass between the fender and the pillar.
export const HINGE_AXIS = { x: 0.793, z: 0.446 }
const PILLAR_Z = 0.5035 // rear face of the hinge pillar (jamb_front)
const MARCH = 0.001
const INSET = 24 // how far the box wall sits inside the skin's edge, in steps of MARCH

const smooth = (a, b, v) => {
  const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// The single open edge of the skin, as an ordered loop of points
function boundaryLoop(mesh, toCar) {
  const position = mesh.geometry.attributes.position
  const index = mesh.geometry.index
  const ids = new Map()
  const points = []
  const welded = []
  for (let i = 0; i < position.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(toCar)
    const key = `${Math.round(p.x * 5000)},${Math.round(p.y * 5000)},${Math.round(p.z * 5000)}`
    if (!ids.has(key)) {
      ids.set(key, points.length)
      points.push(p)
    }
    welded.push(ids.get(key))
  }
  const edges = new Map()
  const count = index ? index.count : position.count
  for (let i = 0; i < count; i += 3) {
    const t = [0, 1, 2].map(k => welded[index ? index.getX(i + k) : i + k])
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue
    for (let k = 0; k < 3; k++) {
      const a = Math.min(t[k], t[(k + 1) % 3])
      const b = Math.max(t[k], t[(k + 1) % 3])
      edges.set(`${a}_${b}`, edges.has(`${a}_${b}`) ? null : [a, b])
    }
  }
  const next = new Map()
  for (const edge of edges.values()) {
    if (!edge) continue
    for (const [a, b] of [edge, [edge[1], edge[0]]]) next.set(a, [...(next.get(a) ?? []), b])
  }
  let best = []
  const seen = new Set()
  for (const start of next.keys()) {
    if (seen.has(start)) continue
    const loop = []
    for (let at = start; at !== undefined; at = next.get(at).find(n => !seen.has(n))) {
      seen.add(at)
      loop.push(points[at])
    }
    if (loop.length > best.length) best = loop
  }
  return best
}

// Lengths along a polyline, and the point at a fraction of it
function measured(points, closed) {
  const list = closed ? [...points, points[0]] : points
  const at = [0]
  for (let i = 1; i < list.length; i++) at.push(at[i - 1] + list[i].distanceTo(list[i - 1]))
  const total = at[at.length - 1]
  return {
    total,
    at,
    point(f) {
      const want = THREE.MathUtils.clamp(f, 0, 1) * total
      let i = 1
      while (i < at.length - 1 && at[i] < want) i++
      const span = at[i] - at[i - 1]
      return list[i - 1].clone().lerp(list[i], span > 0 ? (want - at[i - 1]) / span : 0)
    }
  }
}

// `cardPath(edge, f)` gives a point on the trim card's outline: edges 0 rear (going up), 1 top (going
// forward), 2 front (going down), 3 bottom (going back).
// Returns { meshes, links }: meshes hang on the door; links join it to the pillar (see poseLinks).
export function buildDoorShell({ side, skin, toCar, cardPath, materials }) {
  // ---- Stations along the skin's edge ---------------------------------------
  let loop = boundaryLoop(skin, toCar)
  const area = loop.reduce((sum, p, i) => {
    const q = loop[(i + 1) % loop.length]
    return sum + p.z * q.y - q.z * p.y
  }, 0)
  if (area > 0) loop.reverse() // up the rear, forward along the top, down the front, back underneath
  const nearest = target => loop.reduce((best, p, i) => {
    const d = Math.hypot(p.y - target[0], p.z - target[1])
    return d < best[0] ? [d, i] : best
  }, [Infinity, 0])[1]
  const first = nearest([0.287, -0.300])
  loop = [...loop.slice(first), ...loop.slice(0, first)]
  const corners = [0, nearest([0.838, -0.712]), nearest([0.822, 0.409]), nearest([0.274, 0.417]), loop.length]

  const stations = [] // { p: point on the skin, q: matching point on the card }
  const ring = [...loop, loop[0]]
  for (let edge = 0; edge < 4; edge++) {
    const line = measured(ring.slice(corners[edge], corners[edge + 1] + 1), false)
    const card = measured(Array.from({ length: 401 }, (_, i) => cardPath(edge, i / 400)), false)
    const marks = line.at.filter((d, i) => i === 0 || (line.total - d > 0.001 && d - line.at[i - 1] > 0.0008))
    const all = []
    marks.forEach((d, i) => {
      const end = marks[i + 1] ?? line.total
      const parts = Math.max(1, Math.ceil((end - d) / 0.007))
      for (let k = 0; k < parts; k++) all.push(d + ((end - d) * k) / parts)
    })
    for (const d of all) stations.push({ edge, p: line.point(d / line.total), q: card.point(d / line.total) })
  }
  const N = stations.length

  // ---- The edge again, further and further inside ---------------------------
  // Moved in small steps and evened out after each, which rounds the corners like pressed steel
  const whole = measured(stations.map(s => s.p), true)
  const M = 600
  let current = Array.from({ length: M }, (_, i) => whole.point(i / M))
  const marched = [current]
  for (let s = 0; s < INSET; s++) {
    const moved = current.map((p, i) => {
      const a = current[(i + M - 2) % M]
      const b = current[(i + 2) % M]
      const length = Math.hypot(b.y - a.y, b.z - a.z) || 1
      return new THREE.Vector3(p.x, p.y - ((b.z - a.z) / length) * MARCH, p.z + ((b.y - a.y) / length) * MARCH)
    })
    current = moved.map((p, i) => p.clone().multiplyScalar(0.5)
      .addScaledVector(moved[(i + M - 1) % M], 0.25)
      .addScaledVector(moved[(i + 1) % M], 0.25))
    marched.push(current)
  }
  const inside = (i, inset) => {
    const at = (whole.at[i] / whole.total) * M
    const c = Math.floor(at)
    const s = Math.min(Math.floor(inset), INSET - 1)
    const pick = layer => layer[c % M].clone().lerp(layer[(c + 1) % M], at - c)
    return pick(marched[s]).lerp(pick(marched[s + 1]), inset - s)
  }

  // ---- Cross-section ----------------------------------------------------------
  // [mm in from the skin's edge, mm deep]; negative depths count back from the trim card
  const SECTION = [
    [0.4, 1.4], [1.6, 2.6], [4, 3.2], [9.5, 4.2], [11.5, 6], [12.8, 10], [13.4, 24], [14.4, 27.5], [17, 29],
    [19.4, 30.4], [20.8, 34], [21.1, 39], [23.2, -26], [23.6, -20], [24, -17]
  ]
  const WALL = [12, 13] // rows bounding the flat box wall
  const SEAL = 9
  const rows = [stations.map(s => s.p.clone())]
  stations.forEach((s, i) => {
    // 1 where the edge faces up: there the shell stays flat, just under the window seals
    const a = inside((i + N - 1) % N, 3)
    const b = inside((i + 1) % N, 3)
    s.top = smooth(0.62, 0.93, (b.z - a.z) / (Math.hypot(b.y - a.y, b.z - a.z) || 1))
    s.depth = Math.abs(s.p.x) - s.q.x
  })
  // Neighbouring stations agree on how flat they are
  for (let pass = 0; pass < 6; pass++) {
    const old = stations.map(s => s.top)
    stations.forEach((s, i) => { s.top = (old[(i + N - 1) % N] + 2 * old[i] + old[(i + 1) % N]) / 4 })
  }
  for (const [inset, deep] of SECTION) {
    rows.push(stations.map((s, i) => {
      const squeeze = Math.min(1, s.depth / 0.110)
      const d = deep > 0 ? (deep / 1000) * squeeze : s.depth + (deep / 1000) * squeeze
      const at = inside(i, inset).lerp(inside(i, Math.min(inset, 2.5)), s.top)
      return new THREE.Vector3(side * (Math.abs(s.p.x) - d), at.y, at.z)
    }))
  }
  rows.push(stations.map(s => new THREE.Vector3(side * (s.q.x + 0.011), s.q.y, s.q.z)))

  const meshes = []
  const keep = (mesh, name) => {
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    meshes.push(mesh)
    return mesh
  }
  const positions = new Float32Array(rows.length * N * 3)
  rows.forEach((row, r) => row.forEach((p, i) => p.toArray(positions, (r * N + i) * 3)))
  const painted = []
  const rubber = []
  for (let r = 0; r < rows.length - 1; r++) {
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      const [a, b, c, d] = [r * N + i, r * N + j, (r + 1) * N + i, (r + 1) * N + j]
      const list = stations[i].top > 0.5 && r > 2 ? rubber : painted
      list.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
    }
  }
  const surface = new THREE.BufferGeometry()
  surface.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  surface.setIndex([...painted, ...rubber])
  surface.computeVertexNormals()
  for (const [index, material, name] of [[painted, materials.paint, 'door_shell'], [rubber, materials.rubber, 'door_shell_top']]) {
    const part = new THREE.BufferGeometry()
    part.setAttribute('position', surface.attributes.position)
    part.setAttribute('normal', surface.attributes.normal)
    part.setIndex(index)
    keep(new THREE.Mesh(part, material), name)
  }

  // ---- Seal on the step ---------------------------------------------------------
  const sealed = []
  for (let k = 0; k < N; k++) {
    // Starts in the middle of the top, so the open run is in one piece
    const i = (k + Math.round((stations.findIndex(s => s.edge === 1) + stations.findIndex(s => s.edge === 2)) / 2)) % N
    if (stations[i].top > 0.55) continue
    const p = rows[SEAL][i].clone()
    p.x -= side * 0.002
    if (!sealed.length || sealed[sealed.length - 1].distanceTo(p) > 0.018) sealed.push(p)
  }
  keep(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sealed), 260, 0.0048, 12, false), materials.rubber), 'door_seal')

  // ---- Fittings on the box wall ---------------------------------------------------
  // Frame lying on the wall: y up along the edge, z out of the wall, `cabin` = +1 or -1 along x
  function onWall(edge, y, deep) {
    let i = 0
    stations.forEach((s, k) => {
      if (s.edge === edge && Math.abs(rows[WALL[0]][k].y - y) < Math.abs(rows[WALL[0]][i].y - y) || stations[i].edge !== edge) i = k
    })
    const from = rows[WALL[0]][i]
    const to = rows[WALL[1]][i]
    const across = to.clone().sub(from)
    const origin = from.clone().addScaledVector(across, (Math.abs(stations[i].p.x) - deep - Math.abs(from.x)) / (Math.abs(to.x) - Math.abs(from.x)))
    across.normalize()
    const up = rows[WALL[0]][(i + 3) % N].clone().sub(rows[WALL[0]][(i + N - 3) % N])
    if (up.y < 0) up.negate()
    up.addScaledVector(across, -up.dot(across)).normalize()
    const out = new THREE.Vector3().crossVectors(across, up)
    if (Math.sign(out.z) !== (edge === 0 ? -1 : 1)) out.negate()
    const x = new THREE.Vector3().crossVectors(up, out)
    const frame = new THREE.Group()
    frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, out))
    frame.position.copy(origin)
    return { frame, cabin: Math.sign(x.dot(across)) }
  }
  const slab = (w, h, r, thick) => {
    const shape = new THREE.Shape()
    const [x, y] = [w / 2, h / 2]
    shape.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0)
      .lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2)
      .lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI)
      .lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5)
    return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 2, curveSegments: 10 })
  }
  const disc = (r, thick) => new THREE.CylinderGeometry(r * 0.9, r, thick, 32).rotateX(Math.PI / 2).translate(0, 0, thick / 2)
  const put = (frame, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    frame.add(mesh)
    return mesh
  }

  // Latch: open towards the cabin, with the claw that grips the striker, and its three screws
  const latch = onWall(0, HEIGHTS.latch, 0.075)
  put(latch.frame, slab(0.070, 0.019, 0.0085, 0.0008), materials.metal, latch.cabin * 0.010)
  put(latch.frame, slab(0.064, 0.013, 0.0060, 0.0008), materials.dark, latch.cabin * 0.010, 0, 0.0009)
  put(latch.frame, slab(0.012, 0.011, 0.0035, 0.0022), materials.brass, latch.cabin * -0.012, 0, 0.0010)
  for (const [x, y] of [[-0.006, 0.026], [-0.006, -0.026], [-0.026, -0.022]]) {
    put(latch.frame, disc(0.0058, 0.0022), materials.dark, latch.cabin * x, y)
  }
  keep(latch.frame, 'door_latch')
  // Rubber pocket that rides on the pillar wedge
  const pocket = onWall(0, HEIGHTS.pocket, 0.080)
  put(pocket.frame, slab(0.046, 0.062, 0.008, 0.0040), materials.rubber)
  put(pocket.frame, slab(0.034, 0.050, 0.005, 0.0006), materials.dark, 0, 0, 0.0044)
  keep(pocket.frame, 'door_pocket')
  const bumper = onWall(0, HEIGHTS.bumper, 0.095)
  put(bumper.frame, disc(0.0085, 0.010), materials.rubber)
  keep(bumper.frame, 'door_bumper')

  // Hinge end: two hinges, wiring boot and check strap. The far ends sit on the pillar.
  const links = []
  const link = (name, height, x, geometry, material, lift, pillarX = x) => {
    const wall = onWall(2, height, Math.abs(rows[0][corners[2]].x) - x)
    const near = wall.frame.position.clone()
    near.z += lift
    near.x = side * x
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = true
    links.push({ mesh, door: near, body: new THREE.Vector3(side * pillarX, near.y, PILLAR_Z) })
    return wall
  }
  for (const height of HEIGHTS.hinges) {
    // The arm is fixed to the pillar and ends on the axis, so it stands still. It leans inwards, clear of the skin's edge when open
    const wall = link('door_hinge_arm', height, HINGE_AXIS.x, slab(0.009, 0.044, 0.003, 1), materials.paint, 0, 0.768)
    const arm = links[links.length - 1]
    arm.door.z = HINGE_AXIS.z
    put(wall.frame, slab(0.034, 0.100, 0.006, 0.0040), materials.paint, wall.cabin * 0.018)
    for (const y of [-0.040, 0.040]) put(wall.frame, disc(0.0070, 0.0050), materials.metal, wall.cabin * 0.024, y, 0.0045)
    keep(wall.frame, 'door_hinge')
    // Pin upright on the axis, held by an ear of the door's half above and below the arm
    const knuckle = new THREE.Group()
    knuckle.position.copy(arm.door)
    put(knuckle, new THREE.CylinderGeometry(0.0055, 0.0055, 0.057, 24), materials.paint).name = 'door_hinge_pin'
    const reach = Math.max(0.004, HINGE_AXIS.z - wall.frame.position.z + 0.004)
    for (const y of [-0.0255, 0.0255]) put(knuckle, slab(0.034, 0.006, 0.002, reach), materials.paint, -side * 0.0115, y, -reach)
    keep(knuckle, 'door_hinge_knuckle')
  }
  const strap = link('door_check_strap', HEIGHTS.check, 0.735, slab(0.006, 0.020, 0.0025, 1), materials.dark, -0.004)
  put(strap.frame, slab(0.026, 0.046, 0.006, 0.0028), materials.rubber)
  keep(strap.frame, 'door_check')
  const ribs = Array.from({ length: 61 }, (_, i) => new THREE.Vector2(0.0125 + 0.0022 * Math.cos((i / 60) * Math.PI * 2 * 10), i / 60))
  const boot = link('door_wiring_boot', HEIGHTS.boot, 0.720, new THREE.LatheGeometry(ribs, 28).rotateX(Math.PI / 2), materials.rubber, -0.002)
  put(boot.frame, disc(0.021, 0.0050), materials.rubber)
  keep(boot.frame, 'door_boot')

  return { meshes, links }
}

// Stretch the hinge arms, strap and boot between the pillar and wherever the door is now.
// `pivot` hangs in the same space as the links; `rest` is its position with the door shut.
export function poseLinks(links, pivot) {
  const point = new THREE.Vector3()
  for (const { mesh, door, body } of links) {
    point.copy(door).sub(pivot.position).applyQuaternion(pivot.quaternion).add(pivot.position)
    const length = point.distanceTo(body)
    mesh.position.copy(body)
    mesh.rotation.set(0, Math.atan2(point.x - body.x, point.z - body.z), 0)
    mesh.scale.set(1, 1, length)
  }
}
