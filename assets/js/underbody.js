// Underbody of the 124 Spider Abarth & the view from below. Called by carmodel.js once scene.gltf is in the scene.
//
// Seen from below, nearly everything here is pressed sheet, so each panel is a height field cut to an
// outline: stamp() takes a function giving the signed distance to the outline (negative = metal) and
// the height of the surface at any (x, z), and returns a mesh. The differential, links, arms, brakes &
// exhaust tips are solids in suspension_abarth.sculta.
//
// Axes are the car's: x = driver's side (+), y = up, z = front (+), metres.
// Plan positions were traced from a straight-up photo of the whole underside, scaled on the wheel centres.
import * as THREE from 'three'
import { addPins } from './softtop.js'

const { clamp, lerp } = THREE.MathUtils
const smooth = (from, to, v) => {
  const t = clamp((v - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

// Room above the floor is set by the cabin: its floor is at y 0.184, and only the hollow under the
// centre console (|x| < 0.083) goes higher. Keep every pressing under these.
const FLOOR_Y = 0.152
const CABIN_LIMIT_Y = 0.180
const SLOT_HALF_WIDTH = 0.078

// ============================================================================
// 2D outlines (x, z) as signed distances
// ============================================================================
function polygon(points) {
  const n = points.length
  return (x, z) => {
    let best = Infinity
    let inside = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, az] = points[i]
      const [bx, bz] = points[j]
      const ex = bx - ax
      const ez = bz - az
      const wx = x - ax
      const wz = z - az
      const t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez || 1), 0, 1)
      const dx = wx - ex * t
      const dz = wz - ez * t
      best = Math.min(best, dx * dx + dz * dz)
      if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best)
  }
}

// Replaces each corner with a curve that starts r away from it
function rounded(points, r, steps = 4) {
  const out = []
  const n = points.length
  for (let i = 0; i < n; i++) {
    const p = points[i]
    const a = points[(i + n - 1) % n]
    const b = points[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1])
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const ta = Math.min(r, la * 0.45) / la
    const tb = Math.min(r, lb * 0.45) / lb
    const s = [p[0] + (a[0] - p[0]) * ta, p[1] + (a[1] - p[1]) * ta]
    const e = [p[0] + (b[0] - p[0]) * tb, p[1] + (b[1] - p[1]) * tb]
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const u = 1 - t
      out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]])
    }
  }
  return out
}

// Closed outline from its driver's-side half, listed from one end of the centreline to the other
const mirrored = half => [...half, ...half.filter(p => p[0] !== 0).reverse().map(([x, z]) => [-x, z])]

// Band of varying half-width along a path of [x, z, halfWidth, ...values]. stroke.at() also gives the
// values blended to the nearest point on the path.
function stroke(stations) {
  const near = (x, z) => {
    let best = Infinity
    let seg = 0
    let along = 0
    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i]
      const b = stations[i + 1]
      const ex = b[0] - a[0]
      const ez = b[1] - a[1]
      const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1)
      const d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) - lerp(a[2], b[2], t)
      if (d < best) {
        best = d
        seg = i
        along = t
      }
    }
    return [best, seg, along]
  }
  const band = (x, z) => near(x, z)[0]
  band.at = (x, z, k = 3) => {
    const [d, seg, t] = near(x, z)
    return [d, lerp(stations[seg][k], stations[seg + 1][k], t)]
  }
  return band
}

const disc = (cx, cz, r) => (x, z) => Math.hypot(x - cx, z - cz) - r
const slot = (ax, az, bx, bz, r) => stroke([[ax, az, r], [bx, bz, r]])
const union = (...shapes) => (x, z) => Math.min(...shapes.map(s => s(x, z)))
const without = (shape, ...holes) => (x, z) => Math.max(shape(x, z), ...holes.map(h => -h(x, z)))

// 0 outside an embossed area, 1 once e inside its edge
const emboss = (d, e) => smooth(0, -e, d)
// Height gained where a pressing's edge rolls up over the last r of its width
const rolled = (d, r, h) => {
  if (d <= -r) return 0
  const t = clamp((d + r) / r, 0, 1)
  return h * (1 - Math.sqrt(Math.max(0, 1 - t * t)))
}

// Height of the floor pan. Things bolted to it stay below this.
const floorY = (() => {
  // Reinforcing rail each side, running back & outward from the wide brace to the jacking pad
  const rail = stroke([[0.452, 0.34, 0.030], [0.462, 0.05, 0.033], [0.505, -0.40, 0.034], [0.520, -0.62, 0.036]])
  const tunnelEdge = z => 0.140 + 0.165 * smooth(0.02, 0.34, z) + 0.05 * smooth(0.40, 0.62, z)
  const dimpleRows = [0.33, 0.155, 0.0, -0.17, -0.305]
  return (x, z) => {
    const ax = Math.abs(x)
    let y = FLOOR_Y
    // Tunnel: flares toward the gearbox, then one deep slot under the console
    const edge = tunnelEdge(z)
    y += (CABIN_LIMIT_Y - FLOOR_Y) * smooth(edge, edge - 0.05, ax)
    if (z < 0.47) y += 0.20 * smooth(SLOT_HALF_WIDTH, SLOT_HALF_WIDTH - 0.010, ax)
    // Rounded lip where the floor folds into the tunnel
    y -= 0.0035 * smooth(0.035, 0.0, Math.abs(ax - edge - 0.012))
    // Reinforcing rails & the parallel swages between them and the sill
    y -= 0.013 * emboss(rail(ax, z), 0.010) * smooth(0.36, 0.30, z)
    const outer = smooth(0.545, 0.555, ax) * smooth(0.638, 0.628, ax)
    y -= 0.004 * outer * smooth(0.56, 0.52, z) * smooth(-0.60, -0.56, z)
    y += 0.0035 * smooth(0.012, 0.0, Math.abs(ax - 0.634))
    // Sill flange
    y -= 0.007 * smooth(0.640, 0.648, ax) * smooth(0.708, 0.700, ax)
    for (const dz of dimpleRows) y += 0.003 * smooth(0.010, 0.006, Math.hypot(ax - 0.668, z - dz))
    // Shallow round embosses
    for (const dz of [0.45, -0.22]) {
      const r = Math.hypot(ax - 0.590, z - dz)
      y += 0.0045 * smooth(0.050, 0.042, r)
    }
    // Cross swages
    const inner = smooth(edge + 0.02, edge + 0.04, ax) * smooth(0.45, 0.43, ax)
    for (const dz of [-0.525, -0.545]) y -= 0.003 * inner * smooth(0.007, 0.0, Math.abs(z - dz))
    for (const dx of [0.265, 0.405]) {
      y -= 0.003 * smooth(0.008, 0.0, Math.abs(ax - dx)) * smooth(-0.05, -0.09, z) * smooth(-0.50, -0.46, z)
    }
    // Front edge folds up to the toe board
    y += 0.075 * smooth(0.565, 0.655, z) * smooth(0.52, 0.47, ax)
    return y
  }
})()

// ============================================================================
// Height field -> mesh
// ============================================================================
function stamp({ box: [x0, x1, z0, z1], cell, shape, height, wall = 0.003 }) {
  const nx = Math.ceil((x1 - x0) / cell)
  const nz = Math.ceil((z1 - z0) / cell)
  const dist = new Float32Array((nx + 1) * (nz + 1))
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) dist[j * (nx + 1) + i] = shape(x0 + i * cell, z0 + j * cell)
  }
  const position = []
  const index = []
  const rim = []
  const corner = new Int32Array(dist.length).fill(-1)
  const crossings = new Map()
  const addVertex = (x, z, d) => position.push(x, height(x, z, d), z) / 3 - 1
  const cornerVertex = (i, j) => {
    const k = j * (nx + 1) + i
    if (corner[k] < 0) corner[k] = addVertex(x0 + i * cell, z0 + j * cell, dist[k])
    return corner[k]
  }
  const crossing = (ia, ja, ib, jb) => {
    const ka = ja * (nx + 1) + ia
    const kb = jb * (nx + 1) + ib
    const key = Math.min(ka, kb) * 2 + (ja === jb ? 0 : 1)
    if (!crossings.has(key)) {
      const t = dist[ka] / (dist[ka] - dist[kb])
      crossings.set(key, addVertex(x0 + (ia + (ib - ia) * t) * cell, z0 + (ja + (jb - ja) * t) * cell, 0))
    }
    return crossings.get(key)
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const ring = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      const inside = ring.map(([a, b]) => dist[b * (nx + 1) + a] < 0)
      if (!inside.includes(true)) continue
      const face = []
      const exits = []
      for (let c = 0; c < 4; c++) {
        const [a, b] = ring[c]
        const [e, f] = ring[(c + 1) % 4]
        if (inside[c]) face.push(cornerVertex(a, b))
        if (inside[c] !== inside[(c + 1) % 4]) {
          if (inside[c]) exits.push(face.length)
          face.push(crossing(a, b, e, f))
        }
      }
      for (let k = 1; k < face.length - 1; k++) index.push(face[0], face[k], face[k + 1])
      for (const k of exits) rim.push(face[k], face[(k + 1) % face.length])
    }
  }
  const surface = new THREE.BufferGeometry()
  surface.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  surface.setIndex(index)
  surface.computeVertexNormals()
  const normal = Array.from(surface.attributes.normal.array)
  // The cut edge, with its own vertices so it shades as an edge
  if (wall > 0) {
    for (let k = 0; k < rim.length; k += 2) {
      const [a, b] = [rim[k] * 3, rim[k + 1] * 3]
      const nxn = position[b + 2] - position[a + 2]
      const nzn = position[a] - position[b]
      const len = Math.hypot(nxn, nzn) || 1
      const first = position.length / 3
      for (const p of [a, b]) {
        const [px, py, pz] = [position[p], position[p + 1], position[p + 2]]
        position.push(px, py, pz, px, py + wall, pz)
        for (let s = 0; s < 2; s++) normal.push(-nxn / len, 0, -nzn / len)
      }
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3)
    }
  }
  const uv = []
  for (let k = 0; k < position.length; k += 3) uv.push(position[k] + position[k + 1] * 0.7, position[k + 2] + position[k + 1] * 0.5)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
}

// Round or oval pipe through stations of { at: [x, y, z], r: [across, up], tint }
function pipe(stations, { steps = 14, sides = 28 } = {}) {
  const curve = new THREE.CatmullRomCurve3(stations.map(s => new THREE.Vector3(...s.at)), false, 'centripetal')
  const count = (stations.length - 1) * steps
  const position = []
  const normal = []
  const colour = []
  const uv = []
  const index = []
  const p = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const across = new THREE.Vector3()
  const up = new THREE.Vector3()
  const tint = new THREE.Color()
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const k = Math.min(Math.floor(t * (stations.length - 1)), stations.length - 2)
    const f = t * (stations.length - 1) - k
    const [a, b] = [stations[k], stations[k + 1]]
    const [ra, rb] = [a.r, b.r]
    const rx = lerp(ra[0], rb[0], f)
    const ry = lerp(ra[1], rb[1], f)
    curve.getPoint(t, p)
    curve.getTangent(t, tangent)
    across.set(tangent.z, 0, -tangent.x).normalize()
    up.crossVectors(tangent, across).normalize()
    tint.set(a.tint ?? 0xffffff).lerp(new THREE.Color(b.tint ?? 0xffffff), f)
    for (let s = 0; s <= sides; s++) {
      const ang = (s / sides) * Math.PI * 2
      const [c, d] = [Math.cos(ang), Math.sin(ang)]
      position.push(
        p.x + across.x * c * rx + up.x * d * ry,
        p.y + across.y * c * rx + up.y * d * ry,
        p.z + across.z * c * rx + up.z * d * ry
      )
      const n = new THREE.Vector3().addScaledVector(across, c / rx).addScaledVector(up, d / ry).normalize()
      normal.push(n.x, n.y, n.z)
      colour.push(tint.r, tint.g, tint.b)
      uv.push(s / sides, t * 4)
      if (i < count && s < sides) {
        const o = i * (sides + 1) + s
        index.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
}

// ============================================================================
// Finishes
// ============================================================================
function grainTexture(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = clamp(paint(x, y), 0, 255)
      image.data.set([v, v, v, 255], (y * size + x) * 4)
    }
  }
  ctx.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

// Repeating smooth noise, built from a few whole-number waves so it tiles
function softNoise(size, seed) {
  const waves = Array.from({ length: 14 }, (_, i) => {
    const r = k => ((Math.sin((seed + i) * 127.1 + k * 311.7) * 43758.5453) % 1 + 1) % 1
    return [Math.round((r(1) - 0.5) * 14), Math.round((r(2) - 0.5) * 14), r(3) * 6.283, 0.4 + r(4)]
  })
  return (x, y) => waves.reduce((sum, [a, b, p, w]) =>
    sum + w * Math.sin(((a * x + b * y) / size) * 6.283 + p), 0) / waves.length
}

function buildMaterials(envMap) {
  const speck = Array.from({ length: 256 * 256 }, () => Math.random())
  const blotch = softNoise(256, 5)
  const grain = grainTexture(256, (x, y) => 128 + 70 * (speck[y * 256 + x] - 0.5) + 60 * (speck[(y >> 1) * 256 + (x >> 1)] - 0.5))
  grain.repeat.set(9, 9)
  const dust = grainTexture(256, (x, y) => 226 + 38 * blotch(x, y) + 26 * (speck[y * 256 + x] - 0.5))
  const brushed = grainTexture(256, (x, y) => 240 + 9 * blotch(x, y) + 16 * (speck[y * 256 + x] - 0.5))
  brushed.colorSpace = THREE.SRGBColorSpace
  brushed.repeat.set(1.7, 1.7)
  dust.colorSpace = THREE.SRGBColorSpace
  dust.repeat.set(1.7, 1.7)
  const dimples = grainTexture(64, (x, y) => {
    const row = Math.floor(y / 16)
    const u = ((x + (row % 2) * 8) % 16) - 7.5
    const v = (y % 16) - 7.5
    return 90 + 165 * Math.max(0, 1 - Math.hypot(u, v) / 8)
  })
  dimples.repeat.set(36, 36)
  // The room's lights are overhead, which leaves downward faces reflecting its dark floor: turn it over
  const envMapRotation = new THREE.Euler(Math.PI, 0, 0)
  const make = (name, params) => new THREE.MeshStandardMaterial({
    name, side: THREE.DoubleSide, envMap, envMapRotation, ...params
  })
  return {
    floor: make('ub_floor', { color: 0x2b2d30, roughness: 0.62, metalness: 0.0, map: dust, bumpMap: grain, bumpScale: 0.9, envMapIntensity: 0.55 }),
    pan: make('ub_pan', { color: 0x202225, roughness: 0.7, metalness: 0.0, map: dust, bumpMap: grain, bumpScale: 0.6, envMapIntensity: 0.4 }),
    plastic: make('ub_plastic', { color: 0x232529, roughness: 0.58, metalness: 0.0, map: dust, bumpMap: grain, bumpScale: 0.35, envMapIntensity: 0.6 }),
    tray: make('ub_tray', { color: 0x34363a, roughness: 0.66, metalness: 0.0, map: dust, bumpMap: grain, bumpScale: 0.35, envMapIntensity: 0.55 }),
    frame: make('ub_frame', { color: 0x191b1e, roughness: 0.42, metalness: 0.15, map: dust, bumpMap: grain, bumpScale: 0.25, envMapIntensity: 0.9 }),
    alloy: make('ub_alloy', { color: 0x9d998f, roughness: 0.5, metalness: 0.7, map: brushed, envMapIntensity: 0.95 }),
    foil: make('ub_foil', { color: 0xa3a29c, roughness: 0.38, metalness: 0.85, bumpMap: dimples, bumpScale: 1.6, envMapIntensity: 0.9 }),
    cast: make('ub_cast', { color: 0xa3a4a4, roughness: 0.55, metalness: 0.62, map: brushed, bumpMap: grain, bumpScale: 0.5, envMapIntensity: 0.9 }),
    sump: make('ub_sump', { color: 0x4a4e52, roughness: 0.5, metalness: 0.45, map: dust, envMapIntensity: 0.8 }),
    steel: make('ub_stainless', { color: 0xffffff, vertexColors: true, roughness: 0.36, metalness: 0.84, envMapIntensity: 1.1 }),
    silencer: make('ub_silencer', { color: 0xb3a88f, roughness: 0.38, metalness: 0.82, map: brushed, envMapIntensity: 1.05 }),
    zinc: make('ub_zinc', { color: 0xa6a8a5, roughness: 0.4, metalness: 0.7, envMapIntensity: 1.0 }),
    line: make('ub_line', { color: 0x1c1e20, roughness: 0.4, metalness: 0.2, envMapIntensity: 0.9 }),
    rust: make('ub_rust', { color: 0x6b4e36, roughness: 0.72, metalness: 0.35, map: dust, bumpMap: grain, bumpScale: 0.7, envMapIntensity: 0.6 }),
    dark: new THREE.MeshBasicMaterial({ name: 'ub_hole', color: 0x050505 })
  }
}

// ============================================================================
export function setupUnderbody({
  scene, camera, controls, renderer, loader, carRoot, carExterior, rubyEnvMap
}) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const mat = buildMaterials(rubyEnvMap)
  const under = new THREE.Group()
  under.name = 'underbody'
  carRoot.add(under)

  // Parts of the rear subframe & exhaust open the info cards that carmodel.js already has for them
  const cardMeshes = { rear_suspension: [], abarth_exhaust: [], front_suspension: [] }

  function add(name, geometry, material, card) {
    const mesh = new THREE.Mesh(geometry, card ? material.clone() : material)
    mesh.name = `ub_${name}`
    mesh.castShadow = true
    mesh.receiveShadow = true
    if (plate) plate.meshes.push(mesh)
    under.add(mesh)
    if (card) cardMeshes[card].push(mesh)
    return mesh
  }

  // Covers that come off while the car is up. Everything added inside `build` belongs to the cover, its
  // bolts included. `set` is the button that takes it off; it drops, then leaves toward `away` (x, z).
  const plates = []
  let plate = null
  function cover(name, set, away, build) {
    plate = { name, set, away, meshes: [], node: new THREE.Group(), heads: [], off: false, t: 0, wait: 0 }
    plates.push(plate)
    build()
    plate = null
  }

  // Fasteners, grouped so each kind is one draw call
  const fasteners = []
  const bolt = (x, y, z, r = 0.009, finish = 'zinc') => fasteners.push({ x, y, z, r, finish, hex: true, plate })
  const plug = (x, y, z, r = 0.011, finish = 'line') => fasteners.push({ x, y, z, r, finish, hex: false, plate })
  const hole = (x, y, z, r = 0.007) => fasteners.push({ x, y: y - 0.0006, z, r, finish: 'dark', hex: false, flat: true, plate })

  trimStockUnderside()
  buildFloor()
  buildFront()
  buildTunnelBraces()
  buildGearbox()
  buildRearFrame()
  buildRearPanels()
  buildExhaust()
  buildLines()
  buildFasteners()
  preparePlates()
  linkInfoCards()
  const covers = setupPlates()
  setupUnderView()

  // ==========================================================================
  // Stock mesh: one flat plate closed the whole underside. Keep only its wheel wells.
  // ==========================================================================
  function trimStockUnderside() {
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const toCar = new THREE.Matrix4()
    carRoot.updateMatrixWorld(true)
    carExterior.traverse(mesh => {
      if (!mesh.isMesh || !mesh.name.startsWith('bottom01_black')) return
      toCar.copy(carRoot.matrixWorld).invert().multiply(mesh.matrixWorld)
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      const p = geometry.attributes.position
      const keep = []
      for (let i = 0; i < p.count; i += 3) {
        v.forEach((q, k) => q.fromBufferAttribute(p, i + k).applyMatrix4(toCar))
        const zs = v.map(q => q.z)
        // The wheel well walls next to the cabin run down to the sill, closing the ends of the rockers
        const wellWall = Math.max(...zs) - Math.min(...zs) < 0.03 && Math.abs(v[0].x) > 0.58 &&
          (Math.abs(zs[0] - 0.817) < 0.02 || Math.abs(zs[0] + 0.750) < 0.02) &&
          Math.max(v[0].y, v[1].y, v[2].y) - Math.min(v[0].y, v[1].y, v[2].y) > 0.03
        const low = Math.max(v[0].y, v[1].y, v[2].y) < 0.31 && !wellWall
        const spanX = Math.max(v[0].x, v[1].x, v[2].x) - Math.min(v[0].x, v[1].x, v[2].x)
        const inner = spanX < 0.03 && Math.abs(v[0].x) < 0.64
        if (!low && !inner) keep.push(i, i + 1, i + 2)
      }
      geometry.setIndex(keep)
      mesh.geometry = geometry
    })
  }

  // The cabin floor runs straight across the tunnel, hidden by the console. Open it there, inside the
  // console only, so the tunnel has depth from below. These meshes arrive late, hence the retry.
  const slotDone = new Set()
  function openCabinSlot() {
    const targets = []
    carRoot.traverse(mesh => {
      if (mesh.isMesh && !slotDone.has(mesh.uuid) &&
        (mesh.name.startsWith('interior_part07') || mesh.name === 'console_body')) targets.push(mesh)
    })
    for (const mesh of targets) {
      slotDone.add(mesh.uuid)
      const toCar = carRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
      const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
      const names = Object.keys(source.attributes)
      const out = Object.fromEntries(names.map(n => [n, []]))
      const p = source.attributes.position
      const q = new THREE.Vector3()
      const emit = tri => {
        for (const n of names) {
          const { array, itemSize } = source.attributes[n]
          for (const { from, weights } of tri) {
            for (let c = 0; c < itemSize; c++) {
              out[n].push(weights.reduce((s, w, k) => s + w * array[(from + k) * itemSize + c], 0))
            }
          }
        }
      }
      let changed = false
      for (let i = 0; i < p.count; i += 3) {
        const at = [0, 1, 2].map(k => q.fromBufferAttribute(p, i + k).applyMatrix4(toCar).toArray())
        const ring = [0, 1, 2].map(k => ({ from: i, weights: [0, 1, 2].map(m => (m === k ? 1 : 0)), x: at[k][0] }))
        const xs = at.map(a => a[0])
        const flatLow = at.every(a => a[1] < 0.2) && Math.max(...at.map(a => a[1])) - Math.min(...at.map(a => a[1])) < 0.01
        const zs = at.map(a => a[2])
        if (!flatLow || Math.min(...xs) >= SLOT_HALF_WIDTH || Math.max(...xs) <= -SLOT_HALF_WIDTH ||
          Math.min(...zs) > 0.5 || Math.max(...zs) < -0.72) {
          emit(ring)
          continue
        }
        changed = true
        for (const side of [1, -1]) {
          const kept = []
          for (let k = 0; k < 3; k++) {
            const [a, b] = [ring[k], ring[(k + 1) % 3]]
            const [da, db] = [a.x * side - SLOT_HALF_WIDTH, b.x * side - SLOT_HALF_WIDTH]
            if (da >= 0) kept.push(a)
            if (da * db < 0) {
              const t = da / (da - db)
              kept.push({ from: i, weights: a.weights.map((w, m) => lerp(w, b.weights[m], t)) })
            }
          }
          for (let k = 1; k < kept.length - 1; k++) emit([kept[0], kept[k], kept[k + 1]])
        }
      }
      if (!changed) continue
      const geometry = new THREE.BufferGeometry()
      for (const n of names) {
        geometry.setAttribute(n, new THREE.Float32BufferAttribute(out[n], source.attributes[n].itemSize))
      }
      mesh.geometry = geometry
    }
  }

  // ==========================================================================
  // Floor pan, tunnel & sill flanges
  // ==========================================================================
  function buildFloor() {
    const outline = polygon(mirrored([
      [0, 0.655], [0.34, 0.655], [0.485, 0.64], [0.500, 0.805], [0.740, 0.805], [0.740, 0.60], [0.742, -0.60], [0.700, -0.735], [0.62, -0.765], [0, -0.765]
    ]))
    add('floor', stamp({ box: [-0.75, 0.75, -0.77, 0.815], cell: 0.0075, shape: outline, height: floorY, wall: 0.02 }), mat.floor)

    for (const s of [1, -1]) {
      // Holes along the reinforcing rails, jacking slots in the sill flange
      for (const [x, z] of [[0.466, 0.10], [0.482, -0.12], [0.501, -0.33], [0.512, -0.50]]) hole(s * x, floorY(x, z), z, 0.0075)
      for (const z of [-0.415, 0.52]) {
        add(`jack_slot_pad`, stamp({
          box: [s * 0.665 - 0.03, s * 0.665 + 0.03, z - 0.035, z + 0.035], cell: 0.004,
          shape: polygon(rounded([[s * 0.665 - 0.024, z - 0.032], [s * 0.665 + 0.024, z - 0.032], [s * 0.665 + 0.024, z + 0.032], [s * 0.665 - 0.024, z + 0.032]], 0.006)),
          height: () => FLOOR_Y - 0.0085
        }), mat.zinc)
        const mark = add('jack_slot', stamp({
          box: [s * 0.665 - 0.02, s * 0.665 + 0.02, z - 0.025, z + 0.025], cell: 0.003,
          shape: slot(s * 0.665, z - 0.009, s * 0.665, z + 0.009, 0.0085), height: () => FLOOR_Y - 0.0092, wall: 0
        }), mat.dark)
        mark.castShadow = false
      }
      // Jacking pads: bare zinc blocks ahead of the rear wheels & behind the front ones
      for (const [x, z] of [[0.518, -0.635], [0.548, 0.605]]) {
        add('jack_pad', stamp({
          box: [s * x - 0.06, s * x + 0.06, z - 0.07, z + 0.07], cell: 0.005,
          shape: polygon(rounded([[s * x - 0.034, z - 0.05], [s * x + 0.034, z - 0.05], [s * x + 0.034, z + 0.05], [s * x - 0.034, z + 0.05]], 0.016)),
          height: (px, pz, d) => 0.128 + rolled(d, 0.018, 0.024) + 0.004 * emboss(Math.hypot(px - s * x, pz - z) - 0.018, 0.005)
        }), mat.zinc)
      }
      buildSill(s)
      plug(s * 0.62, FLOOR_Y - 0.004, -0.52, 0.010, 'zinc')
      plug(s * 0.38, FLOOR_Y, 0.02, 0.009)
      plug(s * 0.36, FLOOR_Y, -0.33, 0.009)
    }
  }

  // Body-coloured underside of the sill, with its drain & jacking notches
  function buildSill(s) {
    let paint = null
    carExterior.traverse(o => {
      if (o.isMesh && o.name.startsWith('body_border_part01')) paint = o.material
    })
    if (!paint) return
    const notches = [[0.33, 0.52], [-0.028, 0.028], [-0.445, -0.390]].map(([a, b]) => polygon(rounded([[s * 0.752, a], [s * 0.792, a - 0.008], [s * 0.792, b + 0.008], [s * 0.752, b]], 0.008)))
    const depth = (x, z) => Math.min(...notches.map(n => n(x, z)))
    add('sill', stamp({
      box: [Math.min(s * 0.70, s * 0.85), Math.max(s * 0.70, s * 0.85), -0.76, 0.81], cell: 0.007, wall: 0,
      shape: polygon([[s * 0.728, 0.80], [s * 0.828, 0.80], [s * 0.826, 0.20], [s * 0.826, -0.40], [s * 0.838, -0.75], [s * 0.728, -0.70]]),
      height: (x, z) => 0.166 + 0.022 * emboss(depth(x, z), 0.007)
    }), paint)
  }

  // ==========================================================================
  // Undertray, front subframe, alloy engine plate & wheelhouse roofs
  // ==========================================================================
  function buildFront() {
    cover('undertray', 'front', [0, 1], () => {
      // Black plastic undertray from the bumper back to the subframe
      const tray = polygon(rounded(mirrored([
        [0, 1.955], [0.30, 1.940], [0.50, 1.890], [0.65, 1.800], [0.750, 1.690], [0.785, 1.610],
        [0.700, 1.600], [0.585, 1.545], [0.470, 1.440], [0.420, 1.435], [0.385, 1.375], [0.30, 1.375],
        [0.255, 1.350], [0.215, 1.350], [0.180, 1.330], [0.090, 1.345], [0, 1.345]
      ]), 0.018))
      const ridge = stroke([[0.35, 1.90, 0.002], [0.355, 1.80, 0.002], [0.330, 1.77, 0.002], [0.365, 1.68, 0.002], [0.365, 1.56, 0.002], [0.335, 1.50, 0.002], [0.335, 1.40, 0.002]])
      const slats = [[0.50, 1.60, 1.73], [0.55, 1.62, 1.73], [0.60, 1.65, 1.73]].map(([x, a, b]) => slot(x, a, x, b, 0.0035))
      const trayY = (x, z, d) => {
        const ax = Math.abs(x)
        let y = 0.170 - 0.012 * smooth(1.90, 1.45, z) + 0.032 * smooth(0.56, 0.74, ax)
        y += 0.004 * emboss(ridge(ax, z) - 0.006, 0.006)
        y += 0.004 * smooth(1.838, 1.832, z) * smooth(0.33, 0.30, ax) // step across the front
        y += 0.004 * smooth(0.006, 0.0, Math.abs(z - 1.86)) * smooth(0.31, 0.28, ax)
        for (const s of slats) y -= 0.0045 * emboss(s(ax, z) - 0.006, 0.006)
        y -= 0.004 * emboss(stroke([[0.40, 1.48, 0.003], [0.425, 1.62, 0.003]])(ax, z) - 0.005, 0.005)
        return y + rolled(d, 0.012, 0.010)
      }
      const traySlots = [slot(-0.028, 1.412, -0.018, 1.412, 0.011), slot(0.015, 1.412, 0.025, 1.412, 0.009), slot(0.062, 1.412, 0.072, 1.412, 0.011)]
      add('undertray', stamp({
        box: [-0.81, 0.81, 1.32, 1.96], cell: 0.007, height: trayY,
        shape: without(tray, ...traySlots, disc(-0.30, 1.605, 0.014))
      }), mat.tray)
      for (const [x, z] of [[0.62, 1.79], [0.52, 1.88], [0.36, 1.925], [0.75, 1.64], [0.70, 1.72]]) {
        for (const s of [1, -1]) plug(s * x, trayY(x, z, -1), z, 0.008)
      }
      for (const [x, z] of [[0.095, 1.735], [-0.035, 1.735], [-0.09, 1.485], [0.14, 1.48]]) hole(x, trayY(x, z, -1), z, 0.005)
      // Maker's label
      add('label', stamp({
        box: [-0.06, 0.12, 1.92, 1.96], cell: 0.006, height: () => 0.1665, wall: 0,
        shape: polygon([[-0.045, 1.930], [0.105, 1.930], [0.105, 1.952], [-0.045, 1.952]])
      }), mat.zinc)
    })

    // Black pressed-steel subframe: a cross-member ahead of the sump and a rail down each side
    const frame = polygon(rounded(mirrored([
      [0, 1.372], [0.09, 1.376], [0.17, 1.352], [0.235, 1.360], [0.33, 1.385], [0.375, 1.350], [0.360, 1.255],
      [0.398, 1.235], [0.398, 1.175], [0.350, 1.160], [0.335, 1.050], [0.340, 0.940], [0.392, 0.905], [0.398, 0.835],
      [0.345, 0.790], [0.300, 0.770], [0.270, 0.820], [0.245, 1.000], [0.235, 1.150], [0.150, 1.235], [0, 1.255]
    ]), 0.016))
    const frameY = (x, z, d) => 0.158 + rolled(d, 0.014, 0.022) +
      0.005 * emboss(disc(Math.abs(x) - 0.230, z - 1.285, 0.034)(0, 0), 0.006)
    add('front_subframe', stamp({ box: [-0.42, 0.42, 0.75, 1.40], cell: 0.006, shape: frame, height: frameY, wall: 0.045 }), mat.frame, 'front_suspension')
    for (const s of [1, -1]) {
      bolt(s * 0.212, 0.157, 1.292, 0.015)
      bolt(s * 0.295, 0.157, 1.272, 0.012)
      bolt(s * 0.305, 0.157, 0.880, 0.015)
      bolt(s * 0.332, 0.157, 0.820, 0.015)
      for (const [x, z] of [[0.325, 1.205], [0.30, 1.225], [0.29, 1.165], [0.305, 1.12], [0.318, 1.00], [0.265, 1.255]]) hole(s * x, 0.158, z, 0.0065)
      // Outrigger from the subframe's rear mount back to the floor rail
      add('outrigger', stamp({
        box: [Math.min(s * 0.24, s * 0.52), Math.max(s * 0.24, s * 0.52), 0.58, 0.86], cell: 0.007,
        shape: polygon(rounded([[s * 0.27, 0.80], [s * 0.36, 0.845], [s * 0.41, 0.79], [s * 0.50, 0.70], [s * 0.50, 0.60], [s * 0.40, 0.60], [s * 0.33, 0.69], [s * 0.27, 0.73]], 0.02)),
        height: (x, z, d) => 0.168 + rolled(d, 0.018, 0.03), wall: 0.05
      }), mat.frame)
      bolt(s * 0.428, 0.167, 0.655, 0.015)
      hole(s * 0.40, 0.168, 0.73, 0.009)
    }

    // Carries each front wheel well's rear wall inward to the corner of the floor, up to the footwell
    for (const s of [1, -1]) add('well_corner', new THREE.PlaneGeometry(0.108, 0.160).translate(s * 0.542, 0.242, 0.802), mat.pan)

    cover('engine_plate', 'front', [0, 0.6], () => {
      // Alloy plate bolted under the sump, dished in the middle, with a window on the driver's side
      const plate = polygon(rounded([
        [0.020, 1.305], [0.060, 1.283], [0.120, 1.272], [0.180, 1.247], [0.215, 1.226], [0.252, 1.222], [0.252, 1.180],
        [0.300, 1.090], [0.325, 1.055], [0.325, 1.020], [0.300, 0.985], [0.298, 0.805], [0.240, 0.800], [0.205, 0.752], [0.180, 0.800],
        [-0.120, 0.800], [-0.150, 0.752], [-0.180, 0.800], [-0.275, 0.800], [-0.285, 0.860], [-0.265, 0.950], [-0.268, 1.020],
        [-0.300, 1.070], [-0.300, 1.085], [-0.228, 1.170], [-0.222, 1.232], [-0.180, 1.236], [-0.100, 1.272], [-0.030, 1.282]
      ], 0.016))
      const window = polygon(rounded([[0.150, 1.205], [0.222, 1.150], [0.232, 1.000], [0.210, 0.985], [0.165, 0.985], [0.150, 1.030], [0.140, 1.120]], 0.010))
      const dish = polygon(rounded([
        [0.00, 1.245], [0.12, 1.222], [0.205, 1.170], [0.245, 1.060], [0.245, 0.930], [0.215, 0.905],
        [-0.195, 0.905], [-0.215, 0.940], [-0.205, 1.080], [-0.180, 1.190], [-0.10, 1.236]
      ], 0.03))
      const plateY = (x, z, d) => 0.150 - 0.010 * emboss(dish(x, z), 0.016) + rolled(d, 0.007, 0.006) +
        0.003 * smooth(0.0035, 0.0, Math.abs(polygon([[-0.095, 1.085], [-0.025, 1.085], [-0.025, 1.165], [-0.095, 1.165]])(x, z))) +
        0.0025 * smooth(0.004, 0.0, Math.abs(Math.hypot(x - 0.152, z - 0.932) - 0.015))
      add('engine_plate', stamp({ box: [-0.31, 0.335, 0.745, 1.31], cell: 0.005, shape: without(plate, window), height: plateY }), mat.alloy)
      for (const [x, z] of [[0.150, 1.20], [0.213, 1.142], [0.150, 1.143], [0.163, 1.030], [0.230, 1.008], [0.02, 1.285], [0.235, 1.205], [-0.207, 1.215], [0.308, 1.04], [-0.285, 1.075], [0.276, 0.82], [-0.258, 0.82]]) {
        bolt(x, plateY(x, z, -1), z, 0.009)
      }
      for (const [x, z] of [[0.125, 0.973], [0.17, 0.845], [-0.055, 1.127], [-0.125, 0.855], [0.115, 0.855], [0.075, 0.855], [0.0, 0.855], [-0.09, 0.855]]) hole(x, plateY(x, z, -1), z, 0.0045)
    })

    cover('front_liners', 'front', [0, 0.8], () => {
      // Ribbed liner between undertray & front tyre
      for (const s of [1, -1]) {
        add('front_arch_liner', stamp({
          box: [Math.min(s * 0.40, s * 0.87), Math.max(s * 0.40, s * 0.87), 1.38, 1.70], cell: 0.008, wall: 0,
          shape: polygon([[s * 0.475, 1.430], [s * 0.50, 1.440], [s * 0.60, 1.515], [s * 0.825, 1.515], [s * 0.80, 1.600], [s * 0.74, 1.665], [s * 0.69, 1.640], [s * 0.575, 1.590], [s * 0.475, 1.515]]),
          height: (x, z) => {
            const edge = lerp(1.44, 1.60, smooth(0.42, 0.66, Math.abs(x)))
            return 0.174 + 0.30 * smooth(edge + 0.015, edge - 0.075, z) + 0.006 * Math.sign(Math.sin((z * 0.7 + Math.abs(x) * 0.7) * 150))
          }
        }), mat.plastic)
      }
    })
  }

  // ==========================================================================
  // Alloy braces across the tunnel & the long alloy arm tying gearbox to differential
  // ==========================================================================
  function buildTunnelBraces() {
    cover('wide_brace', 'middle', [1, 0], () => {
      // Wide front brace: dips under the gearbox & exhaust between its two bolted ends
      const wide = polygon(rounded([
        [0.395, 0.600], [0.420, 0.545], [0.462, 0.525], [0.450, 0.492], [0.480, 0.468], [0.486, 0.390], [0.470, 0.350], [0.488, 0.232], [0.460, 0.205], [0.380, 0.222],
        [0.210, 0.292], [0.085, 0.328], [0.050, 0.385], [-0.065, 0.385], [-0.070, 0.345], [-0.110, 0.345], [-0.120, 0.385],
        [-0.245, 0.385], [-0.360, 0.345], [-0.455, 0.325], [-0.488, 0.345], [-0.478, 0.550], [-0.440, 0.580], [-0.390, 0.565],
        [-0.260, 0.505], [-0.115, 0.505], [-0.110, 0.550], [0.060, 0.552], [0.205, 0.560], [0.215, 0.600], [0.235, 0.565], [0.375, 0.572]
      ], 0.012))
      const cutout = polygon(rounded([[0.368, 0.385], [0.375, 0.352], [0.330, 0.350], [0.245, 0.398], [0.262, 0.412], [0.310, 0.412]], 0.012))
      const slots = [slot(0.436, 0.430, 0.436, 0.452, 0.0135), slot(-0.436, 0.460, -0.436, 0.482, 0.0135)]
      const beam = stroke([[0.36, 0.475, 0.050], [0.0, 0.465, 0.052], [-0.30, 0.445, 0.042]])
      const wideY = (x, z, d) => lerp(0.116, 0.136, smooth(0.30, 0.42, Math.abs(x))) +
        rolled(d, 0.007, 0.008) - 0.0045 * emboss(beam(x, z), 0.008) - 0.003 * emboss(slots[x > 0 ? 0 : 1](x, z) - 0.010, 0.006)
      add('wide_brace', stamp({ box: [-0.50, 0.50, 0.19, 0.61], cell: 0.005, shape: without(wide, cutout, ...slots), height: wideY }), mat.alloy)
      for (const [x, z] of [[0.462, 0.232], [0.440, 0.510], [-0.462, 0.530], [-0.462, 0.375]]) bolt(x, wideY(x, z, -1), z, 0.012)
      for (const [x, z] of [[0.315, 0.480], [0.315, 0.315], [0.206, 0.465], [0.196, 0.372], [-0.143, 0.448], [-0.376, 0.520], [0.38, 0.55], [0.12, 0.35]]) hole(x, wideY(x, z, -1), z, 0.005)
    })

    // X brace over the exhaust. The bare pads under its corners stay on the floor.
    for (const x of [0.225, -0.225]) {
      for (const z of [-0.066, -0.436]) {
        const pad = [[x - 0.055, z - 0.045], [x + 0.055, z - 0.045], [x + 0.055, z + 0.045], [x - 0.055, z + 0.045]]
        add('brace_pad', stamp({ box: [x - 0.06, x + 0.06, z - 0.05, z + 0.05], cell: 0.006, shape: polygon(rounded(pad, 0.01)), height: () => 0.1425, wall: 0.008 }), mat.zinc)
        hole(x, 0.1425, z, 0.0075)
      }
    }
    cover('x_brace', 'middle', [-1, 0], () => {
      const cross = polygon(rounded([
        [0.256, -0.030], [0.256, -0.098], [0.062, -0.222], [0.062, -0.268], [0.256, -0.395], [0.256, -0.478],
        [-0.256, -0.478], [-0.256, -0.395], [-0.078, -0.268], [-0.078, -0.222], [-0.256, -0.098], [-0.256, -0.030]
      ], 0.020))
      const windows = [
        polygon(rounded([[0.075, -0.112], [-0.085, -0.112], [-0.008, -0.192]], 0.014)),
        polygon(rounded([[0.075, -0.390], [-0.085, -0.390], [-0.008, -0.308]], 0.014))
      ]
      const crossY = (x, z, d) => 0.135 + rolled(d, 0.007, 0.009) + 0.0035 * emboss(cross(x, z) + 0.016, 0.006)
      add('x_brace', stamp({ box: [-0.27, 0.27, -0.49, -0.02], cell: 0.0045, shape: without(cross, ...windows), height: crossY }), mat.alloy)
      for (const x of [0.225, -0.225]) {
        for (const z of [-0.066, -0.436]) {
          bolt(x, crossY(x, z, -1), z, 0.011)
        }
      }
      hole(0.008, crossY(0.008, -0.06, -1), -0.060, 0.005)
    })

    // Power plant frame: an open channel, wide where it bolts to the differential nose
    const arm = stroke([
      [0.006, 0.150, 0.026, 0.158], [0.028, 0.020, 0.024, 0.160], [0.040, -0.15, 0.018, 0.162], [0.040, -0.50, 0.018, 0.162],
      [0.034, -0.70, 0.020, 0.166], [0.012, -0.80, 0.030, 0.172], [-0.018, -0.865, 0.055, 0.178], [-0.022, -0.945, 0.060, 0.182]
    ])
    const armY = (x, z, d) => arm.at(x, z)[1] + rolled(d, 0.006, 0.006) + 0.005 * emboss(d + 0.007, 0.004) * smooth(-0.80, -0.70, z)
    add('power_plant_frame', stamp({ box: [-0.10, 0.08, -1.01, 0.18], cell: 0.004, shape: arm, height: armY, wall: 0.045 }), mat.alloy)
    for (const [x, z, r] of [[0.004, 0.130, 0.011], [0.018, 0.075, 0.011], [-0.050, -0.930, 0.014], [0.012, -0.930, 0.014]]) bolt(x, armY(x, z, -1), z, r)

    // Embossed foil shields either side of the gearbox, and two small ones by the resonator
    const shieldY = edge => (x, z, d) => Math.min(edge(x, z), floorY(x, z) - 0.004) + rolled(d, 0.006, 0.002)
    add('foil_left', stamp({
      box: [0.10, 0.32, -0.02, 0.33], cell: 0.006,
      shape: polygon(rounded([[0.265, 0.300], [0.285, 0.090], [0.300, 0.050], [0.300, 0.000], [0.115, -0.005], [0.130, 0.280], [0.160, 0.320]], 0.012)),
      height: shieldY((x, z) => 0.148 + 0.030 * smooth(0.285, 0.20, x))
    }), mat.foil)
    add('foil_right', stamp({
      box: [-0.42, -0.09, -0.02, 0.39], cell: 0.006,
      shape: polygon(rounded([[-0.100, 0.380], [-0.100, 0.000], [-0.200, -0.010], [-0.400, 0.000], [-0.400, 0.100], [-0.385, 0.130], [-0.385, 0.170], [-0.398, 0.210], [-0.340, 0.350], [-0.300, 0.370]], 0.014)),
      height: shieldY((x, z) => 0.148 + 0.030 * smooth(-0.360, -0.270, x))
    }), mat.foil)
    for (const [x, z] of [[0.278, 0.034], [0.278, 0.270], [-0.385, 0.030], [-0.350, 0.330]]) bolt(x, 0.1465, z, 0.007)
    add('foil_mid', stamp({
      box: [-0.27, -0.17, -0.37, -0.24], cell: 0.006,
      shape: polygon(rounded([[-0.18, -0.25], [-0.215, -0.25], [-0.235, -0.30], [-0.232, -0.36], [-0.18, -0.36]], 0.01)), height: () => 0.146
    }), mat.foil)
    add('foil_resonator', stamp({
      box: [-0.37, -0.15, -0.96, -0.62], cell: 0.007,
      shape: polygon(rounded([[-0.170, -0.640], [-0.225, -0.640], [-0.265, -0.690], [-0.290, -0.800], [-0.345, -0.900], [-0.330, -0.950], [-0.200, -0.950], [-0.185, -0.760]], 0.02)),
      height: shieldY((x, z) => 0.172 + 0.030 * smooth(-0.78, -0.92, z) - 0.018 * smooth(-0.24, -0.30, x))
    }), mat.foil)
  }

  // ==========================================================================
  // Automatic gearbox: bellhousing, flat bolted sump with pressed ribs, tail housing
  // ==========================================================================
  function buildGearbox() {
    const bell = polygon(rounded([[0.165, 0.800], [0.165, 0.735], [0.140, 0.640], [-0.140, 0.640], [-0.165, 0.735], [-0.165, 0.800]], 0.02))
    add('bellhousing', stamp({
      box: [-0.18, 0.18, 0.63, 0.81], cell: 0.006, shape: bell, wall: 0.02,
      height: (x, z, d) => {
        const r = 0.150 + 0.030 * smooth(0.64, 0.74, z)
        let y = 0.330 - Math.sqrt(Math.max(0.0001, r * r - x * x * 0.62))
        y = Math.max(y, 0.158)
        for (const rib of [0, 0.045, 0.09, 0.13]) y -= 0.006 * smooth(0.005, 0.0015, Math.abs(Math.abs(x) - rib)) * smooth(0.78, 0.76, z)
        return Math.min(y - 0.006 * smooth(0.776, 0.782, z), 0.212) + rolled(d, 0.006, 0.005)
      }
    }), mat.cast)
    // Case above the sump, stepped down to the tail
    const gearCase = polygon(rounded([[0.142, 0.640], [0.146, 0.200], [0.105, 0.150], [0.070, 0.020], [-0.070, 0.020], [-0.100, 0.150], [-0.146, 0.200], [-0.142, 0.640]], 0.015))
    add('gearbox_case', stamp({
      box: [-0.16, 0.16, 0.01, 0.65], cell: 0.006, shape: gearCase, wall: 0.004,
      height: (x, z, d) => {
        let y = 0.160 + 0.006 * smooth(0.19, 0.10, z)
        for (const rib of [0.030, 0.075, 0.115, 0.155]) y -= 0.006 * smooth(0.0055, 0.002, Math.abs(z - rib))
        y -= 0.006 * smooth(0.005, 0.002, Math.abs(Math.abs(x) - 0.045)) * smooth(0.19, 0.17, z)
        return Math.min(y + rolled(d, 0.012, 0.012), 0.1785)
      }
    }), mat.cast)
    const flange = polygon(rounded([[0.132, 0.632], [0.132, 0.205], [-0.132, 0.205], [-0.132, 0.632]], 0.016))
    const basin = polygon(rounded([[0.112, 0.612], [0.112, 0.225], [-0.112, 0.225], [-0.112, 0.612]], 0.022))
    const ribs = [slot(-0.05, 0.545, -0.05, 0.590, 0.003), slot(0.005, 0.565, 0.005, 0.585, 0.003), slot(0.05, 0.545, 0.05, 0.585, 0.003), slot(-0.06, 0.24, -0.06, 0.30, 0.003), slot(0.0, 0.24, 0.0, 0.30, 0.003), slot(0.06, 0.24, 0.06, 0.30, 0.003), slot(-0.08, 0.60, 0.08, 0.60, 0.003)]
    const sumpY = (x, z) => 0.1545 - 0.022 * emboss(basin(x, z), 0.014) + ribs.reduce((s, r) => s + 0.0035 * emboss(r(x, z) - 0.004, 0.005), 0)
    add('gearbox_sump', stamp({ box: [-0.14, 0.14, 0.20, 0.64], cell: 0.005, shape: flange, height: sumpY, wall: 0.004 }), mat.sump)
    for (let k = 0; k < 9; k++) {
      const z = 0.228 + k * 0.047
      for (const s of [1, -1]) bolt(s * 0.1235, 0.154, z, 0.0055)
    }
    for (let k = 0; k < 5; k++) {
      for (const z of [0.2135, 0.6235]) bolt(-0.08 + k * 0.04, 0.154, z, 0.0055)
    }
    bolt(0.03, 0.132, 0.33, 0.009)
    // Oil cooler lines along the driver's side of the case
    for (const [x, y] of [[0.158, 0.166], [0.172, 0.170]]) {
      add('cooler_line', pipe([[x, y + 0.02, 0.86], [x, y, 0.76], [x - 0.006, y, 0.60], [x - 0.008, y, 0.40], [x - 0.02, y + 0.006, 0.30]].map(at => ({ at, r: [0.0055, 0.0055] })), { sides: 10 }), mat.line)
    }
  }

  // ==========================================================================
  // Rear subframe pressings
  // ==========================================================================
  function buildRearFrame() {
    for (const s of [1, -1]) {
      // Diagonal brace from the body mount ahead of the wheel in to the rear cross-member
      const path = [[0.548, -0.795, 0.036, 0.160], [0.530, -0.830, 0.042, 0.158], [0.372, -1.022, 0.045, 0.156], [0.262, -1.150, 0.044, 0.160], [0.202, -1.235, 0.043, 0.170], [0.186, -1.345, 0.045, 0.180]]
        .map(([x, ...rest]) => [s * x, ...rest])
      const brace = stroke(path)
      const holes = [[0.448, -0.928, 0.0085], [0.408, -0.975, 0.011], [0.362, -1.030, 0.014], [0.243, -1.172, 0.012], [0.196, -1.262, 0.0065], [0.166, -1.282, 0.0065], [0.186, -1.318, 0.0065]]
      const braceY = (x, z) => {
        const [d, y] = brace.at(x, z)
        return y + rolled(d, 0.014, 0.016) - 0.003 * emboss(d + 0.020, 0.006)
      }
      add('rear_diagonal', stamp({
        box: [Math.min(s * 0.12, s * 0.60), Math.max(s * 0.12, s * 0.60), -1.39, -0.75], cell: 0.0045,
        shape: without(brace, ...holes.map(([x, z, r]) => disc(s * x, z, r))), height: braceY, wall: 0.052
      }), mat.frame, 'rear_suspension')
      bolt(s * 0.530, 0.158, -0.830, 0.015)

      // Gusset with the two lower link mounts
      const gusset = union(
        polygon(rounded([[s * 0.19, -1.345], [s * 0.19, -1.215], [s * 0.235, -1.205], [s * 0.300, -1.250], [s * 0.305, -1.320]], 0.016)),
        polygon(rounded([[s * 0.29, -1.030], [s * 0.27, -1.150], [s * 0.345, -1.120], [s * 0.395, -1.085], [s * 0.395, -1.030], [s * 0.35, -0.990]], 0.016))
      )
      add('rear_link_mounts', stamp({
        box: [Math.min(s * 0.17, s * 0.41), Math.max(s * 0.17, s * 0.41), -1.36, -0.97], cell: 0.0055, wall: 0.05,
        shape: without(gusset, disc(s * 0.232, -1.235, 0.007), disc(s * 0.285, -1.110, 0.007)),
        height: (x, z) => 0.183 + rolled(gusset(x, z), 0.010, 0.012)
      }), mat.frame, 'rear_suspension')
    }

    // Front cross-member: a deep tube hung in a smile under the differential nose
    const front = stroke([[-0.400, -0.985, 0.040, 0.330], [-0.300, -1.015, 0.048, 0.262], [-0.200, -1.040, 0.052, 0.206], [-0.110, -1.050, 0.053, 0.172], [0.110, -1.050, 0.053, 0.172], [0.200, -1.040, 0.052, 0.206], [0.300, -1.015, 0.048, 0.262], [0.400, -0.985, 0.040, 0.330]])
    add('rear_front_member', stamp({
      box: [-0.45, 0.45, -1.12, -0.93], cell: 0.0055, wall: 0.03,
      shape: without(front, ...[-0.085, -0.028, 0.0, 0.028, 0.085].map((x, i) => disc(x, -1.056, i === 0 || i === 4 ? 0.008 : 0.0045))),
      height: (x, z) => {
        const [d, y] = front.at(x, z)
        return y + rolled(d, 0.036, 0.040)
      }
    }), mat.frame, 'rear_suspension')

    // Rear cross-member: arches up over the differential
    const arch = x => Math.min(1, Math.abs(x) / 0.20)
    const rear = polygon(rounded(mirrored([[0, -1.318], [0.07, -1.306], [0.15, -1.262], [0.20, -1.240], [0.33, -1.262], [0.470, -1.310], [0.475, -1.368], [0, -1.368]]), 0.014))
    const triangle = s => polygon(rounded([[s * 0.285, -1.300], [s * 0.325, -1.305], [s * 0.300, -1.345]], 0.006))
    add('rear_rear_member', stamp({
      box: [-0.49, 0.49, -1.38, -1.22], cell: 0.005, wall: 0.06,
      shape: without(rear, triangle(1), triangle(-1), slot(0.075, -1.335, 0.105, -1.328, 0.011), slot(-0.075, -1.335, -0.105, -1.328, 0.011),
        disc(0, -1.342, 0.010), disc(0.225, -1.345, 0.007), disc(-0.225, -1.345, 0.007), disc(0.39, -1.335, 0.007), disc(-0.39, -1.335, 0.007)),
      height: (x, z) => lerp(0.234, 0.198, smooth(0, 1, arch(x))) + rolled(rear(x, z), 0.012, 0.012)
    }), mat.frame, 'rear_suspension')
  }

  // ==========================================================================
  // Covers ahead of the rear wheels, body panels above the subframe, silencer heat shield
  // ==========================================================================
  function buildRearPanels() {
    cover('cover_left', 'rear', [0.8, 0.4], () => {
      const left = polygon(rounded([
        [0.095, -0.580], [0.330, -0.580], [0.440, -0.655], [0.478, -0.710], [0.478, -0.800], [0.440, -0.850], [0.350, -0.955],
        [0.262, -1.015], [0.232, -1.062], [0.205, -1.050], [0.200, -1.000], [0.110, -0.985], [0.098, -0.850], [0.085, -0.700]
      ], 0.014))
      const fold = stroke([[0.335, -0.62, 0.001], [0.310, -0.72, 0.001], [0.235, -0.83, 0.001], [0.150, -0.94, 0.001], [0.110, -1.02, 0.001]])
      const leftY = (x, z, d) => {
        const outer = x > lerp(0.345, 0.105, smooth(-0.60, -1.00, z)) ? 1 : 0
        const near = fold(x, z)
        return 0.146 - 0.009 * outer * smooth(0.0, 0.020, near) + 0.030 * smooth(-0.86, -1.04, z) + rolled(d, 0.010, 0.010)
      }
      add('cover_left', stamp({ box: [0.07, 0.49, -1.08, -0.57], cell: 0.0055, shape: left, height: leftY, wall: 0.012 }), mat.plastic)
      for (const [x, z] of [[0.302, -0.596], [0.185, -0.596], [0.420, -0.838], [0.232, -1.045]]) bolt(x, leftY(x, z, -1), z, 0.009)
    })

    cover('cover_right', 'rear', [-0.8, 0.4], () => {
      const right = polygon(rounded([
        [-0.190, -0.575], [-0.490, -0.575], [-0.505, -0.650], [-0.490, -0.800], [-0.435, -0.860], [-0.385, -0.940], [-0.330, -0.985],
        [-0.310, -0.940], [-0.315, -0.860], [-0.290, -0.780], [-0.262, -0.700], [-0.215, -0.650], [-0.190, -0.625]
      ], 0.014))
      const rightY = (x, z, d) => 0.146 + 0.026 * smooth(-0.84, -0.98, z) + 0.004 * emboss(polygon([[-0.33, -0.64], [-0.46, -0.64], [-0.46, -0.78], [-0.33, -0.78]])(x, z), 0.008) + rolled(d, 0.010, 0.010)
      add('cover_right', stamp({ box: [-0.52, -0.18, -1.0, -0.565], cell: 0.0055, height: rightY, wall: 0.012, shape: without(right, slot(-0.335, -0.612, -0.355, -0.612, 0.009)) }), mat.plastic)
      for (const [x, z] of [[-0.238, -0.588], [-0.272, -0.606], [-0.395, -0.604], [-0.422, -0.588], [-0.445, -0.820]]) bolt(x, rightY(x, z, -1), z, 0.009)
    })

    // Fuel tank ahead of the axle: two halves either side of the tunnel, a strap round each
    const tankY = lift => (x, z, d) => lift + rolled(d, 0.035, 0.05) - 0.006 * emboss(Math.abs(z + 0.905) - 0.030, 0.012) * smooth(-0.02, -0.05, d)
    const tanks = [
      ['left', 0.196, [[0.120, -0.790], [0.440, -0.790], [0.440, -0.860], [0.330, -1.015], [0.120, -1.015]]],
      ['right', 0.206, [[-0.262, -0.790], [-0.440, -0.790], [-0.440, -0.860], [-0.330, -1.015], [-0.285, -1.015], [-0.262, -0.930]]]
    ]
    for (const [side, lift, corners] of tanks) {
      const shape = polygon(rounded(corners, 0.035))
      const xs = corners.map(c => c[0])
      add(`tank_${side}`, stamp({ box: [Math.min(...xs) - 0.01, Math.max(...xs) + 0.01, -1.03, -0.78], cell: 0.007, shape, height: tankY(lift), wall: 0.16 }), mat.frame)
      const middle = side === 'left' ? 0.255 : -0.345
      add('tank_strap', stamp({
        box: [middle - 0.02, middle + 0.02, -1.02, -0.785], cell: 0.005, shape: (x, z) => Math.max(shape(x, z), Math.abs(x - middle) - 0.014),
        height: (x, z) => tankY(lift)(x, z, shape(x, z)) - 0.004, wall: 0.003
      }), mat.sump)
    }

    // Body above the subframe: up behind the seats, over the springs, then the trunk floor
    add('rear_body', stamp({
      box: [-0.64, 0.64, -1.97, -0.75], cell: 0.012, wall: 0,
      shape: polygon(mirrored([[0, -0.76], [0.62, -0.76], [0.62, -1.50], [0.60, -1.78], [0.48, -1.93], [0, -1.95]])),
      height: (x, z) => {
        const ax = Math.abs(x)
        const overDiff = lerp(0.166, 0.455, smooth(-0.765, -0.86, z))
        const overSpring = lerp(0.166, 0.658, smooth(-0.765, -0.90, z))
        const bay = lerp(overDiff, overSpring, smooth(0.44, 0.49, ax))
        return lerp(bay, 0.377, smooth(-1.33, -1.42, z)) - 0.004 * smooth(0.02, 0.0, Math.abs(ax - 0.25))
      }
    }), mat.pan)
    // Bumper's inner lining outboard of the silencer
    for (const s of [1, -1]) {
      add('bumper_lining', stamp({
        box: [Math.min(s * 0.35, s * 0.80), Math.max(s * 0.35, s * 0.80), -1.94, -1.45], cell: 0.01, wall: 0,
        shape: polygon([[s * 0.36, -1.47], [s * 0.77, -1.47], [s * 0.745, -1.66], [s * 0.70, -1.75], [s * 0.62, -1.83], [s * 0.54, -1.89], [s * 0.36, -1.93]]),
        height: (x, z) => 0.345 - 0.045 * smooth(0.56, 0.60, Math.abs(x)) - 0.03 * smooth(0.68, 0.71, Math.abs(x)) + 0.004 * Math.sign(Math.sin(z * 55))
      }), mat.plastic)
    }

    // Embossed shield between silencer & trunk floor
    const shield = polygon(rounded(mirrored([[0, -1.395], [0.29, -1.395], [0.345, -1.46], [0.375, -1.84], [0.33, -1.925], [0, -1.925]]), 0.05))
    const shieldY = (x, z, d) => 0.362 + rolled(d, 0.010, 0.006) - 0.003 * smooth(0.012, 0.0, Math.abs(d + 0.022))
    add('silencer_shield', stamp({ box: [-0.39, 0.39, -1.94, -1.38], cell: 0.007, shape: shield, height: shieldY }), mat.foil)
    for (const s of [1, -1]) {
      add('shield_strap', stamp({
        box: [Math.min(s * 0.14, s * 0.27), Math.max(s * 0.14, s * 0.27), -1.92, -1.66], cell: 0.005, height: () => 0.357,
        shape: slot(s * 0.185, -1.88, s * 0.225, -1.70, 0.019)
      }), mat.zinc)
      bolt(s * 0.185, 0.356, -1.88, 0.010)
      bolt(s * 0.225, 0.356, -1.70, 0.010)
    }
  }

  // ==========================================================================
  // Stock exhaust. The tips stay in suspension_abarth.sculta.
  // ==========================================================================
  function buildExhaust() {
    const violet = 0x6d5a5c
    const bronze = 0xa07e55
    const straw = 0xc9b892
    const bright = 0xcfc6b2
    const round = (at, tint, r = 0.0265) => ({ at, r: [r, r], tint })
    // Downpipe: from the turbo on the driver's side, under the bellhousing, to the flange opposite
    add('downpipe', pipe([
      round([0.178, 0.250, 0.815], straw), round([0.165, 0.190, 0.785], straw), round([0.110, 0.140, 0.772], bronze), round([0.0, 0.130, 0.770], bronze),
      round([-0.110, 0.134, 0.765], bronze), round([-0.175, 0.146, 0.745], violet)
    ]), mat.steel, 'abarth_exhaust')
    add('front_pipe', pipe([
      round([-0.180, 0.148, 0.735], violet), round([-0.200, 0.150, 0.690], violet), round([-0.200, 0.151, 0.600], violet), round([-0.188, 0.151, 0.500], violet),
      round([-0.190, 0.150, 0.420], violet), round([-0.212, 0.149, 0.340], violet), round([-0.224, 0.149, 0.280], 0x7c6457), round([-0.205, 0.149, 0.185], bronze),
      round([-0.150, 0.152, 0.095], bronze), round([-0.090, 0.156, 0.020], bronze), round([-0.044, 0.172, -0.080], bronze, 0.025), round([-0.030, 0.180, -0.220], bronze, 0.025),
      round([-0.030, 0.180, -0.400], bronze, 0.025), round([-0.034, 0.166, -0.500], bronze, 0.025)
    ]), mat.steel, 'abarth_exhaust')
    // Flexible joint behind the flange
    for (let k = 0; k < 4; k++) {
      const ring = new THREE.TorusGeometry(0.036 - Math.abs(k - 1.5) * 0.002, 0.0042, 10, 32)
      ring.rotateY(0.25)
      ring.translate(-0.186 - k * 0.003, 0.149, 0.722 - k * 0.013)
      add('flex_joint', ring, mat.rust, 'abarth_exhaust')
    }
    // Resonator, flattened to clear the floor, then over the subframe's front member to the flange
    add('resonator', pipe([
      round([-0.034, 0.166, -0.500], bronze, 0.025), { at: [-0.040, 0.158, -0.535], r: [0.027, 0.026], tint: straw }, { at: [-0.056, 0.146, -0.580], r: [0.045, 0.032], tint: bright },
      { at: [-0.110, 0.143, -0.700], r: [0.047, 0.034], tint: bright }, { at: [-0.165, 0.146, -0.820], r: [0.047, 0.034], tint: bright },
      { at: [-0.188, 0.148, -0.870], r: [0.030, 0.029], tint: straw }, round([-0.204, 0.150, -0.905], straw, 0.028)
    ]), mat.steel, 'abarth_exhaust')
    add('rear_pipe', pipe([
      round([-0.198, 0.150, -0.892], straw, 0.0285), round([-0.224, 0.150, -0.965], bright, 0.0275), round([-0.229, 0.150, -1.040], bright, 0.0275), round([-0.200, 0.150, -1.120], bright, 0.0275),
      round([-0.150, 0.155, -1.205], bright, 0.0275), round([-0.108, 0.157, -1.285], bright, 0.0275), round([-0.093, 0.162, -1.360], straw, 0.0275), round([-0.090, 0.169, -1.400], straw, 0.0275)
    ]), mat.steel, 'abarth_exhaust')
    add('silencer_inlet', pipe([round([-0.090, 0.164, -1.378], 0x9c8560, 0.0285), round([-0.090, 0.170, -1.398], 0x9c8560, 0.030), round([-0.090, 0.188, -1.420], 0x8f7650, 0.032), round([-0.090, 0.212, -1.446], 0x8f7650, 0.033), round([-0.090, 0.236, -1.490], straw, 0.036)]), mat.steel, 'abarth_exhaust')
    // Two-bolt flange, front plate & rear plate
    for (const [dz, dy] of [[0, 0], [-0.012, 0.0055]]) {
      const shape = new THREE.Shape()
      const pts = rounded([[-0.074, 0], [-0.034, 0.042], [0.034, 0.042], [0.074, 0], [0.034, -0.042], [-0.034, -0.042]], 0.022)
      pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
      const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.010, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 })
      plate.rotateX(-0.30)
      plate.translate(-0.090, 0.169 + dy, -1.396 + dz)
      add('exhaust_flange', plate, mat.rust, 'abarth_exhaust')
    }
    for (const x of [-0.147, -0.033]) {
      const stud = new THREE.CylinderGeometry(0.0085, 0.0085, 0.046, 6)
      stud.rotateX(Math.PI / 2 - 0.30)
      stud.translate(x, 0.171, -1.397)
      add('flange_stud', stud, mat.zinc, 'abarth_exhaust')
    }

    // Silencer: two pressed shells seamed round the edge, body raised & ribbed
    const seam = polygon(rounded(mirrored([
      [0, -1.418], [0.255, -1.418], [0.300, -1.455], [0.345, -1.495], [0.345, -1.655], [0.312, -1.700], [0.255, -1.758], [0, -1.758]
    ]), 0.022))
    const body = polygon(rounded(mirrored([[0, -1.440], [0.270, -1.440], [0.322, -1.485], [0.322, -1.668], [0.270, -1.738], [0, -1.738]]), 0.035))
    const crown = polygon(rounded([[-0.300, -1.478], [0.300, -1.478], [0.300, -1.690], [-0.300, -1.690]], 0.03))
    const silencerY = (x, z, d) => {
      let y = 0.250 - 0.030 * emboss(body(x, z), 0.030) - 0.016 * emboss(crown(x, z), 0.018)
      for (const rib of [0.158, 0.045, -0.085, -0.205]) {
        y -= 0.007 * smooth(0.024, 0.012, Math.abs(x - rib)) * smooth(-1.485, -1.505, z) * smooth(-1.688, -1.668, z)
      }
      return y
    }
    add('silencer_lower', stamp({ box: [-0.36, 0.36, -1.77, -1.41], cell: 0.0055, shape: seam, height: silencerY, wall: 0.004 }), mat.silencer, 'abarth_exhaust')
    add('silencer_upper', stamp({ box: [-0.36, 0.36, -1.77, -1.41], cell: 0.010, shape: seam, wall: 0, height: (x, z) => 0.254 + 0.055 * emboss(body(x, z), 0.030) }), mat.silencer, 'abarth_exhaust')
    for (const [x, z] of [[0.318, -1.690], [-0.318, -1.690], [0.312, -1.482], [-0.312, -1.482]]) hole(x, 0.249, z, 0.006)

    // One outlet each side, splitting into the twin tips
    for (const s of [1, -1]) {
      add('outlet', pipe([
        round([s * 0.300, 0.250, -1.595], straw), round([s * 0.340, 0.250, -1.600], bright), round([s * 0.392, 0.253, -1.625], bright), round([s * 0.430, 0.260, -1.685], bright),
        round([s * 0.456, 0.270, -1.760], bright), { at: [s * 0.473, 0.279, -1.825], r: [0.034, 0.0265], tint: bright }
      ]), mat.steel, 'abarth_exhaust')
      for (const x of [0.446, 0.506]) {
        add('outlet_twin', pipe([
          round([s * lerp(0.473, x, 0.35), 0.279, -1.815], bright, 0.0235), round([s * lerp(0.473, x, 0.85), 0.282, -1.850], bright, 0.0225), round([s * x, 0.2835, -1.885], bright, 0.0220)
        ]), mat.steel, 'abarth_exhaust')
      }
      // Rod hanger & its rubber
      add('hanger_rod', pipe([[s * 0.300, 0.252, -1.715], [s * 0.345, 0.252, -1.720], [s * 0.378, 0.268, -1.715], [s * 0.390, 0.300, -1.705]].map(at => ({ at, r: [0.005, 0.005], tint: bright })), { sides: 10 }), mat.steel, 'abarth_exhaust')
      const block = new THREE.CylinderGeometry(0.018, 0.018, 0.024, 20)
      block.rotateZ(Math.PI / 2)
      block.scale(1, 1.6, 1)
      block.translate(s * 0.390, 0.312, -1.705)
      add('hanger_rubber', block, mat.line, 'abarth_exhaust')
    }
    // Rubber hanger on the resonator, blue on the car in the photos
    add('mid_hanger', pipe([[-0.196, 0.152, -0.790], [-0.250, 0.150, -0.830], [-0.285, 0.160, -0.860], [-0.292, 0.170, -0.905]].map(at => ({ at, r: [0.005, 0.005], tint: straw })), { sides: 10 }), mat.steel, 'abarth_exhaust')
    const rubber = new THREE.CylinderGeometry(0.020, 0.020, 0.030, 20)
    rubber.rotateX(Math.PI / 2)
    rubber.scale(1.5, 1, 1)
    rubber.translate(-0.292, 0.176, -0.912)
    add('mid_hanger_rubber', rubber, new THREE.MeshStandardMaterial({ name: 'ub_hanger_blue', color: 0x33359a, roughness: 0.6 }), 'abarth_exhaust')
  }

  // ==========================================================================
  // Brake & fuel lines along the driver's side of the tunnel, with their clips
  // ==========================================================================
  function buildLines() {
    const runs = [[0.312, 0.0052], [0.326, 0.0042], [0.340, 0.0042], [0.356, 0.0062]]
    for (const [x, r] of runs) {
      const k = (x - 0.312) / 0.044
      add('line', pipe([
        [x - 0.10, 0.176, 0.660], [x - 0.055, 0.156, 0.585], [x, 0.1455, 0.500], [x, 0.1455, 0.100], [x + 0.006, 0.1455, -0.050], [x + 0.022, 0.1455, -0.120],
        [x + 0.022, 0.1455, -0.300], [x + 0.034, 0.1455, -0.380], [x + 0.034, 0.1455, -0.560], [x + 0.055 + k * 0.012, 0.150, -0.640], [x + 0.10, 0.158, -0.735]
      ].map(at => ({ at, r: [r, r] })), { sides: 10, steps: 6 }), mat.line)
    }
    for (const [x, z, finish] of [[0.334, 0.400, 'zinc'], [0.334, 0.100, 'zinc'], [0.356, -0.220, 'cast'], [0.368, -0.510, 'cast']]) {
      const clip = [[x - 0.036, z - 0.014], [x + 0.036, z - 0.014], [x + 0.036, z - 0.006], [x + 0.052, z - 0.006], [x + 0.052, z + 0.008], [x + 0.036, z + 0.008], [x + 0.036, z + 0.014], [x - 0.036, z + 0.014]]
      add('line_clip', stamp({ box: [x - 0.05, x + 0.06, z - 0.02, z + 0.02], cell: 0.004, shape: polygon(rounded(clip, 0.004)), height: (px, pz) => 0.1375 + 0.0015 * Math.sin((px - x) * 420), wall: 0.012 }), mat[finish])
    }
    // Brake pipe & sensor lead crossing from the floor to each rear corner
    for (const s of [1, -1]) {
      add('rear_brake_pipe', pipe([[s * 0.50, 0.150, -0.720], [s * 0.575, 0.150, -0.755], [s * 0.590, 0.170, -0.800], [s * 0.570, 0.260, -0.870], [s * 0.562, 0.400, -0.950], [s * 0.562, 0.458, -0.985]].map(at => ({ at, r: [0.0035, 0.0035] })), { sides: 8, steps: 8 }), mat.line)
    }
  }

  function buildFasteners() {
    const hexHead = new THREE.CylinderGeometry(0.62, 0.62, 0.62, 6).translate(0, -0.45, 0)
    const washer = new THREE.CylinderGeometry(1, 0.94, 0.22, 20).translate(0, -0.08, 0)
    const dot = new THREE.CircleGeometry(1, 20).rotateX(Math.PI / 2)
    const place = new THREE.Matrix4()
    const batch = (list, geometry, material, owner) => {
      if (!list.length) return
      const mesh = new THREE.InstancedMesh(geometry, material, list.length)
      list.forEach((f, i) => mesh.setMatrixAt(i, place.makeScale(f.r, f.r, f.r).setPosition(f.x, f.y, f.z)))
      mesh.name = 'ub_fasteners'
      mesh.receiveShadow = true
      under.add(mesh)
      if (owner && geometry === dot) owner.meshes.push(mesh) // holes go with the cover
      else if (owner) owner.heads.push({ mesh, list }) // bolts come out first
    }
    for (const owner of [null, ...plates]) {
      const own = fasteners.filter(f => f.plate === owner)
      for (const finish of new Set(own.map(f => f.finish))) {
        const list = own.filter(f => f.finish === finish)
        batch(list.filter(f => !f.flat), washer, mat[finish], owner)
        batch(list.filter(f => f.hex), hexHead, mat[finish], owner)
        batch(list.filter(f => f.flat), dot, mat[finish], owner)
      }
    }
  }

  // ==========================================================================
  // Covers that come off while the car is up
  // ==========================================================================
  // Hang each cover on a node at its own middle, so it can tip as it falls. Its materials are its own &
  // always marked transparent: switching that flag later would make three.js recompile mid-movement.
  function preparePlates() {
    const box = new THREE.Box3()
    for (const p of plates) {
      box.makeEmpty()
      for (const mesh of p.meshes) box.expandByObject(mesh)
      box.applyMatrix4(carRoot.matrixWorld.clone().invert()).getCenter(p.node.position)
      p.home = p.node.position.clone()
      p.materials = new Map()
      for (const mesh of p.meshes) {
        if (!p.materials.has(mesh.material)) {
          const own = mesh.material.clone()
          Object.assign(own, { transparent: true, forceSinglePass: true })
          p.materials.set(mesh.material, own)
        }
        mesh.material = p.materials.get(mesh.material)
        mesh.position.sub(p.home)
        p.node.add(mesh)
      }
      for (const mesh of [...p.meshes, ...p.heads.map(h => h.mesh)]) mesh.userData.plate = p
      under.add(p.node)
    }
  }

  function setupPlates() {
    const REMOVE_MS = 900
    const REFIT_MS = 620
    const SETS = { front: ['Front Plates', 'Front'], middle: ['Tunnel Braces', 'Braces'], rear: ['Rear Covers', 'Rear'] }
    const matrix = new THREE.Matrix4()
    const turn = new THREE.Quaternion()
    const down = new THREE.Vector3(0, -1, 0)
    const at = new THREE.Vector3()
    const size = new THREE.Vector3()

    // Along the bottom edge: the other buttons already fill the top on a phone
    const bar = document.createElement('div')
    bar.id = 'underside-bar'
    bar.className = 'car-hud-subbar'
    bar.setAttribute('role', 'toolbar')
    bar.setAttribute('aria-label', 'Underside cover controls')
    bar.hidden = true
    Object.assign(bar.style, { position: 'absolute', left: '0.5rem', right: '0.5rem', bottom: '0.75rem', justifyContent: 'center', zIndex: 20 })
    renderer.domElement.parentElement.append(bar)
    const buttons = {}
    for (const set of Object.keys(SETS)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.id = `btn-toggle-${set}-plates`
      button.className = 'car-hud-btn car-hud-btn--sm'
      button.style.color = '#f3f4f6'
      button.addEventListener('click', () => {
        if (bar.hidden) return
        const members = plates.filter(p => p.set === set)
        const off = members.some(p => !p.off) // takes off what is still on, else refits the lot
        members.filter(p => p.off !== off).forEach((p, i) => move(p, off, i * 110))
      })
      buttons[set] = button
      bar.append(button)
    }
    label()

    function label() {
      // Short names on a phone, so the three share one line
      const narrow = renderer.domElement.clientWidth < 560
      for (const [set, button] of Object.entries(buttons)) {
        const off = plates.filter(p => p.set === set).every(p => p.off)
        const verb = off ? 'Refit' : 'Remove'
        button.textContent = `${verb} ${SETS[set][narrow ? 1 : 0]}`
        button.setAttribute('aria-label', `${verb} ${SETS[set][0]}`)
        Object.assign(button.style, narrow ? { padding: '0.42rem 0.55rem', fontSize: '0.72rem' } : { padding: '', fontSize: '' })
        button.setAttribute('aria-pressed', String(off))
      }
    }

    function move(p, off, wait = 0) {
      p.off = off
      p.wait = wait
      label()
    }

    // t runs from 0, bolted on, to 1, gone
    function pose(p) {
      for (const { mesh, list } of p.heads) {
        list.forEach((f, i) => {
          const k = clamp((p.t - 0.18 * i / list.length) / 0.20, 0, 1)
          turn.setFromAxisAngle(down, k * 14)
          size.setScalar(f.r * Math.max(1 - smooth(0.75, 1, k), 1e-4))
          mesh.setMatrixAt(i, matrix.compose(at.set(f.x, f.y - 0.075 * k * k, f.z), turn, size))
        })
        mesh.instanceMatrix.needsUpdate = true
        mesh.visible = p.t < 0.39
      }
      const q = clamp((p.t - 0.32) / 0.68, 0, 1)
      const out = 0.85 * q * q * q
      p.node.position.set(p.home.x + p.away[0] * out, p.home.y - 0.62 * Math.pow(q, 1.6), p.home.z + p.away[1] * out)
      p.node.rotation.set(-0.45 * p.away[1] * q * q, 0, 0.45 * p.away[0] * q * q)
      p.node.visible = q < 1
      const opacity = 1 - smooth(0.6, 1, q)
      for (const material of p.materials.values()) material.opacity = opacity
      for (const mesh of p.meshes) mesh.castShadow = opacity > 0.5
    }

    window.addEventListener('resize', label)

    return {
      bar,
      fitted: () => plates.every(p => p.t === 0),
      refit: () => plates.forEach(p => { if (p.off) move(p, false) }),
      takeOff: p => { if (!p.off) move(p, true) },
      update(dt) {
        for (const p of plates) {
          const goal = p.off ? 1 : 0
          if (p.t === goal) continue
          p.wait -= dt
          if (p.wait > 0 && !reducedMotion) continue
          p.t = reducedMotion ? goal : clamp(p.t + (p.off ? dt / REMOVE_MS : -dt / REFIT_MS), 0, 1)
          pose(p)
        }
      }
    }
  }

  // carmodel.js highlights a part by changing the emissive colour of the meshes it knows. Sharing one of
  // those Color objects makes the parts built here glow with them.
  function linkInfoCards() {
    let tries = 0
    const timer = setInterval(() => {
      const root = carRoot.getObjectByName('sculta_suspension_abarth')
      const lead = {}
      root?.traverse(m => {
        const id = m.userData.showcasePartId
        if (id && !lead[id] && m.material?.emissive) lead[id] = m.material
      })
      if (!lead.abarth_exhaust) {
        if (++tries > 120) clearInterval(timer)
        return
      }
      clearInterval(timer)
      finishSuspension(root)
      for (const [id, meshes] of Object.entries(cardMeshes)) {
        for (const mesh of meshes) {
          mesh.userData.showcasePartId = id
          mesh.material.emissive = lead[id].emissive
          mesh.material.emissiveIntensity = 0.032
          root.add(mesh) // so a click on it is found with the rest of the suspension
        }
      }
    }, 250)
  }

  // Sculta exports plain colours: give the suspension's metals something to reflect, so bare alloy
  // reads as alloy next to the pressings
  function finishSuspension(root) {
    const envMapRotation = mat.alloy.envMapRotation
    const finishes = {
      susp_alu: { color: 0x94938f, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.9, map: mat.floor.map, bumpMap: mat.floor.bumpMap, bumpScale: 0.8 },
      susp_forged: { color: 0xa5a199, roughness: 0.46, metalness: 0.68, envMapIntensity: 0.95, map: mat.alloy.map },
      diffuser_blk: { color: 0x2a2c30, roughness: 0.55, metalness: 0, envMapIntensity: 0.6 },
      susp_mach: { color: 0xc4c4c0, roughness: 0.35, metalness: 0.8, envMapIntensity: 1.0 },
      susp_link: { color: 0x3a3c3f, roughness: 0.5, metalness: 0.35, envMapIntensity: 0.8 },
      steel_dk: { color: 0x2b2d30, roughness: 0.48, metalness: 0.4, envMapIntensity: 0.8 },
      subframe_blk: { color: 0x191b1e, roughness: 0.45, metalness: 0.15, envMapIntensity: 0.9 },
      sway_blk: { color: 0x1b1d20, roughness: 0.4, metalness: 0.2, envMapIntensity: 0.9 },
      gold_zinc: { envMapIntensity: 0.8 },
      chrome_tip: { envMapIntensity: 1.2, envMapRotation: new THREE.Euler() }
    }
    // Parts on the removable left corner have been moved out of root by now
    const pivots = ['droop_fl_pivot', 'droop_rl_pivot'].map(n => carRoot.getObjectByName(n))
    const rest = carRoot.children.filter(o => o.isGroup && o !== carExterior && o !== under)
    for (const group of new Set([root, ...pivots, ...rest])) {
      group?.traverse(mesh => {
        const id = mesh.userData.showcasePartId
        if (!mesh.isMesh || !(id === 'front_suspension' || id === 'rear_suspension' || id === 'abarth_exhaust' || id === 'abarth_diffuser')) return
        const { color, ...finish } = finishes[mesh.material.name] ?? {}
        if (!finish.envMapIntensity) return
        if (finish.map && !mesh.geometry.attributes.uv) {
          const p = mesh.geometry.attributes.position
          const uv = Float32Array.from({ length: p.count * 2 }, (_, i) => (i % 2 ? p.getZ(i >> 1) + p.getY(i >> 1) * 0.5 : p.getX(i >> 1) + p.getY(i >> 1) * 0.7))
          mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
        }
        Object.assign(mesh.material, { envMap: rubyEnvMap, envMapRotation, ...finish })
        if (color !== undefined) mesh.material.color.set(color)
        mesh.material.needsUpdate = true
      })
    }
  }

  // ==========================================================================
  // The view from below
  // ==========================================================================
  function setupUnderView() {
    // The magnet never moves. Its tips are TIP_Y above the floor, one over the hood & one over the trunk
    // lid, straddling the cabin (MAGNET_Z is the middle of its gap). The car meets both tips when it is
    // REACH below them with its nose up by PITCH; measured on the closed hood & trunk lid. The soft top
    // clears the rear leg by 6 cm as it folds, so it works up there too.
    const TIP_Y = 2.6
    const MAGNET_Z = -0.28
    const REACH = 0.9
    const PITCH = 0.032
    const LIFT = TIP_Y - REACH
    const MAGNET_TOP = TIP_Y + 2.45

    const EXTERIOR = { pos: new THREE.Vector3(2.95, 1.38, 3.45), target: new THREE.Vector3(0.0, 0.62, 0.2) }
    // Buttons that need the car on the floor, & where the camera waits for it
    const GROUNDED = {
      'btn-toggle-hood': { pos: new THREE.Vector3(1.15, 1.88, 2.38), target: new THREE.Vector3(0.0, 0.62, 1.15) },
      'btn-toggle-trunk': { pos: new THREE.Vector3(0.36, 2.12, -3.35), target: new THREE.Vector3(0.0, 0.86, -1.50) },
      'btn-rear-view': { pos: new THREE.Vector3(0.76, 0.56, -3.55), target: new THREE.Vector3(-0.08, 0.30, -1.85) },
      'btn-reset-view': EXTERIOR,
      'btn-toggle-spin': EXTERIOR,
      'btn-driver-seat': EXTERIOR
    }
    const PINS = { hood: 'btn-toggle-hood', trunk: 'btn-toggle-trunk' }
    const byId = id => document.getElementById(id)
    const pressed = id => byId(id)?.getAttribute('aria-pressed') === 'true'

    const maxPolar = controls.maxPolarAngle
    const yAxis = new THREE.Vector3(0, 1, 0)
    const container = renderer.domElement.parentElement
    const view = { glide: null, lookUnder: false, last: performance.now() }
    // h is the car's height & v its speed; yaw is the way it faces on the floor (Spin can leave it at any angle)
    const car = { up: false, resting: true, h: 0, v: 0, yaw: 0, launchAt: 0, dropAt: 0, roll: 0, rollV: 0, then: null }

    const magnet = hangMagnet()

    // Lamps on the ground under the car. They stay dark, not hidden, when unused: hiding a light makes
    // three.js recompile every material.
    const work = new THREE.DirectionalLight(0xfff8ee, 0)
    work.position.set(1.1, -3.4, 0.9)
    work.target.position.set(0, 0.2, 0)
    work.castShadow = true
    work.shadow.mapSize.set(2048, 2048)
    Object.assign(work.shadow.camera, { near: 0.5, far: 6, left: -2.3, right: 2.3, top: 2.3, bottom: -2.3 })
    work.shadow.bias = -0.0004
    work.shadow.normalBias = 0.004
    work.shadow.radius = 3
    work.shadow.autoUpdate = false
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0)
    fill.position.set(-1.6, -2.0, -2.4)
    fill.target.position.set(0, 0.2, 0)
    carRoot.add(work, work.target, fill, fill.target)

    // Light bounced up from the floor
    const sky = scene.children.find(o => o.isHemisphereLight)
    const groundColour = sky?.groundColor.clone()
    const litColour = new THREE.Color(0xaeb6c2)

    // The main light's shadow only covers the space around the car, so it goes up with it
    const key = scene.children.find(o => o.isDirectionalLight && o.castShadow)
    const keyY = key?.position.y

    const button = document.createElement('button')
    button.type = 'button'
    button.id = 'btn-underside'
    button.className = 'car-hud-btn'
    button.setAttribute('aria-pressed', 'false')
    button.textContent = 'Underside'
    byId('btn-rear-view')?.after(button)
    button.addEventListener('click', () => {
      if (car.up) drop(EXTERIOR)
      else pullUp()
    })

    // ------------------------------------------------------------------------
    // Camera
    // ------------------------------------------------------------------------
    // Swings round the magnet's axis instead of straight at the new spot, so it never cuts through the car
    function glideTo(pos, target, ms = 1100) {
      controls.dispatchEvent({ type: 'start' }) // drops any glide carmodel.js has running
      const from = new THREE.Cylindrical().setFromVector3(camera.position)
      const to = new THREE.Cylindrical().setFromVector3(pos)
      // Straight below the car the angle means nothing: keep to the side the camera is on
      if (from.radius < 0.05) from.theta = to.theta
      to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta))
      view.glide = { start: performance.now(), ms: reducedMotion ? 0 : ms, from, to, fromTarget: controls.target.clone(), toTarget: target.clone() }
    }

    const facing = (v, yaw) => v.clone().applyAxisAngle(yAxis, yaw)

    // From the side the camera is already on, far enough back for the car on the floor & the whole magnet
    function glideToWide() {
      const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const distance = clamp(Math.max(3.25 / vertical, 2.5 / (vertical * camera.aspect)), 7, controls.maxDistance)
      const side = Math.atan2(camera.position.x, camera.position.z)
      glideTo(new THREE.Vector3(Math.sin(side) * distance, 1.15, Math.cos(side) * distance), new THREE.Vector3(0, MAGNET_TOP * 0.48, 0), 800)
    }

    function glideUnder() {
      const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const wide = camera.aspect >= 1
      // The buttons cover the top & bottom of the picture, so fit the car between them
      const frame = renderer.domElement.getBoundingClientRect()
      covers.bar.hidden = false
      const above = clamp((container.querySelector('.car-hud-stack')?.getBoundingClientRect().bottom ?? frame.top) - frame.top, 0, frame.height * 0.5) / frame.height
      const below = clamp(frame.bottom - covers.bar.getBoundingClientRect().top, 0, frame.height * 0.3) / frame.height
      covers.bar.hidden = true
      const free = 1 - above - below
      // Whole car in frame: nose to the left on a wide screen, nose up on a tall one
      const distance = clamp(wide
        ? Math.max(2.2 / (vertical * camera.aspect), 0.98 / (vertical * free))
        : Math.max(1.0 / (vertical * camera.aspect), 2.15 / (vertical * free)), 2.6, 12.5)
      const lean = 0.16
      const out = Math.sin(lean) * distance
      const shift = (above - below) * vertical * distance
      const target = new THREE.Vector3(wide ? shift : 0, LIFT + 0.18, -0.04 + (wide ? 0 : shift))
      controls.maxPolarAngle = Math.PI - 0.05
      glideTo(new THREE.Vector3(target.x + (wide ? out : 0), target.y - Math.cos(lean) * distance, target.z + (wide ? 0 : out)), target, 1300)
    }

    // ------------------------------------------------------------------------
    // The car's trips to the magnet & back
    // ------------------------------------------------------------------------
    function setUp(up) {
      car.up = up
      button.setAttribute('aria-pressed', String(up))
      button.textContent = up ? 'Lower Car' : 'Underside'
      if (!up) covers.refit()
    }

    function pullUp() {
      const now = performance.now()
      const onFloor = car.resting
      const lidsOpen = pressed('btn-toggle-hood') || pressed('btn-toggle-trunk')
      if (onFloor) {
        for (const id of ['btn-driver-seat', 'btn-toggle-hood', 'btn-toggle-trunk', 'btn-toggle-spin']) if (pressed(id)) byId(id).click()
      }
      byId('inspector-close')?.click()
      car.resting = false
      car.then = null
      // On the floor it strains & rattles first, long enough for open lids to shut
      if (onFloor) car.launchAt = reducedMotion ? 0 : now + (lidsOpen ? 1000 : 550)
      setUp(true)
      if (reducedMotion) {
        car.h = LIFT
        car.yaw = 0
        view.lookUnder = false
        glideUnder()
      } else {
        view.lookUnder = true
        glideToWide()
      }
    }

    // `then` is a button to press once the car is back on its wheels
    function drop(to, then = null) {
      if (car.up) {
        setUp(false)
        car.dropAt = performance.now() + (car.v === 0 && car.h === LIFT ? 280 : 0) // hangs for a beat, then falls once its covers are back on
      }
      car.then = then
      view.lookUnder = false
      controls.maxPolarAngle = Math.PI - 0.05
      glideTo(facing(to.pos, car.yaw), facing(to.target, car.yaw))
    }

    function moveCar(now, dt) {
      if (reducedMotion) {
        car.h = car.up ? LIFT : 0
      } else {
        // The pull gets fiercer near the tips. Short steps, so the bounces don't depend on the frame rate.
        for (let left = dt / 1000; left > 0; left -= 0.004) {
          const step = Math.min(left, 0.004)
          if (car.up) {
            if (now < car.launchAt) break
            car.v += (5 + 26 * Math.pow(clamp(car.h / LIFT, 0, 1), 2)) * step
          } else {
            if (now < car.dropAt || !covers.fitted()) break
            car.v -= 13 * step
          }
          car.h += car.v * step
          if (car.up && car.h < 0) {
            // Called back while still falling
            car.h = 0
            car.v *= -0.2
          }
          const past = car.up ? car.h - LIFT : -car.h
          if (past > 0) {
            const speed = Math.abs(car.v)
            car.h = car.up ? LIFT : 0
            car.v = speed > 0.45 ? -car.v * (car.up ? 0.24 : 0.2) : 0
            if (speed > 0.45) car.rollV += Math.min(speed, 6) * (car.up ? 0.075 : -0.04)
            if (car.up) car.yaw = 0
            if (view.lookUnder) {
              view.lookUnder = false
              glideUnder()
            }
          }
        }
        // Side-to-side wobble left by each hit
        for (let left = dt / 1000; left > 0; left -= 0.004) {
          const step = Math.min(left, 0.004)
          car.rollV += (-900 * car.roll - 11 * car.rollV) * step
          car.roll += car.rollV * step
        }
        if (Math.abs(car.roll) < 0.0002 && Math.abs(car.rollV) < 0.004) car.roll = car.rollV = 0
      }

      const landed = !car.up && car.h === 0 && car.v === 0
      const strain = car.up && now < car.launchAt ? clamp(1 - (car.launchAt - now) / 500, 0, 1) : 0
      const near = car.h / LIFT
      const pitch = PITCH * smooth(0.8, 1, near)
      // Turns to line up with the magnet on the way, before the cabin reaches it
      if (car.h > 0 || landed) carRoot.rotation.y = car.yaw * (1 - smooth(0.05, 0.75, near))
      carRoot.rotation.x = -pitch
      carRoot.rotation.z = landed ? 0 : car.roll + strain * 0.011 * Math.sin(now * 0.071)
      carRoot.position.y = car.h + strain * 0.035 * Math.abs(Math.sin(now * 0.047)) + MAGNET_Z * -Math.sin(pitch)
      carRoot.position.z = MAGNET_Z * (1 - Math.cos(pitch))
      magnet.pulling(car.up && car.h < LIFT * 0.6 && !reducedMotion, now)

      if (landed) {
        car.roll = car.rollV = 0
        if (car.then && view.glide) return // some buttons start from where the camera is
        car.resting = true
        const then = car.then
        car.then = null
        if (then) then.click()
      }
    }

    function hangMagnet() {
      const group = new THREE.Group()
      group.name = 'magnet'
      group.position.set(0, TIP_Y, MAGNET_Z)
      scene.add(group)

      const bands = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat)
      bands.needsUpdate = true
      const toon = color => new THREE.MeshToonMaterial({ color, gradientMap: bands, transparent: true })
      const flat = color => new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false, fog: false })
      const finishes = { magnet_red: toon(0xb4060e), magnet_silver: toon(0xc9ced6), magnet_shine: flat(0xffb3ad), magnet_bolt: flat(0xffd21f) }
      // Ink line: the same shapes, swollen along their normals & drawn inside out
      const ink = new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.BackSide, transparent: true })
      ink.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.022;')
      }
      const bolts = { a: [], b: [] }
      const outlines = []

      loader.load('glb/underbody_magnet.glb?v=1', gltf => {
        gltf.scene.updateMatrixWorld(true)
        const meshes = []
        gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o) })
        for (const mesh of meshes) {
          const finish = mesh.material.name
          const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
          const part = new THREE.Mesh(geometry, finishes[finish] ?? finishes.magnet_red)
          group.add(part)
          if (finish === 'magnet_bolt') {
            part.visible = false
            bolts[/_(front_2|rear_1)/.test(mesh.name + mesh.parent.name) ? 'b' : 'a'].push(part)
          } else if (finish !== 'magnet_shine') {
            const outline = new THREE.Mesh(geometry, ink)
            group.add(outline)
            outlines.push(outline)
          }
        }
      })

      // Looking down through it at the parked car, it turns to glass
      const box = new THREE.Box3(new THREE.Vector3(-0.45, TIP_Y - 0.1, MAGNET_Z - 1.75), new THREE.Vector3(0.45, MAGNET_TOP + 0.1, MAGNET_Z + 1.75))
      const sight = new THREE.Ray()
      const hit = new THREE.Vector3()
      let opacity = 1
      return {
        pulling(on, now) {
          const beat = Math.floor(now / 70) % 2
          for (const part of bolts.a) part.visible = on && beat === 0
          for (const part of bolts.b) part.visible = on && beat === 1
        },
        fade(dt) {
          let goal = 1
          if (car.resting && camera.position.y > TIP_Y - 0.1) {
            sight.origin.copy(camera.position)
            sight.direction.copy(controls.target).sub(camera.position).normalize()
            if (box.containsPoint(camera.position) || sight.intersectBox(box, hit)) goal = 0.08
          }
          if (opacity === goal) return
          opacity = reducedMotion ? goal : clamp(opacity + Math.sign(goal - opacity) * dt / 250, 0.08, 1)
          for (const material of [finishes.magnet_red, finishes.magnet_silver, finishes.magnet_shine]) material.opacity = opacity
          for (const outline of outlines) outline.visible = opacity > 0.95
        }
      }
    }

    // ------------------------------------------------------------------------
    // Everything else on the page while the car is off the floor
    // ------------------------------------------------------------------------
    // The hood & trunk are against the magnet, & the other views are of a parked car. So these buttons
    // bring the car down first, then do their job.
    document.addEventListener('click', evt => {
      const el = evt.target.closest?.('button')
      if (!el || car.resting) return
      const id = PINS[el.dataset.hotspotId] ?? el.id
      if (!GROUNDED[id]) return
      evt.preventDefault()
      evt.stopImmediatePropagation()
      drop(GROUNDED[id], byId(id))
    }, true)
    // Other buttons work in mid-air, but any camera move carmodel.js makes for them would aim at the floor
    container.addEventListener('click', evt => {
      if (!car.resting && evt.target.closest?.('button')) controls.dispatchEvent({ type: 'start' })
    })
    byId('hotspot-layer')?.addEventListener('click', () => {
      // After the pin's own handler: a microtask would run before it on a real click
      if (!car.resting) setTimeout(() => controls.dispatchEvent({ type: 'start' }), 0)
    }, true)

    // Clicks on the car. carmodel.js would open the hood & trunk, so in the air find the part here and
    // press its pin instead.
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let down = null
    container.addEventListener('pointerdown', evt => {
      down = evt.target === renderer.domElement ? { x: evt.clientX, y: evt.clientY } : null
      if (!down) return
      // The viewer has taken over the camera
      view.glide = null
      view.lookUnder = false
    }, true)
    container.addEventListener('wheel', evt => {
      if (evt.target !== renderer.domElement) return
      view.glide = null
      view.lookUnder = false
    }, { capture: true, passive: true })
    container.addEventListener('pointerup', evt => {
      if (evt.defaultPrevented || car.resting || !down || evt.target !== renderer.domElement) return
      if (Math.hypot(evt.clientX - down.x, evt.clientY - down.y) > 6) return
      evt.stopPropagation()
      renderer.domElement.dispatchEvent(new PointerEvent('pointercancel', { pointerId: evt.pointerId, pointerType: evt.pointerType }))
      const rect = renderer.domElement.getBoundingClientRect()
      ndc.set(((evt.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((evt.clientY - rect.top) / rect.height) * 2)
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObject(carRoot, true).find(h => isShown(h.object))
      if (hit?.object.userData.plate) {
        if (!covers.bar.hidden) covers.takeOff(hit.object.userData.plate)
        return
      }
      const id = hit?.object.userData.showcasePartId
      if (!id || !cardMeshes[id] && id !== 'steering' && id !== 'brembo_front' && id !== 'abarth_diffuser') return
      document.querySelector(`[data-hotspot-id="${id}"]`)?.click()
      controls.dispatchEvent({ type: 'start' })
    }, true)
    const isShown = object => {
      for (let o = object; o; o = o.parent) if (!o.visible) return false
      return true
    }

    // Round "+" pins: one for the magnet, & one on each set of covers while the car hangs still
    const pinSpot = new THREE.Vector3()
    const isHanging = () => car.up && car.h === LIFT && car.v === 0
    const coverPin = (set, name, x, y, z) => ({
      id: `${set}_plates`,
      button: `btn-toggle-${set}-plates`,
      text: off => `${off ? 'Refit' : 'Remove'} ${name}`,
      shows: eye => isHanging() && eye.y < y,
      place: v => carRoot.localToWorld(v.set(x, y, z))
    })
    addPins(carRoot, [
      {
        id: 'magnet',
        button: 'btn-underside',
        signs: ['↑', '↓'],
        text: up => (up ? 'Lower Car' : 'Lift Car — See Underneath'),
        shows: () => (car.resting || isHanging()) && !pressed('btn-driver-seat'),
        place(v) {
          // Hanging, the car hides the magnet from below, so the pin moves to the sill on the driver's side
          if (car.up) return carRoot.localToWorld(v.set(0.80, 0.17, MAGNET_Z))
          // Parked, it is on the tip nearest the camera. The usual view stops just short of the magnet:
          // the pin then waits at the top of the picture, beside the button panel or, on a phone, under it.
          pinSpot.set(0, TIP_Y + 0.16, MAGNET_Z + 1.45 * (camera.position.z < MAGNET_Z ? -1 : 1)).project(camera)
          if (pinSpot.z > 1 || Math.abs(pinSpot.x) > 1 || pinSpot.y < -1) return false
          const frame = renderer.domElement.getBoundingClientRect()
          const panel = container.querySelector('.car-hud-stack')?.getBoundingClientRect()
          const room = 34 // px, keeps the pin whole
          let x = (pinSpot.x + 1) / 2 * frame.width
          let y = (1 - pinSpot.y) / 2 * frame.height
          if (panel && x < panel.right - frame.left + room && y < panel.bottom - frame.top + room) {
            if (panel.right + 2 * room < frame.right) x = panel.right - frame.left + room
            else y = panel.bottom - frame.top + room
          }
          x = clamp(x, room, frame.width - room)
          y = Math.max(y, room)
          pinSpot.set(x / frame.width * 2 - 1, 1 - y / frame.height * 2, pinSpot.z)
          return v.copy(pinSpot).unproject(camera)
        }
      },
      coverPin('front', 'Front Plates', 0, 0.15, 1.52),
      coverPin('middle', 'Tunnel Braces', 0.16, 0.13, 0.34),
      coverPin('rear', 'Rear Covers', 0.28, 0.14, -0.80)
    ])

    const lidPins = Object.keys(PINS).map(id => document.querySelector(`[data-hotspot-id="${id}"]`)).filter(Boolean)
    const spot = new THREE.Cylindrical()
    let lit = 0
    let frames = 0
    onFrame(now => {
      if (++frames % 30 === 0 && frames < 3600) openCabinSlot()
      const dt = Math.min(now - view.last, 100)
      view.last = now

      if (car.resting || car.up && now < car.launchAt) car.yaw = Math.atan2(Math.sin(carRoot.rotation.y), Math.cos(carRoot.rotation.y))
      covers.update(dt)
      if (!car.resting) moveCar(now, dt)
      const hanging = car.up && car.h === LIFT && car.v === 0
      if (covers.bar.hidden === hanging) covers.bar.hidden = !hanging

      const k = smooth(0.1, 0.9, car.h / LIFT)
      if (k !== lit) {
        lit = k
        work.intensity = 2.5 * k
        fill.intensity = 1.0 * k
        if (sky) sky.groundColor.copy(groundColour).lerp(litColour, k)
      }
      work.shadow.autoUpdate = k > 0
      if (key && key.target.position.y !== car.h) {
        key.position.y = keyY + car.h
        key.target.position.y = car.h
        key.target.updateMatrixWorld()
      }
      // carmodel.js shows these by the camera's height above the floor, not above the car
      for (const pin of lidPins) pin.style.visibility = camera.position.y < car.h + 0.5 && car.h > 0.05 ? 'hidden' : ''
      magnet.fade(dt)

      if (view.glide) {
        const { start, ms, from, to, fromTarget, toTarget } = view.glide
        const t = ms ? clamp((now - start) / ms, 0, 1) : 1
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        spot.set(lerp(from.radius, to.radius, e), lerp(from.theta, to.theta, e), lerp(from.y, to.y, e))
        controls.target.lerpVectors(fromTarget, toTarget, e)
        camera.position.setFromCylindrical(spot)
        if (t >= 1) view.glide = null
      }
      // Bring the lowest camera angle back up with the car, taking the camera along if it is still under
      if (!car.up && !view.glide && controls.maxPolarAngle !== maxPolar) {
        controls.maxPolarAngle = car.resting ? Math.max(maxPolar, controls.maxPolarAngle - dt * 0.004) : Math.max(maxPolar, controls.getPolarAngle())
      }
    })
  }

  // Runs right before each frame is drawn, after carmodel.js has moved its camera
  function onFrame(update) {
    const previous = scene.onBeforeRender
    scene.onBeforeRender = function (...args) {
      previous.apply(this, args)
      update(performance.now())
    }
  }
}
