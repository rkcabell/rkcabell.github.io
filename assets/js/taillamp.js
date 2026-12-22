// What you see inside the ruby tail lamps. On the real lamp the red is not one flat colour: from the edge
// inwards there is a bright rim, a black line, two light guides, & a field that is smoky above & finely
// fluted below, where the tail light LEDs glow.
//
// It is painted on a second skin a few millimetres behind the lens, so it shifts against the lens as you
// move round it. Everything is measured from the lens's own outline, so it follows the shape exactly.
import * as THREE from 'three'
import { BEHIND_GLASS } from './carglass.js'

const DEPTH = 0.006 // metres behind the lens
const PER_MM = 3 // pixels
// The lens seen from above, from the middle of the car round to its side: [x, z] on the car's left
const PROFILE = [
  [0.380, -1.895], [0.422, -1.887], [0.451, -1.881], [0.486, -1.872], [0.516, -1.863], [0.542, -1.855], [0.570, -1.845],
  [0.594, -1.835], [0.639, -1.814], [0.662, -1.800], [0.683, -1.788], [0.707, -1.771], [0.732, -1.752], [0.756, -1.731],
  [0.779, -1.707], [0.787, -1.671], [0.790, -1.640]
]
const CENTRE = [0.5, -1.6] // the profile runs round this
const FLOOR = 0.655 // metres above the ground
const CEILING = 0.805
const RING = { from: [0.480, -1.874], to: [0.733, -1.751], low: 0.688, high: 0.770 } // where the opening for the clear ring is

const angleOf = (x, z) => Math.atan2(x - CENTRE[0], CENTRE[1] - z)
const steps = []
for (const [i, [x, z]] of PROFILE.entries()) {
  const before = PROFILE[i - 1]
  steps.push({ angle: angleOf(x, z), at: before ? steps[i - 1].at + Math.hypot(x - before[0], z - before[1]) : 0 })
}
const LENGTH = steps[steps.length - 1].at
// How far along the lens a point is, in metres
function along(x, z) {
  const angle = angleOf(x, z)
  let i = 1
  while (i < steps.length - 1 && steps[i].angle < angle) i++
  const a = steps[i - 1]
  const b = steps[i]
  return THREE.MathUtils.clamp(a.at + (b.at - a.at) * (angle - a.angle) / (b.angle - a.angle), 0, LENGTH)
}

const W = Math.round(LENGTH * 1000 * PER_MM)
const H = Math.round((CEILING - FLOOR) * 1000 * PER_MM)

export function buildLampInside({ lens, leds, carRoot, envMap }) {
  carRoot.updateWorldMatrix(true, false)
  const skin = innerSkin(lens, carRoot)
  const { map, emissiveMap } = paint(skin.flat, flatten(leds, carRoot))
  const mesh = new THREE.Mesh(skin.geometry, new THREE.MeshStandardMaterial({
    name: 'lamp_inside', map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.1,
    roughness: 0.6, envMap, envMapIntensity: 0.1, side: THREE.DoubleSide
  }))
  mesh.name = 'tail_lamp_inside'
  mesh.layers.enable(BEHIND_GLASS)
  carRoot.add(mesh)
}

function eachTriangle(mesh, carRoot, use) {
  mesh.updateWorldMatrix(true, false)
  const toCar = carRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const { index, attributes: { position } } = mesh.geometry
  const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(toCar))
  for (let i = 0; i < index.count; i += 3) use([0, 1, 2].map(k => points[index.getX(i + k)]))
}

// Triangles on the car's left, laid out flat in pixels
function flatten(mesh, carRoot) {
  const flat = []
  eachTriangle(mesh, carRoot, t => { if (t[0].x > 0) flat.push(t.map(toPixel)) })
  return flat
}
const toPixel = p => [along(Math.abs(p.x), p.z) * 1000 * PER_MM, (CEILING - p.y) * 1000 * PER_MM]

// The lens's outer face, moved in
function innerSkin(lens, carRoot) {
  const positions = []
  const uvs = []
  const flat = []
  const normal = new THREE.Vector3()
  const side = new THREE.Vector3()
  const out = p => {
    const angle = angleOf(Math.abs(p.x), p.z)
    return new THREE.Vector3(Math.sin(angle) * Math.sign(p.x), 0, -Math.cos(angle))
  }
  eachTriangle(lens, carRoot, t => {
    normal.subVectors(t[1], t[0]).cross(side.subVectors(t[2], t[0])).normalize()
    if (normal.dot(out(t[0])) < 0.3) return // the back of the lens & its edges
    const pixels = t.map(toPixel)
    if (t[0].x > 0) flat.push(pixels)
    t.forEach((p, k) => {
      const moved = p.clone().addScaledVector(out(p), -DEPTH)
      positions.push(moved.x, moved.y, moved.z)
      uvs.push(pixels[k][0] / W, 1 - pixels[k][1] / H)
    })
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  const smooth = new THREE.BufferGeometry().copy(geometry)
  smooth.computeVertexNormals()
  geometry.setAttribute('normal', smooth.attributes.normal)
  return { geometry, flat }
}

function newCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  return canvas.getContext('2d', { willReadFrequently: true })
}

function filled(triangles, blur = 0) {
  const ctx = newCanvas()
  if (blur) ctx.filter = `blur(${blur}px)`
  ctx.beginPath()
  for (const [a, second, third] of triangles) {
    // All wound the same way, or the front & back of a bulb would cancel out
    const turned = (second[0] - a[0]) * (third[1] - a[1]) < (second[1] - a[1]) * (third[0] - a[0])
    const [b, c] = turned ? [third, second] : [second, third]
    ctx.moveTo(...a)
    ctx.lineTo(...b)
    ctx.lineTo(...c)
    ctx.closePath()
  }
  ctx.fill()
  if (!blur) ctx.stroke() // closes the hairlines between triangles
  const { data } = ctx.getImageData(0, 0, W, H)
  return Float32Array.from({ length: W * H }, (_, i) => data[i * 4 + 3] / 255)
}

function paint(lens, leds) {
  const covered = filled(lens)
  const glow = filled(leds, 1.2 * PER_MM)
  const ring = { left: along(...RING.from) * 1000 * PER_MM, right: along(...RING.to) * 1000 * PER_MM, top: (CEILING - RING.high) * 1000 * PER_MM, bottom: (CEILING - RING.low) * 1000 * PER_MM }
  const inOpening = (x, y) => x > ring.left && x < ring.right && y > ring.top && y < ring.bottom
  const fromEdge = distances((x, y, i) => covered[i] < 0.5 && !inOpening(x, y))
  const fromRing = distances((x, y, i) => covered[i] < 0.5 && inOpening(x, y))

  const smooth = THREE.MathUtils.smoothstep
  const band = (d, from, to) => smooth(d, from - 0.25, from + 0.25) * (1 - smooth(d, to - 0.25, to + 0.25))
  const colour = newCanvas()
  const light = newCanvas()
  const colourImage = colour.createImageData(W, H)
  const lightImage = light.createImageData(W, H)
  let last = 0
  covered.forEach((on, i) => { if (on > 0.5) last = Math.max(last, i % W) })
  const lensEnd = last / PER_MM - 32 // mm: the light guides turn back here, before the lens wraps round the side
  const split = (CEILING - 0.722) * 1000 // mm down
  const c = [0, 0, 0]
  let shine = 0
  const mix = (r, g, b, glowing, k) => {
    c[0] += (r - c[0]) * k
    c[1] += (g - c[1]) * k
    c[2] += (b - c[2]) * k
    shine += (glowing - shine) * k
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const mmX = x / PER_MM
      const mmY = y / PER_MM
      const edge = fromEdge[i] / PER_MM
      const opening = fromRing[i] / PER_MM
      // Distance into the field that the light guides frame, with rounded corners at the outer end
      const a = edge - 11
      const b = lensEnd - mmX
      const R = 24
      const frame = a < R && b < R ? R - Math.hypot(R - a, R - b) : Math.min(a, b)

      // The field: smoky with faint lines above, fluted & lit below
      c[0] = 52; c[1] = 3; c[2] = 8; shine = 0.03
      if (mmY % 1.1 < 0.4) mix(80, 6, 12, 0.05, 0.7)
      const lower = smooth(mmY, split - 0.4, split + 0.4)
      mix(168, 12, 20, 0.16, lower)
      if (mmX % 1.5 < 0.6) mix(98, 5, 12, 0.07, lower * 0.85)
      mix(255, 70, 50, 1.5, glow[i] * lower)
      // The bar between the two, outboard of the ring
      if (x > ring.right) {
        const bar = Math.abs(mmY - split)
        mix(225, 22, 28, 0.35, band(bar, -1, 3.2))
        mix(60, 2, 8, 0.03, band(bar, 1.1, 1.8))
      }
      // The plain end that wraps round the side, then the light guides
      mix(200, 18, 26, 0.2, 1 - smooth(frame, -0.3, 0.3))
      mix(38, 1, 5, 0.02, band(frame, -4.5, 0) * (1 - smooth(edge, 10, 13)))
      mix(255, 26, 34, 0.62, band(frame, 0, 3.6))
      mix(30, 1, 4, 0.02, band(frame, 3.6, 5.4))
      mix(235, 20, 28, 0.45, band(frame, 5.4, 7.6) * (1 - lower))
      mix(30, 1, 4, 0.02, band(frame, 7.6, 8.4) * (1 - lower))
      // Rim, black line, rim
      mix(38, 1, 5, 0.03, band(edge, 5.8, 7.6))
      mix(210, 14, 22, 0.25, band(edge, 4.6, 5.8))
      mix(4, 2, 3, 0, band(edge, 2.6, 4.6))
      mix(255, 30, 38, 0.5, 1 - smooth(edge, 2.4, 2.8))
      // Bevel round the clear ring
      mix(30, 1, 4, 0.02, band(opening, 2.6, 3.4))
      mix(255, 44, 36, 0.6, 1 - smooth(opening, 2.4, 2.8))

      for (let k = 0; k < 3; k++) {
        colourImage.data[i * 4 + k] = c[k]
        lightImage.data[i * 4 + k] = c[k] * Math.min(1, shine)
      }
      colourImage.data[i * 4 + 3] = lightImage.data[i * 4 + 3] = 255
    }
  }
  const texture = (ctx, image) => {
    ctx.putImageData(image, 0, 0)
    const made = new THREE.CanvasTexture(ctx.canvas)
    made.colorSpace = THREE.SRGBColorSpace
    made.anisotropy = 8
    return made
  }
  return { map: texture(colour, colourImage), emissiveMap: texture(light, lightImage) }
}

// Distance in pixels from every pixel to the nearest one that `isIn` (Felzenszwalb & Huttenlocher)
function distances(isIn) {
  const FAR = 1e9
  const field = new Float64Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) field[y * W + x] = isIn(x, y, y * W + x) ? 0 : FAR
  const longest = Math.max(W, H)
  const line = new Float64Array(longest)
  const base = new Int32Array(longest)
  const from = new Float64Array(longest + 1)
  const pass = (count, start, stride) => {
    for (let q = 0; q < count; q++) line[q] = field[start + q * stride]
    let k = 0
    base[0] = 0
    from[0] = -Infinity
    from[1] = Infinity
    const meet = (q, p) => (line[q] + q * q - line[p] - p * p) / (2 * q - 2 * p)
    for (let q = 1; q < count; q++) {
      let s = meet(q, base[k])
      while (s <= from[k]) s = meet(q, base[--k])
      base[++k] = q
      from[k] = s
      from[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < count; q++) {
      while (from[k + 1] < q) k++
      field[start + q * stride] = (q - base[k]) ** 2 + line[base[k]]
    }
  }
  for (let x = 0; x < W; x++) pass(H, x, W)
  for (let y = 0; y < H; y++) pass(W, y * W, 1)
  // The frame of the picture counts as outside, so nothing there is far away
  return Float32Array.from(field, Math.sqrt)
}
