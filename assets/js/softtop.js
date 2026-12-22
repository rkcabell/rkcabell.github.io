// Folding soft top for the 124 Spider Abarth. Called by carmodel.js once scene.gltf is in the scene.
// carExterior = the scene.gltf group (geometry in cm, already placed); add new parts to carRoot (metres).
//
// The roof is one fabric surface S(s, t): s runs from the windshield header (0) to the rear deck (1),
// t runs from the right edge (-1) to the left edge (1). Two bows split it into three panels that fold
// in a Z, as the real manual top does:
//   A  header -> front bow M   ends up face-up on top of the stack (scene.gltf's body_top_part02)
//   B  front bow M -> rear bow R   turns upside down underneath A
//   C  rear bow R -> deck, with the glass rear window   lies in the bottom of the well
// pose(p) is a pure function of p (0 = raised and latched, 1 = folded away), so the movement can be
// reversed at any moment.
import * as THREE from 'three'

const S_M = 0.40 // front bow
const S_SILL = 0.60 // rear lower corner of the side window opening
const S_R = 0.66 // rear bow
const ROWS = 96
const COLS = 76 // even, so there is a column on the centreline
const MOVE_SECONDS = 6.4
const CLASPED = 0.3 // share of the movement spent on the clasp, before the top itself lifts
const GLASS_SECONDS = 0.9 // door windows, when they move on their own

// ---------------------------------------------------------------------------------------------
// Curves, in car-local metres (Y up, +Z front, +X driver side), measured from scene.gltf
// ---------------------------------------------------------------------------------------------

// [s, z, y] along the centreline of the raised top
const CENTER = [
  [0.00, -0.115, 1.229], [0.10, -0.200, 1.240], [0.22, -0.330, 1.247], [0.32, -0.420, 1.249],
  [0.40, -0.510, 1.247], [0.50, -0.660, 1.238], [0.60, -0.778, 1.222], [0.66, -0.832, 1.208],
  [0.70, -0.885, 1.180], [0.80, -1.010, 1.108], [0.90, -1.135, 1.030], [1.00, -1.258, 0.948]
]
// [s, x, y, z] along the side window opening: header corner, over the glass, down to the belt line
const WINDOW_EDGE = [
  [0.00, 0.580, 1.158, -0.122], [0.10, 0.584, 1.171, -0.210], [0.22, 0.588, 1.174, -0.330],
  [0.32, 0.593, 1.167, -0.430], [0.40, 0.601, 1.151, -0.510], [0.45, 0.614, 1.126, -0.575],
  [0.49, 0.636, 1.088, -0.632], [0.53, 0.670, 1.020, -0.670], [0.57, 0.707, 0.935, -0.674],
  [0.60, 0.738, 0.858, -0.652]
]
// [x, y, z] along the weatherstrip from the door to the rear corner of the deck
const BELT = [
  [0.738, 0.858, -0.652], [0.727, 0.862, -0.700], [0.715, 0.870, -0.775], [0.704, 0.880, -0.848],
  [0.689, 0.891, -0.928], [0.673, 0.899, -0.998], [0.650, 0.904, -1.060], [0.624, 0.908, -1.113],
  [0.590, 0.912, -1.165]
]
const BELT_AT_R = 0.22 // fraction of the belt where the rear bow's crease meets the body
// [x, y, z] along the rear deck, centre to corner
const DECK = [
  [0.000, 0.948, -1.258], [0.100, 0.946, -1.256], [0.206, 0.941, -1.251], [0.305, 0.935, -1.243],
  [0.398, 0.930, -1.231], [0.472, 0.924, -1.218], [0.530, 0.919, -1.205], [0.570, 0.915, -1.188],
  [0.590, 0.912, -1.165]
]
// Top of the fixed trim either side of the well (body_top_part01), [z, y]
const SIDE_TRIM = [[-1.20, 0.907], [-1.10, 0.899], [-1.00, 0.891], [-0.91, 0.886], [-0.85, 0.881], [-0.77, 0.871], [-0.70, 0.859], [-0.64, 0.852]]
// Folded front panel (body_top_part02): centreline [z, y], cross-section [x, drop], and end sweeps [x, dz]
const COVER_CENTER = [[-0.8705, 0.914], [-0.876, 0.931], [-0.888, 0.939], [-0.916, 0.940], [-1.036, 0.946], [-1.118, 0.950], [-1.217, 0.955], [-1.238, 0.953], [-1.252, 0.938]]
const COVER_DROP = [[0, 0], [0.15, 0.004], [0.30, 0.0095], [0.45, 0.018], [0.50, 0.022], [0.545, 0.032], [0.570, 0.055], [0.579, 0.100]]
const COVER_FRONT = [[0, 0], [0.15, 0.002], [0.30, 0.007], [0.45, 0.019], [0.50, 0.026], [0.58, 0.038]]
const COVER_REAR = [[0, 0], [0.15, 0.007], [0.30, 0.018], [0.45, 0.037], [0.50, 0.049], [0.58, 0.072]]
// Side glass: [y, x] of its section, and the windshield pillar it runs into, [z, y]
const GLASS_X = [[0.40, 0.722], [0.80, 0.728], [0.86, 0.722], [0.90, 0.703], [0.967, 0.677], [1.027, 0.650], [1.086, 0.619], [1.151, 0.578], [1.20, 0.545]]
const PILLAR = [[-0.135, 1.151], [-0.100, 1.122], [-0.054, 1.086], [-0.022, 1.060], [0.018, 1.027], [0.066, 0.988]]
const GLASS_FRONT_Z = 0.031 // the fixed quarter glass starts here
const GLASS_REAR_Z = -0.668
const GLASS_TRAVEL = 0.35

// Rear window outline on the unrolled rear panel: x against distance below the rear bow (metres)
const REAR_GLASS = { top: 0.150, bottom: 0.445, topHalf: 0.365, bottomHalf: 0.455, radius: 0.112 }

const clamp01 = v => Math.min(1, Math.max(0, v))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (v, a, b) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// Linear lookup in [[key, value], ...] (keys ascending)
function lookup(table, key) {
  let i = 1
  while (i < table.length - 1 && key > table[i][0]) i++
  const [k0, v0] = table[i - 1]
  const [k1, v1] = table[i]
  return lerp(v0, v1, clamp01((key - k0) / (k1 - k0)))
}

// Smooth curve through [[key, ...values], ...] (non-uniform Catmull-Rom)
function spline(table, key) {
  let i = 1
  while (i < table.length - 1 && key > table[i][0]) i++
  const a = table[i - 1]
  const b = table[i]
  const before = table[i - 2]
  const after = table[i + 1]
  const h = b[0] - a[0]
  const t = clamp01((key - a[0]) / h)
  const t2 = t * t
  const t3 = t2 * t
  const out = []
  for (let c = 1; c < a.length; c++) {
    const chord = (b[c] - a[c]) / h
    const ma = before ? (b[c] - before[c]) / (b[0] - before[0]) : chord
    const mb = after ? (after[c] - a[c]) / (after[0] - a[0]) : chord
    out.push((2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * ma + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * mb)
  }
  return out
}

// Point at fraction f of a polyline's length
function alongPolyline(points, f) {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(...points[i].map((v, c) => v - points[i - 1][c])))
  }
  const d = clamp01(f) * lengths[lengths.length - 1]
  let i = 1
  while (i < points.length - 1 && d > lengths[i]) i++
  const t = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1])
  return points[i].map((v, c) => lerp(points[i - 1][c], v, t))
}

// ---------------------------------------------------------------------------------------------
// Raised shape
// ---------------------------------------------------------------------------------------------
function edgePoint(s) {
  if (s <= S_SILL) return spline(WINDOW_EDGE, s)
  if (s <= S_R) return alongPolyline(BELT, BELT_AT_R * (s - S_SILL) / (S_R - S_SILL))
  return alongPolyline(BELT, lerp(BELT_AT_R, 1, (s - S_R) / (1 - S_R)))
}

// One transverse rib, centre to left edge, as evenly spaced points
const RIB_STEPS = 60
const ROUNDNESS = [[0, 2.0], [0.10, 2.2], [0.40, 2.45], [0.66, 2.7], [0.80, 3.0], [1, 3.0]]
function buildRib(s) {
  const [zc, yc] = spline(CENTER, s)
  const [xe, ye, ze] = edgePoint(s)
  const n = lookup(ROUNDNESS, s)
  const raw = []
  for (let i = 0; i <= 240; i++) {
    const a = (i / 240) * Math.PI / 2
    const fx = Math.pow(Math.sin(a), 2 / n)
    raw.push([xe * fx, ye + (yc - ye) * Math.pow(Math.max(0, Math.cos(a)), 2 / n), lerp(zc, ze, fx * fx)])
  }
  const toDeck = ease(s, 0.84, 1)
  const rib = []
  for (let i = 0; i <= RIB_STEPS; i++) {
    const p = alongPolyline(raw, i / RIB_STEPS)
    if (toDeck > 0) {
      const d = alongPolyline(DECK, i / RIB_STEPS)
      for (let c = 0; c < 3; c++) p[c] = lerp(p[c], d[c], toDeck)
    }
    rib.push(p)
  }
  return rib
}

const ribCache = new Map()
function surfacePoint(s, t) {
  const key = Math.round(s * 1e5)
  if (!ribCache.has(key)) ribCache.set(key, buildRib(s))
  const rib = ribCache.get(key)
  const f = Math.min(Math.abs(t), 1) * RIB_STEPS
  const i = Math.min(RIB_STEPS - 1, Math.floor(f))
  const p = rib[i].map((v, c) => lerp(v, rib[i + 1][c], f - i))
  if (t < 0) p[0] = -p[0]
  return p
}

// Where a point of panel A lies once folded: on the surface of scene.gltf's folded top
function coverPoint(s, t) {
  const [z, y] = alongPolyline(COVER_CENTER, s / S_M)
  const [x, drop] = alongPolyline(COVER_DROP, Math.abs(t))
  const end = clamp01((z - COVER_CENTER[0][0]) / (COVER_CENTER[COVER_CENTER.length - 1][0] - COVER_CENTER[0][0]))
  return [Math.sign(t) * x, y - drop, z + lerp(lookup(COVER_FRONT, x), lookup(COVER_REAR, x), end)]
}

// Distance below the rear bow along the centreline
const REAR_SAMPLES = (() => {
  const rows = [[S_R, 0]]
  let prev = spline(CENTER, S_R)
  for (let i = 1; i <= 80; i++) {
    const s = lerp(S_R, 1, i / 80)
    const p = spline(CENTER, s)
    rows.push([s, rows[i - 1][1] + Math.hypot(p[0] - prev[0], p[1] - prev[1])])
    prev = p
  }
  return rows
})()
const distanceBelowBow = s => (s <= S_R ? s - S_R : lookup(REAR_SAMPLES, s))

// Signed distance to the rounded trapezoid (negative inside)
function rearGlassDistance(x, d) {
  const g = REAR_GLASS
  const r = g.radius
  const slope = (g.bottomHalf - g.topHalf) / (g.bottom - g.top)
  const cosA = 1 / Math.hypot(1, slope)
  const side = (Math.abs(x) - (g.topHalf + slope * (d - g.top))) * cosA + r
  const vertical = Math.max(g.top - d, d - g.bottom) + r
  return Math.hypot(Math.max(side, 0), Math.max(vertical, 0)) + Math.min(Math.max(side, vertical), 0) - r
}

// ---------------------------------------------------------------------------------------------
// Folding movement. All joints are [z, y] in the car's side plane; angles are from +Z towards +Y.
// ---------------------------------------------------------------------------------------------
const at = (table, s) => { const [z, y] = spline(table, s); return [z, y] }
const H0 = at(CENTER, 0)
const M0 = at(CENTER, S_M)
const R0 = at(CENTER, S_R)
const G0 = [-1.055, 1.082] // middle of the rear window
const LEN_B = Math.hypot(M0[0] - R0[0], M0[1] - R0[1])
const BETA0 = Math.atan2(M0[1] - R0[1], M0[0] - R0[0])
const ALPHA0 = Math.atan2(H0[1] - M0[1], H0[0] - M0[0])
const DEG = Math.PI / 180

// [u, z, y]: the rear bow swings back clear of the hoops before it drops into the well
const BOW_PATH = [[0, R0[0], R0[1]], [0.25, -0.875, 1.190], [0.50, -0.935, 1.110], [0.72, -0.958, 1.030], [0.86, -0.952, 0.930], [1, -0.945, 0.838]]
// [u, angle of panel B]: over the top and upside down
const BETA_PATH = [[0, BETA0 / DEG], [0.12, 14], [0.40, 78], [0.72, 150], [0.86, 158], [1, 160]]
// [u, angle of panel A]: the header lifts first, then the panel stays about level above the seats
const ALPHA_PATH = [[0, ALPHA0 / DEG], [0.14, 11], [0.35, 16], [0.60, 8], [0.78, 5], [0.90, 1], [1, -2.6]]
// [u, z, y, turn] of the rear window
const GLASS_PATH = [[0, G0[0], G0[1], 0], [0.25, -1.060, 1.050, 6], [0.50, -1.066, 0.975, 20], [0.75, -1.066, 0.890, 38], [1, -1.066, 0.838, 47]]

function foldAt(u) {
  const [rz, ry] = spline(BOW_PATH, u)
  const beta = spline(BETA_PATH, u)[0] * DEG
  const alpha = spline(ALPHA_PATH, u)[0] * DEG
  const [gz, gy, turn] = spline(GLASS_PATH, u)
  const m = [rz + LEN_B * Math.cos(beta), ry + LEN_B * Math.sin(beta)]
  const make = (from, to, angle) => ({ from, to, c: Math.cos(angle), s: Math.sin(angle) })
  return {
    A: make(M0, m, alpha - ALPHA0),
    B: make(R0, [rz, ry], beta - BETA0),
    R: make(R0, [rz, ry], (beta - BETA0) * 0.25),
    G: make(G0, [gz, gy], turn * DEG),
    flatten: ease(u, 0.05, 0.65),
    settle: ease(u, 0.80, 1),
    sink: ease(u, 0.88, 1)
  }
}

// ---------------------------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------------------------
function createCanvasTextures(renderer) {
  const size = 256
  const threads = 32
  const cell = size / threads
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const shade = new Float32Array(threads * 2).map(() => 0.86 + Math.random() * 0.14)
  for (let j = 0; j < threads; j++) {
    for (let i = 0; i < threads; i++) {
      const warp = (i + j) % 2 === 0
      const v = (warp ? 1 : 0.8) * shade[warp ? i : threads + j]
      const g = warp
        ? ctx.createLinearGradient(i * cell, 0, (i + 1) * cell, 0)
        : ctx.createLinearGradient(0, j * cell, 0, (j + 1) * cell)
      const tone = k => `rgb(${[0, 0, 0].fill(Math.round(255 * v * k)).join()})`
      g.addColorStop(0, tone(0.45))
      g.addColorStop(0.5, tone(1))
      g.addColorStop(1, tone(0.45))
      ctx.fillStyle = g
      ctx.fillRect(i * cell, j * cell, cell, cell)
    }
  }
  const make = srgb => {
    const tex = new THREE.CanvasTexture(canvas)
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return tex
  }
  return { map: make(true), bumpMap: make(false) }
}

// Black ceramic border and heating wires printed on the rear window
function createDefrosterTexture(renderer) {
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const g = REAR_GLASS
  const height = g.bottom - g.top
  const image = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = rearGlassDistance((x / w - 0.5) * 2 * g.bottomHalf, g.top + (1 - (y + 0.5) / h) * height)
      image.data.fill(34, (y * w + x) * 4, (y * w + x) * 4 + 3)
      image.data[(y * w + x) * 4 + 3] = 255 * 205 / 255 * clamp01((dist + 0.018) / 0.003)
    }
  }
  ctx.putImageData(image, 0, 0)
  ctx.globalCompositeOperation = 'destination-over'
  ctx.strokeStyle = 'rgba(120, 62, 30, 0.75)'
  ctx.lineWidth = 1.6
  for (let i = 1; i <= 9; i++) {
    const y = h * (0.05 + 0.9 * i / 10)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  return tex
}

function createMaterials(renderer, lensEnvMap) {
  const { map, bumpMap } = createCanvasTextures(renderer)
  const fabric = new THREE.MeshPhysicalMaterial({
    name: 'soft_top_canvas',
    color: 0x3a3b3f,
    map,
    bumpMap,
    bumpScale: 0.5,
    roughness: 0.96,
    metalness: 0,
    sheen: 0.35,
    sheenRoughness: 0.7,
    sheenColor: 0x5b5e66,
    shadowSide: THREE.DoubleSide
  })
  const glass = (tint, reflection) => new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    metalness: 0,
    roughness: 0.14,
    ior: 1.5,
    envMap: lensEnvMap,
    envMapIntensity: reflection,
    transparent: true,
    opacity: tint,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false
  })
  return {
    fabric,
    folded: Object.assign(fabric.clone(), { side: THREE.DoubleSide }),
    lining: new THREE.MeshStandardMaterial({ name: 'soft_top_lining', color: 0x1b1c1f, map, roughness: 1, side: THREE.BackSide }),
    rubber: new THREE.MeshStandardMaterial({ name: 'soft_top_seal', color: 0x101113, roughness: 0.7, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ name: 'soft_top_frame', color: 0x1c1d1f, roughness: 0.75, metalness: 0.2 }),
    plastic: new THREE.MeshStandardMaterial({ name: 'soft_top_plastic', color: 0x17181a, roughness: 0.6 }),
    clasp: new THREE.MeshStandardMaterial({ name: 'soft_top_clasp', color: 0xa3a8ae, roughness: 0.38, metalness: 0.35 }),
    well: new THREE.MeshStandardMaterial({ name: 'soft_top_well', color: 0x131416, roughness: 1, side: THREE.DoubleSide }),
    rearGlass: glass(0.3, 0.16),
    sideGlass: glass(0.16, 0.10),
    defroster: new THREE.MeshStandardMaterial({
      name: 'rear_window_defroster', map: createDefrosterTexture(renderer), transparent: true, roughness: 0.4, depthWrite: false, side: THREE.DoubleSide
    })
  }
}

// ---------------------------------------------------------------------------------------------
// The fabric surface
// ---------------------------------------------------------------------------------------------
function buildSheet() {
  // Row positions, with exact rows at the bows and at the window's lower corner
  const rowS = []
  for (const [from, to, share] of [[0, S_M, 0.36], [S_M, S_SILL, 0.21], [S_SILL, S_R, 0.06], [S_R, 1, 0.37]]) {
    const n = Math.round(share * ROWS)
    for (let i = 0; i < n; i++) rowS.push(lerp(from, to, i / n))
  }
  rowS.push(1)
  const nRows = rowS.length
  const nCols = COLS + 1
  const id = (r, c) => r * nCols + c
  const count = nRows * nCols

  const S = new Float32Array(count)
  const T = new Float32Array(count)
  const inside = new Float32Array(count)
  const rest = new Float32Array(count * 3)
  const outline = new Set()
  const glassDist = (s, t) => rearGlassDistance(surfacePoint(s, t)[0], distanceBelowBow(s))

  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const i = id(r, c)
      let s = rowS[r]
      let t = (c / COLS) * 2 - 1
      if (s > S_R && s < 1 && Math.abs(t) < 0.95) {
        // Pull the grid points nearest the window outline onto it, so glass and fabric share an edge
        const es = 1e-3
        const et = 1e-3
        const cellS = (1 - S_R) / (0.37 * ROWS)
        const cellT = 2 / COLS
        let move = Infinity
        let ns = s
        let nt = t
        for (let k = 0; k < 6; k++) {
          const d = glassDist(ns, nt)
          const gs = (glassDist(ns + es, nt) - glassDist(ns - es, nt)) / (2 * es)
          const gt = (glassDist(ns, nt + et) - glassDist(ns, nt - et)) / (2 * et)
          // step in cell units, so both directions count alike
          const a = gs * cellS
          const b = gt * cellT
          const q = a * a + b * b || 1
          ns -= d * a / q * cellS
          nt -= d * b / q * cellT
          move = Math.max(Math.abs(ns - s) / cellS, Math.abs(nt - t) / cellT)
          if (move > 1) break
        }
        if (move <= 0.5) {
          s = ns
          t = nt
          outline.add(i)
        }
      }
      S[i] = s
      T[i] = t
      rest.set(surfacePoint(s, t), i * 3)
      inside[i] = outline.has(i) ? 0 : (s > S_R ? glassDist(s, t) : 1)
    }
  }

  const fabricIndex = []
  const glassIndex = []
  for (let r = 0; r < nRows - 1; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = id(r, c)
      const b = id(r + 1, c)
      const d = id(r, c + 1)
      const e = id(r + 1, c + 1)
      // Mirror the diagonals so left and right match, and never cut across the outline
      let tris = c < COLS / 2 ? [[a, d, e], [a, e, b]] : [[a, d, b], [d, e, b]]
      const other = c < COLS / 2 ? [[a, d, b], [d, e, b]] : [[a, d, e], [a, e, b]]
      const crosses = set => set.some(tri => tri.some(v => inside[v] < 0) && tri.some(v => inside[v] > 0))
      if (crosses(tris) && !crosses(other)) tris = other
      for (const tri of tris) {
        const sum = tri.reduce((acc, v) => acc + inside[v], 0)
        const mid = sum !== 0 ? sum : glassDist((S[tri[0]] + S[tri[1]] + S[tri[2]]) / 3, (T[tri[0]] + T[tri[1]] + T[tri[2]]) / 3)
        ;(mid < 0 ? glassIndex : fabricIndex).push(...tri)
      }
    }
  }

  // Weave coordinates (4 cm per repeat) and rear window coordinates
  const uv = new Float32Array(count * 2)
  const glassUv = new Float32Array(count * 2)
  let run = 0
  const g = REAR_GLASS
  for (let r = 0; r < nRows; r++) {
    if (r > 0) {
      const p = spline(CENTER, rowS[r])
      const q = spline(CENTER, rowS[r - 1])
      run += Math.hypot(p[0] - q[0], p[1] - q[1])
    }
    let across = 0
    for (let c = COLS / 2; c < nCols; c++) {
      const i = id(r, c)
      const m = id(r, COLS - c)
      if (c > COLS / 2) across += Math.hypot(...[0, 1, 2].map(k => rest[i * 3 + k] - rest[(i - 1) * 3 + k]))
      uv.set([across / 0.04, run / 0.04], i * 2)
      uv.set([-across / 0.04, run / 0.04], m * 2)
    }
  }
  for (let i = 0; i < count; i++) {
    glassUv[i * 2] = rest[i * 3] / (2 * g.bottomHalf) + 0.5
    glassUv[i * 2 + 1] = (distanceBelowBow(S[i]) - g.top) / (g.bottom - g.top)
  }

  // How far each point follows the frame: 0 where the fabric is fixed to the body, 1 on the bows
  const base = []
  for (let i = 0; i <= 60; i++) base.push(alongPolyline(BELT, i / 60), alongPolyline(DECK, i / 60))
  const follow = new Float32Array(count)
  const centreY = new Float32Array(count)
  const cover = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const x = Math.abs(rest[i * 3])
    let d = Infinity
    for (const b of base) d = Math.min(d, Math.hypot(b[0] - x, b[1] - rest[i * 3 + 1], b[2] - rest[i * 3 + 2]))
    follow[i] = S[i] <= S_M ? 1 : ease(d, 0, 0.035 + 0.24 * ease(x, 0.50, 0.62))
    if (S[i] === 1) follow[i] = 0
    if (inside[i] <= 0) follow[i] = 1
    centreY[i] = spline(CENTER, S[i])[1]
    cover.set(coverPoint(Math.min(S[i], S_M), T[i]), i * 3)
  }

  // Outline points in order around the window, for its rubber edge
  const loop = [...outline].filter(i => glassIndex.includes(i)).sort((a, b) => {
    const angle = i => Math.atan2(distanceBelowBow(S[i]) - (g.top + g.bottom) / 2, rest[i * 3] * 0.45)
    return angle(a) - angle(b)
  })

  return { rowS, nRows, nCols, id, count, S, T, rest, follow, centreY, cover, uv, glassUv, fabricIndex, glassIndex, loop }
}

// Write the pose at fold position u into `out`
function poseSheet(sheet, u, out) {
  const { S, rest, follow, centreY, cover, count } = sheet
  const f = foldAt(u)
  const SM = 0.022
  const p = [0, 0]
  const move = (m, z, y) => {
    const dz = z - m.from[0]
    const dy = y - m.from[1]
    p[0] = m.to[0] + dz * m.c - dy * m.s
    p[1] = m.to[1] + dz * m.s + dy * m.c
  }
  const glassTop = S_R + 0.075
  for (let i = 0; i < count; i++) {
    const s = S[i]
    const x0 = rest[i * 3]
    const y0 = rest[i * 3 + 1]
    const z0 = rest[i * 3 + 2]
    if (u <= 0) {
      out[i * 3] = x0
      out[i * 3 + 1] = y0
      out[i * 3 + 2] = z0
      continue
    }
    const wA = 1 - ease(s, S_M - SM, S_M + SM)
    const wB = (1 - wA) * (1 - ease(s, S_R - SM, S_R + SM))
    const wG = ease(s, S_R, glassTop)
    const wR = Math.max(0, 1 - wA - wB - wG)
    // Side fabric goes slack: panel B, the corners and the rear end of panel A flatten and draw inwards
    const loose = 1 - wA * (1 - 0.8 * ease(s, S_M - 0.17, S_M + 0.01))
    const slack = f.flatten * loose * (1 - wG * (1 - ease(Math.abs(x0), 0.47, 0.60)))
    const y1 = lerp(y0, centreY[i] + (y0 - centreY[i]) * 0.12, slack)
    let x = x0 * (1 - 0.14 * slack * follow[i])
    let y = 0
    let z = 0
    let total = 0
    const add = (w, m) => {
      if (w <= 0) return
      move(m, z0, y1)
      z += w * p[0]
      y += w * p[1]
      total += w
    }
    add(wA, f.A)
    add(wB, f.B)
    add(wR, f.R)
    add(wG, f.G)
    y /= total
    z /= total
    const k = follow[i]
    x = lerp(x0, x, k)
    y = lerp(y0, y, k)
    z = lerp(z0, z, k)

    // Keep loose fabric out of the trim beside the well, the hoops and the well floor
    const ax = Math.abs(x)
    if (wA < 1) {
      const trim = lookup(SIDE_TRIM, z) + 0.003
      const beside = ease(ax, 0.555, 0.585)
      if (y < trim) y = lerp(y, trim, beside)
      if (y < 1.15 && z > -0.862 && ax < 0.56) z = lerp(z, -0.862, clamp01((1.15 - y) / 0.02) * f.flatten)
      if (y < 0.745) y = 0.745
      // Packed under panel A
      if (f.settle > 0 && ax < 0.585) y = lerp(y, Math.min(y, 0.872), f.settle * (1 - wA) * k * (1 - beside))
      if (f.settle > 0) y = lerp(y, Math.min(y, trim), f.settle * beside * (1 - wA))
      // Slip just under the fixed trim, so nothing jumps when scene.gltf's folded top takes over
      y -= 0.016 * f.sink * (1 - wA)
    }
    const settleA = f.settle * wA
    if (settleA > 0) {
      x = lerp(x, cover[i * 3], settleA)
      y = lerp(y, cover[i * 3 + 1], settleA)
      z = lerp(z, cover[i * 3 + 2], settleA)
    }
    out[i * 3] = x
    out[i * 3 + 1] = y
    out[i * 3 + 2] = z
  }
  return f
}

// ---------------------------------------------------------------------------------------------
// Round or flat trim that follows a line of sheet points: seals, seams, bows and side rails
// ---------------------------------------------------------------------------------------------
class Trim {
  constructor(path, material, { width, height = width, lift = 0, inset = 0, closed = false, name }) {
    Object.assign(this, { path, width, height, lift, inset, closed })
    this.sides = 8
    const n = path.length
    this.positions = new Float32Array(n * this.sides * 3)
    const index = []
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      for (let j = 0; j < this.sides; j++) {
        const a = i * this.sides + j
        const b = i * this.sides + (j + 1) % this.sides
        const c = ((i + 1) % n) * this.sides + j
        const d = ((i + 1) % n) * this.sides + (j + 1) % this.sides
        index.push(a, c, b, b, c, d)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    geometry.setIndex(index)
    const mat = material.clone()
    mat.side = THREE.DoubleSide
    this.mesh = new THREE.Mesh(geometry, mat)
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  update(pos, nor, thickness = 1) {
    const { path, sides, positions, closed } = this
    const n = path.length
    const tan = Trim.tan
    const up = Trim.up
    const out = Trim.out
    for (let i = 0; i < n; i++) {
      const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)] * 3
      const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)] * 3
      const c = path[i] * 3
      tan.set(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]).normalize()
      up.set(nor[c], nor[c + 1], nor[c + 2])
      out.crossVectors(tan, up).normalize()
      up.crossVectors(out, tan).normalize()
      for (let j = 0; j < sides; j++) {
        const ang = (j / sides) * Math.PI * 2
        const u = (this.lift + Math.sin(ang) * this.height) * thickness
        const v = (this.inset + Math.cos(ang) * this.width) * thickness
        const k = (i * sides + j) * 3
        positions[k] = pos[c] + up.x * u + out.x * v
        positions[k + 1] = pos[c + 1] + up.y * u + out.y * v
        positions[k + 2] = pos[c + 2] + up.z * u + out.z * v
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.computeVertexNormals()
  }
}
Trim.tan = new THREE.Vector3()
Trim.up = new THREE.Vector3()
Trim.out = new THREE.Vector3()

function mesh(geometry, material, name) {
  const m = new THREE.Mesh(geometry, material)
  m.name = name
  m.castShadow = m.receiveShadow = true
  return m
}

// Header rail, centre latch and pull handles (manual p. 70-71). Built in the raised position; moves with panel A.
function buildHeader(materials) {
  const group = new THREE.Group()
  group.name = 'soft_top_header'
  const railX = 0.535
  const steps = 40
  const ring = [[0.012, -0.006], [0.012, -0.022], [-0.030, -0.026], [-0.048, -0.010]] // [z, y] about the fabric
  const pos = []
  const index = []
  for (let i = 0; i <= steps; i++) {
    const x = lerp(-railX, railX, i / steps)
    const y = 1.158 + 0.071 * Math.sqrt(1 - (x / 0.58) ** 2)
    for (const [dz, dy] of ring) pos.push(x, y + dy, -0.165 + dz)
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < 4; j++) {
      const a = i * 4 + j
      const b = i * 4 + (j + 1) % 4
      index.push(a, b, a + 4, b, b + 4, a + 4)
    }
  }
  const railGeo = new THREE.BufferGeometry()
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  railGeo.setIndex(index)
  const flat = railGeo.toNonIndexed()
  flat.computeVertexNormals()
  const railMat = materials.plastic.clone()
  railMat.side = THREE.DoubleSide
  group.add(mesh(flat, railMat, 'soft_top_header_rail'))

  const housing = mesh(new THREE.BoxGeometry(0.105, 0.016, 0.075), materials.plastic, 'soft_top_latch_housing')
  housing.position.set(0, 1.223, -0.205)
  group.add(housing)
  for (const side of [-1, 1]) {
    const handle = mesh(new THREE.BoxGeometry(0.105, 0.010, 0.034), materials.plastic, 'soft_top_pull_handle')
    handle.position.set(side * 0.24, 1.223, -0.205)
    handle.rotation.z = -side * 0.04
    group.add(handle)
  }
  const clasp = buildClasp(materials)
  group.add(...clasp.moving)
  group.userData.clasp = clasp
  return group
}

// Draw latch between the sun visors, like the clasp on a chest. The rectangular handle turns on ears under the
// header. A wire loop hangs from the handle's short end, behind the hinge, so folding the handle flat pulls
// the loop back against the hook on the windshield frame. Lengths are [y, z] in metres.
const HINGE = [1.180, -0.178]
const LOOP_ARM = 0.020 // hinge to loop
const LOOP_END = [1.163, -0.112] // where the loop sits on the hook, pulled tight
const LOOP_LENGTH = Math.hypot(HINGE[0] - LOOP_END[0], HINGE[1] - LOOP_ARM - LOOP_END[1])
const HANDLE_OPEN = 2.80 // radians: 0 = flat forward, positive = down
const HANDLE_CATCH = 1.40

function buildClasp(materials) {
  const { plastic, clasp: steel } = materials
  // Outline in the side plane [z, y], given a width along x
  const plate = (outline, width, x, material, name) => {
    const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-z, y)))
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
    geo.translate(0, 0, -width / 2).rotateY(Math.PI / 2)
    const m = mesh(geo, material, name)
    m.position.x = x
    return m
  }

  const mount = new THREE.Group()
  mount.name = 'soft_top_clasp_mount'
  mount.position.set(0, ...HINGE)
  mount.add(plate([[-0.036, 0.021], [0.022, 0.021], [0.022, 0.029], [-0.036, 0.029]], 0.112, 0, plastic, 'soft_top_latch_housing'))
  for (const x of [-0.045, 0.045]) {
    mount.add(plate([[-0.016, 0.024], [0.014, 0.024], [0.007, -0.004], [0.003, -0.007], [-0.003, -0.007], [-0.007, -0.004]], 0.005, x, plastic, 'soft_top_latch_ear'))
    const pin = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.014, 16), steel, 'soft_top_latch_pin')
    pin.rotation.z = Math.PI / 2
    pin.position.x = Math.sign(x) * 0.043
    mount.add(pin)
  }

  // Handle: a shallow tray with a grip lip at its free end
  const handle = new THREE.Group()
  handle.name = 'soft_top_latch_handle'
  handle.position.copy(mount.position)
  const face = new THREE.Shape()
  const [w, back, front, r] = [0.039, 0.012, 0.100, 0.010]
  face.moveTo(-w, back).lineTo(w, back).lineTo(w, front - r).quadraticCurveTo(w, front, w - r, front)
    .lineTo(r - w, front).quadraticCurveTo(-w, front, -w, front - r)
  const faceGeo = new THREE.ExtrudeGeometry(face, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 })
  faceGeo.rotateX(Math.PI / 2).translate(0, -0.024, 0) // shape y runs forward, thickness downward
  handle.add(mesh(faceGeo, plastic, 'soft_top_latch_paddle'))
  for (const x of [-0.0375, 0.0375]) {
    handle.add(plate([[-0.025, 0.004], [-0.020, 0.005], [0.004, 0.005], [0.094, -0.016], [0.094, -0.026], [0.012, -0.026], [-0.025, -0.004]], 0.003, x, plastic, 'soft_top_latch_cheek'))
  }
  // Bright inlay, so the rectangle reads against the dark header
  const inlay = mesh(new THREE.BoxGeometry(0.046, 0.0015, 0.006), steel, 'soft_top_latch_inlay')
  inlay.position.set(0, -0.0303, 0.086)
  handle.add(inlay)

  const loop = new THREE.Group()
  loop.name = 'soft_top_latch_loop'
  const [half, bend, end] = [0.029, 0.007, LOOP_LENGTH]
  const at = (x, z) => new THREE.Vector3(x, 0, z)
  const wire = new THREE.CurvePath()
  wire.add(new THREE.LineCurve3(at(-half - 0.007, 0), at(-half, 0)))
  wire.add(new THREE.LineCurve3(at(-half, 0), at(-half, end - bend)))
  wire.add(new THREE.QuadraticBezierCurve3(at(-half, end - bend), at(-half, end), at(bend - half, end)))
  wire.add(new THREE.LineCurve3(at(bend - half, end), at(half - bend, end)))
  wire.add(new THREE.QuadraticBezierCurve3(at(half - bend, end), at(half, end), at(half, end - bend)))
  wire.add(new THREE.LineCurve3(at(half, end - bend), at(half, 0)))
  wire.add(new THREE.LineCurve3(at(half, 0), at(half + 0.007, 0)))
  loop.add(mesh(new THREE.TubeGeometry(wire, 90, 0.0022, 8), steel, 'soft_top_latch_wire'))

  // Hook on the windshield frame; it stays there when the top is down
  const hook = new THREE.Group()
  hook.name = 'windshield_clasp_hook'
  hook.position.set(0, ...LOOP_END)
  hook.add(
    plate([[-0.016, 0.0055], [0.030, 0.0055], [0.030, 0.0105], [-0.016, 0.0105]], 0.046, 0, plastic, 'windshield_clasp_base'),
    plate([[-0.0085, 0.008], [-0.0025, 0.008], [-0.0025, -0.0025], [0.003, -0.0025], [0.003, -0.0055], [-0.006, -0.0055], [-0.0085, -0.003]], 0.034, 0, steel, 'windshield_clasp_hook_steel')
  )

  // q: 0 = open, handle folded back; 1 = hooked and flat
  function pose(q) {
    const swing = lerp(HANDLE_OPEN, HANDLE_CATCH, ease(q, 0, 0.42)) - HANDLE_CATCH * ease(q, 0.66, 1)
    handle.rotation.x = swing
    loop.position.set(0, HINGE[0] + LOOP_ARM * Math.sin(swing), HINGE[1] - LOOP_ARM * Math.cos(swing))
    // Lying in the handle until it reaches the hook, then held by the hook
    const hooked = Math.asin((loop.position.y - LOOP_END[0]) / LOOP_LENGTH)
    loop.rotation.x = lerp(swing, hooked, ease(q, 0.38, 0.66))
  }
  pose(1)
  return { moving: [mount, handle, loop], hook, pose }
}

// Dark tub behind the seats that the folded top drops into
function buildWell(material) {
  const half = [[0, -1.243], [0.2, -1.236], [0.36, -1.220], [0.48, -1.198], [0.572, -1.166], [0.572, -0.852], [0.20, -0.860], [0, -0.866]]
  const outline = [...half, ...half.slice(1, -1).reverse().map(([x, z]) => [-x, z])]
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))
  const floor = new THREE.ShapeGeometry(shape)
  floor.rotateX(-Math.PI / 2)
  const group = new THREE.Group()
  group.name = 'soft_top_well'
  const floorMesh = mesh(floor, material, 'soft_top_well_floor')
  floorMesh.position.y = 0.73
  const pos = []
  const index = []
  outline.forEach(([x, z]) => pos.push(x, 0.73, z, x, z < -1.1 ? 0.905 : 0.872, z))
  outline.forEach((_, i) => {
    const a = i * 2
    const b = ((i + 1) % outline.length) * 2
    index.push(a, b, a + 1, b, b + 1, a + 1)
  })
  const walls = new THREE.BufferGeometry()
  walls.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  walls.setIndex(index)
  walls.computeVertexNormals()
  group.add(floorMesh, mesh(walls, material, 'soft_top_well_walls'))
  return group
}

// Door glass. scene.gltf has the windows down and no glass for them, so it slides up out of the door.
function buildSideGlass(material) {
  const nz = 40
  const ny = 16
  const meshes = []
  const base = []
  const index = []
  const topOf = z => {
    const pillar = z > PILLAR[0][0] ? lookup(PILLAR, z) + 0.006 : Infinity
    // window edge height at this z, tucked slightly under the fabric
    let edge = WINDOW_EDGE[0][2]
    for (let i = 0; i <= 200; i++) {
      const p = spline(WINDOW_EDGE, 0.53 * i / 200)
      if (p[2] <= z || i === 200) { edge = p[1]; break }
    }
    return Math.min(pillar, edge + 0.010)
  }
  for (let i = 0; i <= nz; i++) {
    const z = lerp(GLASS_FRONT_Z, GLASS_REAR_Z, i / nz)
    const top = topOf(z)
    for (let j = 0; j <= ny; j++) base.push([z, lerp(0.825, top, j / ny)])
  }
  for (let i = 0; i < nz; i++) {
    for (let j = 0; j < ny; j++) {
      const a = i * (ny + 1) + j
      index.push(a, a + 1, a + ny + 1, a + 1, a + ny + 2, a + ny + 1)
    }
  }
  for (const side of [1, -1]) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(base.length * 3), 3))
    geometry.setIndex(index)
    const m = mesh(geometry, material, side > 0 ? 'door_glass_left' : 'door_glass_right')
    m.castShadow = false
    m.frustumCulled = false
    m.renderOrder = 2
    meshes.push(m)
  }
  const update = lowered => {
    meshes.forEach((m, k) => {
      m.visible = lowered < 0.995
      if (!m.visible) return
      const pos = m.geometry.attributes.position
      base.forEach(([z, y], i) => {
        const y1 = y - lowered * GLASS_TRAVEL
        pos.setXYZ(i, (k ? -1 : 1) * lookup(GLASS_X, y1), y1, z)
      })
      pos.needsUpdate = true
      m.geometry.computeVertexNormals()
    })
  }
  return { meshes, update }
}

// ---------------------------------------------------------------------------------------------
// Button beside "Open Hood" and "Open Trunk"
// ---------------------------------------------------------------------------------------------
function createButton() {
  const trunkBtn = document.getElementById('btn-toggle-trunk')
  if (!trunkBtn) return null
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'btn-toggle-top'
  btn.className = 'car-hud-btn'
  btn.setAttribute('aria-pressed', 'false')
  btn.innerHTML = '<span class="car-hud-dot" aria-hidden="true"></span><span id="btn-toggle-top-label">Raise Top</span>'
  trunkBtn.after(btn)
  return btn
}

// ---------------------------------------------------------------------------------------------
// Round "+" pins on the car, like the ones on the hood and trunk lid. Each pin stands for one toolbar
// button: it presses that button and copies its text, so the two can never disagree.
//   place(v)      puts the pin's position in v (world space); returns false when there is nothing to pin
//   shows(eye)    whether the pin can be seen from `eye` (camera position in car space)
//   text(on)      optional wording, for a button whose own text is too short to stand alone
//   signs         optional pair of symbols for off & on, instead of + and −
// underbody.js uses it too.
// ---------------------------------------------------------------------------------------------
export function addPins(carRoot, pins) {
  const layer = document.getElementById('hotspot-layer')
  const scene = carRoot.parent
  if (!layer || !scene) return
  const isOn = id => document.getElementById(id)?.getAttribute('aria-pressed') === 'true'

  for (const pin of pins) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'car-hotspot car-hotspot--hood'
    el.dataset.hotspotId = pin.id
    el.hidden = true
    const sign = document.createTextNode(pin.signs?.[0] ?? '+')
    const tooltip = document.createElement('span')
    tooltip.className = 'car-hotspot-tooltip'
    el.append(sign, tooltip)
    el.addEventListener('click', evt => {
      evt.stopPropagation()
      document.getElementById(pin.button)?.click()
    })
    layer.append(el)
    Object.assign(pin, { el, sign, tooltip })
  }

  const spot = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const previous = scene.onBeforeRender
  scene.onBeforeRender = function (rendererArg, sceneArg, camera, target) {
    previous.call(this, rendererArg, sceneArg, camera, target)
    eye.setFromMatrixPosition(camera.matrixWorld)
    carRoot.worldToLocal(eye)
    const inspecting = isOn('btn-toggle-hood') || isOn('btn-toggle-trunk') // those views have pins of their own
    for (const { el, sign, tooltip, button, place, shows, text: wording, signs = ['+', '\u2212'] } of pins) {
      const source = document.getElementById(button)
      const on = isOn(button)
      let visible = Boolean(source) && !source.disabled && !inspecting && shows(eye, on) && place(spot) !== false
      if (visible) {
        spot.project(camera)
        visible = Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1 && Math.abs(spot.z) < 1
      }
      if (el.hidden === visible) el.hidden = !visible
      if (!visible) continue
      el.style.setProperty('--hx', `${((spot.x + 1) / 2 * layer.clientWidth).toFixed(1)}px`)
      el.style.setProperty('--hy', `${((1 - spot.y) / 2 * layer.clientHeight).toFixed(1)}px`)
      const text = wording?.(on) ?? source.textContent.trim()
      if (tooltip.textContent === text) continue
      tooltip.textContent = text
      sign.nodeValue = signs[on ? 1 : 0]
      el.setAttribute('aria-label', text)
      el.setAttribute('aria-pressed', String(on))
    }
  }
}

export function setupSoftTop({ carRoot, carExterior, renderer, lensEnvMap }) {
  const materials = createMaterials(renderer, lensEnvMap)

  // scene.gltf's own folded top: body_top_part02 is the folded panel, body_top_part01 the trim beside it
  let foldedTop = null
  carExterior.traverse(child => {
    if (!child.isMesh || !/^body_top_part0[12]_/.test(child.name)) return
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()
    const pos = geo.attributes.position // centimetres, x across and z along the car
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) uv.set([pos.getX(i) / 4, pos.getZ(i) / 4], i * 2)
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    child.geometry = geo
    child.material = materials.folded
    if (child.name.startsWith('body_top_part02')) foldedTop = child
  })

  const sheet = buildSheet()
  const position = new THREE.BufferAttribute(new Float32Array(sheet.count * 3), 3)
  const normal = new THREE.BufferAttribute(new Float32Array(sheet.count * 3), 3)
  position.setUsage(THREE.DynamicDrawUsage)
  normal.setUsage(THREE.DynamicDrawUsage)
  const sheetGeometry = (index, uv) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', position)
    geo.setAttribute('normal', normal)
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(index)
    return geo
  }
  const whole = sheetGeometry([...sheet.fabricIndex, ...sheet.glassIndex], sheet.uv) // for smooth normals across the glass edge
  const fabricGeo = sheetGeometry(sheet.fabricIndex, sheet.uv)
  const glassGeo = sheetGeometry(sheet.glassIndex, sheet.glassUv)

  const top = new THREE.Group()
  top.name = 'soft_top'
  const outer = mesh(fabricGeo, materials.fabric, 'soft_top_fabric')
  const lining = mesh(fabricGeo, materials.lining, 'soft_top_lining')
  lining.castShadow = false
  const rearGlass = mesh(glassGeo, materials.rearGlass, 'soft_top_rear_window')
  const defroster = mesh(glassGeo, materials.defroster, 'soft_top_defroster')
  rearGlass.castShadow = defroster.castShadow = false
  rearGlass.renderOrder = 2
  defroster.renderOrder = 1
  for (const m of [outer, lining, rearGlass, defroster]) m.frustumCulled = false

  const { id, nRows, nCols, rowS } = sheet
  const rowAt = s => rowS.reduce((best, v, r) => (Math.abs(v - s) < Math.abs(rowS[best] - s) ? r : best), 0)
  const across = (r, skip = 0) => Array.from({ length: nCols - 2 * skip }, (_, c) => id(r, c + skip))
  const along = (from, to, c) => Array.from({ length: to - from + 1 }, (_, i) => id(from + i, c))
  const rM = rowAt(S_M)
  const rSill = rowAt(S_SILL)
  const rR = rowAt(S_R)
  const last = nRows - 1
  const trims = [
    new Trim(across(0), materials.rubber, { width: 0.007, height: 0.005, name: 'soft_top_front_seal' }),
    new Trim(across(rR), materials.fabric, { width: 0.007, height: 0.0022, name: 'soft_top_rear_seam' }),
    new Trim(across(rM, 6), materials.metal, { width: 0.012, height: 0.006, lift: -0.010, name: 'soft_top_front_bow' }),
    new Trim(across(rR, 14), materials.metal, { width: 0.012, height: 0.008, lift: -0.014, name: 'soft_top_rear_bow' }),
    new Trim(sheet.loop, materials.rubber, { width: 0.005, height: 0.0028, closed: true, name: 'soft_top_glass_seal' }),
    new Trim([...along(rSill, last, 0), ...across(last).slice(1), ...along(rSill, last, nCols - 1).reverse().slice(1)],
      materials.rubber, { width: 0.009, height: 0.006, name: 'soft_top_base_seal' })
  ]
  for (const [c, dir] of [[0, 1], [nCols - 1, -1]]) {
    trims.push(
      new Trim(along(0, rSill, c), materials.rubber, { width: 0.008, height: 0.006, name: 'soft_top_window_seal' }),
      new Trim(along(2, rM - 1, c), materials.metal, { width: 0.008, height: 0.010, lift: -0.016, inset: dir * 0.010, name: 'soft_top_side_rail' })
    )
  }

  const header = buildHeader(materials)
  header.matrixAutoUpdate = false
  const well = buildWell(materials.well)
  const sideGlass = buildSideGlass(materials.sideGlass)
  top.add(outer, lining, rearGlass, defroster, header, ...trims.map(t => t.mesh))
  carRoot.add(top, well, header.userData.clasp.hook, ...sideGlass.meshes)

  let lastFold = -1
  let hardTopGlass = 0 // 1 = door windows up although the top is folded (see lock)
  // carinterior.js hangs the doors on pivots; once they exist the door glass swings with them.
  // The pivots are not rotated about anything but their own hinge, so an offset is enough.
  function hangGlassOnDoors() {
    sideGlass.meshes.forEach((m, k) => {
      const pivot = m.parent === carRoot && carRoot.getObjectByName(k ? 'door_pivot_right' : 'door_pivot_left')
      if (!pivot) return
      m.position.copy(pivot.position).negate()
      pivot.add(m)
    })
  }

  // p: 0 = raised, latched, windows up; 1 = folded away, windows down
  function pose(p) {
    hangGlassOnDoors()
    sideGlass.update(Math.min(ease(p, 0, 0.15), 1 - ease(hardTopGlass, 0, 1)))
    header.userData.clasp.pose(1 - clamp01(p / CLASPED))
    const u = clamp01((p - CLASPED) / (1 - CLASPED))
    const away = p >= 1
    top.visible = !away
    if (foldedTop) foldedTop.visible = away
    if (away || u === lastFold) return
    lastFold = u
    const f = poseSheet(sheet, u, position.array)
    position.needsUpdate = true
    whole.computeVertexNormals()
    for (const t of trims) t.update(position.array, normal.array, 1 - 0.95 * f.sink)
    // Header parts move rigidly with panel A: rotation in the side plane about the front bow
    const { from, to, c, s } = f.A
    header.matrix.set(
      1, 0, 0, 0,
      0, c, s, to[1] - from[1] * c - from[0] * s,
      0, -s, c, to[0] + from[1] * s - from[0] * c,
      0, 0, 0, 1
    )
    header.matrixWorldNeedsUpdate = true
    header.visible = f.settle < 0.02 // out of sight under the panel from here on
  }

  let raised = false
  let locked = false
  let whenFolded = [] // callbacks waiting in lock()
  let p = 1
  let speed = 0
  let frame = 0
  let before = 0
  pose(p)

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const goal = () => (raised ? 0 : 1)
  const glassGoal = () => (locked && p === 1 ? 1 : 0)
  function step(now) {
    const dt = before ? Math.min((now - before) / 1000, 0.12) : 0 // timed from the first frame drawn, not from the click
    before = now
    if (p !== goal()) {
      // Change speed gradually, so a press mid-movement slows, stops and turns round
      speed += ((raised ? -1 : 1) / MOVE_SECONDS - speed) * Math.min(1, dt * 7)
      p = clamp01(p + speed * dt)
    }
    if (p === goal()) speed = 0
    const glassStep = dt / GLASS_SECONDS
    hardTopGlass += Math.max(-glassStep, Math.min(glassStep, glassGoal() - hardTopGlass))
    pose(p)
    reportFolded()
    frame = p === goal() && hardTopGlass === glassGoal() ? 0 : requestAnimationFrame(step)
  }
  function move() {
    if (reducedMotion) {
      p = goal()
      hardTopGlass = glassGoal()
      pose(p)
      reportFolded()
    } else if (!frame) {
      before = 0
      frame = requestAnimationFrame(step)
    }
  }
  function reportFolded() {
    if (p === 1 && !raised) whenFolded.splice(0).forEach(done => done(true))
  }

  const btn = createButton()
  const label = btn?.querySelector('#btn-toggle-top-label')
  function setRaised(next) {
    raised = next && !locked
    btn?.setAttribute('aria-pressed', String(raised))
    if (label) label.textContent = raised ? 'Lower Top' : 'Raise Top'
    move()
  }

  // For the removable hard top (aftermarket.js), which sits where the raised top goes.
  // lock(true) folds the top, holds it there and then raises the door windows to meet the hard top.
  // The promise resolves to true once the top is folded, or to false if lock(false) came first.
  // lock(false) lowers the windows and gives the button back; the top stays folded.
  function lock(on) {
    locked = Boolean(on)
    if (btn) {
      btn.disabled = locked
      btn.title = locked ? 'Remove the hard top first' : ''
      btn.style.opacity = locked ? '0.45' : ''
      btn.style.cursor = locked ? 'not-allowed' : ''
    }
    if (!locked) {
      whenFolded.splice(0).forEach(done => done(false))
      move()
      return Promise.resolve(true)
    }
    const folded = new Promise(resolve => whenFolded.push(resolve))
    setRaised(false)
    reportFolded()
    return folded
  }
  btn?.addEventListener('click', () => setRaised(!raised))

  // Pin in the middle of the front panel, which ends up as the cover of the folded top
  const middle = id(rowAt(S_M / 2), COLS / 2) * 3
  const folded = coverPoint(S_M / 2, 0)
  const doorPin = side => {
    const name = side > 0 ? 'door_pivot_left' : 'door_pivot_right'
    const spot = new THREE.Vector3()
    const face = new THREE.Vector3()
    return {
      id: side > 0 ? 'door_left' : 'door_right',
      button: 'btn-toggle-doors',
      place: v => {
        const pivot = carRoot.getObjectByName(name)
        if (!pivot) return false
        v.set(side * 0.862, 0.66, -0.12).sub(pivot.position).applyMatrix4(pivot.matrixWorld)
      },
      // Only while a face of the door is turned towards the viewer: the outside, or either one once open
      shows: (eye, open) => {
        const pivot = carRoot.getObjectByName(name)
        if (!pivot) return false
        spot.set(side * 0.862, 0.66, -0.12).sub(pivot.position).applyMatrix4(pivot.matrix)
        const facing = face.set(side, 0, 0).applyQuaternion(pivot.quaternion).dot(spot.sub(eye).normalize().negate())
        return open ? Math.abs(facing) > 0.25 : facing > 0.25
      }
    }
  }
  addPins(carRoot, [
    {
      id: 'soft_top',
      button: 'btn-toggle-top',
      place: v => v.fromArray(top.visible ? position.array : folded, top.visible ? middle : 0).applyMatrix4(carRoot.matrixWorld),
      shows: eye => eye.y > 0.75
    },
    doorPin(1),
    doorPin(-1)
  ])

  top.userData.lock = lock
  top.userData.pose = pose // lets other modules (and checks in the console) set a position directly
  return { pose, setRaised }
}
