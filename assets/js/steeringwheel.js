// The steering wheel: smooth leather rim, satin spokes, airbag cover, shield and switches.
// Reference: photo of the owner's wheel (leather all the way round, perforated at the sides and bottom).
//
// Everything is built flat, facing the driver, in metres from the centre of the wheel:
// x = right, y = up, z = towards the driver. The finished group is then raked and put in its place.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rounded, flip, symmetrical, plate, loft, bulging, circle } from './cabinshapes.js'
import { pebbles, punch, normalMap, roughnessMap } from './cabintextures.js'

const RIM = { radius: 0.1660, tube: 0.0185 }
const TILE = 0.02 // metres of leather to one turn of the rim's UVs
const TILES_AROUND = 6 // whole tiles round the tube, so the leather has no visible join
const radians = THREE.MathUtils.degToRad

// Seams straight across the rim, and the slanted ones where the perforated grips begin
const SEAMS = [52, 133, 233, 270, 312].map(radians)
const GRIP_SEAMS = [39.5, 140.5].map(radians)
const GRIP_SLANT = radians(6.5)
const SEWN = 0.55 // where the red stitching runs: this far round the tube from its innermost line, towards the driver

const bell = (v, width) => Math.exp(-((v / width) ** 2))

// Extra thickness towards the hub where the thumbs rest, just above the side spokes
const thumbSwell = theta => 0.0060 * (bell(theta - 0.50, 0.20) + bell(theta - Math.PI + 0.50, 0.20))

// Rim surface. `t` runs round the wheel from its right-hand side; `a` round the tube, from its innermost line
// towards the driver. Seams and stitching lie in shallow grooves pressed into the leather. The grip seams run
// slantwise, so round them the rows of points lean over: `slanted` gives the true angle, which rimSkin takes.
const wrap = angle => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))
const slanted = (t, a) => t + GRIP_SEAMS.reduce((sum, seam, i) => sum + (i ? -1 : 1) * GRIP_SLANT * Math.cos(a) * bell(wrap(t - seam), 0.12), 0)
const allSeams = [...SEAMS, ...GRIP_SEAMS]
const rimPoint = (t, a, target) => rimSkin(slanted(t, a), a, -0.0007 * allSeams.reduce((sum, seam) => sum + bell(wrap(t - seam), 0.0055), 0), target)
function rimSkin(angle, a, lift, target) {
  const theta = wrap(angle - Math.PI / 2) + Math.PI / 2
  const tube = RIM.tube + lift - 0.0011 * bell(wrap(a - SEWN), 0.055)
  const inward = Math.cos(a)
  const rho = RIM.radius - (tube + thumbSwell(theta) * Math.max(0, inward)) * inward
  return target.set(Math.cos(theta) * rho, Math.sin(theta) * rho, tube * Math.sin(a))
}

// Even steps with extra ones where the grooves are
function samples(from, to, count, spots, offsets) {
  const values = Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)
  for (const spot of spots) for (const offset of offsets) values.push(spot + offset, spot - offset)
  return [...new Set(values)].filter(v => v >= from && v <= to).sort((p, q) => p - q)
}

function rimGeometry() {
  const start = GRIP_SEAMS[0]
  const grips = GRIP_SEAMS[1]
  const seams = [...SEAMS, start + Math.PI * 2, start, grips]
  const ts = samples(start, start + Math.PI * 2, 200, seams, [0, 0.003, 0.006, 0.010])
  const as = samples(-Math.PI / 2, Math.PI * 1.5, 32, [SEWN], [0, 0.03, 0.06, 0.10])
  const position = []
  const normal = []
  const uv = []
  const index = []
  const p = new THREE.Vector3()
  const alongT = new THREE.Vector3()
  const alongA = new THREE.Vector3()
  const q = new THREE.Vector3()
  const cols = as.length
  let firstGrip = 0
  ts.forEach((t, i) => {
    for (let k = 0; k < cols; k++) {
      const a = as[k]
      rimPoint(t, a, p)
      alongT.subVectors(rimPoint(t + 1e-4, a, alongT), rimPoint(t - 1e-4, a, q))
      alongA.subVectors(rimPoint(t, a + 1e-3, alongA), rimPoint(t, a - 1e-3, q))
      q.crossVectors(alongA, alongT).normalize()
      position.push(p.x, p.y, p.z)
      normal.push(q.x, q.y, q.z)
      uv.push((slanted(t, a) * RIM.radius) / TILE, (a / (Math.PI * 2)) * TILES_AROUND)
      if (i === ts.length - 1 || k === cols - 1) continue
      const at = i * cols + k
      index.push(at, at + 1, at + cols, at + 1, at + cols + 1, at + cols)
    }
    if (t <= grips) firstGrip = i
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const plain = firstGrip * (cols - 1) * 6
  geo.addGroup(0, plain, 0)
  geo.addGroup(plain, index.length - plain, 1)
  return geo
}

// Dark line in the bottom of each seam
function seamGeometry() {
  return mergeGeometries(allSeams.map(seam => {
    const points = Array.from({ length: 72 }, (_, i) => rimPoint(seam, (i / 72) * Math.PI * 2, new THREE.Vector3()))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 72, 0.00032, 4, true)
  }))
}

// Red cross-stitch: pairs of fine threads that meet in the groove, left out where the spokes join the rim
function stitches(material) {
  const thread = new THREE.CapsuleGeometry(0.00036, 0.0031, 1, 6)
  const steps = 196
  const matrices = []
  const outside = new THREE.Vector3()
  const across = new THREE.Vector3()
  const along = new THREE.Vector3()
  const start = new THREE.Vector3()
  const end = new THREE.Vector3()
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const deg = THREE.MathUtils.radToDeg(t)
    if (deg < 14 || deg > 354 || (deg > 166 && deg < 186) || (deg > 258.5 && deg < 281.5)) continue
    for (const side of [-1, 1]) {
      rimSkin(t + 0.010, SEWN + side * 0.012, 0.0004, start)
      rimSkin(t - 0.010, SEWN + side * 0.128, 0.0001, end)
      along.subVectors(end, start).normalize()
      outside.set(Math.cos(t), Math.sin(t), 0).multiplyScalar(-Math.cos(SEWN)).setZ(Math.sin(SEWN))
      across.crossVectors(along, outside).normalize()
      outside.crossVectors(across, along)
      matrices.push(new THREE.Matrix4().makeBasis(across, along, outside).setPosition(start.add(end).multiplyScalar(0.5)))
    }
  }
  const mesh = new THREE.InstancedMesh(thread, material, matrices.length)
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.name = 'interior_stitching'
  return mesh
}

// ---- Airbag cover ----------------------------------------------------------------
// Half section [radius, depth]; the badge sits in the flat middle
const COVER = [[0.0402, 0.0030], [0.0404, 0.0052], [0.0414, 0.0062], [0.0440, 0.0066], [0.0500, 0.0063], [0.0560, 0.0050], [0.0620, 0.0020], [0.0670, -0.0025], [0.0707, -0.0085], [0.0730, -0.0160], [0.0742, -0.0250], [0.0745, -0.0340]]
const coverCurve = new THREE.CatmullRomCurve3(COVER.map(([r, z]) => new THREE.Vector3(r, z, 0))).getPoints(32)
function coverDepth(r) {
  let i = 1
  while (i < coverCurve.length - 1 && coverCurve[i].x < r) i++
  const from = coverCurve[i - 1]
  const to = coverCurve[i]
  return from.y + ((to.y - from.y) * (r - from.x)) / (to.x - from.x)
}
function coverGeometry() {
  let run = COVER[0][0]
  return loft(coverCurve.map((p, i) => {
    if (i) run += p.distanceTo(coverCurve[i - 1])
    return { points: circle(p.x), z: p.y, run }
  }))
}
// Patch lying on the cover, for the marks pressed into it. UVs give the patch its part of a shared picture.
function coverPatch(x, y, w, h, [u0, v0, u1, v1]) {
  const geo = new THREE.PlaneGeometry(w, h, 14, 8)
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i) + x
    const py = position.getY(i) + y
    position.setXYZ(i, px, py, coverDepth(Math.hypot(px, py)) + 0.00025)
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
  }
  return geo
}

// ---- Outlines ----------------------------------------------------------------
// Right-hand spoke; the left one is its mirror image
const SPOKE = [[0.044, 0.0570, 0.002], [0.078, 0.0490, 0.020], [0.110, 0.0385, 0.020], [0.143, 0.0322, 0.010], [0.1555, 0.0255, 0.006], [0.1555, -0.0070, 0.006], [0.146, -0.0112, 0.010], [0.108, -0.0160, 0.020], [0.052, -0.0215, 0.002]]
const WINDOW = [[0.058, 0.0362, 0.002], [0.084, 0.0340, 0.010], [0.1345, 0.0252, 0.006], [0.1395, 0.0190, 0.004], [0.1385, 0.0035, 0.004], [0.1345, 0.0002, 0.004], [0.084, -0.0045, 0.010], [0.058, -0.0052, 0.002]]
const KEYS = [
  [[0.0795, 0.0335, 0.002], [0.1058, 0.0290, 0.0015], [0.1058, -0.0014, 0.0015], [0.0795, -0.0036, 0.002]],
  [[0.1070, 0.0288, 0.0015], [0.1330, 0.0243, 0.005], [0.1380, 0.0185, 0.004], [0.1372, 0.0040, 0.004], [0.1335, 0.0012, 0.004], [0.1070, -0.0013, 0.0015]]
]
const PHONE_KEYS = [
  [[-0.1390, -0.0200, 0.003], [-0.1090, -0.0217, 0.0015], [-0.1090, -0.0375, 0.0015], [-0.1320, -0.0360, 0.004]],
  [[-0.1078, -0.0218, 0.0015], [-0.0740, -0.0236, 0.003], [-0.0740, -0.0385, 0.004], [-0.1078, -0.0376, 0.0015]]
]
const LOWER = symmetrical([[-0.0480, -0.0540, 0.002], [-0.0395, -0.0920, 0.030], [-0.0310, -0.1350, 0.020], [-0.0282, -0.1525, 0.009]])
// The lower spoke splits: a wide V in front whose walls slope back to a smaller opening
const V_FRONT = symmetrical([[-0.0345, -0.0540, 0.002], [-0.0270, -0.0980, 0.020], [-0.0200, -0.1390, 0.006]])
const V_BACK = symmetrical([[-0.0215, -0.0540, 0.002], [-0.0165, -0.0900, 0.020], [-0.0118, -0.1120, 0.005]])
const outlinePoints = points => rounded(points).getPoints(8).slice(0, -1).map(p => [p.x, p.y])

function lowerSpoke() {
  const shape = rounded(LOWER)
  shape.holes.push(rounded(V_FRONT, THREE.Path))
  const front = outlinePoints(V_FRONT)
  const back = outlinePoints(V_BACK)
  const steps = 8
  const walls = Array.from({ length: steps + 1 }, (_, i) => {
    const f = i / steps
    const inwards = f * 1.05 - 0.05 // starts just inside the metal of the frame, so no gap shows
    return { points: front.map(([x, y], k) => [x + (back[k][0] - x) * inwards, y + (back[k][1] - y) * inwards]), z: -0.0110 - 0.0120 * Math.sin((f * Math.PI) / 2) }
  })
  return [plate(shape, -0.0240, -0.0080, { edge: 0.0018, crown: 0.5 }), loft(walls)]
}
function spokeFrame(outline) {
  const mirrored = outline === 'left'
  const shape = rounded(mirrored ? flip(SPOKE) : SPOKE)
  shape.holes.push(rounded(mirrored ? flip(WINDOW) : WINDOW, THREE.Path))
  return plate(shape, -0.0240, -0.0072, { edge: 0.0018, crown: 0.7 })
}

// ---- Printed legends ----------------------------------------------------------------
// One picture for all three switch pads. Each area is [left, bottom, width, height] in mm on the wheel, stacked upwards.
const AREAS = [
  { x: -142, y: -8, w: 68, h: 46 },
  { x: 74, y: -8, w: 68, h: 46 },
  { x: -142, y: -40, w: 70, h: 22 }
]
const SHEET = { w: 70, h: 114 }

function paintLegends(ctx, W, H) {
  const scale = W / SHEET.w
  let base = 0
  const areas = AREAS.map(area => {
    const floor = base
    base += area.h
    return { x: x => (x - area.x) * scale, y: y => H - (floor + y - area.y) * scale }
  })
  const ink = '#e8eaed'
  const text = (area, label, x, y, size) => {
    ctx.fillStyle = ink
    ctx.font = `600 ${size * scale}px "Segoe UI", Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, area.x(x), area.y(y))
  }
  // Draws in mm round a point, y up
  const icon = (area, x, y, draw) => {
    ctx.save()
    ctx.translate(area.x(x), area.y(y))
    ctx.scale(scale, -scale)
    ctx.fillStyle = ctx.strokeStyle = ink
    ctx.lineWidth = 0.42
    ctx.lineCap = ctx.lineJoin = 'round'
    draw()
    ctx.restore()
  }
  const polygon = points => {
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    ctx.fill()
  }
  const line = (...points) => {
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }
  const arc = (x, y, r, from, to) => {
    ctx.beginPath()
    ctx.arc(x, y, r, radians(from), radians(to))
    ctx.stroke()
  }
  // The middle of each rocker is a paler grey
  const band = (area, x0, x1, y0, y1) => {
    ctx.fillStyle = 'rgba(150,154,160,0.20)'
    ctx.beginPath()
    ctx.roundRect(area.x(x0), area.y(y1), (x1 - x0) * scale, (y1 - y0) * scale, 0.8 * scale)
    ctx.fill()
  }
  const speaker = (area, x, y, sign) => {
    icon(area, x - 2.6, y, () => {
      line([-1.5, 0.7], [-0.6, 0.7], [0.7, 1.7], [0.7, -1.7], [-0.6, -0.7], [-1.5, -0.7], [-1.5, 0.7])
    })
    icon(area, x + 2.4, y, () => {
      line([-1.5, 0], [1.5, 0])
      if (sign === '+') line([0, -1.5], [0, 1.5])
    })
  }
  const skip = (area, x, y, way) => icon(area, x, y, () => {
    ctx.scale(way, 1)
    polygon([[-3, 1.4], [-0.6, 0], [-3, -1.4]])
    polygon([[-0.5, 1.4], [1.9, 0], [-0.5, -1.4]])
    line([2.5, 1.3], [2.5, -1.3])
  })

  const [left, right, phone] = areas
  band(left, -105.3, -80, 9.2, 18.0)
  band(left, -136.8, -107.5, 8.6, 17.0)
  band(right, 80, 105.3, 9.2, 18.0)
  band(right, 107.5, 136.8, 8.6, 17.0)
  skip(left, -92.6, 24.2, 1)
  text(left, 'INFO', -92.6, 13.6, 4.4)
  skip(left, -92.6, 3.2, -1)
  speaker(left, -121.5, 21.0, '+')
  speaker(left, -121.5, 4.4, '-')
  icon(left, -122, 12.8, () => { // talking head
    line([-2.6, -1.8], [-2.2, -0.6], [-3.0, 0.2], [-2.4, 1.6], [-0.9, 1.9], [0.1, 0.9], [0.2, 0.1], [0.6, -0.4], [0.1, -0.7], [0, -1.4], [-0.9, -1.4], [-0.9, -1.9])
    arc(0.9, -0.4, 1.1, -40, 40)
    arc(0.9, -0.4, 2.1, -40, 40)
    arc(0.9, -0.4, 3.1, -40, 40)
  })
  text(right, 'ON', 92.6, 24.0, 4.0)
  icon(right, 92.6, 13.4, () => { // speedometer with a set mark
    arc(0, 0, 2.6, -50, 230)
    line([0, 0], [1.2, 1.3])
    for (const deg of [150, 90, 30]) line([Math.cos(radians(deg)) * 1.9, Math.sin(radians(deg)) * 1.9], [Math.cos(radians(deg)) * 2.5, Math.sin(radians(deg)) * 2.5])
    polygon([[-4.2, 2.6], [-2.6, 2.2], [-3.7, 1.0]])
  })
  text(right, 'OFF/CAN', 92.6, 3.0, 3.7)
  text(right, 'RES/+', 121.5, 20.8, 4.0)
  text(right, 'SET/−', 121.5, 4.8, 4.0)
  const handset = () => {
    ctx.lineWidth = 1.15
    ctx.beginPath()
    ctx.moveTo(-1.8, 1.6)
    ctx.quadraticCurveTo(-1.6, -1.4, 1.6, -1.8)
    ctx.stroke()
    ctx.lineWidth = 1.7
    line([-1.7, 1.7], [-1.3, 1.1])
    line([1.7, -1.7], [1.1, -1.3])
  }
  icon(phone, -122.5, -28.6, handset)
  icon(phone, -92, -30.4, () => {
    ctx.rotate(radians(45))
    handset()
  })
}

function legendGeometry(depths) {
  let base = 0
  return mergeGeometries(AREAS.map(({ x, y, w, h }, i) => {
    const geo = new THREE.PlaneGeometry(w / 1000, h / 1000)
    geo.translate((x + w / 2) / 1000, (y + h / 2) / 1000, depths[i])
    const { uv } = geo.attributes
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / SHEET.w, (base + uv.getY(k) * h) / SHEET.h)
    base += h
    return geo
  }))
}

// Marks pressed into the airbag cover: dark letters with a lit lower edge
function paintPressed(ctx, W, H) {
  for (const [offset, style] of [[H * 0.012, 'rgba(160,164,172,0.75)'], [0, '#060607']]) {
    ctx.save()
    ctx.translate(0, offset)
    ctx.fillStyle = ctx.strokeStyle = style
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${H * 0.40}px "Segoe UI", Arial, sans-serif`
    ctx.fillText('SRS', W * 0.30, H * 0.27)
    ctx.fillRect(W * 0.14, H * 0.485, W * 0.32, H * 0.022)
    ctx.font = `800 ${H * 0.27}px "Segoe UI", Arial, sans-serif`
    ctx.fillText('AIRBAG', W * 0.30, H * 0.68)
    // Horn
    ctx.lineWidth = H * 0.030
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(W * 0.69, H * 0.42)
    ctx.quadraticCurveTo(W * 0.85, H * 0.42, W * 0.90, H * 0.26)
    ctx.lineTo(W * 0.90, H * 0.70)
    ctx.quadraticCurveTo(W * 0.85, H * 0.54, W * 0.69, H * 0.54)
    ctx.closePath()
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(W * 0.725, H * 0.54, W * 0.09, H * 0.18, H * 0.06)
    ctx.stroke()
    ctx.restore()
  }
}

// materials: leather, silver, plastic, gloss, soft (the cabin's own) and thread
// printed(w, h, paint, options) and withScorpion(mesh) come from carinterior.js
export function buildSteeringWheel({ materials, printed, withScorpion, paintBadge, anisotropy }) {
  const wheel = new THREE.Group()
  wheel.name = 'steering_wheel'
  const add = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    wheel.add(mesh)
    return mesh
  }

  // Leather
  const fine = pebbles({ cells: 26, crease: 0.45, uneven: 0.5, seed: 11 })
  const holed = punch(fine.map(h => 0.94 + h * 0.06), { rows: 8, cols: 4, radius: 8 })
  const smoothLeather = materials.leather.clone()
  smoothLeather.name = 'wheel_leather'
  smoothLeather.normalMap = normalMap(fine, { depth: 3, anisotropy })
  smoothLeather.normalScale.setScalar(0.22)
  smoothLeather.roughnessMap = null
  smoothLeather.roughness = 0.44
  const perforated = smoothLeather.clone()
  perforated.name = 'wheel_leather_perforated'
  perforated.normalMap = normalMap(holed, { depth: 9, anisotropy })
  perforated.normalScale.setScalar(0.8)
  perforated.map = roughnessMap(holed.map(h => (h + 0.1) / 0.8), { crease: 0.05, crown: 1, anisotropy }) // as a grey picture: the holes are dark inside
  add('wheel_rim', rimGeometry(), [smoothLeather, perforated])
  add('wheel_seams', seamGeometry(), new THREE.MeshStandardMaterial({ name: 'wheel_seam', color: 0x050505, roughness: 0.9 })).castShadow = false
  wheel.add(stitches(materials.thread))

  const pebbled = pebbles({ cells: 24, crease: 0.5, uneven: 0.35, seed: 5 })
  const coverLeather = materials.leather.clone()
  coverLeather.name = 'airbag_cover'
  coverLeather.normalMap = normalMap(pebbled, { depth: 5, anisotropy })
  coverLeather.normalScale.setScalar(0.6)
  coverLeather.roughnessMap = roughnessMap(pebbled, { crease: 1, crown: 0.82, anisotropy })
  coverLeather.roughness = 0.5
  add('wheel_hub', coverGeometry(), coverLeather)
  wheel.add(printed(1, 1 / 1.9, paintPressed, {
    clear: true,
    glow: 0,
    size: 1024,
    geometry: mergeGeometries([
      coverPatch(0, -0.0600, 0.0220, 0.0205, [0.02, 0, 0.58, 1]),
      coverPatch(-0.0610, 0.0040, 0.0085, 0.0115, [0.64, 0.1, 0.96, 0.92]),
      coverPatch(0.0610, 0.0040, 0.0085, 0.0115, [0.96, 0.1, 0.64, 0.92])
    ])
  }))

  // Satin metal: spokes and the round badge surround
  const satin = materials.silver.clone()
  satin.name = 'wheel_satin'
  satin.color.set(0xa3a6ab)
  satin.roughness = 0.38
  satin.side = THREE.DoubleSide
  const bezel = loft([
    { points: circle(0.0335), z: 0.0040 }, { points: circle(0.0335), z: 0.0068 }, { points: circle(0.0333), z: 0.0082 }, { points: circle(0.0327), z: 0.0094 },
    { points: circle(0.0317), z: 0.0101 }, { points: bulging(0.0285, 0.0302, 2.3), z: 0.0104 }, { points: bulging(0.0268, 0.0286, 2.8), z: 0.0101 },
    { points: bulging(0.0262, 0.0280, 3), z: 0.0094 }, { points: bulging(0.0260, 0.0278, 3), z: 0.0080 }
  ])
  add('wheel_spoke_trim', mergeGeometries([spokeFrame('right'), spokeFrame('left'), ...lowerSpoke(), bezel]), satin)

  // Black plastic: middle of the cover, backs of the spokes and the column shroud
  const disc = new THREE.CircleGeometry(0.0396, 72).translate(0, 0, 0.0050).toNonIndexed()
  const shroud = new THREE.CylinderGeometry(0.0660, 0.0460, 0.036, 64, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.050).toNonIndexed()
  const lowerBack = rounded(LOWER)
  lowerBack.holes.push(rounded(V_BACK, THREE.Path))
  const behind = [rounded(SPOKE), rounded(flip(SPOKE)), lowerBack].map(shape => plate(shape, -0.0320, -0.0232, { edge: 0.0008, segments: 2 }))
  add('wheel_backbone', mergeGeometries([disc, shroud, ...behind]), materials.plastic)

  // Switches, set in gloss black
  add('wheel_spoke_pods', mergeGeometries([WINDOW, flip(WINDOW)].map(points => plate(rounded(points.map(([x, y, r]) => [x * 1.006, y, r])), -0.0225, -0.0130, { edge: 0.0004, segments: 1 }))), materials.gloss)
  const KEY_FRONT = -0.0092
  const PHONE_FRONT = -0.0125
  const keys = [...KEYS, ...KEYS.map(flip)].map(points => plate(rounded(points), -0.0160, KEY_FRONT, { edge: 0.0009, crown: 0.25, segments: 4 }))
  const phone = PHONE_KEYS.map(points => plate(rounded(points.slice().reverse()), -0.0240, PHONE_FRONT, { edge: 0.0012, crown: 0.25, segments: 4 }))
  const keyPlastic = materials.plastic.clone()
  keyPlastic.name = 'wheel_keys'
  keyPlastic.color.set(0x232427)
  keyPlastic.roughness = 0.5
  keyPlastic.normalMap = keyPlastic.roughnessMap = null
  add('wheel_keys', mergeGeometries([...keys, ...phone]), keyPlastic)
  wheel.add(printed(1, SHEET.h / SHEET.w, paintLegends, {
    clear: true,
    glow: 0.3,
    size: 1024,
    geometry: legendGeometry([KEY_FRONT + 0.00015, KEY_FRONT + 0.00015, PHONE_FRONT + 0.00015])
  }))

  // Shield
  const face = new THREE.ShapeGeometry(new THREE.Shape(bulging(0.0264, 0.0282, 3).map(([x, y]) => new THREE.Vector2(x, y))))
  const { position, uv } = face.attributes
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 0.0528 + 0.5, position.getY(i) / 0.0564 + 0.5)
  const badge = withScorpion(printed(0.0528, 0.0564, paintBadge, { geometry: face, glow: 0.12, coat: 1, size: 1024 }))
  badge.position.z = 0.0086
  wheel.add(badge)
  return wheel
}
