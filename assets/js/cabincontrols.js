// Controls the hand finds on the dash and console: climate knobs, engine start button and the grips of the
// two commander knobs. Built facing the driver (see cabinshapes.js); carinterior.js puts them in place.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { turned } from './cabinshapes.js'

const radians = THREE.MathUtils.degToRad
const INK = '#e6e8eb'

// ---- Climate knobs ----------------------------------------------------------------
// Half sections, measured from the climate panel's face. The outer two just clear the console's sloping legs.
const BEZEL = [[0.0279, -0.002], [0.0279, 0.0070], [0.0276, 0.0084], [0.0269, 0.0095], [0.0259, 0.0098], [0.0251, 0.0094], [0.0245, 0.0084], [0.0243, 0.0070], [0.0243, 0]]
const GRIP = [[0.0235, 0.0002, 1], [0.0234, 0.0140, 1], [0.0232, 0.0154, 0.9], [0.0227, 0.0166, 0.5], [0.0218, 0.0173, 0.1], [0.0209, 0.0175], [0.0199, 0.0173], [0.0193, 0.0166], [0.0190, 0.0154], [0.0190, 0.0148]]
const PUSH = [[0.0083, 0.0140], [0.0083, 0.0164], [0.0081, 0.0171], [0.0076, 0.0174], [0.0070, 0.0174], [0.0001, 0.0174]]
const FACE = { inner: 0.0086, outer: 0.0191, z: 0.0152, label: 0.0073, labelZ: 0.0176 }

// What each knob is for and the angle it points at, clockwise from the top. `x` is to the right of the middle one.
const KNOBS = [
  { x: -0.0657, kind: 'temp', points: 0, push: 'A/C' },
  { x: 0, kind: 'fan', points: -125, push: 'AUTO' },
  { x: 0.0657, kind: 'mode', points: -80, push: 'MODE' }
]

function paintFace({ kind, push }) {
  return (ctx, S) => {
    const m = S / 2
    const mm = S / 40.6 // drawn for a face 40.6 mm across
    const at = (radius, degrees) => [m + Math.sin(radians(degrees)) * radius * mm, m - Math.cos(radians(degrees)) * radius * mm]
    ctx.fillStyle = '#0c0c0d'
    ctx.fillRect(0, 0, S, S)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const write = (label, [x, y], size) => {
      ctx.fillStyle = INK
      ctx.font = `600 ${size * mm}px "Segoe UI", Arial, sans-serif`
      ctx.fillText(label, x, y)
    }
    const mark = (degrees, from, to, width, style = INK) => {
      ctx.strokeStyle = style
      ctx.lineWidth = width * mm
      ctx.beginPath()
      ctx.moveTo(...at(from, degrees))
      ctx.lineTo(...at(to, degrees))
      ctx.stroke()
    }
    if (kind === 'temp') {
      // Wedges that thicken towards full cold and full hot
      for (const [way, colour] of [[-1, '#2f7fd6'], [1, '#d5202c']]) {
        for (let deg = 12; deg <= 130; deg += 1.5) mark(way * deg, 18.4 - 0.4 - (deg / 130) * 1.8, 18.4, 0.55, colour)
      }
      mark(0, 16.6, 18.4, 0.6)
      write('72', at(13.4, 0), 3.4)
      write('65', at(13.0, -72), 3.0)
      write('80', at(13.0, 72), 3.0)
    } else if (kind === 'fan') {
      // Steps that grow with the air flow
      for (let i = 0; i <= 7; i++) mark(-90 + i * 30, 18.2 - (i ? 0.7 + i * 0.35 : 0.2), 18.2, 1.1)
      write('OFF', at(13.6, -125), 2.4)
      ctx.fillStyle = INK
      const [x, y] = at(13.4, 0)
      for (let blade = 0; blade < 4; blade++) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate((blade * Math.PI) / 2)
        ctx.beginPath()
        ctx.ellipse(0.55 * mm, -1.25 * mm, 0.75 * mm, 1.25 * mm, 0.35, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    } else {
      // Seated figure with an arrow at the face, both, or the feet; then the windshield
      const modes = [['face'], ['face', 'feet'], ['feet'], ['feet', 'glass'], ['glass']]
      modes.forEach((airs, i) => {
        const [x, y] = at(14.2, -80 + i * 40)
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(mm * 1.05, mm * 1.05)
        ctx.strokeStyle = ctx.fillStyle = INK
        ctx.lineWidth = 0.5
        const arrow = (x0, y0, x1, y1) => {
          const a = Math.atan2(y1 - y0, x1 - x0)
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
          for (const bend of [2.5, -2.5]) {
            ctx.moveTo(x1, y1)
            ctx.lineTo(x1 + Math.cos(a + bend) * 0.9, y1 + Math.sin(a + bend) * 0.9)
          }
          ctx.stroke()
        }
        if (airs.includes('glass')) {
          ctx.beginPath()
          ctx.moveTo(-2.2, 0.2)
          ctx.quadraticCurveTo(0, -2.6, 2.2, 0.2)
          ctx.stroke()
          for (const k of airs.length > 1 ? [0] : [-1.1, 0, 1.1]) arrow(k, 2.2, k, -0.4)
        }
        if (airs.includes('face') || airs.length === 1 && airs[0] === 'feet' || airs.length > 1 && !airs.includes('glass')) {
          ctx.beginPath()
          ctx.arc(1.0, -1.7, 0.75, 0, Math.PI * 2)
          ctx.fill()
          ctx.lineWidth = 0.9
          ctx.beginPath()
          ctx.moveTo(1.2, -0.4)
          ctx.lineTo(1.0, 1.1)
          ctx.lineTo(-0.5, 1.1)
          ctx.lineTo(-0.8, 2.4)
          ctx.stroke()
          ctx.lineWidth = 0.5
        }
        if (airs.includes('face')) arrow(-2.6, -1.4, -0.5, -1.4)
        if (airs.includes('feet') && !airs.includes('glass')) arrow(-2.8, 0.6, -1.7, 2.2)
        if (airs.includes('feet') && airs.includes('glass')) arrow(-2.2, 0.8, -2.2, 2.4)
        ctx.restore()
      })
    }
    // Push button in the middle, with its lamp
    ctx.fillStyle = '#101012'
    ctx.beginPath()
    ctx.arc(m, m, 8.3 * mm, 0, Math.PI * 2)
    ctx.fill()
    write(push, [m, m + 0.8 * mm], push.length > 3 ? 4.0 : 4.8)
    ctx.fillStyle = kind === 'mode' ? '#3a2c1c' : '#ffab3d'
    ctx.beginPath()
    ctx.roundRect(m - 1.5 * mm, m - 4.9 * mm, 3 * mm, 0.8 * mm, 0.4 * mm)
    ctx.fill()
  }
}

function faceGeometry() {
  const geo = mergeGeometries([
    new THREE.RingGeometry(FACE.inner - 0.0006, FACE.outer, 72).translate(0, 0, FACE.z),
    new THREE.CircleGeometry(FACE.label, 48).translate(0, 0, FACE.labelZ)
  ])
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / FACE.outer / 2 + 0.5, position.getY(i) / FACE.outer / 2 + 0.5)
  }
  return geo
}

// ---- Engine start button ----------------------------------------------------------------
// Measured from its front edge. The leather pad behind it leans away below, so the housing runs back a long way.
const START_HOUSING = [[0.0204, -0.0480], [0.0200, -0.0050], [0.0198, -0.0014], [0.0193, -0.0003], [0.0184, 0]]
const START_RING = [[0.0186, -0.0020], [0.0186, 0.0004], [0.0183, 0.0013], [0.0176, 0.0019], [0.0168, 0.0019], [0.0161, 0.0014], [0.0157, 0.0005], [0.0156, -0.0030]]
const START_CAP = [[0.0151, -0.0040], [0.0151, 0.0002], [0.0149, 0.0010], [0.0144, 0.0015], [0.0136, 0.0016], [0.0120, 0.0013], [0.0070, 0.0009], [0.0001, 0.0008]]

// materials: plastic, silver, gloss
export function buildClimateKnobs({ materials, printed }) {
  const group = new THREE.Group()
  group.name = 'climate_knobs'
  const each = make => mergeGeometries(KNOBS.map(knob => make(knob).translate(knob.x, 0, 0)))
  const add = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  const grip = materials.plastic.clone()
  grip.name = 'knob_grip'
  grip.normalMap = grip.roughnessMap = null
  grip.color.set(0x1a1a1c)
  grip.roughness = 0.42
  add('climate_bezels', each(() => turned(BEZEL)), materials.silver)
  add('climate_grips', each(() => turned(GRIP, { ribs: 36, depth: 0.0011, around: 216 })), grip)
  add('climate_buttons', each(() => turned(PUSH)), materials.gloss)
  add('climate_pointers', each(({ points }) => new THREE.BoxGeometry(0.0015, 0.0052, 0.0012).translate(0, 0.0212, 0.01725).rotateZ(-radians(points))),
    new THREE.MeshStandardMaterial({ name: 'knob_pointer', color: 0xf08a24, emissive: 0xe07a1f, emissiveIntensity: 0.55, roughness: 0.5 }))
  for (const knob of KNOBS) {
    const face = printed(1, 1, paintFace(knob), { geometry: faceGeometry(), size: 1024 })
    face.position.x = knob.x
    group.add(face)
  }
  return group
}

export function buildStartButton({ materials, printed }) {
  const group = new THREE.Group()
  group.name = 'start_button'
  for (const [section, material] of [[START_HOUSING, materials.plastic], [START_RING, materials.silver], [START_CAP, materials.gloss]]) {
    const mesh = new THREE.Mesh(turned(section), material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  const label = printed(1, 1, (ctx, S) => {
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const [text, y, size] of [['ENGINE', 0.27, 0.15], ['START', 0.48, 0.20], ['STOP', 0.70, 0.20]]) {
      ctx.font = `700 ${S * size}px "Segoe UI", Arial, sans-serif`
      ctx.fillText(text, S / 2, S * y)
    }
  }, { geometry: new THREE.CircleGeometry(0.0118, 48), clear: true })
  label.position.z = 0.0017
  group.add(label)
  return group
}

// Ribbed sleeve and printed top for a commander knob that stands on the console: `radius` of the knob inside it
export function buildCommanderGrip({ radius, height, ribs, material, printed, paint }) {
  const group = new THREE.Group()
  group.name = 'commander_grip'
  const r = radius + 0.0009
  const sleeve = new THREE.Mesh(turned([[r, 0, 1], [r, height - 0.0022, 1], [r - 0.0003, height - 0.0009, 0.8], [r - 0.0010, height, 0.2], [r - 0.0022, height + 0.0002], [r - 0.0034, height - 0.0004], [r - 0.0036, height - 0.0030]], { ribs, depth: 0.0007 }), material)
  sleeve.castShadow = sleeve.receiveShadow = true
  const top = printed(1, 1, paint, { geometry: new THREE.CircleGeometry(r - 0.0034, 40), size: 256, glow: 0.3 })
  top.position.z = height - 0.0006
  group.add(sleeve, top)
  return group
}
