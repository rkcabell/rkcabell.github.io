// Engine bay of the 2017 124 Spider Abarth (US, left-hand drive). Called by carmodel.js once scene.gltf is in the scene.
//
// Plan positions were traced from two photos of real bays: a black left-hand-drive car (all positions) and a red
// one (finishes). plans/engine-bay.md lists the evidence for each part. Mesh names start with the prefixes in
// ENGINE_PARTS (carmodel.js), which is what makes a part clickable: cover_, eng_, turbo_, airbox_, batt_ ...
//
// Moulded and pressed parts are height fields cut to an outline: an outline is a function giving the signed
// distance to its edge at any (x, z), negative inside. mould() adds the side wall.
//
// Axes are the car's: x = driver's side (+), y = up, z = front (+), metres.
import * as THREE from 'three'

const { clamp, lerp } = THREE.MathUtils
const smooth = (from, to, v) => {
  const t = clamp((v - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}
// Piecewise-linear lookup in [[key, value], ...]
const table = rows => v => {
  if (v <= rows[0][0]) return rows[0][1]
  for (let i = 1; i < rows.length; i++) {
    if (v <= rows[i][0]) return lerp(rows[i - 1][1], rows[i][1], (v - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]))
  }
  return rows[rows.length - 1][1]
}

// ============================================================================
// Outlines
// ============================================================================
function polygon(points) {
  const n = points.length
  const shape = (x, z) => {
    let best = Infinity
    let inside = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, az] = points[i]
      const [bx, bz] = points[j]
      const ex = bx - ax
      const ez = bz - az
      const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1)
      const dx = x - ax - ex * t
      const dz = z - az - ez * t
      best = Math.min(best, dx * dx + dz * dz)
      if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best)
  }
  shape.points = points
  return shape
}

// Rounds each corner: r is one radius, or a radius per point
function rounded(points, r, steps = 5) {
  const out = []
  const n = points.length
  points.forEach((p, i) => {
    const radius = Array.isArray(r) ? r[i] : r
    const a = points[(i + n - 1) % n]
    const b = points[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1
    const ta = Math.min(radius, la * 0.48) / la
    const tb = Math.min(radius, lb * 0.48) / lb
    if (radius < 1e-5) { out.push([...p]); return }
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const u = 1 - t
      out.push([0, 1].map(c =>
        u * u * lerp(p[c], a[c], ta) + 2 * u * t * p[c] + t * t * lerp(p[c], b[c], tb)))
    }
  })
  return out
}
const roundPoly = (points, r, steps) => polygon(rounded(points, r, steps))
// Closed outline from its driver's-side half, listed from one end of the centreline to the other
const mirrored = half => [...half, ...half.filter(p => p[0] !== 0).reverse().map(([x, z]) => [-x, z])]
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]

// Band of the given half-width along a path of [x, z]
const band = (path, half) => (x, z) => {
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]
    const ex = path[i][0] - ax
    const ez = path[i][1] - az
    const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1)
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t))
  }
  return best - half
}
const disc = (cx, cz, r) => (x, z) => Math.hypot(x - cx, z - cz) - r
const oval = (cx, cz, rx, rz) => (x, z) => (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz)
const union = (...shapes) => (x, z) => Math.min(...shapes.map(s => s(x, z)))
const both = (...shapes) => (x, z) => Math.max(...shapes.map(s => s(x, z)))
const without = (shape, ...holes) => (x, z) => Math.max(shape(x, z), ...holes.map(h => -h(x, z)))
// The same outline read from a grid: much quicker where it is asked for thousands of times
function sampled(shape, [x0, x1, z0, z1], cell) {
  const nx = Math.ceil((x1 - x0) / cell)
  const nz = Math.ceil((z1 - z0) / cell)
  const grid = new Float32Array((nx + 1) * (nz + 1))
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) grid[j * (nx + 1) + i] = shape(x0 + i * cell, z0 + j * cell)
  return (x, z) => {
    const u = (x - x0) / cell
    const v = (z - z0) / cell
    const i = clamp(Math.floor(u), 0, nx - 1)
    const j = clamp(Math.floor(v), 0, nz - 1)
    const k = j * (nx + 1) + i
    return lerp(lerp(grid[k], grid[k + 1], u - i), lerp(grid[k + nx + 1], grid[k + nx + 2], u - i), v - j)
  }
}
// 0 outside an embossed area, 1 once e inside its edge
const emboss = (d, e) => smooth(0, -e, d)
// Height lost where a surface rolls over within r of its edge
const roll = (d, r) => {
  if (d <= -r) return 0
  const t = clamp((d + r) / r, 0, 1)
  return r * t * t
}

// ============================================================================
// Meshes
// ============================================================================
function build(position, normal, uv, index) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  if (!normal) g.computeVertexNormals()
  return g
}

function merge(list) {
  const position = []
  const normal = []
  const uv = []
  const index = []
  for (const g of list.flat(Infinity)) {
    const at = position.length / 3
    for (const v of g.attributes.position.array) position.push(v)
    for (const v of g.attributes.normal.array) normal.push(v)
    for (const v of g.attributes.uv.array) uv.push(v)
    if (g.index) for (const i of g.index.array) index.push(i + at)
    else for (let i = 0; i < g.attributes.position.count; i++) index.push(i + at)
  }
  return build(position, normal, uv, index)
}

// Height field cut to an outline. Texture coordinates are metres.
function stamp({ box: [x0, x1, z0, z1], cell = 0.005, shape, height }) {
  const nx = Math.ceil((x1 - x0) / cell)
  const nz = Math.ceil((z1 - z0) / cell)
  const at = (i, j) => j * (nx + 1) + i
  const dist = new Float32Array((nx + 1) * (nz + 1))
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) dist[at(i, j)] = shape(x0 + i * cell, z0 + j * cell)
  const near = (x, z) => {
    const u = clamp((x - x0) / cell, 0, nx - 1e-6)
    const v = clamp((z - z0) / cell, 0, nz - 1e-6)
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const k = at(i, j)
    return lerp(lerp(dist[k], dist[k + 1], u - i), lerp(dist[k + nx + 1], dist[k + nx + 2], u - i), v - j)
  }
  const position = []
  const normal = []
  const uv = []
  const index = []
  const known = new Map()
  const e = Math.min(cell * 0.3, 0.0012)
  const add = (x, z, d) => {
    const y = height(x, z, d)
    // Slope from points on the inner side, so a rolled edge keeps its shading up to the cut
    const slope = (dx, dz) => {
      const [p, q] = [near(x + dx, z + dz), near(x - dx, z - dz)]
      const [xa, za, da] = p < 0 || p < q ? [x + dx, z + dz, p] : [x, z, d]
      const [xb, zb, db] = q < 0 || q < p ? [x - dx, z - dz, q] : [x, z, d]
      return (height(xa, za, Math.min(da, 0)) - height(xb, zb, Math.min(db, 0))) / (Math.hypot(xa - xb, za - zb) || 1)
    }
    const n = new THREE.Vector3(-slope(e, 0), 1, -slope(0, e)).normalize()
    position.push(x, y, z)
    normal.push(n.x, n.y, n.z)
    uv.push(x, z)
    return position.length / 3 - 1
  }
  const corner = (i, j) => {
    const k = at(i, j) * 3
    if (!known.has(k)) known.set(k, add(x0 + i * cell, z0 + j * cell, dist[at(i, j)]))
    return known.get(k)
  }
  const crossing = (ia, ja, ib, jb) => {
    const [a, b] = [at(ia, ja), at(ib, jb)]
    const k = Math.min(a, b) * 3 + (ja === jb ? 1 : 2)
    if (!known.has(k)) {
      const t = dist[a] / (dist[a] - dist[b])
      known.set(k, add(x0 + lerp(ia, ib, t) * cell, z0 + lerp(ja, jb, t) * cell, 0))
    }
    return known.get(k)
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const ring = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]
      const inside = ring.map(([a, b]) => dist[at(a, b)] < 0)
      if (!inside.includes(true)) continue
      const face = []
      for (let c = 0; c < 4; c++) {
        const [a, b] = ring[c]
        const next = (c + 1) % 4
        if (inside[c]) face.push(corner(a, b))
        if (inside[c] !== inside[next]) face.push(crossing(a, b, ...ring[next]))
      }
      for (let k = 1; k < face.length - 1; k++) index.push(face[0], face[k], face[k + 1])
    }
  }
  return build(position, normal, uv, index)
}

// Wall hanging from an outline. drops(x, z, normalX, normalZ) lists [outward offset, y, optional shift in x] from top to bottom.
function skirt(points, drops, { closed = true, flip = false } = {}) {
  const n = points.length
  let area = 0
  points.forEach(([x, z], i) => { const [a, b] = points[(i + 1) % n]; area += x * b - a * z })
  const turn = area > 0 ? 1 : -1
  const position = []
  const uv = []
  const index = []
  let run = 0
  const count = closed ? n + 1 : n
  let rows = 0
  for (let i = 0; i < count; i++) {
    const [x, z] = points[i % n]
    const [ax, az] = closed ? points[(i + n - 1) % n] : points[Math.max(i - 1, 0)]
    const [bx, bz] = closed ? points[(i + 1) % n] : points[Math.min(i + 1, n - 1)]
    const len = Math.hypot(bx - ax, bz - az) || 1
    const ox = ((bz - az) / len) * turn
    const oz = (-(bx - ax) / len) * turn
    if (i) run += Math.hypot(x - points[i - 1][0], z - points[i - 1][1])
    const list = drops(x, z, ox, oz)
    rows = list.length
    for (const [out, y, shiftX = 0] of list) {
      position.push(x + ox * out + shiftX, y, z + oz * out)
      uv.push(run, y)
    }
  }
  for (let i = 0; i < count - 1; i++) {
    for (let k = 0; k < rows - 1; k++) {
      const a = i * rows + k
      const [b, c, d] = [a + 1, a + rows, a + rows + 1]
      if ((turn > 0) !== flip) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  const g = build(position, null, uv, index)
  if (closed) { // one normal across the seam
    const N = g.attributes.normal
    for (let k = 0; k < rows; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(N, k).add(new THREE.Vector3().fromBufferAttribute(N, (count - 1) * rows + k)).normalize()
      N.setXYZ(k, v.x, v.y, v.z)
      N.setXYZ((count - 1) * rows + k, v.x, v.y, v.z)
    }
  }
  return g
}

// Moulded solid seen from above: a top surface with rolled edges, and a wall down to base
function mould({ points, r = 0.008, top, base, edge = 0.006, flare = 0.004, cell = 0.005, holes = [] }) {
  const outline = polygon(rounded(points, r))
  const xs = outline.points.map(p => p[0])
  const zs = outline.points.map(p => p[1])
  const pad = cell
  const topAt = typeof top === 'function' ? top : () => top
  const baseAt = typeof base === 'function' ? base : () => base
  const area = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad]
  const quick = holes.length ? sampled(outline, area, cell) : null
  const surface = stamp({
    box: area, cell, shape: holes.length ? without(outline, ...holes) : outline,
    height: (x, z, own) => { const d = quick ? quick(x, z) : own; return topAt(x, z, d) - roll(d, edge) }
  })
  const wall = skirt(outline.points, (x, z) => {
    const from = topAt(x, z, 0) - edge
    const to = baseAt(x, z)
    return [0, 0.34, 0.67, 1].map(t => [flare * t, lerp(from, to, t)])
  })
  return merge([surface, wall])
}

// Flat picture laid on a surface: the canvas reads as it would to someone standing at the front bumper
function decal([x0, x1, z0, z1], height, cell = 0.01) {
  const g = stamp({ box: [x0, x1, z0, z1], cell: Math.min(cell, (x1 - x0) / 3), shape: () => -1, height })
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) - x0) / (x1 - x0), 1 - (position.getZ(i) - z0) / (z1 - z0))
  return g
}

// Flat sheet-metal plate with softened edges, lying at height y
function plate(points, holes, y, thick, bevel = 0.0012) {
  const toShape = (list, Kind) => new Kind(list.map(([x, z]) => new THREE.Vector2(x, -z)))
  const shape = toShape(points, THREE.Shape)
  shape.holes = holes.map(h => toShape(h, THREE.Path))
  return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 })
    .rotateX(-Math.PI / 2).translate(0, y - thick - bevel, 0)
}
const ringPoints = (cx, cz, r, n = 56) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)])

const curveOf = points => new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal')
// Hose or pipe through points; radius may be a function of position along it (0..1). uv: around 0..1, along metres.
function hose(points, radius, { sides = 14, step = 0.008, caps = true } = {}) {
  const curve = curveOf(points)
  const length = curve.getLength()
  const count = Math.max(2, Math.round(length / step))
  const frames = curve.computeFrenetFrames(count, false)
  const r = typeof radius === 'function' ? radius : () => radius
  const position = []
  const uv = []
  const index = []
  for (let i = 0; i <= count; i++) {
    const p = curve.getPointAt(i / count)
    const ri = r(i / count, length)
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2
      const v = p.clone().addScaledVector(frames.normals[i], Math.cos(a) * ri).addScaledVector(frames.binormals[i], Math.sin(a) * ri)
      position.push(v.x, v.y, v.z)
      uv.push(s / sides, (i / count) * length)
      if (i < count && s < sides) {
        const o = i * (sides + 1) + s
        index.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1)
      }
    }
  }
  if (caps) {
    for (const end of [0, count]) {
      const p = curve.getPointAt(end / count)
      const c = position.length / 3
      position.push(p.x, p.y, p.z)
      uv.push(0, 0)
      for (let s = 0; s < sides; s++) {
        const o = end * (sides + 1) + s
        if (end) index.push(c, o, o + 1)
        else index.push(c, o + 1, o)
      }
    }
  }
  const g = build(position, null, uv, index)
  const N = g.attributes.normal // weld the seam
  for (let i = 0; i <= count; i++) {
    const [a, b] = [i * (sides + 1), i * (sides + 1) + sides]
    const v = new THREE.Vector3().fromBufferAttribute(N, a).add(new THREE.Vector3().fromBufferAttribute(N, b)).normalize()
    N.setXYZ(a, v.x, v.y, v.z)
    N.setXYZ(b, v.x, v.y, v.z)
  }
  return g
}

// Turned part: profile [[radius, along], ...] about an axis from `at` toward `to` (default straight up)
function turned(profile, at, dir = [0, 1, 0], segments = 32) {
  // Split at sharp corners so they shade as edges
  const runs = [[profile[0]]]
  for (let i = 1; i < profile.length; i++) {
    runs[runs.length - 1].push(profile[i])
    if (i === profile.length - 1) break
    const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]]
    const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])))
    if (turn > 0.7) runs.push([b])
  }
  const g = merge(runs.map(run => new THREE.LatheGeometry(run.map(([r, y]) => new THREE.Vector2(r, y)), segments)))
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()))
  g.translate(...at)
  return g
}
const rod = (a, b, r, sides = 12) => hose([a, a.map((v, i) => (v + b[i]) / 2), b], r, { sides, step: 1 })

function hexBolt(at, r = 0.007, dir = [0, 1, 0]) {
  const washer = turned([[0, 0.0015], [r * 1.45, 0.0015], [r * 1.5, 0], [r * 1.5, -0.001]], at, dir, 18)
  const head = new THREE.CylinderGeometry(r * 0.94, r, r * 0.9, 6)
  head.translate(0, r * 0.45 + 0.001, 0)
  head.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()))
  head.translate(...at)
  return [washer, head.toNonIndexed()]
}

function box(cx, cy, cz, w, h, d, turnY = 0) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.rotateY(turnY)
  g.translate(cx, cy, cz)
  return g
}

// Worm-drive hose clamp around a point of a hose
function clampRing(at, dir, r, screw = [0, 1, 0]) {
  const n = new THREE.Vector3(...dir).normalize()
  const s = new THREE.Vector3(...screw).addScaledVector(n, -n.dot(new THREE.Vector3(...screw))).normalize()
  const bandG = turned([[r, -0.005], [r + 0.0016, -0.005], [r + 0.0016, 0.005], [r, 0.005]], at, dir, 36)
  const across = new THREE.Vector3().crossVectors(n, s)
  const c = new THREE.Vector3(...at).addScaledVector(s, r + 0.005)
  return [bandG, rod(c.clone().addScaledVector(across, -0.009).toArray(), c.clone().addScaledVector(across, 0.009).toArray(), 0.0045, 10)]
}

// ============================================================================
// Textures and finishes
// ============================================================================
function canvasTexture(w, h, draw, { colour = false, repeat } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (colour) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.repeat.set(...repeat)
  return t
}
function greyTexture(size, paint, options) {
  return canvasTexture(size, size, ctx => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = clamp(paint(x, y), 0, 255)
        image.data.set([v, v, v, 255], (y * size + x) * 4)
      }
    }
    ctx.putImageData(image, 0, 0)
  }, options)
}

function buildMaterials(envMap, paint) {
  const speck = Array.from({ length: 256 * 256 }, () => Math.random())
  const fine = (x, y) => speck[(y & 255) * 256 + (x & 255)]
  // Repeats are per metre: stamp() and mould() use metres for texture coordinates
  const grain = greyTexture(256, (x, y) => 128 + 60 * (fine(x, y) - 0.5) + 70 * (fine(x >> 1, y >> 1) - 0.5) + 60 * (fine(x >> 2, y >> 2) - 0.5), { repeat: [34, 34] })
  const cast = greyTexture(256, (x, y) => 128 + 90 * (fine(x >> 1, y >> 1) - 0.5) + 80 * (fine(x >> 2, y >> 2) - 0.5), { repeat: [30, 30] })
  const weave = greyTexture(64, (x, y) => {
    const u = ((x + y) & 15) / 15
    const v = ((x - y) & 15) / 15
    return 70 + 150 * (((x >> 3) + (y >> 3)) & 1 ? Math.sin(u * Math.PI) : Math.sin(v * Math.PI))
  }, { repeat: [5, 55] })
  const make = (name, p) => new THREE.MeshStandardMaterial({ name: `eb_${name}`, envMap, side: THREE.DoubleSide, ...p })
  return {
    paint,
    trim: make('trim', { color: 0x161719, roughness: 0.62, bumpMap: grain, bumpScale: 0.3, envMapIntensity: 0.45 }),
    cover: make('cover', { color: 0x191a1c, roughness: 0.56, bumpMap: grain, bumpScale: 0.35, envMapIntensity: 0.5 }),
    plastic: make('plastic', { color: 0x151618, roughness: 0.5, bumpMap: grain, bumpScale: 0.2, envMapIntensity: 0.6 }),
    satin: make('satin', { color: 0x101113, roughness: 0.36, metalness: 0.25, envMapIntensity: 0.8 }),
    rubber: make('rubber', { color: 0x141415, roughness: 0.72, envMapIntensity: 0.45 }),
    sleeve: make('sleeve', { color: 0x1d1e20, roughness: 0.68, bumpMap: weave, bumpScale: 1.4, envMapIntensity: 0.6 }),
    dark: make('dark', { color: 0x08090a, roughness: 0.95, envMapIntensity: 0.12 }),
    hole: new THREE.MeshBasicMaterial({ name: 'eb_hole', color: 0x030303, side: THREE.DoubleSide }),
    zinc: make('zinc', { color: 0xb9b8b2, roughness: 0.34, metalness: 0.85, envMapIntensity: 1.0 }),
    gold: make('gold', { color: 0xb8a578, roughness: 0.4, metalness: 0.8, envMapIntensity: 1.0 }),
    alloy: make('alloy', { color: 0xb4b5b5, roughness: 0.48, metalness: 0.7, bumpMap: cast, bumpScale: 0.7, envMapIntensity: 0.95 }),
    engine: make('engine', { color: 0x4b4c4d, roughness: 0.62, metalness: 0.5, bumpMap: cast, bumpScale: 0.8, envMapIntensity: 0.7 }),
    block: make('block', { color: 0x37383a, roughness: 0.72, metalness: 0.5, bumpMap: cast, bumpScale: 1.0, envMapIntensity: 0.6 }),
    iron: make('iron', { color: 0x59483c, roughness: 0.75, metalness: 0.45, bumpMap: cast, bumpScale: 1.0, envMapIntensity: 0.7 }),
    heat: make('heat', { color: 0x75543b, roughness: 0.46, metalness: 0.75, envMapIntensity: 0.95 }),
    white: make('white', { color: 0xc9c8c0, roughness: 0.46, envMapIntensity: 0.35 }),
    cream: make('cream', { color: 0xbfb392, roughness: 0.46, envMapIntensity: 0.35 }),
    clip: make('clip', { color: 0xc4c4c0, roughness: 0.5, envMapIntensity: 0.5 }),
    green: make('green', { color: 0x0a7a30, roughness: 0.45, envMapIntensity: 0.6 }),
    blue: make('blue', { color: 0x0b3f9c, roughness: 0.45, envMapIntensity: 0.6 }),
    yellow: make('yellow', { color: 0xd39a00, roughness: 0.45, envMapIntensity: 0.6 }),
    pink: make('pink', { color: 0xb80f68, roughness: 0.42, envMapIntensity: 0.6 })
  }
}

// ============================================================================
// Hood opening, measured on scene.gltf: half-width and height of the edge at each z
// ============================================================================
const EDGE = [[0.45, 0.714], [0.63, 0.727], [0.81, 0.725], [0.99, 0.721], [1.08, 0.718], [1.17, 0.714], [1.26, 0.709], [1.35, 0.697], [1.423, 0.684], [1.471, 0.654], [1.51, 0.620], [1.585, 0.582], [1.605, 0.566], [1.691, 0.508], [1.713, 0.468], [1.729, 0.425], [1.748, 0.363], [1.767, 0.289], [1.781, 0.211], [1.794, 0.101], [1.799, 0]]
const edgeY = table([[0.45, 0.843], [0.81, 0.838], [0.99, 0.835], [1.08, 0.833], [1.17, 0.828], [1.26, 0.820], [1.35, 0.805], [1.44, 0.790], [1.53, 0.766], [1.62, 0.738], [1.71, 0.722], [1.80, 0.726]])
const BAY_BOX = [-0.76, 0.76, 0.44, 1.84]
const opening = sampled(polygon(mirrored([...EDGE.map(([z, x]) => [x, z]).reverse(), [0, 0.45]])), BAY_BOX, 0.005)

// Inner edge of the red metal: front panel, side, strut tower, side, firewall corner
const TOWER = { x: 0.543, z: 1.182, y: 0.680 }
const WELL = rounded(mirrored([
  [0, 1.592], [0.14, 1.590], [0.25, 1.575], [0.36, 1.556], [0.48, 1.526], [0.553, 1.496], [0.580, 1.450], [0.584, 1.330],
  [0.572, 1.302], [0.510, 1.290], [0.455, 1.250], [0.436, 1.182], [0.455, 1.114], [0.510, 1.074], [0.572, 1.062], [0.584, 1.030],
  [0.586, 0.76], [0.570, 0.690], [0, 0.690]
]), 0.022, 4)
const well = sampled(polygon(WELL), BAY_BOX, 0.004)

// Height of the red metal around the bay
function shellY(x, z) {
  const ax = Math.abs(x)
  const d = -opening(x, z)
  const ledge = lerp(0.708, 0.700, smooth(1.35, 1.55, z)) - 0.006 * smooth(1.68, 1.79, z)
  let y = lerp(edgeY(z) - 0.013, ledge, smooth(0.004, 0.058, d))
  // Strut tower top, a little lower than the ledge
  const tower = Math.hypot(ax - TOWER.x, z - TOWER.z)
  y = lerp(TOWER.y, y, smooth(0.084, 0.132, tower))
  // Front panel: rear lip, a step along its length, a raised seat for each pad, two round pressings
  const front = smooth(1.50, 1.53, z)
  const stepZ = 1.617 - 0.022 * smooth(0.18, 0.26, ax) - 0.3 * Math.max(0, ax - 0.42)
  y -= 0.012 * front * smooth(stepZ - 0.013, stepZ + 0.005, z) * smooth(0.56, 0.40, ax)
  y += 0.014 * emboss(oval(0.308, 1.631, 0.070, 0.035)(ax, z), 0.014)
  y += 0.006 * emboss(disc(0.268, 1.681, 0.023)(ax, z), 0.010)
  y -= 0.0035 * emboss(roundPocket(ax, z), 0.014)
  y -= 0.05 * smooth(0.80, 0.76, z) // tucks under the cowl
  return y - roll(well(x, z) * -1, 0.010)
}
const roundPocket = roundPoly([[0.03, 1.632], [0.17, 1.632], [0.21, 1.664], [0.13, 1.672], [0.03, 1.664]], 0.012)

// How far out the bay's side wall is at a given height
const wallX = table([[0.30, 0.425], [0.38, 0.466], [0.48, 0.478], [0.535, 0.530], [0.60, 0.570], [0.70, 0.584]])

function buildShell({ add, mat }) {
  const latchHole = roundPoly(mirrored([[0, 1.676], [0.088, 1.676], [0.112, 1.700], [0.112, 1.780], [0, 1.780]]), 0.010)
  const outer = (x, z) => opening(x, z) - 0.010
  const metal = without(outer, well, latchHole, (x, z) => Math.max(z - 0.69, Math.abs(x) - 0.62), (x, z) => z - 0.512) // the door pillar starts there
  add('bay_shell', stamp({ box: [-0.745, 0.745, 0.50, 1.815], cell: 0.0042, shape: metal, height: shellY }), mat.paint)

  // Walls below it
  // They slope in toward the frame rails, clear of the suspension mounts behind them
  const run = []
  const start = WELL.reduce((best, [x, z], i) => (z < 0.76 && x < 0 && z > 0.70 && (best < 0 || z < WELL[best][1]) ? i : best), -1)
  for (let i = 0; i < WELL.length; i++) {
    const [a, b] = [WELL[(start + i) % WELL.length], WELL[(start + i + 1) % WELL.length]]
    if (Math.min(a[1], b[1]) < 0.70) continue
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.015)
    for (let k = 0; k < steps; k++) run.push([lerp(a[0], b[0], k / steps), lerp(a[1], b[1], k / steps)])
  }
  const wallAt = (x, z) => {
    const top = shellY(x, z)
    if (z > 1.50) return [0, 0.012, 0.03, 0.05, 0.07, 0.09, 0.10, 0.11, 0.12].map(h => [-0.004 * smooth(0, 0.02, h), top - h, 0])
    return [top, top - 0.012, 0.62, 0.585, 0.555, 0.52, 0.48, 0.40, 0.30].map((y, k) => {
      const pull = Math.max(0, Math.abs(x) - wallX(y)) * smooth(1.50, 1.44, z)
      return [k ? -0.003 - 0.001 * k : 0, y, k ? -Math.sign(x) * pull : 0]
    })
  }
  add('bay_walls', skirt(run, (x, z) => wallAt(x, z).slice(0, 8), { closed: false }), mat.paint)
  // The rails at the bottom are black, and so is everything facing the road
  add('bay_wall_foot', skirt(run, (x, z) => { const w = wallAt(x, z); return w.length === 9 ? [w[z > 1.50 ? 8 : 7], w[8]] : w }, { closed: false }), mat.dark)
  add('bay_floor', stamp({ box: [-0.6, 0.6, 0.66, 1.72], cell: 0.02, shape: without(polygon(rect(-0.50, 0.50, 0.78, 1.70)), polygon(rect(-0.402, 0.402, 0.70, 1.80))), height: () => 0.300 }), mat.dark)

  // Black underneath, so no paint shows between the subframe and the cabin floor
  add('bay_floor_rear', stamp({ box: [-0.7, 0.7, 0.6, 0.86], cell: 0.05, shape: polygon(rect(-0.64, 0.64, 0.655, 0.80)), height: () => 0.312 }), mat.dark)

  // Black panels either side of the radiator, seen through the grille
  add('bay_radiator_baffles', merge([1, -1].map(s => box(s * 0.420, 0.480, 1.652, 0.175, 0.390, 0.004))), mat.dark)

  // Firewall: a pressed panel with a shelf under the cowl
  const wallZ = table([[0.20, 0.690], [0.55, 0.690], [0.60, 0.698], [0.664, 0.700], [0.676, 0.738], [0.690, 0.744], [0.700, 0.740], [0.712, 0.712], [0.80, 0.706]])
  const position = []
  const uv = []
  const index = []
  const foot = [] // black below the engine's middle
  const [nu, nv] = [90, 80]
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const x = lerp(-0.640, 0.640, i / nu)
      const y = lerp(0.316, 0.772, j / nv)
      let z = wallZ(y)
      z += 0.010 * emboss(roundPoly(rect(0.25, 0.53, 0.42, 0.64), 0.04)(Math.abs(x), y), 0.02)
      position.push(x, y, z)
      uv.push(x, y)
      if (i < nu && j < nv) { const o = j * (nu + 1) + i; (y < 0.50 ? foot : index).push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1) }
    }
  }
  add('bay_firewall', build(position, null, uv, index), mat.paint)
  add('bay_firewall_foot', build(position, null, uv, foot), mat.dark)

  // Tower tops: black reinforcement, three studs
  for (const s of [1, -1]) {
    add('bay_tower_plate', turned([[0.030, 0.001], [0.034, 0.004], [0.070, 0.004], [0.074, 0]], [s * TOWER.x, TOWER.y, TOWER.z], [0, 1, 0], 40), mat.satin)
    add('bay_tower_cap', turned([[0, 0.012], [0.020, 0.012], [0.027, 0.006], [0.030, 0]], [s * TOWER.x, TOWER.y, TOWER.z]), mat.rubber)
    add('bay_tower_nuts', merge([0.6, 2.7, 4.8].map(a => hexBolt([s * TOWER.x + 0.052 * Math.cos(a), TOWER.y + 0.004, TOWER.z + 0.052 * Math.sin(a)], 0.008))), mat.zinc)
  }

  buildCowl({ add, mat })
  buildFrontTrim({ add, mat })
}

// ============================================================================
// Black panel between the windshield and the bay
// ============================================================================
const glassZ = table([[0, 0.640], [0.12, 0.636], [0.24, 0.622], [0.36, 0.596], [0.48, 0.560], [0.55, 0.535], [0.62, 0.490], [0.70, 0.452]])
const sealZ = table([[0, 0.722], [0.29, 0.727], [0.38, 0.740], [0.46, 0.760], [0.55, 0.778], [0.70, 0.788]])
function cowlY(x, z) {
  const ax = Math.abs(x)
  const t = clamp((z - glassZ(ax)) / (sealZ(ax) - glassZ(ax)), 0, 1)
  let y = lerp(0.853, 0.792, smooth(0.0, 1.0, t) * 0.75 + t * 0.25) - 0.016 * smooth(0.35, 0.70, ax)
  y -= 0.006 * smooth(0.12, 0.20, t) * smooth(0.36, 0.28, t) // gutter behind the panel's crease
  for (const cx of [-0.52, -0.255, 0.125, 0.33, 0.53]) {
    const r = Math.hypot(x - cx, z - lerp(glassZ(Math.abs(cx)), sealZ(Math.abs(cx)), 0.52))
    y -= 0.004 * smooth(0.015, 0.011, r)
  }
  return y
}
function buildCowl({ add, mat }) {
  const region = (x, z) => Math.max(Math.abs(x) - 0.692, glassZ(Math.abs(x)) - 0.03 - z, z - sealZ(Math.abs(x)))
  const joint = (x, z) => 0.0011 - Math.abs(x + 0.035)
  add('bay_cowl', stamp({ box: [-0.70, 0.70, 0.40, 0.80], cell: 0.006, shape: both(region, joint), height: cowlY }), mat.trim)
  // Screw caps
  add('bay_cowl_caps', merge([-0.52, -0.255, 0.125, 0.33, 0.53].map(x => {
    const z = lerp(glassZ(Math.abs(x)), sealZ(Math.abs(x)), 0.52)
    return turned([[0, 0.003], [0.006, 0.003], [0.009, 0.0005], [0.0105, 0]], [x, cowlY(x, z), z], [0, 0.9, 0.4], 20)
  })), mat.rubber)
  // Vent grilles: rows of small square holes
  const holes = []
  const vent = (x0, x1, t0, t1) => {
    for (let x = x0; x <= x1; x += 0.0085) {
      for (let k = 0; k < 9; k++) {
        const t = lerp(t0, t1, k / 8)
        const z = lerp(glassZ(Math.abs(x)), sealZ(Math.abs(x)), t)
        if (k && Math.hypot(z - holes[holes.length - 1]?.[1], cowlY(x, z) - cowlY(x, holes[holes.length - 1]?.[1])) < 0.0082 && holes[holes.length - 1][0] === x) continue
        holes.push([x, z])
      }
    }
  }
  vent(-0.180, -0.090, 0.42, 0.72)
  vent(0.165, 0.225, 0.42, 0.66)
  vent(0.425, 0.465, 0.40, 0.85)
  vent(0.565, 0.665, 0.45, 0.90)
  add('bay_cowl_vents', merge(holes.map(([x, z]) => {
    const g = new THREE.PlaneGeometry(0.0056, 0.0056)
    const slope = (cowlY(x, z + 0.003) - cowlY(x, z - 0.003)) / 0.006
    g.rotateX(-Math.PI / 2 - Math.atan(slope))
    g.translate(x, cowlY(x, z) + 0.0008, z)
    return g
  })), mat.hole)
  // Washer nozzles
  for (const x of [-0.24, 0.245]) {
    const z = lerp(glassZ(0.24), sealZ(0.24), 0.10)
    add('bay_washer_jet', mould({ points: rect(x - 0.009, x + 0.009, z - 0.012, z + 0.012), r: 0.006, top: cowlY(x, z) + 0.010, base: cowlY(x, z) - 0.006, edge: 0.005, cell: 0.002 }), mat.plastic)
  }
  // Rubber seal along the front edge, on a black carrier
  const line = []
  for (let x = -0.70; x <= 0.7001; x += 0.05) line.push([x, cowlY(x, sealZ(Math.abs(x))) + 0.004, sealZ(Math.abs(x)) + 0.008])
  add('bay_cowl_seal', hose(line, 0.0115, { sides: 14, step: 0.02 }), mat.rubber)
  add('bay_cowl_carrier', hose(line.map(([x, y, z]) => [x, y - 0.018, z + 0.006]), 0.0095, { sides: 10, step: 0.02 }), mat.plastic)
}

// ============================================================================
// Black trim over the front corners, fender strips, pads, latch
// ============================================================================
const trimEdge = [[0.700, 1.512], [0.607, 1.514], [0.512, 1.545], [0.429, 1.597], [0.372, 1.640], [0.300, 1.692], [0.232, 1.700], [0.205, 1.686], [0.150, 1.686], [0.122, 1.704], [0.108, 1.735], [0.108, 1.830], [0.80, 1.830]]
const trimRise = roundPoly([[0.640, 1.545], [0.560, 1.560], [0.470, 1.610], [0.360, 1.700], [0.420, 1.712], [0.520, 1.655], [0.600, 1.590]], 0.02)
function trimY(x, z, d) {
  const ax = Math.abs(x)
  const e = -opening(x, z)
  let y = Math.max(lerp(edgeY(z) - 0.012, 0.708, smooth(0.0, 0.075, e)), 0.709)
  y += 0.008 * emboss(trimRise(ax, z), 0.020)
  return y - roll(d, 0.004)
}
function buildFrontTrim({ add, mat }) {
  for (const s of [1, -1]) {
    const area = roundPoly(trimEdge.map(([x, z]) => [s * x, z]), 0.010)
    const shape = both(area, (x, z) => opening(x, z) - 0.006)
    const box3 = s > 0 ? [0.10, 0.74, 1.45, 1.82] : [-0.74, -0.10, 1.45, 1.82]
    add('bay_front_trim', stamp({ box: box3, cell: 0.005, shape, height: trimY }), mat.trim)
    const edge = rounded(trimEdge.slice(0, 11), 0.010).map(([x, z]) => [s * x, z]).filter(([x, z]) => opening(x, z) < 0.004)
    add('bay_front_trim_edge', skirt(edge, (x, z) => { const y = trimY(x, z, 0); return [[0, y], [0, y - 0.016]] }, { closed: false }), mat.trim)
    const bolts = [[0.625, 1.530], [0.565, 1.556], [0.318, 1.706], [0.180, 1.706]]
    add('bay_trim_bolts', merge(bolts.slice(0, 1).concat(bolts.slice(2)).map(([x, z]) => hexBolt([s * x, trimY(s * x, z, -1), z], 0.0065))), mat.zinc)
    add('bay_trim_plugs', merge([[0.590, 1.545], [0.294, 1.722], [0.128, 1.722], [0.23, 1.722]].map(([x, z]) =>
      turned([[0, 0.004], [0.007, 0.004], [0.0105, 0.0005], [0.011, -0.002]], [s * x, trimY(s * x, z, -1), z], [0, 1, 0], 20))), mat.rubber)

    // Strip along the fender
    const strip = (x, z) => Math.max(opening(x, z) + 0.004, -opening(x, z) - 0.050, 0.800 - z, z - 1.462, s * x < 0 ? 1 : -1)
    add('bay_fender_strip', stamp({ box: s > 0 ? [0.58, 0.74, 0.78, 1.48] : [-0.74, -0.58, 0.78, 1.48], cell: 0.006, shape: strip, height: (x, z, d) => shellY(x, z) + 0.006 - roll(d, 0.004) }), mat.trim)
    add('bay_strip_plugs', merge([0.90, 1.12, 1.34].map(z => {
      const x = s * (table(EDGE)(z) - 0.030)
      return turned([[0, 0.003], [0.006, 0.003], [0.009, 0], [0.0095, -0.002]], [x, shellY(x, z) + 0.006, z], [-s * 0.5, 1, 0], 18)
    })), mat.rubber)

    // Ribbed oval pad with two screws and a slot
    const [px, pz] = [s * 0.308, 1.631]
    const base = shellY(px, pz)
    const pad = oval(px, pz, 0.052, 0.0225)
    const cups = union(disc(px - 0.032, pz, 0.0115), disc(px + 0.032, pz, 0.0115))
    const slot = roundPoly(rect(px - 0.0065, px + 0.0065, pz - 0.005, pz + 0.005), 0.002)
    add('bay_pad', stamp({
      box: [px - 0.056, px + 0.056, pz - 0.027, pz + 0.027], cell: 0.0011, shape: without(pad, slot),
      height: (x, z, d) => {
        let y = base + 0.011 - roll(pad(x, z), 0.005)
        y -= 0.005 * emboss(cups(x, z), 0.002)
        const rib = Math.abs(x - px) < 0.019 ? smooth(0.0012, 0.0004, Math.abs(Math.abs(z - pz) - 0.0082)) + smooth(0.0012, 0.0004, Math.abs(z - pz) - 0.0010) * (Math.abs(x - px) > 0.008 ? 1 : 0) : 0
        const arc = smooth(0.0012, 0.0003, Math.abs(pad(x, z) + 0.0055))
        return y - 0.0028 * clamp(rib + arc, 0, 1)
      }
    }), mat.rubber)
    add('bay_pad_hole', stamp({ box: [px - 0.01, px + 0.01, pz - 0.01, pz + 0.01], cell: 0.005, shape: disc(px, pz, 0.009), height: () => base + 0.0015 }), mat.hole)
    add('bay_pad_screws', merge([-0.032, 0.032].map(o => hexBolt([px + o, base + 0.0065, pz], 0.0048))), mat.satin)
  }

  // Small holes and plugs in the red panel
  add('bay_panel_holes', merge([[0.148, 1.605], [-0.152, 1.605], [-0.215, 1.602], [-0.10, 1.668], [0.10, 1.668], [0.04, 1.668], [-0.04, 1.668]].map(([x, z]) => {
    const g = new THREE.CircleGeometry(0.0035, 16)
    g.rotateX(-Math.PI / 2)
    g.translate(x, shellY(x, z) + 0.0008, z)
    return g
  })), mat.hole)

  // Latch in its opening
  add('bay_latch_well', stamp({ box: [-0.13, 0.13, 1.66, 1.82], cell: 0.01, shape: polygon(rect(-0.125, 0.125, 1.67, 1.81)), height: () => 0.640 }), mat.dark)
  add('bay_latch_plate', mould({ points: rect(-0.050, 0.050, 1.704, 1.752), r: 0.008, top: (x, z) => 0.682, base: 0.645, edge: 0.003, cell: 0.004, holes: [polygon(rect(-0.007, 0.007, 1.70, 1.735))] }), mat.satin)
  add('bay_latch_hook', hose([[-0.020, 0.690, 1.728], [-0.004, 0.697, 1.727], [0.014, 0.694, 1.725], [0.024, 0.686, 1.722]], 0.0045, { sides: 8 }), mat.zinc)
  add('bay_latch_lever', hose([[0.030, 0.688, 1.742], [0.046, 0.692, 1.752], [0.052, 0.693, 1.770]], 0.0042, { sides: 8 }), mat.zinc)
  add('bay_latch_bolts', merge([[-0.038, 1.728], [0.040, 1.716], [0.038, 1.742]].map(([x, z]) => hexBolt([x, 0.682, z], 0.006))), mat.zinc)
  add('bay_latch_cable', hose([[-0.045, 0.682, 1.735], [-0.075, 0.680, 1.728], [-0.100, 0.672, 1.722], [-0.13, 0.65, 1.715]], 0.0035, { sides: 8 }), mat.rubber)
}

// ============================================================================
// Engine cover, oil cap, dipstick
// ============================================================================
const COVER = [
  [-0.166, 0.814], [-0.005, 0.819], [0.141, 0.825], [0.153, 0.851], [0.146, 1.045], [0.120, 1.081], [0.110, 1.225], [0.094, 1.256],
  [0.012, 1.275], [-0.044, 1.279], [-0.095, 1.256], [-0.112, 1.220], [-0.114, 1.172], [-0.096, 1.160], [-0.080, 1.143], [-0.081, 1.118],
  [-0.096, 1.100], [-0.119, 1.090], [-0.126, 1.000], [-0.160, 0.975]
]
const OIL = [-0.055, 1.058]
const grooveX = z => lerp(-0.004, 0.009, (z - 0.82) / 0.454)
function coverY(x, z) {
  let y = 0.724 - 0.018 * smooth(1.215, 1.285, z) - 0.006 * smooth(0.86, 0.815, z)
  y -= 0.10 * Math.max(0, Math.abs(x) - 0.07) ** 2 * 10
  y -= 0.009 * smooth(-0.128, -0.137, x) // lower step at the rear passenger corner
  y -= 0.0045 * smooth(0.0030, 0.0012, Math.abs(x - grooveX(z)))
  return y - 0.010 * smooth(0.047, 0.035, Math.hypot(x - OIL[0], z - OIL[1]))
}
function buildCover({ add, mat }) {
  add('cover_shell', mould({
    points: COVER, r: 0.012, top: coverY, base: (x, z) => lerp(0.668, 0.640, smooth(1.15, 1.27, z)), edge: 0.014, flare: 0.005, cell: 0.0032,
    holes: [disc(...OIL, 0.0355)]
  }), mat.cover)
  add('cover_oil_well', turned([[0.0355, 0], [0.0350, -0.012], [0.0345, -0.055]], [OIL[0], coverY(OIL[0] + 0.036, OIL[1]) + 0.0005, OIL[1]], [0, 1, 0], 40), mat.plastic)

  const silver = new THREE.MeshStandardMaterial({ name: 'eb_silver', color: 0xb8bcc0, roughness: 0.34, metalness: 0.55, envMap: mat.zinc.envMap, envMapIntensity: 0.9 })
  const w = 0.0031
  const bars = [
    ...[-0.0725, -0.0525, -0.0320].flatMap(x => [rect(x - w, x + w, 0.855, 1.004), rect(x + 0.0050 - w, x + 0.0050 + w, 1.116, 1.206)]),
    rect(0.0345 - w, 0.0345 + w, 0.853, 1.200), rect(0.0745 - w, 0.0745 + w, 0.853, 1.198),
    rect(0.0545 - w, 0.0545 + w, 0.853, 0.928), rect(0.0545 - w, 0.0545 + w, 1.128, 1.199)
  ]
  add('cover_stripes', merge(bars.map(points => {
    const [x0, z0] = points[0]
    const [x1, z1] = points[2]
    return stamp({ box: [x0, x1, z0, z1], cell: 0.0031, shape: () => -1, height: (x, z) => coverY(x, z) + 0.0007 })
  })), silver)
  const lettering = canvasTexture(256, 1536, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H)
    ctx.translate(W / 2, H / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 260px "Arial", "Helvetica", sans-serif'
    const wide = ctx.measureText('ABARTH').width || 1
    ctx.scale(H * 0.985 / wide, W * 1.0 / 190)
    ctx.fillText('ABARTH', 0, 14)
  }, { colour: true })
  const letterMat = silver.clone()
  letterMat.name = 'eb_letters'
  letterMat.map = lettering
  letterMat.alphaTest = 0.5
  add('cover_lettering', decal([0.0425, 0.0665, 0.943, 1.117], (x, z) => coverY(x, z) + 0.0009, 0.004), letterMat)

  // Yellow oil cap: skirted disc with a grip bar
  const top = 0.700
  add('oil_cap', merge([
    turned([[0, 0], [0.0225, 0], [0.0250, -0.0025], [0.0255, -0.012], [0.0230, -0.014], [0.0230, -0.030]], [OIL[0], top, OIL[1]], [0, 1, 0], 40),
    mould({ points: rect(OIL[0] - 0.021, OIL[0] + 0.021, OIL[1] - 0.0065, OIL[1] + 0.0065), r: 0.005, top: top + 0.013, base: top - 0.002, edge: 0.003, flare: 0.0015, cell: 0.002 })
  ]), mat.yellow)
  add('oil_neck', turned([[0.0215, 0.028], [0.0215, 0], [0.027, -0.004], [0.030, -0.02]], [OIL[0], 0.648, OIL[1]]), mat.plastic)

  // Pink dipstick loop
  const ring = new THREE.TorusGeometry(0.0125, 0.0032, 12, 32)
  ring.scale(0.85, 1.12, 1)
  ring.rotateY(0.95)
  ring.rotateX(-0.25)
  ring.translate(-0.112, 0.707, 1.139)
  add('dipstick_loop', merge([ring.toNonIndexed(), rod([-0.112, 0.693, 1.142], [-0.113, 0.668, 1.146], 0.0052)]), mat.pink)
  add('dipstick_tube', hose([[-0.113, 0.672, 1.146], [-0.116, 0.62, 1.155], [-0.124, 0.52, 1.17], [-0.126, 0.42, 1.17]], 0.0050, { sides: 10 }), mat.zinc)
}

// ============================================================================
// Top of the engine, oil separator, intake manifold
// ============================================================================
function buildEngine({ add, mat }) {
  add('eng_block', merge([box(0, 0.430, 1.04, 0.215, 0.24, 0.44), box(-0.112, 0.46, 1.04, 0.03, 0.14, 0.40), box(0.108, 0.40, 1.04, 0.03, 0.12, 0.36)]), mat.block)
  // Cam housing, its bolts, the hydraulic valve block along the passenger side
  const headTop = (x, z) => 0.612 + 0.014 * smooth(-0.012, -0.028, x) - 0.006 * Math.abs(Math.sin((z - 0.83) * Math.PI / 0.094)) ** 12
  add('eng_head', mould({ points: rect(-0.108, 0.098, 0.835, 1.245), r: 0.016, top: headTop, base: 0.500, edge: 0.008, flare: 0.006, cell: 0.005 }), mat.engine)
  add('eng_valve_block', mould({
    points: rect(-0.100, -0.034, 0.850, 1.010), r: 0.010, base: 0.60, edge: 0.005, cell: 0.004,
    top: (x, z) => 0.646 + 0.006 * emboss(union(...[0.875, 0.910, 0.945, 0.985].map(c => disc(-0.066, c, 0.014)))(x, z), 0.004)
  }), mat.alloy)
  add('eng_bolts', merge([[-0.098, 0.845], [0.088, 0.845], [0.088, 0.94], [0.088, 1.04], [0.088, 1.14], [0.086, 1.235], [-0.098, 1.235], [-0.092, 1.000], [-0.042, 0.862], [-0.098, 1.115]].map(([x, z]) =>
    hexBolt([x, x < -0.03 && z < 1.01 ? 0.645 : headTop(x, z) - 0.001, z], 0.0062))), mat.zinc)
  // Four coils: black, yellow connector lock, one bolt
  const coil = []
  const locks = []
  const bolts = []
  const plugs = []
  for (const z of [0.888, 0.982, 1.076, 1.170]) {
    coil.push(mould({ points: rect(-0.018, 0.052, z - 0.018, z + 0.018), r: 0.012, top: 0.644, base: 0.606, edge: 0.004, flare: 0.002, cell: 0.004 }))
    coil.push(turned([[0, 0.010], [0.014, 0.010], [0.017, 0.006], [0.017, 0]], [0.004, 0.643, z]))
    plugs.push(mould({ points: rect(0.050, 0.082, z - 0.013, z + 0.013), r: 0.004, top: 0.640, base: 0.612, edge: 0.003, cell: 0.004 }))
    locks.push(box(0.057, 0.642, z, 0.010, 0.006, 0.018))
    bolts.push(hexBolt([0.036, 0.644, z + 0.010], 0.0052))
  }
  add('eng_coils', merge(coil), mat.plastic)
  add('eng_coil_plugs', merge(plugs), mat.rubber)
  add('eng_coil_locks', merge(locks), mat.yellow)
  add('eng_coil_bolts', merge(bolts), mat.zinc)
  add('eng_coil_loom', hose([[0.085, 0.632, 0.85], [0.084, 0.640, 0.95], [0.086, 0.640, 1.08], [0.082, 0.638, 1.19], [0.05, 0.628, 1.240], [0.010, 0.612, 1.255], [-0.010, 0.585, 1.262]], 0.0065, { sides: 10 }), mat.sleeve)
  // Mounts the cover snaps onto
  add('eng_cover_studs', merge([[-0.090, 0.838], [0.078, 0.838], [-0.080, 1.222], [0.076, 1.222]].map(([x, z]) => [
    rod([x, 0.60, z], [x, 0.648, z], 0.004), new THREE.SphereGeometry(0.0068, 16, 12).translate(x, 0.652, z).toNonIndexed()
  ])), mat.zinc)
  // Timing cover and belt drive at the front
  add('eng_timing_cover', mould({ points: [[-0.118, 1.240], [0.108, 1.240], [0.112, 1.285], [0.05, 1.300], [-0.07, 1.300], [-0.120, 1.285]], r: 0.014, top: 0.622, base: 0.34, edge: 0.007, cell: 0.005 }), mat.plastic)

  // Ribbed intake manifold, mostly hidden by the separator
  add('eng_intake_manifold', mould({
    points: rect(-0.262, -0.112, 0.870, 1.215), r: 0.030, base: 0.44, edge: 0.018, flare: 0.004, cell: 0.005,
    top: (x, z) => 0.598 - 0.05 * smooth(-0.16, -0.27, x) + 0.007 * smooth(0.25, 0.75, 0.5 + 0.5 * Math.sin(z * 210))
  }), mat.plastic)
  add('eng_throttle', merge([turned([[0, 0.05], [0.030, 0.05], [0.034, 0.045], [0.034, 0]], [-0.205, 0.545, 1.205], [0, 0, 1]), box(-0.158, 0.545, 1.228, 0.045, 0.055, 0.042)]), mat.engine)

  // Oil separator: two levels, white label
  const SEP = [[-0.362, 1.020], [-0.334, 0.962], [-0.302, 0.942], [-0.283, 0.952], [-0.262, 0.930], [-0.230, 0.946], [-0.190, 1.022], [-0.188, 1.066], [-0.236, 1.082], [-0.292, 1.082], [-0.353, 1.058]]
  const sepInner = roundPoly(SEP.map(([x, z]) => [lerp(-0.275, x, 0.84), lerp(1.014, z, 0.82)]), 0.008)
  const sepY = (x, z) => 0.692 - 0.0030 * emboss(sepInner(x, z), 0.009) - 0.10 * Math.max(0, z - 1.06)
  add('eng_separator', mould({ points: SEP, r: 0.008, top: sepY, base: 0.640, edge: 0.005, flare: 0.003, cell: 0.0028 }), mat.plastic)
  add('eng_separator_base', mould({
    points: [[-0.322, 1.050], [-0.236, 1.060], [-0.226, 1.190], [-0.302, 1.192], [-0.322, 1.150]], r: 0.010, base: 0.560, edge: 0.005, flare: 0.003, cell: 0.004,
    top: (x, z) => 0.664 + 0.008 * emboss(roundPoly(rect(-0.290, -0.240, 1.118, 1.158), 0.006)(x, z), 0.004)
  }), mat.plastic)
  add('eng_separator_skirt', mould({ points: SEP.map(([x, z]) => [lerp(-0.28, x, 0.93), lerp(1.01, z, 0.93)]), r: 0.008, top: 0.645, base: 0.560, edge: 0.003, cell: 0.012 }), mat.rubber)
  add('eng_separator_ports', merge([
    hose([[-0.215, 0.668, 0.965], [-0.190, 0.672, 0.950], [-0.150, 0.662, 0.940], [-0.112, 0.632, 0.935]], 0.0095, { sides: 12 }),
    hose([[-0.262, 0.640, 1.185], [-0.262, 0.640, 1.215]], 0.0115, { sides: 12 })
  ]), mat.plastic)
  const label = canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f2f2ee'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1c1c1c'
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i * 7 + j * 5 + i * j) % 3) ctx.fillRect(196 + i * 7, 24 + j * 7, 6, 6)
  }, { colour: true })
  const g = decal([-0.022, 0.022, -0.0085, 0.0085], () => 0)
  g.rotateY(-0.35)
  g.translate(-0.318, 0.6929, 1.010)
  add('eng_separator_label', g, new THREE.MeshStandardMaterial({ name: 'eb_label', map: label, roughness: 0.5, side: THREE.DoubleSide }))
}

// ============================================================================
// Turbocharger on the driver's side
// ============================================================================
function buildTurbo({ add, mat }) {
  const C = [0.243, 0.640, 1.088]
  const axis = new THREE.Vector3(0.04, 0.30, 1).normalize()
  const turnTo = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis)
  const place = (p, c = C) => new THREE.Vector3(...p).applyQuaternion(turnTo).add(new THREE.Vector3(...c)).toArray()
  // Spiral housing: the passage grows round to its outlet
  const spiral = (c, r0, r1, t0, t1, from, turns, z = 0) => {
    const pts = []
    for (let i = 0; i <= 26; i++) {
      const a = from + (i / 26) * turns
      const r = lerp(r0, r1, i / 26)
      pts.push(place([Math.cos(a) * r, Math.sin(a) * r, z], c))
    }
    return hose(pts, t => lerp(t0, t1, t), { sides: 18, step: 0.007 })
  }
  const dir = axis.toArray()
  add('turbo_compressor', merge([
    spiral(C, 0.036, 0.046, 0.0125, 0.0215, 0.9, -6.1),
    turned([[0, 0.012], [0.026, 0.012], [0.030, 0.008], [0.044, 0.004], [0.048, -0.004], [0.048, -0.016], [0.030, -0.020], [0, -0.020]], C, dir, 44),
    turned([[0.030, 0], [0.0300, 0.040], [0.0325, 0.042], [0.0325, 0.050], [0.0285, 0.050], [0.0285, 0]], place([0, 0, 0.006]), dir, 36),
    hose([place([0.010, -0.046, 0]), place([0.035, -0.055, 0]), place([0.060, -0.085, 0.002]), place([0.064, -0.13, 0.004])], 0.0215, { sides: 18 })
  ]), mat.alloy)
  add('turbo_backplate', merge([
    turned([[0, 0], [0.056, 0], [0.058, -0.003], [0.058, -0.009], [0.034, -0.012], [0.032, -0.045], [0, -0.045]], place([0, 0, -0.018]), dir, 44),
    ...[0.4, 1.45, 2.5, 3.55, 4.6, 5.65].map(a => hexBolt(place([Math.cos(a) * 0.053, Math.sin(a) * 0.053, -0.017]), 0.0045, dir))
  ]), mat.zinc)
  // GARRETT cast into the housing's face
  const cast = canvasTexture(512, 512, (ctx, w) => {
    ctx.clearRect(0, 0, w, w)
    ctx.translate(w / 2, w / 2)
    ctx.font = '700 54px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#6f7173'
    ;[...'GARRETT'].forEach((c, i) => {
      ctx.save()
      ctx.rotate(-0.72 + i * 0.24)
      ctx.fillText(c, 0, -178)
      ctx.restore()
    })
  }, { colour: true })
  const face = new THREE.PlaneGeometry(0.116, 0.116)
  face.applyQuaternion(turnTo)
  face.translate(...place([0, 0, 0.0245]))
  add('turbo_lettering', face, new THREE.MeshStandardMaterial({ name: 'eb_cast_letters', map: cast, alphaTest: 0.5, roughness: 0.6, metalness: 0.4 }))

  // Turbine side: rough iron, then the pipe that turns down behind the engine
  const H = place([0, 0, -0.095])
  add('turbo_turbine', merge([
    spiral(H, 0.034, 0.045, 0.015, 0.024, 2.4, 5.9),
    turned([[0, 0.02], [0.034, 0.02], [0.042, 0.010], [0.042, -0.012], [0.030, -0.03], [0, -0.03]], H, dir, 40)
  ]), mat.iron)
  add('turbo_manifold', merge([0.895, 0.985, 1.075, 1.150].map(z => hose([[0.095, 0.560, z], [0.140, 0.560, lerp(z, 1.0, 0.25)], [0.185, 0.575, lerp(z, 0.99, 0.75)], [0.215, 0.595, 0.99]], 0.019, { sides: 14 }))), mat.iron)
  // Ends where the underbody's pipe begins
  add('turbo_downpipe', hose([[0.243, 0.600, 0.965], [0.238, 0.588, 0.905], [0.222, 0.560, 0.855], [0.200, 0.470, 0.822], [0.185, 0.360, 0.815], [0.178, 0.250, 0.815]],
    t => lerp(0.041, 0.0265, smooth(0.55, 0.95, t)), { sides: 22 }), mat.heat)

  // Pressed heat shield over the turbine and outlet, tinted by heat
  const tint = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w * 0.35, h)
    ;[[0, '#7d6a55'], [0.25, '#80603f'], [0.5, '#5d3f2a'], [0.68, '#4d3a3c'], [0.82, '#75593c'], [1, '#8c7a5c']].forEach(([t, c]) => g.addColorStop(t, c))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }, { colour: true, repeat: [3.4, 3.4] })
  const shieldMat = new THREE.MeshStandardMaterial({ name: 'eb_shield', map: tint, roughness: 0.42, metalness: 0.7, side: THREE.DoubleSide, envMap: mat.zinc.envMap, envMapIntensity: 1.0 })
  const shield = [[0.168, 0.830], [0.236, 0.822], [0.286, 0.880], [0.312, 0.950], [0.306, 1.006], [0.262, 1.026], [0.196, 1.018], [0.164, 0.985], [0.158, 0.90]]
  // Folded sheet: flat top, facets falling away on both sides and toward the firewall
  const shieldY = (x, z) => {
    const u = x - 0.232 + 0.10 * (0.95 - z)
    return 0.697 - 0.55 * Math.max(0, Math.abs(u) - 0.030) - 2.2 * Math.max(0, Math.abs(u) - 0.055) ** 1.3 - 0.42 * Math.max(0, 0.905 - z) - 0.35 * Math.max(0, z - 0.995)
  }
  const dent = roundPoly([[0.190, 0.955], [0.262, 0.965], [0.268, 0.995], [0.200, 0.990]], 0.010)
  const ridge = band([[0.172, 0.915], [0.215, 0.935], [0.262, 0.925], [0.298, 0.955]], 0.010)
  add('turbo_heat_shield', mould({
    points: shield, r: 0.018, base: (x, z) => 0.655 - 0.35 * Math.max(0, 0.89 - z), edge: 0.012, flare: 0.004, cell: 0.004,
    top: (x, z) => shieldY(x, z) + 0.007 * emboss(ridge(x, z), 0.007) - 0.004 * emboss(dent(x, z), 0.010)
  }), shieldMat)
  add('turbo_shield_bolts', merge([[0.205, 0.892], [0.292, 0.985], [0.186, 1.000]].map(([x, z]) => hexBolt([x, shieldY(x, z) + 0.0015, z], 0.0075))), mat.zinc)

  // Wastegate actuator: round can with a rolled seam, rod to the turbine
  const W = [0.147, 0.690, 1.116]
  const tilt = [0.10, 0.55, 0.85]
  add('turbo_wastegate', turned([[0, 0.0165], [0.0085, 0.0165], [0.0100, 0.0125], [0.0215, 0.0110], [0.0245, 0.0085], [0.0250, 0.0030], [0.0290, 0.0025], [0.0295, 0.0005], [0.0290, -0.0020], [0.0250, -0.0025], [0.0245, -0.0170], [0.0190, -0.0240], [0, -0.0240]], W, tilt, 44), mat.gold)
  add('turbo_wastegate_rod', merge([rod([0.150, 0.665, 1.085], [0.196, 0.630, 1.000], 0.0035), rod([0.147, 0.675, 1.098], [0.151, 0.660, 1.075], 0.009)]), mat.zinc)
  add('turbo_wastegate_hose', hose([[0.166, 0.700, 1.128], [0.190, 0.712, 1.112], [0.212, 0.712, 1.118], [0.214, 0.705, 1.150], [0.188, 0.698, 1.175], [0.150, 0.688, 1.180], [0.118, 0.664, 1.172], [0.090, 0.612, 1.165]], 0.0072, { sides: 12 }), mat.rubber)

  // Black electric bypass valve on the compressor's outer side
  const B = [0.296, 0.628, 1.112]
  add('turbo_bypass_valve', merge([
    turned([[0, 0.034], [0.016, 0.034], [0.019, 0.030], [0.019, 0.010], [0.024, 0.008], [0.024, 0]], B, [0.75, 0.45, 0.35], 32),
    box(B[0] + 0.022, B[1] + 0.036, B[2] + 0.012, 0.022, 0.018, 0.020, 0.4)
  ]), mat.plastic)
  add('turbo_bypass_lock', box(B[0] + 0.030, B[1] + 0.046, B[2] + 0.016, 0.008, 0.005, 0.012, 0.4), mat.yellow)

  // Oxygen sensor and its lead
  add('turbo_o2_sensor', merge([rod([0.272, 0.655, 0.895], [0.305, 0.690, 0.885], 0.0065), turned([[0, 0.012], [0.010, 0.012], [0.010, 0], [0, 0]], [0.285, 0.669, 0.891], [0.66, 0.70, -0.2], 6)]), mat.zinc)
  add('turbo_o2_lead', hose([[0.305, 0.690, 0.885], [0.318, 0.702, 0.892], [0.322, 0.690, 0.930], [0.318, 0.672, 0.975], [0.336, 0.655, 1.020], [0.358, 0.620, 1.070], [0.372, 0.580, 1.120]], 0.0040, { sides: 8 }), mat.rubber)
}

// ============================================================================
// Washer, coolant and brake fluid
// ============================================================================
function buildFluids({ add, mat }) {
  // Washer bottle. It hangs over the inner fender, so its sides tuck in below the top.
  const WASH = [[-0.590, 1.300], [-0.565, 1.291], [-0.500, 1.288], [-0.445, 1.274], [-0.412, 1.264], [-0.378, 1.268], [-0.366, 1.290], [-0.362, 1.370], [-0.352, 1.440], [-0.341, 1.528], [-0.346, 1.550], [-0.400, 1.550], [-0.445, 1.544], [-0.482, 1.524], [-0.515, 1.490], [-0.538, 1.458], [-0.564, 1.400], [-0.590, 1.330]]
  const washY = (x, z) => 0.722 + 0.024 * smooth(0.055, 0.0, roundPoly([[-0.455, 1.25], [-0.350, 1.25], [-0.350, 1.345], [-0.400, 1.365]], 0.02)(x, z)) - 0.012 * smooth(1.44, 1.56, z)
  const washOutline = rounded(WASH, 0.014)
  const tuck = (x, y) => -Math.sign(x) * Math.max(0, Math.abs(x) - (wallX(y) - 0.012))
  const body = polygon(washOutline)
  add('washer_bottle', merge([
    stamp({ box: [-0.60, -0.33, 1.255, 1.560], cell: 0.0042, shape: body, height: (x, z, d) => washY(x, z) - roll(d, 0.018) }),
    skirt(washOutline, (x, z) => {
      const top = washY(x, z) - 0.018
      return [[0, top], [0.001, top - 0.012], [0.004, 0.668], [0.004, 0.660], [0.001, 0.655], [-0.001, 0.61], [-0.003, 0.55], [-0.006, 0.47], [-0.010, 0.38]].map(([o, y], k) => [o, y, k > 1 ? tuck(x, y) : 0])
    })
  ]), mat.white)
  for (const [px, pz, qx, qz] of [[-0.598, 1.272, -0.560, 1.300], [-0.566, 1.482, -0.525, 1.462]]) {
    add('washer_ear', mould({ points: (() => {
      const dx = px - qx; const dz = pz - qz; const l = Math.hypot(dx, dz); const [ux, uz] = [dx / l, dz / l]
      return [[qx - uz * 0.018, qz + ux * 0.018], [px + ux * 0.014 - uz * 0.013, pz + uz * 0.014 + ux * 0.013], [px + ux * 0.014 + uz * 0.013, pz + uz * 0.014 - ux * 0.013], [qx + uz * 0.018, qz - ux * 0.018]]
    })(), r: 0.012, top: 0.716, base: 0.706, edge: 0.003, flare: 0, cell: 0.004 }), mat.white)
    add('washer_ear_bolt', merge(hexBolt([px, 0.7155, pz], 0.0062)), mat.zinc)
  }
  const cap = [-0.533, 1.336]
  add('washer_neck', turned([[0.030, 0], [0.030, 0.012], [0, 0.012]], [cap[0], 0.712, cap[1]]), mat.white)
  add('washer_cap', mould({
    points: Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2
      const r = 0.0335 + 0.010 * Math.exp(-(((a - 1.32) / 0.22) ** 2))
      return [cap[0] + Math.cos(a) * r, cap[1] + Math.sin(a) * r]
    }), r: 0, base: 0.722, edge: 0.003, flare: 0.0005, cell: 0.0028,
    top: (x, z) => { const r = Math.hypot(x - cap[0], z - cap[1]); return 0.734 - 0.0022 * smooth(0.0285, 0.0265, r) + 0.0010 * smooth(0.0013, 0.0004, Math.abs(r - 0.012)) }
  }), mat.blue)

  // Coolant bottle: tower at the rear, shoulder at the front, clear leg below
  const COOL = [[0.352, 1.078], [0.372, 1.058], [0.418, 1.054], [0.434, 1.070], [0.440, 1.170], [0.438, 1.226], [0.426, 1.262], [0.400, 1.284], [0.312, 1.279], [0.296, 1.264], [0.302, 1.226], [0.318, 1.198], [0.344, 1.172]]
  const coolY = (x, z) => 0.714 - 0.020 * smooth(0.370, 0.338, x) * smooth(1.155, 1.200, z) - 0.030 * smooth(1.235, 1.290, z) + 0.006 * smooth(1.10, 1.07, z)
  add('coolant_bottle', merge([
    mould({ points: COOL, r: 0.014, top: coolY, base: 0.628, edge: 0.014, flare: 0.004, cell: 0.004 }),
    mould({ points: COOL.map(([x, z]) => [lerp(0.37, x, 1.06), lerp(1.18, z, 1.035)]), r: 0.014, top: 0.636, base: 0.622, edge: 0.003, flare: 0, cell: 0.012 }), // weld seam
    mould({ points: [[0.352, 1.100], [0.430, 1.095], [0.432, 1.250], [0.420, 1.296], [0.372, 1.298], [0.352, 1.262]], r: 0.012, top: 0.630, base: 0.400, edge: 0.004, flare: -0.006, cell: 0.012 }),
    mould({ points: [[0.415, 1.232], [0.462, 1.242], [0.484, 1.262], [0.474, 1.290], [0.448, 1.294], [0.415, 1.280]], r: 0.014, top: 0.690, base: 0.680, edge: 0.003, flare: 0, cell: 0.004 })
  ]), mat.cream)
  add('coolant_ear_bolt', merge(hexBolt([0.462, 0.690, 1.268], 0.0065)), mat.zinc)
  add('coolant_marks', merge([[0.560, 0.030], [0.505, 0.030], [0.533, 0.014]].map(([y, w]) => box(0.396, y, 1.2985, w, 0.0024, 0.0012))), mat.rubber)
  const cc = [0.393, 0.728, 1.076]
  add('coolant_neck', turned([[0.024, 0], [0.024, 0.012], [0, 0.012]], [cc[0], 0.712, cc[2]]), mat.cream)
  add('coolant_cap', mould({
    points: Array.from({ length: 56 }, (_, i) => {
      const a = (i / 56) * Math.PI * 2
      const r = 0.0275 + 0.0125 * Math.max(0, Math.cos(2 * (a - 0.12))) ** 7
      return [cc[0] + Math.cos(a) * r, cc[2] + Math.sin(a) * r]
    }), r: 0, base: cc[1] - 0.006, edge: 0.003, flare: 0.001, cell: 0.0026,
    top: (x, z) => { const r = Math.hypot(x - cc[0], z - cc[2]); return cc[1] + 0.010 + 0.004 * smooth(0.0225, 0.020, r) - 0.004 * smooth(0.028, 0.036, r) }
  }), mat.zinc)
  const capLabel = canvasTexture(256, 256, (ctx, w) => {
    ctx.fillStyle = '#17181a'
    ctx.beginPath(); ctx.arc(w / 2, w / 2, w * 0.48, 0, 7); ctx.fill()
    ctx.strokeStyle = '#d8d8d4'; ctx.lineWidth = 5
    ctx.beginPath(); ctx.arc(w / 2, w / 2, w * 0.41, 0, 7); ctx.stroke()
    ctx.fillStyle = '#c62828'
    for (const x of [0.36, 0.64]) { ctx.beginPath(); ctx.moveTo(w * x, w * 0.36); ctx.lineTo(w * (x - 0.11), w * 0.56); ctx.lineTo(w * (x + 0.11), w * 0.56); ctx.fill() }
    ctx.fillStyle = '#e6e6e2'
    ctx.fillRect(w * 0.27, w * 0.64, w * 0.46, 10)
    ctx.fillRect(w * 0.34, w * 0.72, w * 0.32, 8)
  }, { colour: true })
  const capFace = new THREE.CircleGeometry(0.0195, 40)
  capFace.rotateX(-Math.PI / 2)
  capFace.translate(cc[0], cc[1] + 0.0146, cc[2])
  add('coolant_cap_label', capFace, new THREE.MeshStandardMaterial({ name: 'eb_cap_label', map: capLabel, roughness: 0.4 }))
  add('coolant_plug', mould({ points: Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [0.350 + 0.026 * Math.cos(a), 1.213 + 0.019 * Math.sin(a)] }), r: 0, top: (x, z) => 0.708 - 0.10 * (0.350 - x), base: 0.692, edge: 0.004, flare: 0, cell: 0.003 }), mat.rubber)

  // Brake fluid: tapered tank, ribbed cap, master cylinder, vacuum booster
  const RES = [[0.468, 0.836], [0.548, 0.844], [0.538, 0.955], [0.464, 0.957]]
  add('brake_reservoir', mould({ points: RES, r: 0.012, top: (x, z) => 0.700 - 0.012 * smooth(0.905, 0.925, z), base: 0.622, edge: 0.007, flare: -0.004, cell: 0.004 }), mat.white)
  add('brake_reservoir_seam', mould({ points: RES.map(([x, z]) => [lerp(0.504, x, 1.05), lerp(0.898, z, 1.035)]), r: 0.012, top: 0.665, base: 0.659, edge: 0.002, flare: 0, cell: 0.01 }), mat.white)
  const ribbed = Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * Math.PI * 2; const r = 0.0262 + 0.0009 * Math.sign(Math.sin(a * 24)); return [0.506 + Math.cos(a) * r, 0.880 + Math.sin(a) * r] })
  add('brake_cap', mould({ points: ribbed, r: 0, top: (x, z) => 0.724 - 0.0025 * smooth(0.021, 0.019, Math.hypot(x - 0.506, z - 0.880)), base: 0.698, edge: 0.0025, flare: 0.0005, cell: 0.0026 }), mat.plastic)
  add('brake_master_cylinder', merge([
    turned([[0, 0.20], [0.012, 0.20], [0.0175, 0.195], [0.0175, 0.05], [0.026, 0.045], [0.026, 0.02], [0, 0.02]], [0.500, 0.600, 0.785], [0, 0.03, 1], 28),
    turned([[0.011, 0], [0.011, 0.03]], [0.503, 0.598, 0.872]), turned([[0.011, 0], [0.011, 0.03]], [0.503, 0.598, 0.932]),
    ...[[0.518, 0.600, 0.900], [0.518, 0.600, 0.960]].map(p => turned([[0, 0.012], [0.006, 0.012], [0.006, 0], [0, 0]], p, [1, 0.1, 0], 6))
  ]), mat.alloy)
  add('brake_booster', turned([[0, 0.062], [0.030, 0.062], [0.036, 0.052], [0.062, 0.048], [0.082, 0.034], [0.092, 0.016], [0.096, 0.012], [0.096, 0.004], [0.090, 0], [0.084, -0.02], [0.050, -0.03], [0, -0.03]], [0.488, 0.604, 0.772], [0, 0.03, 1], 60), mat.satin)

  // ABS unit on the passenger side, with its brake lines
  add('brake_abs_block', merge([
    mould({ points: rect(-0.545, -0.455, 0.820, 0.895), r: 0.004, top: 0.640, base: 0.555, edge: 0.002, flare: 0, cell: 0.008 }),
    turned([[0, 0.050], [0.026, 0.050], [0.029, 0.046], [0.029, 0]], [-0.500, 0.598, 0.895], [0, 0, 1], 32)
  ]), mat.alloy)
  add('brake_abs_controller', mould({ points: rect(-0.548, -0.452, 0.772, 0.822), r: 0.006, top: 0.646, base: 0.55, edge: 0.004, cell: 0.007 }), mat.plastic)
  add('brake_abs_bracket', merge([box(-0.500, 0.548, 0.855, 0.12, 0.004, 0.13), box(-0.558, 0.585, 0.855, 0.004, 0.075, 0.10), box(-0.470, 0.652, 0.870, 0.030, 0.003, 0.055)]), mat.gold)
  const lines = []
  const nuts = []
  for (let k = 0; k < 5; k++) {
    const x = -0.532 + k * 0.016
    lines.push(hose([[x, 0.636, 0.850 + (k % 2) * 0.020], [x, 0.672, 0.846 + (k % 2) * 0.018], [x - 0.004, 0.690 + k * 0.003, 0.822], [x - 0.012, 0.684 + k * 0.003, 0.782], [x - 0.012 + k * 0.004, 0.640, 0.758]], 0.0024, { sides: 8 }))
    nuts.push(turned([[0, 0.012], [0.0058, 0.012], [0.0058, 0], [0, 0]], [x, 0.639, 0.850 + (k % 2) * 0.020], [0, 1, 0], 6))
  }
  lines.push(hose([[0.530, 0.601, 0.900], [0.552, 0.606, 0.905], [0.562, 0.615, 0.945], [0.556, 0.590, 0.990], [0.548, 0.54, 1.02]], 0.0030, { sides: 8 }))
  lines.push(hose([[0.530, 0.601, 0.960], [0.548, 0.606, 0.966], [0.556, 0.600, 0.990], [0.550, 0.56, 1.02]], 0.0030, { sides: 8 }))
  add('brake_lines', merge(lines), mat.satin)
  add('brake_line_nuts', merge(nuts), mat.gold)
  // Vacuum pipe across the firewall
  add('brake_vacuum_pipe', hose([[-0.330, 0.420, 0.722], [-0.330, 0.560, 0.722], [-0.328, 0.660, 0.736], [-0.314, 0.718, 0.764], [-0.285, 0.742, 0.750], [-0.05, 0.744, 0.748], [0.16, 0.744, 0.748], [0.29, 0.738, 0.752], [0.335, 0.716, 0.776], [0.392, 0.712, 0.782]], 0.0058, { sides: 12 }), mat.zinc)
  add('brake_vacuum_hose', hose([[0.385, 0.712, 0.782], [0.430, 0.722, 0.776], [0.500, 0.732, 0.790], [0.556, 0.725, 0.806], [0.570, 0.700, 0.838], [0.560, 0.660, 0.850], [0.545, 0.640, 0.828]], 0.0100, { sides: 14 }), mat.rubber)
}

// ============================================================================
// Air filter box, hose to the turbo, fresh-air duct, engine computer below
// ============================================================================
function buildIntake({ add, mat }) {
  const LID = [[-0.181, 1.402], [-0.147, 1.373], [-0.057, 1.373], [-0.039, 1.384], [0.046, 1.491], [0.041, 1.500], [-0.174, 1.500], [-0.181, 1.492]]
  const SKIRT = [[-0.196, 1.384], [-0.150, 1.358], [-0.050, 1.358], [0.030, 1.404], [0.078, 1.408], [0.097, 1.428], [0.097, 1.530], [0.076, 1.545], [-0.178, 1.542], [-0.188, 1.514], [-0.230, 1.511], [-0.234, 1.482], [-0.196, 1.474]]
  add('airbox_lid', mould({ points: LID, r: 0.009, top: (x, z) => 0.727 - 0.02 * Math.max(0, 1.40 - z), base: 0.676, edge: 0.007, flare: 0.006, cell: 0.004 }), mat.cover)
  add('airbox_skirt', mould({ points: SKIRT, r: 0.007, top: (x, z) => 0.686 - 0.012 * smooth(1.500, 1.545, z), base: 0.634, edge: 0.005, flare: 0.003, cell: 0.005 }), mat.cover)
  add('airbox_flange', mould({ points: SKIRT.map(([x, z]) => [lerp(-0.06, x, 1.035), lerp(1.45, z, 1.05)]), r: 0.008, top: 0.638, base: 0.628, edge: 0.002, flare: 0, cell: 0.014 }), mat.cover)
  add('airbox_lower', mould({ points: SKIRT.map(([x, z]) => [lerp(-0.06, x, 0.97), lerp(1.45, z, 0.95)]), r: 0.008, top: 0.630, base: 0.470, edge: 0.002, flare: -0.010, cell: 0.014 }), mat.plastic)
  // Ribs round the skirt, front and driver's side
  const ribs = []
  for (let x = -0.168; x < 0.085; x += 0.0128) ribs.push(box(x, 0.656, 1.5475, 0.0022, 0.042, 0.010))
  for (let z = 1.44; z < 1.53; z += 0.0128) ribs.push(box(0.1015, 0.656, z, 0.009, 0.042, 0.0022))
  add('airbox_ribs', merge(ribs.map(g => g.toNonIndexed())), mat.cover)
  // Spring clips, mounting foot
  add('airbox_clips', merge([[-0.158, 1.553], [0.050, 1.556]].flatMap(([x, z]) => [
    box(x, 0.640, z, 0.012, 0.030, 0.0016), box(x, 0.655, z - 0.003, 0.012, 0.0016, 0.007), rod([x - 0.008, 0.625, z], [x + 0.008, 0.625, z], 0.0022, 8)
  ]).map(g => g.index ? g : g)), mat.zinc)
  add('airbox_foot', mould({
    points: rect(-0.254, -0.202, 1.512, 1.562), r: 0.004, base: 0.62, edge: 0.002, flare: 0.001, cell: 0.0026, top: (x, z) => {
      const r = Math.hypot(x + 0.228, z - 1.537)
      return 0.664 - 0.006 * smooth(0.0205, 0.019, r) + 0.004 * smooth(0.0115, 0.010, r) - (r > 0.021 && Math.min(Math.abs(x + 0.228), Math.abs(z - 1.537)) > 0.008 ? 0.004 : 0)
    }
  }), mat.plastic)
  add('airbox_foot_bolt', merge(hexBolt([-0.228, 0.6625, 1.537], 0.0060)), mat.zinc)

  // Outlet, ribbed bellows, elbow
  const path = curveOf([[-0.030, 0.672, 1.440], [0.022, 0.683, 1.400], [0.070, 0.692, 1.352], [0.125, 0.696, 1.304], [0.180, 0.692, 1.256], [0.224, 0.678, 1.205], [0.246, 0.660, 1.150]])
  const part = (a, b, n = 8) => Array.from({ length: n }, (_, i) => path.getPointAt(lerp(a, b, i / (n - 1))).toArray())
  add('airbox_outlet', hose(part(0, 0.36), t => lerp(0.0335, 0.0310, t), { sides: 28 }), mat.cover)
  add('intake_bellows', hose(part(0.31, 0.74, 14), t => {
    const cuff = Math.min(smooth(0.07, 0.10, t), smooth(0.93, 0.90, t))
    return 0.0345 + cuff * 0.0052 * (0.5 + 0.5 * Math.cos((t - 0.10) / 0.80 * Math.PI * 2 * 10 + Math.PI))
  }, { sides: 32, step: 0.0013 }), mat.rubber)
  add('intake_elbow', merge([
    hose(part(0.70, 1), t => lerp(0.0315, 0.0335, t), { sides: 28 }),
    hose([path.getPointAt(0.80).toArray(), path.getPointAt(0.80).add(new THREE.Vector3(-0.030, 0.026, 0.004)).toArray(), path.getPointAt(0.80).add(new THREE.Vector3(-0.058, 0.026, -0.004)).toArray()], 0.0085, { sides: 12 })
  ]), mat.plastic)
  const ring = (t, r) => { const p = path.getPointAt(t); return clampRing(p.toArray(), path.getTangentAt(t).toArray(), r, [0.3, 1, 0.3]) }
  add('intake_clamps', merge([ring(0.335, 0.0348), ring(0.718, 0.0348), ring(0.975, 0.0342)]), mat.zinc)

  // Breather hoses with their quick connectors: white behind, green in front
  add('airbox_connectors', merge([rod([-0.180, 0.696, 1.428], [-0.236, 0.698, 1.428], 0.0078), rod([-0.180, 0.690, 1.468], [-0.254, 0.692, 1.468], 0.0078), rod([-0.250, 0.692, 1.468], [-0.262, 0.692, 1.468], 0.0105)]), mat.plastic)
  const collar = (z, y, w, m, name) => add(name, merge([box(-0.2175, y, z, 0.013, w, w).toNonIndexed(), box(-0.2175, y + w * 0.62, z, 0.009, 0.004, w * 0.55).toNonIndexed()]), m)
  collar(1.428, 0.697, 0.0215, mat.clip, 'airbox_clip_white')
  add('airbox_clip_green', merge([
    new THREE.TorusGeometry(0.0125, 0.0045, 10, 26, Math.PI * 1.75).rotateZ(0.9).scale(1, 1, 1.5).rotateY(Math.PI / 2).translate(-0.2215, 0.691, 1.468).toNonIndexed(),
    box(-0.2215, 0.706, 1.468, 0.013, 0.005, 0.014).toNonIndexed()
  ]), mat.green)
  add('airbox_breather', hose([[-0.234, 0.698, 1.428], [-0.285, 0.698, 1.427], [-0.325, 0.694, 1.402], [-0.345, 0.690, 1.345], [-0.350, 0.692, 1.270], [-0.345, 0.690, 1.200], [-0.338, 0.680, 1.130], [-0.325, 0.665, 1.090]], 0.0090, { sides: 14 }), mat.sleeve)
  add('airbox_purge_hose', hose([[-0.258, 0.692, 1.468], [-0.290, 0.684, 1.462], [-0.325, 0.650, 1.440], [-0.330, 0.600, 1.400], [-0.310, 0.540, 1.340]], 0.0088, { sides: 14 }), mat.sleeve)

  // Fresh-air duct from the front passenger corner
  add('airbox_duct', hose([[-0.205, 0.560, 1.460], [-0.270, 0.560, 1.490], [-0.330, 0.560, 1.560], [-0.360, 0.560, 1.640]], 0.034, { sides: 20 }), mat.plastic)
  // Engine computer in its bracket, under the box
  add('ecu_module', box(-0.060, 0.448, 1.440, 0.20, 0.032, 0.115), mat.alloy)
  add('ecu_bracket', merge([box(-0.060, 0.428, 1.440, 0.235, 0.004, 0.135), box(-0.178, 0.445, 1.440, 0.004, 0.036, 0.12), box(0.058, 0.445, 1.440, 0.004, 0.036, 0.12)]), mat.zinc)
}

// ============================================================================
// Battery, fuse box, looms
// ============================================================================
function buildElectrical({ add, mat }) {
  const CASE = [[0.176, 1.316], [0.367, 1.312], [0.364, 1.540], [0.180, 1.538]]
  const sleeve = CASE.map(([x, z]) => [lerp(0.272, x, 1.10), lerp(1.427, z, 1.075)])
  add('batt_sleeve', mould({ points: sleeve, r: 0.012, top: 0.588, base: 0.400, edge: 0.002, flare: -0.004, cell: 0.004, holes: [roundPoly(CASE.map(([x, z]) => [lerp(0.272, x, 1.05), lerp(1.427, z, 1.035)]), 0.010)] }), mat.plastic)
  const lipRibs = []
  for (let k = 0; k < 7; k++) lipRibs.push(box(lerp(0.19, 0.355, k / 6), 0.52, 1.5505, 0.003, 0.12, 0.006).toNonIndexed(), box(0.1665, 0.52, lerp(1.33, 1.52, k / 6), 0.006, 0.12, 0.003).toNonIndexed())
  add('batt_sleeve_ribs', merge(lipRibs), mat.plastic)
  const topY = (x, z) => 0.592 + 0.004 * emboss(roundPoly(rect(0.188, 0.352, 1.368, 1.488), 0.008)(x, z), 0.004)
  add('batt_case', mould({ points: CASE, r: 0.007, top: topY, base: 0.410, edge: 0.004, flare: 0, cell: 0.005 }), mat.satin)
  const label = canvasTexture(1024, 768, (ctx, w, h) => {
    ctx.fillStyle = '#121315'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f2c21a'
    ctx.fillRect(40, 60, 420, 640)
    ctx.fillStyle = '#17181a'
    ctx.font = '700 58px Arial, sans-serif'
    ctx.fillText('WARNING', 74, 132)
    ctx.font = '400 26px Arial, sans-serif'
    const small = ['Contains sulfuric acid.', 'Explosive gas. Keep sparks', 'and flames away.', 'Shield eyes. Read the', 'owner\u2019s manual before', 'jump starting.']
    small.forEach((t, i) => ctx.fillText(t, 74, 470 + i * 38))
    for (let k = 0; k < 4; k++) {
      const [x, y] = [74 + (k % 2) * 180, 168 + (k >> 1) * 132]
      ctx.lineWidth = 7
      ctx.strokeStyle = '#17181a'
      ctx.strokeRect(x, y, 150, 112)
      ctx.beginPath(); ctx.arc(x + 75, y + 56, 34, 0, 7); ctx.stroke()
      if (k % 3) { ctx.beginPath(); ctx.moveTo(x + 51, y + 32); ctx.lineTo(x + 99, y + 80); ctx.stroke() }
    }
    ctx.fillStyle = '#e9e9e4'
    ctx.font = '700 92px Arial, sans-serif'
    ctx.fillText('12 V', 560, 170)
    ctx.font = '400 40px Arial, sans-serif'
    ctx.fillText('LEAD-ACID', 560, 240)
    ctx.fillRect(560, 290, 380, 5)
    for (let k = 0; k < 34; k++) if ((k * 7) % 5 !== 0) ctx.fillRect(560 + k * 11, 330, 4 + (k * 3) % 5, 110)
    ctx.font = '700 120px Arial, sans-serif'
    ctx.fillText('+', 800, 640)
    ctx.fillText('\u2212', 580, 640)
  }, { colour: true })
  add('batt_label', decal([0.193, 0.347, 1.373, 1.483], (x, z) => 0.5968), new THREE.MeshStandardMaterial({ name: 'eb_batt_label', map: label, roughness: 0.45, side: THREE.DoubleSide }))
  // X-shaped hold-down on two rods
  const arm = union(band([[0.170, 1.402], [0.232, 1.408], [0.312, 1.446], [0.386, 1.450]], 0.0095), band([[0.170, 1.402], [0.216, 1.430], [0.312, 1.400], [0.386, 1.408]], 0.0095), band([[0.386, 1.405], [0.386, 1.452]], 0.0095), disc(0.170, 1.402, 0.014))
  add('batt_hold_down', stamp({
    box: [0.150, 0.402, 1.378, 1.468], cell: 0.0015, shape: arm,
    height: (x, z, d) => 0.6085 - 0.005 * smooth(-0.0045, 0, d)
  }), mat.satin)
  add('batt_hold_down_rods', merge([[0.170, 1.402], [0.386, 1.408]].flatMap(([x, z]) => [rod([x, 0.42, z], [x, 0.632, z], 0.0032, 10), ...hexBolt([x, 0.6085, z], 0.0070)])), mat.zinc)
  // Rear: positive terminal under a black cover with its fuses
  add('batt_positive_cover', merge([
    mould({ points: rect(0.286, 0.360, 1.286, 1.332), r: 0.006, top: 0.650, base: 0.590, edge: 0.004, flare: 0.002, cell: 0.004 }),
    mould({ points: rect(0.296, 0.344, 1.318, 1.374), r: 0.007, top: (x, z) => 0.660 - 0.16 * Math.max(0, z - 1.335), base: 0.594, edge: 0.005, flare: 0.002, cell: 0.004 }),
    box(0.322, 0.653, 1.296, 0.016, 0.007, 0.008)
  ]), mat.plastic)
  add('batt_positive_cable', hose([[0.352, 0.622, 1.300], [0.392, 0.624, 1.290], [0.418, 0.604, 1.300], [0.424, 0.560, 1.330]], 0.0080, { sides: 12 }), mat.sleeve)
  // Front: negative post and clamp
  add('batt_negative_clamp', merge([
    turned([[0, 0.022], [0.0080, 0.022], [0.0088, 0]], [0.322, 0.592, 1.513], [0, 1, 0], 24),
    turned([[0.0092, 0.004], [0.0140, 0.004], [0.0140, 0.015], [0.0092, 0.015]], [0.322, 0.592, 1.513], [0, 1, 0], 28),
    box(0.342, 0.6015, 1.519, 0.026, 0.010, 0.010, -0.25), ...hexBolt([0.350, 0.607, 1.521], 0.0055)
  ]), mat.zinc)
  add('batt_negative_cable', hose([[0.352, 0.603, 1.522], [0.380, 0.606, 1.520], [0.394, 0.590, 1.495], [0.396, 0.540, 1.460]], 0.0068, { sides: 12 }), mat.sleeve)
  // Jump-start ground by the driver's strut tower
  add('batt_ground_stud', merge([rod([0.468, 0.680, 1.228], [0.468, 0.708, 1.228], 0.0042, 12), ...hexBolt([0.468, 0.685, 1.228], 0.0080)]), mat.zinc)

  // Fuse box: domed lid with a chamfered inner side, on a deeper tub
  const LID = [[0.420, 1.324], [0.494, 1.322], [0.510, 1.308], [0.566, 1.308], [0.569, 1.350], [0.561, 1.448], [0.550, 1.476], [0.521, 1.497], [0.492, 1.508], [0.394, 1.517], [0.384, 1.506], [0.396, 1.360]]
  add('fuse_box_lid', mould({
    points: LID, r: 0.012, base: 0.618, edge: 0.012, flare: 0.005, cell: 0.004,
    top: (x, z) => lerp(0.692, 0.664, smooth(1.33, 1.52, z)) - 0.022 * smooth(0.425, 0.392, x) - 1.1 * (x - 0.49) ** 2
  }), mat.trim)
  add('fuse_box_tub', mould({ points: LID.map(([x, z]) => [Math.min(lerp(0.48, x, 1.03), 0.571), lerp(1.415, z, 1.035)]), r: 0.012, top: 0.626, base: 0.42, edge: 0.003, flare: -0.030, cell: 0.012 }), mat.plastic)
  add('fuse_box_latches', merge([[0.455, 1.3165, 0.022, 0.010], [0.445, 1.5215, 0.022, 0.010], [0.3825, 1.430, 0.010, 0.022]].map(([x, z, w, d]) => box(x, 0.634, z, w, 0.026, d))), mat.plastic)

  // Looms along both sides
  const ribbed = (points, r) => hose(points, (t, length) => r + 0.0011 * Math.sign(Math.sin((t * length) / 0.0052 * Math.PI * 2)), { sides: 14, step: 0.0013 })
  add('fuse_loom_driver', ribbed([[0.604, 0.720, 0.742], [0.612, 0.728, 0.800], [0.614, 0.726, 0.880], [0.620, 0.722, 0.985], [0.628, 0.722, 1.060], [0.636, 0.722, 1.140], [0.632, 0.722, 1.220], [0.616, 0.720, 1.300], [0.596, 0.718, 1.360], [0.574, 0.700, 1.400], [0.564, 0.650, 1.415], [0.552, 0.600, 1.415]], 0.0135), mat.plastic)
  add('fuse_loom_passenger', ribbed([[-0.592, 0.720, 0.742], [-0.600, 0.728, 0.800], [-0.606, 0.726, 0.900], [-0.622, 0.722, 1.010], [-0.636, 0.722, 1.100], [-0.638, 0.722, 1.200], [-0.632, 0.720, 1.290], [-0.612, 0.719, 1.360], [-0.584, 0.704, 1.408], [-0.566, 0.650, 1.424], [-0.548, 0.580, 1.424]], 0.0115), mat.plastic)
  add('fuse_loom_tape', merge([[0.628, 0.722, 1.060], [0.616, 0.720, 1.300], [-0.622, 0.722, 1.010], [-0.632, 0.720, 1.290]].map(p => turned([[0.0140, -0.011], [0.0152, -0.010], [0.0152, 0.010], [0.0140, 0.011]], p, [0, 0, 1], 20))), mat.rubber)
  // Connector by the coolant bottle
  add('fuse_connector', box(0.545, 0.706, 1.015, 0.034, 0.020, 0.024, 0.35), mat.clip)
  add('fuse_connector_lead', hose([[0.530, 0.706, 1.010], [0.505, 0.704, 1.000], [0.470, 0.690, 0.985], [0.440, 0.660, 0.975], [0.430, 0.560, 0.950], [0.425, 0.450, 0.930]], 0.0055, { sides: 10 }), mat.sleeve)
  add('fuse_connector_tail', hose([[0.560, 0.706, 1.020], [0.585, 0.710, 1.036], [0.618, 0.722, 1.055]], 0.0055, { sides: 10 }), mat.sleeve)
}

// ============================================================================
// Radiator, fan, coolant hoses, A/C line
// ============================================================================
function buildCooling({ add, mat }) {
  add('rad_core', box(0, 0.470, 1.640, 0.60, 0.33, 0.026), mat.engine)
  add('rad_tanks', merge([-1, 1].map(s => box(s * 0.318, 0.470, 1.640, 0.040, 0.36, 0.045))), mat.plastic)
  // One fan, off centre, in a square shroud
  const F = [0.045, 0.470]
  const shroud = new THREE.Shape([[-0.30, 0.305], [0.30, 0.305], [0.30, 0.640], [-0.30, 0.640]].map(p => new THREE.Vector2(...p)))
  shroud.holes.push(new THREE.Path().absarc(...F, 0.148, 0, Math.PI * 2, true))
  for (let k = 0; k < 5; k++) shroud.holes.push(new THREE.Path([[-0.270, 0.35 + k * 0.05], [-0.150, 0.35 + k * 0.05], [-0.150, 0.372 + k * 0.05], [-0.270, 0.372 + k * 0.05]].map(p => new THREE.Vector2(...p))))
  add('rad_shroud', new THREE.ExtrudeGeometry(shroud, { depth: 0.022, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, 1.592), mat.plastic)
  const blades = []
  for (let k = 0; k < 7; k++) {
    const g = new THREE.PlaneGeometry(0.052, 0.100, 1, 6)
    g.rotateY(0.55)
    g.translate(0, 0.090, 0)
    g.rotateZ((k / 7) * Math.PI * 2)
    g.translate(F[0], F[1], 1.588)
    blades.push(g)
  }
  add('rad_fan', merge([...blades, turned([[0, 0.022], [0.036, 0.022], [0.044, 0.014], [0.044, -0.01], [0, -0.01]], [...F, 1.584], [0, 0, -1], 36)]), mat.plastic)
  // Ribbed panel closing the gap under the front panel
  add('rad_top_panel', stamp({
    box: [-0.44, 0.44, 1.52, 1.66], cell: 0.005, shape: (x, z) => Math.max(Math.abs(x) - 0.43, 1.558 - 0.10 * Math.max(0, Math.abs(x) - 0.2) - z, z - 1.65),
    height: (x, z) => 0.640 + 0.007 * smooth(0.3, 0.7, 0.5 + 0.5 * Math.sin(x * 300)) * smooth(1.570, 1.576, z) * smooth(1.604, 1.598, z)
  }), mat.plastic)

  // Thick sleeved hose from the engine to the radiator, passenger side
  const top = [[-0.115, 0.640, 1.270], [-0.175, 0.668, 1.290], [-0.235, 0.674, 1.345], [-0.285, 0.668, 1.390], [-0.305, 0.652, 1.440], [-0.300, 0.620, 1.510], [-0.300, 0.590, 1.600]]
  add('rad_hose_upper', hose(top, 0.0215, { sides: 24 }), mat.sleeve)
  add('rad_hose_cuffs', merge([[top[1], [-0.75, 0.12, 0.6]], [[-0.3045, 0.6435, 1.462], [0.05, -0.35, 1]]].map(([p, d]) => turned([[0.0212, -0.020], [0.0228, -0.018], [0.0228, 0.018], [0.0212, 0.020]], p, d, 28))), mat.rubber)
  add('rad_hose_lower', hose([[0.075, 0.500, 1.310], [0.135, 0.530, 1.370], [0.150, 0.500, 1.470], [0.235, 0.440, 1.560], [0.300, 0.400, 1.610]], 0.0190, { sides: 20 }), mat.rubber)
  // A/C pipe with a service cap and fitting
  add('rad_ac_pipe', merge([
    hose([[-0.352, 0.560, 1.330], [-0.352, 0.655, 1.372], [-0.340, 0.690, 1.420], [-0.336, 0.696, 1.480], [-0.336, 0.692, 1.522], [-0.322, 0.690, 1.546], [-0.290, 0.690, 1.553], [-0.262, 0.688, 1.553]], 0.0052, { sides: 12 }),
    turned([[0, 0.020], [0.0090, 0.020], [0.0098, 0.012], [0.0110, 0.010], [0.0110, -0.030], [0, -0.030]], [-0.256, 0.690, 1.550], [0, 1, 0], 24),
    turned([[0.0070, 0], [0.0070, 0.018], [0, 0.018]], [-0.323, 0.690, 1.536], [0, 1, 0], 20)
  ]), mat.zinc)
  add('rad_ac_cap', turned([[0, 0.022], [0.0100, 0.022], [0.0112, 0.019], [0.0112, 0.002], [0.0100, 0]], [-0.323, 0.704, 1.536], [0, 1, 0], 28), mat.engine)
}

// ============================================================================
// The other hoses and pipes over the engine and firewall
// ============================================================================
function buildHoses({ add, mat }) {
  const out = (name, points, r, m, sides = 16) => add(name, hose(points, r, { sides }), m)
  // Crankcase loop from the separator to the front of the engine
  out('eng_hose_crankcase', [[-0.262, 0.640, 1.200], [-0.300, 0.672, 1.180], [-0.338, 0.688, 1.170], [-0.340, 0.688, 1.225], [-0.300, 0.684, 1.285], [-0.215, 0.680, 1.305], [-0.140, 0.672, 1.285], [-0.060, 0.668, 1.300], [0.018, 0.656, 1.300], [0.055, 0.632, 1.285], [0.066, 0.590, 1.272]], 0.0125, mat.sleeve)
  add('eng_hose_clamps', merge([clampRing([-0.150, 0.6735, 1.288], [1, -0.1, -0.2], 0.0128), clampRing([-0.285, 0.661, 1.186], [-0.8, 0.5, -0.3], 0.0128)]), mat.zinc)
  // Coolant hoses crossing beside the cover
  out('eng_hose_heater_a', [[-0.086, 0.596, 1.045], [-0.104, 0.650, 1.050], [-0.152, 0.684, 1.110], [-0.180, 0.680, 1.170], [-0.215, 0.660, 1.235], [-0.250, 0.610, 1.290]], 0.0165, mat.sleeve, 18)
  out('eng_hose_heater_b', [[-0.092, 0.585, 1.175], [-0.122, 0.632, 1.190], [-0.150, 0.655, 1.225], [-0.190, 0.640, 1.270], [-0.215, 0.590, 1.330]], 0.0150, mat.rubber, 18)
  out('eng_hose_vent', [[-0.100, 0.610, 0.870], [-0.135, 0.668, 0.862], [-0.200, 0.692, 0.850], [-0.255, 0.690, 0.862], [-0.310, 0.684, 0.880], [-0.350, 0.672, 0.930], [-0.388, 0.642, 0.980], [-0.400, 0.560, 1.010], [-0.390, 0.470, 1.020]], 0.0085, mat.rubber)
  out('eng_hose_vent_b', [[-0.098, 0.610, 0.905], [-0.135, 0.668, 0.915], [-0.215, 0.694, 0.915], [-0.268, 0.688, 0.905], [-0.330, 0.676, 0.950], [-0.374, 0.666, 1.010], [-0.392, 0.630, 1.060], [-0.392, 0.540, 1.085], [-0.380, 0.450, 1.090]], 0.0075, mat.rubber)
  // Heater pipes at the passenger side of the firewall
  out('eng_hose_heater_c', [[-0.420, 0.700, 0.772], [-0.446, 0.700, 0.790], [-0.450, 0.680, 0.870], [-0.440, 0.670, 0.960], [-0.402, 0.668, 1.030], [-0.352, 0.660, 1.030]], 0.0125, mat.rubber)
  add('eng_pipe_heater', hose([[-0.428, 0.700, 0.776], [-0.400, 0.704, 0.766], [-0.330, 0.705, 0.764], [-0.255, 0.704, 0.764]], 0.0078, { sides: 14 }), mat.zinc)
  add('eng_pipe_bracket', merge([box(-0.340, 0.706, 0.770, 0.026, 0.050, 0.004), box(-0.340, 0.690, 0.775, 0.050, 0.014, 0.004)]), mat.gold)
  // Thin lines and a quick connector
  out('eng_line_a', [[-0.352, 0.700, 1.060], [-0.372, 0.704, 1.130], [-0.380, 0.700, 1.210], [-0.372, 0.690, 1.270], [-0.352, 0.660, 1.320]], 0.0058, mat.sleeve, 12)
  out('eng_line_b', [[-0.120, 0.560, 0.850], [-0.132, 0.660, 0.838], [-0.110, 0.700, 0.800], [-0.050, 0.700, 0.782], [0.050, 0.700, 0.782], [0.128, 0.676, 0.806], [0.140, 0.560, 0.830]], 0.0088, mat.sleeve, 12)
  add('eng_connector_red', box(-0.262, 0.690, 0.863, 0.026, 0.021, 0.021, 0.2), new THREE.MeshStandardMaterial({ name: 'eb_red_clip', color: 0xc22a22, roughness: 0.45 }))
  // Hose from the coolant bottle, over the intake hose, to the front of the engine
  out('coolant_hose_vent', [[-0.030, 0.600, 1.270], [-0.012, 0.648, 1.290], [0.040, 0.690, 1.300], [0.090, 0.712, 1.285], [0.140, 0.744, 1.258], [0.205, 0.744, 1.232], [0.268, 0.730, 1.205], [0.306, 0.722, 1.168], [0.318, 0.724, 1.120], [0.338, 0.734, 1.088], [0.366, 0.732, 1.080]], 0.0072, mat.rubber)
  out('coolant_hose_loop', [[0.372, 0.724, 1.098], [0.340, 0.732, 1.108], [0.326, 0.728, 1.142], [0.338, 0.722, 1.176], [0.350, 0.720, 1.198], [0.352, 0.706, 1.212]], 0.0070, mat.rubber)
  out('coolant_hose_front', [[0.346, 0.708, 1.216], [0.318, 0.714, 1.222], [0.292, 0.700, 1.244], [0.284, 0.650, 1.272], [0.282, 0.560, 1.285]], 0.0072, mat.rubber)
  out('coolant_hose_lower', [[0.352, 0.460, 1.200], [0.290, 0.470, 1.230], [0.200, 0.500, 1.260], [0.110, 0.510, 1.300]], 0.0140, mat.rubber)
}

// ============================================================================
// Factory strut tower brace, hood prop rod
// ============================================================================
function buildBrace({ add, mat }) {
  const stud = [0.232, 0.744, 0.772]
  // Bracket on the firewall carrying two studs
  add('brace_cowl_bracket', mould({
    points: mirrored([[0, 0.744], [0.300, 0.744], [0.300, 0.772], [0.262, 0.794], [0.202, 0.794], [0.176, 0.774], [0, 0.770]]), r: 0.008, base: 0.700, edge: 0.004, flare: 0, cell: 0.005,
    top: (x, z) => 0.727 + 0.004 * smooth(0.19, 0.21, Math.abs(x)) * smooth(0.275, 0.255, Math.abs(x))
  }), mat.satin)
  for (const s of [1, -1]) {
    add('brace_stud', merge([rod([s * stud[0], 0.726, stud[2]], [s * stud[0], 0.768, stud[2]], 0.0042, 12), ...hexBolt([s * stud[0], 0.7545, stud[2]], 0.0085)]), mat.zinc)
    // Curved bar, flattened at the stud
    const path = [[s * 0.232, 0.742, 0.772], [s * 0.268, 0.7435, 0.806], [s * 0.330, 0.744, 0.880], [s * 0.392, 0.742, 0.975], [s * 0.438, 0.738, 1.070], [s * 0.468, 0.732, 1.150]]
    add('brace_bar', merge([
      hose(path.slice(1), 0.0098, { sides: 18 }),
      mould({ points: (() => { const [a, b] = [path[0], path[1]]; const l = Math.hypot(b[0] - a[0], b[2] - a[2]); const [ux, uz] = [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; const w = 0.0155; const e = [b[0] + ux * 0.012, b[2] + uz * 0.012]; return [[a[0] - ux * w - uz * w, a[2] - uz * w + ux * w], [a[0] - ux * w + uz * w, a[2] - uz * w - ux * w], [e[0] + uz * 0.010, e[1] - ux * 0.010], [e[0] - uz * 0.010, e[1] + ux * 0.010]] })(), r: 0.012, top: 0.7475, base: 0.7395, edge: 0.0025, flare: 0, cell: 0.004 })
    ]), mat.satin)
    // Folded channel at the tower end: widens as it drops to the plate
    const ends = [[s * 0.456, 0.7450, 1.118], [s * 0.500, 0.7230, 1.200], [s * 0.530, TOWER.y + 0.0095, 1.246]]
    const dir = new THREE.Vector3(...ends[2]).sub(new THREE.Vector3(...ends[0])).normalize()
    const across = new THREE.Vector3(dir.z, 0, -dir.x).normalize()
    const section = [[-1.0, -1], [-1.0, 0.0], [-0.72, 0.42], [-0.40, 0.55], [0, 0.30], [0.40, 0.55], [0.72, 0.42], [1.0, 0.0], [1.0, -1]]
    const position = []
    const uv = []
    const index = []
    const rows = 14
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      const p = new THREE.Vector3(...ends[0]).lerp(new THREE.Vector3(...ends[2]), t)
      const half = lerp(0.0135, 0.0290, smooth(0.15, 0.80, t)) * lerp(1, 0.72, smooth(0.80, 1, t))
      const floor = lerp(p.y - 0.016, TOWER.y + 0.006, smooth(0.1, 0.6, t))
      section.forEach(([u, v], k) => {
        const q = p.clone().addScaledVector(across, u * half)
        position.push(q.x, v < -0.5 ? Math.min(floor, p.y - 0.001) : p.y + v * lerp(0.013, 0.0015, smooth(0.55, 1, t)), q.z)
        uv.push(k / 8, t)
        if (i < rows && k < 8) { const o = i * 9 + k; index.push(o, o + 1, o + 9, o + 1, o + 10, o + 9) }
      })
    }
    add('brace_channel', build(position, null, uv, index), mat.satin)
    // C-shaped plate under the tower nuts
    const [tx, tz] = [s * TOWER.x, TOWER.z]
    const along = new THREE.Vector2(s * 0.046, 0.067).normalize()
    const tab = (cx, cz, w, k) => [cx - along.y * w * k , cz + along.x * w * k]
    add('brace_plate', merge([
      plate(ringPoints(tx, tz, 0.080), [ringPoints(tx, tz, 0.047, 48)], TOWER.y + 0.0085, 0.0045),
      plate(rounded([tab(s * 0.500, 1.200, 0.017, -1), tab(s * 0.500, 1.200, 0.017, 1), tab(s * 0.556, 1.284, 0.017, 1), tab(s * 0.556, 1.284, 0.017, -1)], 0.012), [], TOWER.y + 0.0088, 0.0045)
    ]), mat.satin)
    add('brace_plate_bolts', merge([[s * 0.548, 1.270], [s * 0.482, 1.228]].map(([x, z]) => hexBolt([x, TOWER.y + 0.0085, z], 0.0078))), mat.zinc)
  }
  // Flat-ended cross bar between the studs
  add('brace_cross_bar', stamp({
    box: [-0.255, 0.255, 0.750, 0.794], cell: 0.0032,
    shape: (x, z) => Math.hypot(Math.max(0, Math.abs(x) - 0.232), z - 0.772) - lerp(0.0150, 0.0118, smooth(0.215, 0.185, Math.abs(x))),
    height: (x, z, d) => 0.7510 + 0.010 * smooth(0.212, 0.188, Math.abs(x)) - roll(d, lerp(0.002, 0.009, smooth(0.212, 0.188, Math.abs(x))))
  }), mat.satin)

  // Prop rod: hinged at the front passenger corner, lies along the front panel. carmodel.js swings it up.
  const P = [-0.520, 0.714, 1.522]
  add('hood_prop_rod', hose([P, [-0.500, 0.716, 1.535], [-0.420, 0.716, 1.563], [-0.300, 0.717, 1.583], [-0.100, 0.717, 1.597], [0.120, 0.717, 1.596], [0.280, 0.716, 1.580], [0.400, 0.715, 1.552], [0.455, 0.714, 1.529], [0.463, 0.714, 1.522]], 0.0036, { sides: 12 }), mat.satin)
  add('hood_rod_pad', hose([[0.170, 0.7168, 1.5925], [0.230, 0.7163, 1.5866], [0.290, 0.7158, 1.5780]], 0.0072, { sides: 16 }), mat.rubber)
  add('hood_rod_hinge', merge([turned([[0, 0.006], [0.010, 0.006], [0.0115, 0.003], [0.0115, -0.010], [0, -0.010]], [P[0], P[1] - 0.004, P[2]], [0, 1, 0], 24)]), mat.plastic)
  add('hood_rod_clip', merge([box(0.340, 0.7075, 1.5680, 0.012, 0.010, 0.018, 0.25), box(0.342, 0.7165, 1.5755, 0.012, 0.010, 0.003, 0.25), box(0.338, 0.7165, 1.5605, 0.012, 0.010, 0.003, 0.25)]), mat.plastic)
}

// ============================================================================
// Hood liner: two lobes joined by a stepped centre panel. Built with the hood shut; the caller hangs it on the hood.
// ============================================================================
const HOOD_Z = [0.7, 0.8, 1.0, 1.2, 1.4, 1.5, 1.6, 1.7]
const HOOD_Y = [ // underside of the hood at |x| = 0, 0.1 ... 0.6
  [0.872, 0.870, 0.867, 0.863, 0.859, 0.854, 0.846], [0.863, 0.861, 0.858, 0.855, 0.852, 0.848, 0.841],
  [0.849, 0.845, 0.845, 0.843, 0.839, 0.837, 0.830], [0.832, 0.828, 0.829, 0.827, 0.821, 0.822, 0.815],
  [0.813, 0.809, 0.809, 0.807, 0.803, 0.797, 0.790], [0.803, 0.799, 0.799, 0.796, 0.790, 0.778, 0.773],
  [0.789, 0.785, 0.784, 0.772, 0.767, 0.750, 0.735], [0.762, 0.761, 0.755, 0.747, 0.735, 0.720, 0.700]
]
const hoodRows = HOOD_Y.map(row => table(row.map((y, i) => [i / 10, y])))
const hoodY = (x, z) => table(HOOD_Z.map((v, i) => [v, hoodRows[i](Math.abs(x))]))(z)

export function buildHoodLiner({ envMap }) {
  const mat = buildMaterials(envMap)
  const felt = new THREE.MeshStandardMaterial({ name: 'eb_felt', color: 0x1b1b1c, roughness: 0.97, bumpMap: mat.cover.bumpMap, bumpScale: 1.2, envMap, envMapIntensity: 0.15, side: THREE.DoubleSide })
  const outline = roundPoly(mirrored([[0, 0.835], [0.150, 0.835], [0.165, 0.860], [0.215, 0.866], [0.240, 0.838], [0.400, 0.850], [0.500, 0.905], [0.540, 1.040], [0.535, 1.110], [0.500, 1.165], [0.510, 1.230], [0.470, 1.330], [0.360, 1.420], [0.235, 1.445], [0.165, 1.420], [0.110, 1.360], [0, 1.345]]), 0.030)
  const centre = roundPoly(mirrored([[0, 0.858], [0.200, 0.885], [0.225, 1.060], [0.180, 1.090], [0.165, 1.150], [0.060, 1.165], [0, 1.165]]), 0.018)
  const lobe = roundPoly([[0.262, 0.900], [0.400, 0.905], [0.480, 0.960], [0.490, 1.080], [0.455, 1.170], [0.460, 1.225], [0.420, 1.310], [0.335, 1.375], [0.235, 1.388], [0.195, 1.330], [0.200, 1.180], [0.262, 1.100]], 0.030)
  const ribs = [band([[-0.115, 0.985], [0.115, 0.985]], 0.008), band([[-0.080, 1.030], [0.080, 1.030]], 0.008), band([[-0.115, 0.930], [0.115, 0.930]], 0.008)]
  const fixings = [[0.180, 0.848], [0.445, 0.900], [0.515, 1.135], [0.440, 1.340], [0.190, 1.405], [0.100, 1.120]]
  const surface = (x, z, d) => {
    let depth = 0.019 - 0.012 * smooth(-0.016, 0, d)
    depth -= 0.008 * emboss(lobe(Math.abs(x), z), 0.016)
    depth += 0.006 * emboss(centre(x, z), 0.014)
    for (const r of ribs) depth -= 0.0045 * emboss(r(x, z), 0.006)
    for (const [fx, fz] of fixings) depth -= 0.006 * smooth(0.024, 0.014, Math.hypot(Math.abs(x) - fx, z - fz))
    return hoodY(x, z) - 0.004 - depth
  }
  const liner = new THREE.Group()
  liner.name = 'hood_liner'
  const add = (name, g, m) => { const mesh = new THREE.Mesh(g, m); mesh.name = name; liner.add(mesh) }
  add('liner_pad', stamp({ box: [-0.56, 0.56, 0.82, 1.46], cell: 0.0065, shape: outline, height: surface }), felt)
  add('liner_pins', merge(fixings.flatMap(([x, z]) => [x, -x].map(px => turned([[0, 0.0035], [0.0055, 0.0035], [0.0110, 0.0008], [0.0115, -0.001]], [px, surface(px, z, -1) - 0.0005, z], [0, -1, 0.05], 22)))), mat.plastic)
  // Rubber buffers near the front edge, striker on its bracket
  add('liner_buffers', merge([0.36, -0.36].map(x => turned([[0, 0.024], [0.0075, 0.024], [0.0095, 0.020], [0.0110, 0.006], [0.0125, 0]], [x, hoodY(x, 1.665) - 0.003, 1.665], [0, -1, 0], 24))), mat.rubber)
  const s = 0.740 // the hood dips toward its front edge
  add('liner_striker', merge([
    box(0, s - 0.002, 1.725, 0.070, 0.004, 0.034).toNonIndexed(),
    hose([[-0.014, s, 1.725], [-0.014, s - 0.028, 1.725], [-0.008, s - 0.036, 1.725], [0.008, s - 0.036, 1.725], [0.014, s - 0.028, 1.725], [0.014, s, 1.725]], 0.0038, { sides: 10, step: 0.002 }),
    ...[-0.026, 0.026].flatMap(x => hexBolt([x, s - 0.004, 1.725], 0.0055, [0, -1, 0]))
  ]), mat.zinc)
  return liner
}

// ============================================================================
// What shows from below once the undertrays are off. The sump follows a photo; the parts round it are estimates.
// Steering, subframe, gearbox and the pipe behind the turbo belong to underbody.js.
// ============================================================================
// Turns a part modelled face-up into one facing down: build it at negative heights
function facingDown(g) {
  const { position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    position.setY(i, -position.getY(i))
    normal.setY(i, -normal.getY(i))
  }
  const index = g.index.array
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
  return g
}
// Points round the outside of a set of circles [x, y, r], in order
function wrapped(circles) {
  const dots = circles.flatMap(([x, y, r]) => ringPoints(x, y, r, 72)).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = list => {
    const out = []
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(dots), ...half([...dots].reverse())]
}

// Bare sand-cast aluminium that has seen some road: rough skin, blotchy oxide, dried splashes, oil round the plug
function castAluminium(envMap, envMapRotation) {
  const lattice = Array.from({ length: 64 * 64 }, () => Math.random())
  // Smooth noise that repeats after `cells` steps, 64 at most
  const noise = (u, v, cells) => {
    const [x, y] = [u * cells, v * cells]
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [a, b] = [smooth(0, 1, x - i), smooth(0, 1, y - j)]
    const p = (k, l) => lattice[((j + l) % cells) * 64 + (i + k) % cells]
    return lerp(lerp(p(0, 0), p(1, 0), a), lerp(p(0, 1), p(1, 1), a), b)
  }
  const S = 512
  const SIDE = 0.32 // metres across the picture; its middle lies on the drain plug
  const place = t => {
    t.repeat.set(1 / SIDE, 1 / SIDE)
    t.offset.set(0.5, 0.5 - 0.985 / SIDE)
    return t
  }
  const stain = new Float32Array(S * S) // 0 clean, 1 dirty
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [u, v] = [x / S, y / S]
      let s = 0.55 * noise(u, v, 4) + 0.30 * noise(u, v, 16) + 0.22 * noise(u, v, 32) - 0.18
      s += 0.16 * smooth(0.55, 0.9, noise(u, v * 0.25, 32)) // streaks front to back, the way the wind goes
      s += 0.50 * smooth(0.13, 0.035, Math.hypot(u - 0.5, v - 0.5) + 0.05 * (noise(u, v, 16) - 0.5))
      stain[y * S + x] = clamp(s, 0, 1)
    }
  }
  for (let n = 0; n < 46; n++) { // dried drops: a pale middle inside a darker rim
    const [cx, cy, strength] = [Math.random() * S, Math.random() * S, 0.5 + 0.5 * Math.random()]
    const r = (0.004 + 0.016 * Math.random() ** 2) * S
    const R = Math.ceil(r * 1.3)
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y) / r
        const k = ((Math.floor(cy) + y + S) % S) * S + (Math.floor(cx) + x + S) % S
        stain[k] = clamp(stain[k] + strength * (0.20 * smooth(0.22, 0, Math.abs(d - 1)) - 0.10 * smooth(1, 0.6, d)), 0, 1)
      }
    }
  }
  const picture = canvasTexture(S, S, ctx => {
    const image = ctx.createImageData(S, S)
    for (let k = 0; k < S * S; k++) {
      const s = stain[k]
      const speck = 0.90 + 0.18 * Math.random()
      image.data.set([lerp(238, 92, s) * speck, lerp(239, 90, s) * speck, lerp(241, 86, s) * speck, 255], k * 4)
    }
    ctx.putImageData(image, 0, 0)
  }, { colour: true })
  const matt = greyTexture(S, (x, y) => 135 + 110 * stain[y * S + x])
  // Skin left by the sand: fine grit with scattered pits
  const pit = new Float32Array(256 * 256)
  for (let n = 0; n < 260; n++) {
    const [px, py, r] = [Math.floor(Math.random() * 256), Math.floor(Math.random() * 256), 1.2 + 2.4 * Math.random()]
    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const k = ((py + y) & 255) * 256 + ((px + x) & 255)
        pit[k] = Math.max(pit[k], smooth(r, r * 0.3, Math.hypot(x, y)))
      }
    }
  }
  const skin = greyTexture(256, (x, y) => 150 + 85 * (noise(x / 256, y / 256, 64) - 0.5) + 45 * (Math.random() - 0.5) - 95 * pit[y * 256 + x], { repeat: [22, 22] })
  return new THREE.MeshStandardMaterial({
    name: 'eb_sump', color: 0x6e7174, vertexColors: true, map: place(picture), roughness: 0.70, roughnessMap: place(matt), metalness: 0.82,
    bumpMap: skin, bumpScale: 1.3, envMap, envMapIntensity: 1.25, envMapRotation, side: THREE.DoubleSide
  })
}

// Texture coordinates in metres, seen straight on from whichever side each triangle faces most
function inMetres(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const { position: p, normal: n } = g.attributes
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = ['getX', 'getY', 'getZ'].map(get => Math.abs(n[get](i) + n[get](i + 1) + n[get](i + 2)))
    for (let k = i; k < i + 3; k++) {
      if (y >= x && y >= z) uv.set([p.getX(k), p.getZ(k)], k * 2)
      else if (x >= z) uv.set([p.getY(k), p.getZ(k)], k * 2)
      else uv.set([p.getX(k), p.getY(k)], k * 2)
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

function buildExtras({ add, mat: above }) {
  // The room's lights are overhead, so faces pointing at the road would reflect its dark floor: turn it over
  const envMapRotation = new THREE.Euler(Math.PI, 0, 0)
  const mat = Object.fromEntries(Object.entries(above).filter(([, m]) => m !== above.paint).map(([key, m]) => {
    const copy = m.clone()
    copy.envMapRotation = envMapRotation
    if (key === 'alloy' || key === 'zinc') copy.color.multiplyScalar(0.62) // the lamps under the car are strong
    return [key, copy]
  }))
  const cast = castAluminium(above.alloy.envMap, envMapRotation)
  const part = Object.assign(cast.clone(), { name: 'eb_cast_part', vertexColors: false })
  const dull = Object.assign(cast.clone(), { name: 'eb_crankcase', vertexColors: false, metalness: 0.6 })
  dull.color.set(0x3b3d40)

  // Sump: square pan with two bands of fine fins, two dimpled patches, a smooth nose at the front
  const finned = (z, from, to) => smooth(from - 0.004, from + 0.002, z) * smooth(to + 0.004, to - 0.002, z)
  // Four by four round studs, set as a diamond
  const STUD = 0.0085
  const dimples = (x, z) => {
    const [u, v] = [(Math.abs(x) - 0.074) / STUD, (z - 0.985) / STUD]
    const [a, b] = [(u + v) / 2, (u - v) / 2]
    const near = t => clamp(Math.round(t - 0.5) + 0.5, -1.5, 1.5)
    return smooth(0.32, 0.18, Math.hypot(a - near(a), b - near(b)))
  }
  const pan = rounded(rect(-0.134, 0.134, 0.822, 1.078), 0.012)
  const panY = (x, z) => {
    const fin = smooth(-0.15, 0.55, Math.cos((x / 0.011) * Math.PI * 2)) * smooth(0.127, 0.123, Math.abs(x))
    let depth = 0.1800 - 0.0065 * fin * Math.max(finned(z, 0.834, 0.925), finned(z, 1.028, 1.062))
    depth += 0.0055 * dimples(x, z)
    depth += 0.016 * smooth(0.0055, 0.0035, Math.abs(Math.abs(x) - 0.026)) * smooth(0.872, 0.866, z)
    return -depth
  }
  const sump = merge([
    facingDown(mould({ points: pan, r: 0, top: panY, base: -0.262, edge: 0.007, flare: 0.004, cell: 0.011 / 6 })),
    facingDown(mould({ points: [[-0.088, 1.060], [0.096, 1.060], [0.100, 1.105], [0.070, 1.140], [0.030, 1.152], [-0.035, 1.152], [-0.066, 1.138], [-0.090, 1.105]], r: 0.016, top: (x, z) => -0.186 - 0.030 * smooth(1.085, 1.155, z) ** 1.5, base: -0.262, edge: 0.014, flare: 0.004, cell: 0.004 })),
    plate(rounded([[-0.146, 0.806], [0.146, 0.806], [0.146, 1.090], [0.112, 1.112], [0.108, 1.170], [-0.104, 1.170], [-0.108, 1.112], [-0.146, 1.090]], 0.010), [], 0.270, 0.009)
  ])
  // Grime settles between the fins and the dimples, in the two slots, and up the sides under the flange
  const P = sump.attributes.position
  const shade = new Float32Array(P.count * 3)
  for (let i = 0; i < P.count; i++) {
    const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)]
    const banded = Math.max(finned(z, 0.834, 0.925), finned(z, 1.028, 1.062)) * smooth(0.127, 0.123, Math.abs(x))
    const patch = Math.abs(Math.abs(x) - 0.074) + Math.abs(z - 0.985)
    let dirt = 0.62 * banded * smooth(0.1745, 0.1795, y) + 0.42 * smooth(0.205, 0.262, y)
    if (z < 0.88) dirt += 0.35 * smooth(0.182, 0.192, y) * smooth(0.215, 0.200, y)
    if (y < 0.182) dirt += 0.30 * (1 - dimples(x, z)) * smooth(0.040, 0.030, patch)
    const light = 1 - clamp(dirt, 0, 0.75)
    shade.set([light, light * (0.985 + 0.015 * light), light * (0.955 + 0.045 * light)], i * 3)
  }
  sump.setAttribute('color', new THREE.BufferAttribute(shade, 3))
  add('eng_sump', sump, cast)
  add('eng_sump_bolts', merge([
    ...[-0.139, 0.139].flatMap(x => [0.835, 0.890, 0.945, 1.000, 1.055].map(z => [x, z])), [-0.098, 1.150], [0.102, 1.150], [-0.050, 1.162], [0.050, 1.162]
  ].map(([x, z]) => hexBolt([x, 0.2595, z], 0.0052, [0, -1, 0]))), mat.zinc)
  add('eng_drain_plug', merge(hexBolt([0.0, 0.180, 0.985], 0.0110, [0, -1, 0])), mat.zinc)

  // Lower crankcase with ribbed flanks, timing cover brought down to it
  add('eng_crankcase', inMetres(merge([
    box(0, 0.300, 1.020, 0.236, 0.062, 0.430),
    ...[1, -1].flatMap(s => [0.840, 0.905, 0.970, 1.035, 1.100, 1.165].map(z => box(s * 0.121, 0.325, z, 0.022, 0.110, 0.008))),
    ...[1, -1].map(s => box(s * 0.121, 0.352, 1.005, 0.018, 0.010, 0.350)),
    box(0, 0.335, 0.812, 0.300, 0.110, 0.022)
  ])), dull)
  add('eng_timing_lower', facingDown(mould({ points: [[-0.112, 1.225], [0.104, 1.225], [0.106, 1.285], [0.05, 1.298], [-0.07, 1.298], [-0.114, 1.285]], r: 0.014, top: -0.262, base: -0.345, edge: 0.008, flare: 0.002, cell: 0.006 })), mat.plastic)

  // Belt drive: crank, water pump, idler, alternator, compressor, one ribbed belt round them
  const PULLEYS = [[0, 0.345, 0.064], [0.088, 0.470, 0.044], [-0.020, 0.548, 0.030], [-0.198, 0.470, 0.029], [-0.214, 0.326, 0.050]]
  add('eng_pulleys', merge(PULLEYS.map(([x, y, r]) =>
    turned([[0, 0.018], [r * 0.40, 0.018], [r * 0.46, 0.011], [r * 0.80, 0.011], [r * 0.88, 0.022], [r + 0.002, 0.022], [r + 0.002, 0.020], [r - 0.001, 0.020], [r - 0.001, 0.002], [r + 0.002, 0.001], [r + 0.002, -0.002], [0, -0.002]], [x, y, 1.302], [0, 0, 1], 40))), mat.satin)
  const loop = wrapped(PULLEYS.map(([x, y, r]) => [x, y, r + 0.0015]))
  const belt = []
  const beltUv = []
  const beltIndex = []
  for (let i = 0; i <= loop.length; i++) {
    const [x, y] = loop[i % loop.length]
    for (const z of [1.3045, 1.3215]) { belt.push(x, y, z); beltUv.push(i, z) }
    if (i < loop.length) beltIndex.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3)
  }
  add('eng_belt', build(belt, null, beltUv, beltIndex), mat.rubber)

  // Passenger side: alternator above the A/C compressor, starter at the back
  const can = (r, len, ribs) => {
    const list = [[0, 0], [r * 0.72, 0], [r * 0.94, 0.008]]
    for (let k = 0; k < ribs; k++) {
      const z = lerp(0.014, len - 0.014, (k + 0.5) / ribs)
      list.push([r * 0.94, z - 0.004], [r, z - 0.003], [r, z + 0.003], [r * 0.94, z + 0.004])
    }
    return [...list, [r * 0.94, len - 0.008], [r * 0.72, len], [0, len]].reverse()
  }
  add('eng_alternator', inMetres(turned(can(0.058, 0.115, 4), [-0.198, 0.470, 1.182], [0, 0, 1], 36)), part)
  add('eng_compressor', inMetres(merge([
    turned(can(0.054, 0.165, 3), [-0.214, 0.326, 1.130], [0, 0, 1], 40),
    box(-0.150, 0.318, 1.165, 0.075, 0.018, 0.022), box(-0.150, 0.342, 1.250, 0.075, 0.018, 0.022), box(-0.214, 0.384, 1.180, 0.050, 0.020, 0.060)
  ])), part)
  add('eng_compressor_bolts', merge([[-0.232, 1.200], [-0.196, 1.165], [-0.232, 1.255], [-0.196, 1.255]].map(([x, z]) => hexBolt([x, 0.2745, z], 0.0055, [0, -1, 0]))), mat.zinc)
  add('eng_ac_lines', merge([
    hose([[-0.222, 0.392, 1.195], [-0.236, 0.440, 1.200], [-0.300, 0.460, 1.240], [-0.335, 0.470, 1.330], [-0.350, 0.520, 1.340]], 0.0085, { sides: 12 }),
    hose([[-0.206, 0.392, 1.165], [-0.236, 0.425, 1.130], [-0.310, 0.430, 1.180], [-0.352, 0.420, 1.330], [-0.360, 0.400, 1.560], [-0.330, 0.400, 1.668]], 0.0070, { sides: 12 })
  ]), mat.rubber)
  add('eng_starter', merge([
    turned(can(0.036, 0.150, 1), [-0.182, 0.312, 0.825], [0, 0, 1], 28), turned(can(0.021, 0.085, 1), [-0.212, 0.358, 0.850], [0, 0, 1], 22)
  ]), mat.satin)

  // Driver's side: spin-on oil filter with a fluted end
  add('eng_oil_filter', merge([
    turned([[0, 0.004], [0.012, 0.004], [0.014, 0], [0.030, 0], [0.0365, -0.005], [0.0372, -0.014], [0.0372, -0.075], [0.034, -0.080], [0, -0.080]], [0.168, 0.232, 1.150], [0.12, -1, 0], 40),
    box(0.146, 0.322, 1.150, 0.070, 0.030, 0.062)
  ]), mat.satin)
  // Mounts: alloy arm from the block to a rubber cushion on the subframe
  for (const s of [1, -1]) {
    add('eng_mount_arm', plate(rounded([[s * 0.118, 0.985], [s * 0.118, 1.105], [s * 0.225, 1.060], [s * 0.325, 1.052], [s * 0.325, 0.996], [s * 0.225, 1.000]], 0.012), [ringPoints(s * 0.180, 1.036, 0.016, 24)], 0.302, 0.016), part)
    add('eng_mount', turned([[0, 0.070], [0.024, 0.070], [0.030, 0.062], [0.030, 0.048], [0.036, 0.040], [0.036, 0.012], [0.040, 0.008], [0.040, 0], [0, 0]], [s * 0.298, 0.212, 1.024], [0, 1, 0], 32), mat.rubber)
    add('eng_mount_bolts', merge([hexBolt([s * 0.298, 0.303, 1.024], 0.0085), hexBolt([s * 0.135, 0.285, 1.010], 0.0070, [0, -1, 0]), hexBolt([s * 0.135, 0.285, 1.078], 0.0070, [0, -1, 0])].flat()), mat.zinc)
  }

  // Intercooler low at the front, with its two pipes
  const fins = []
  for (let k = 0; k < 9; k++) fins.push(box(0, 0.262 + k * 0.0165, 1.735, 0.560, 0.0065, 0.056))
  add('fmic_core', merge([box(0, 0.328, 1.735, 0.556, 0.140, 0.046), ...fins]), mat.engine)
  add('fmic_tanks', merge([1, -1].map(s => facingDown(mould({ points: rect(s * 0.312 - 0.035, s * 0.312 + 0.035, 1.704, 1.768), r: 0.014, top: -0.250, base: -0.406, edge: 0.010, flare: 0, cell: 0.007 }))).concat([1, -1].map(s => plate(rounded(rect(s * 0.312 - 0.035, s * 0.312 + 0.035, 1.704, 1.768), 0.014), [], 0.408, 0.003)))), mat.alloy)
  add('charge_pipe_hot', hose([[0.312, 0.515, 1.052], [0.348, 0.468, 1.050], [0.384, 0.402, 1.056], [0.395, 0.358, 1.130], [0.394, 0.348, 1.300], [0.392, 0.340, 1.520], [0.372, 0.332, 1.660], [0.330, 0.330, 1.722]], 0.0205, { sides: 18 }), mat.rubber)
  add('charge_pipe_cold', hose([[-0.330, 0.330, 1.722], [-0.376, 0.332, 1.650], [-0.388, 0.332, 1.520], [-0.366, 0.338, 1.400], [-0.312, 0.420, 1.330], [-0.240, 0.520, 1.300], [-0.205, 0.545, 1.250]], 0.0215, { sides: 18 }), mat.rubber)
  add('charge_clamps', merge([
    clampRing([0.394, 0.350, 1.260], [0, -0.05, 1], 0.0207), clampRing([-0.388, 0.332, 1.545], [0, 0, 1], 0.0217), clampRing([0.380, 0.334, 1.620], [-0.25, 0, 1], 0.0207)
  ]), mat.zinc)

  // Condenser ahead of the radiator, and the beam both stand on
  add('rad_condenser', box(0, 0.480, 1.676, 0.580, 0.290, 0.014), mat.engine)
  add('rad_lower_support', facingDown(mould({
    points: rect(-0.415, 0.415, 1.592, 1.690), r: 0.010, base: -0.288, edge: 0.006, flare: 0, cell: 0.007,
    top: (x, z) => -0.246 - 0.010 * smooth(0.020, 0.012, Math.abs(z - 1.641)) * smooth(0.39, 0.37, Math.abs(x)),
    holes: [0.10, 0.20].flatMap(x => [disc(x, 1.641, 0.011), disc(-x, 1.641, 0.011)])
  })), mat.satin)
  add('rad_lower_mounts', merge([1, -1].flatMap(s => [turned([[0, 0.012], [0.012, 0.012], [0.018, 0.006], [0.020, 0]], [s * 0.318, 0.256, 1.641], [0, -1, 0], 24), ...hexBolt([s * 0.392, 0.246, 1.641], 0.0085, [0, -1, 0])])), mat.rubber)

  // Bottoms of the parts that sit above
  const under = (name, points, y, m) => add(name, plate(rounded(points, 0.010), [], y, 0.003, 0.0006), m)
  under('batt_tray', [[0.158, 1.300], [0.378, 1.296], [0.374, 1.552], [0.162, 1.550]], 0.402, mat.satin)
  under('coolant_base', [[0.348, 1.096], [0.434, 1.091], [0.436, 1.254], [0.422, 1.300], [0.370, 1.302], [0.348, 1.266]], 0.402, mat.cream)
  under('fuse_box_base', [[0.392, 1.334], [0.512, 1.312], [0.500, 1.480], [0.470, 1.500], [0.380, 1.500]], 0.422, mat.plastic)
  under('washer_base', [[-0.440, 1.310], [-0.380, 1.276], [-0.365, 1.380], [-0.350, 1.535], [-0.440, 1.530]], 0.384, mat.white)
  under('airbox_base', [[-0.225, 1.388], [0.090, 1.388], [0.090, 1.530], [-0.225, 1.530]], 0.472, mat.plastic)

  // Steering shaft from the rack's pinion up to the firewall
  add('bay_steering_shaft', merge([
    rod([0.295, 0.316, 1.385], [0.298, 0.336, 1.330], 0.013), new THREE.SphereGeometry(0.019, 18, 12).translate(0.298, 0.338, 1.325).toNonIndexed(),
    rod([0.298, 0.338, 1.325], [0.332, 0.490, 0.745], 0.0085), new THREE.SphereGeometry(0.018, 18, 12).translate(0.332, 0.490, 0.745).toNonIndexed(),
    rod([0.332, 0.490, 0.745], [0.340, 0.520, 0.690], 0.012)
  ]), mat.satin)
}

const PARTS = [buildShell, buildCover, buildEngine, buildTurbo, buildFluids, buildIntake, buildElectrical, buildCooling, buildHoses, buildBrace, buildExtras]

// ============================================================================
export function buildEngineBay({ carExterior, envMap }) {
  let paint
  carExterior.traverse(m => { if (!paint && m.isMesh && m.material.name === 'carpaint') paint = m.material })
  const mat = buildMaterials(envMap, paint)
  const bay = new THREE.Group()
  bay.name = 'engine_bay'
  const add = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    bay.add(mesh)
    return mesh
  }
  for (const part of PARTS) part({ add, mat })
  return bay
}
