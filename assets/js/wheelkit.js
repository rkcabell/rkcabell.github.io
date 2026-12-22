// Wheel spacers & wider tires for the 124 Spider Abarth: two parts in the Parts tab (aftermarket.js) that
// work alone or together. Spacers: assets/models/car/sculta/aftermarket_spacers.sculta. The tires are made
// here, after the Michelin Pilot Sport 4S 215/45ZR17: 24.7 in tall, 8.4 in wide, 9.5/32 in of tread; the
// tread layout is read off the maker's photo. They replace the shape of the stock tire meshes, not the
// meshes, so taking the wheels off, fading & clicks in carmodel.js work on them as before.
import * as THREE from 'three'

const THICKNESS = 0.015
const RADIUS = 0.3137
const HUB_X = 0.755 // where a fitted wheel's pivot sits, either side
const HUB_HEIGHT = 0.3075 // the car's ride height stays: the taller tire is pressed flat by the difference
const TREAD = 0.095 // half the tread's width
const PITCHES = 88 // times the pattern repeats round the tire
const GROOVE_DEPTH = 0.0075
const GROOVES = [[-0.0508, 0.0100], [-0.0156, 0.0100], [0.0183, 0.0085], [0.0475, 0.0032]] // [x, width], + is outboard
// Sidewall from the bead to the shoulder, [distance from the middle, radius]
const SIDEWALL = [
  [0.0870, 0.2415], [0.0935, 0.2450], [0.0985, 0.2492], [0.1012, 0.2530], [0.1012, 0.2556], [0.0992, 0.2584],
  [0.1003, 0.2620], [0.1032, 0.2690], [0.1056, 0.2770], [0.1065, 0.2845], [0.1057, 0.2915], [0.1034, 0.2980],
  [0.1003, 0.3032], [0.0975, 0.3068], [0.0940, 0.3096], [0.0895, 0.3113]
]
const crown = x => RADIUS - 0.0019 * (x / 0.0895) ** 2

const CORNERS = [
  { wheel: 'wheel_fl_pivot', disc: 'rotor_fl_pivot', studs: 'fl_wheel_studs', side: 1 },
  { wheel: 'wheel_fr_pivot', side: -1 },
  { wheel: 'wheel_rl_pivot', disc: 'rotor_rl_pivot', studs: 'rl_wheel_studs', side: 1 },
  { wheel: 'wheel_rr_pivot', side: -1 }
]

// Tire round the X axis, +X outboard. flat = standing on the ground.
function createTire(flat) {
  const points = []
  const tread = [] // which points lie on the tread
  const add = (x, r, onTread) => { points.push(new THREE.Vector2(r, x)); tread.push(onTread) }
  for (const [x, r] of SIDEWALL) add(-x, r, false)
  let from = -0.0895
  for (const [x, width] of [...GROOVES, [0.0895, 0]]) {
    const a = x - width / 2
    const steps = Math.max(2, Math.round((a - from) / 0.009))
    for (let i = 0; i <= steps; i++) add(from + (a - from) * i / steps, crown(from + (a - from) * i / steps), true)
    if (!width) break
    const b = x + width / 2
    const wall = Math.min(0.0012, width * 0.2)
    // Points in pairs keep the edges sharp
    for (const [gx, d] of [[a, 0], [a + wall, GROOVE_DEPTH], [a + wall, GROOVE_DEPTH], [b - wall, GROOVE_DEPTH], [b - wall, GROOVE_DEPTH], [b, 0]]) add(gx, crown(gx) - d, true)
    from = b
  }
  for (const [x, r] of [...SIDEWALL].reverse()) add(x, r, false)

  const geometry = new THREE.LatheGeometry(points, 192)
  const { uv, position } = geometry.attributes
  for (let i = 0; i < uv.count; i++) {
    const k = i % points.length
    uv.setXY(i, uv.getX(i) * PITCHES, tread[k] ? points[k].y / (2 * TREAD) + 0.5 : points[k].y > 0 ? 1 : 0)
  }
  geometry.rotateZ(-Math.PI / 2)
  if (flat) {
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      const near = Math.max(0, 1 - (y + HUB_HEIGHT) / 0.055) // the sidewall bulges over the contact patch
      const r = Math.hypot(y, position.getZ(i))
      if (y < 0) position.setX(i, position.getX(i) * (1 + 0.022 * Math.min(1, near) ** 2 * Math.sin(Math.PI * THREE.MathUtils.clamp((r - 0.2415) / 0.07, 0, 1))))
      if (y < -HUB_HEIGHT) position.setY(i, -HUB_HEIGHT)
    }
  }
  return geometry
}

// One pitch of the tread: across = round the tire, down = from the inboard edge to the outboard edge
function createTreadTexture(renderer) {
  const w = 128
  const h = 1024
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  // Slot that narrows to both ends, from (u0, v0) to (u1, v1); fat = where it is widest
  const slot = (u0, v0, u1, v1, width, fat = 0.5, tone = '#2a2a2a') => {
    ctx.fillStyle = tone
    for (const turn of [-1, 0, 1]) {
      ctx.beginPath()
      const at = (t, s) => [(u0 + (u1 - u0) * t + turn + s * width / 2 * (t < fat ? t / fat : (1 - t) / (1 - fat)) ** 0.6) * w, (v0 + (v1 - v0) * t) * h]
      for (let i = 0; i <= 24; i++) ctx.lineTo(...at(i / 24, 1))
      for (let i = 24; i >= 0; i--) ctx.lineTo(...at(i / 24, -1))
      ctx.fill()
    }
  }
  slot(0.30, 0.012, 0.55, 0.19, 0.24, 0.6) // inboard shoulder
  slot(0.15, 0.655, 0.66, 0.985, 0.26, 0.32) // outboard shoulder, across the narrow groove
  slot(0.20, 0.265, 0.68, 0.335, 0.26, 0.25) // ribs
  slot(0.10, 0.447, 0.58, 0.515, 0.26, 0.25)
  slot(0.62, 0.500, 1.02, 0.566, 0.20, 0.75)
  slot(0.45, 0.622, 0.75, 0.655, 0.16, 0.3)
  slot(0.80, 0.19, 1.45, 0.66, 0.035, 0.5, '#6a6a6a') // sipe
  for (const [x, width] of GROOVES) {
    ctx.fillStyle = '#3a3a3a'
    ctx.fillRect(0, ((x - width / 2 + 0.0006) / (2 * TREAD) + 0.5) * h, w, (width - 0.0012) / (2 * TREAD) * h)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.flipY = false
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  return texture
}

// Returns the two switches: spacers(on, model) & tires(on). model = the loaded spacer.
export function setupWheels({ carRoot, renderer }) {
  let corners = null
  const fitted = { spacers: false, tires: false }

  // Run by the first switch used, while everything still sits where the car's own files put it
  function findCorners() {
    corners = CORNERS.map(({ wheel, disc, studs, side }) => {
      const pivot = carRoot.getObjectByName(wheel)
      const tires = []
      pivot.traverse(mesh => {
        if (!mesh.isMesh || !mesh.name.startsWith('tire_')) return
        // Into the mesh's own space: it was moved out of scene.gltf, which is in centimetres
        mesh.updateMatrix()
        const own = new THREE.Matrix4().copy(mesh.matrix).invert().multiply(new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI))
        tires.push({ mesh, own, stock: mesh.geometry })
      })
      const corner = { name: wheel.slice(6, 8), pivot, side, tires, disc: carRoot.getObjectByName(disc), studs: studs && carRoot.getObjectByName(studs), moved: new Set() }
      for (const { mesh } of tires) mesh.onBeforeRender = () => settle(corner)
      return corner
    })
  }

  function settle(corner) {
    if (fitted.spacers) {
      for (const child of corner.pivot.children) { // the alloys can arrive late
        if (corner.moved.has(child)) continue
        corner.moved.add(child)
        child.position.x += corner.side * THICKNESS
      }
    }
    if (fitted.tires) { // pressed flat only while it carries the car
      const loaded = carRoot.position.y < 0.002 && Math.abs(corner.pivot.position.x) < HUB_X + 0.001
      for (const tire of corner.tires) tire.mesh.geometry = loaded ? tire.standing : tire.round
    }
  }

  // The spacer sits on the brake disc, so it stays there when the wheel comes off & leaves with the disc
  function placeSpacer({ name, pivot, side, disc }, spacer) {
    const ring = spacer.clone()
    ring.name = `wheel_spacer_${name}`
    ring.material = spacer.material.clone()
    ring.castShadow = ring.receiveShadow = true
    if (side < 0) ring.rotation.y += Math.PI
    if (!disc) {
      ring.position.copy(pivot.position) // the right wheels never move
      carRoot.add(ring)
      return ring
    }
    const faded = disc.children.find(child => child.isMesh)
    ring.onBeforeRender = () => {
      const { opacity, transparent, depthWrite } = faded?.material ?? {}
      if (faded && ring.material.opacity !== opacity) Object.assign(ring.material, { opacity, transparent, depthWrite, needsUpdate: true })
    }
    disc.add(ring)
    return ring
  }

  function spacers(on, model) {
    if (on === fitted.spacers) return
    if (!corners) findCorners()
    fitted.spacers = on
    for (const corner of corners) {
      corner.ring ??= placeSpacer(corner, model.getObjectByProperty('isMesh', true))
      corner.ring.visible = on
      if (corner.studs) corner.studs.scale.x = on ? 1 + THICKNESS / 0.0383 : 1 // the kit's longer studs
      if (on) settle(corner)
      else {
        for (const child of corner.moved) child.position.x -= corner.side * THICKNESS
        corner.moved.clear()
      }
    }
  }

  let tread = null
  let bump = null
  function makeTires() {
    tread = createTreadTexture(renderer)
    bump = tread.clone()
    bump.colorSpace = THREE.NoColorSpace
    const round = createTire(false)
    const standing = createTire(true)
    for (const { tires } of corners) {
      for (const tire of tires) {
        tire.round = round.clone().applyMatrix4(tire.own)
        tire.standing = standing.clone().applyMatrix4(tire.own)
      }
    }
  }

  function tires(on) {
    if (on === fitted.tires) return
    if (!corners) findCorners()
    if (!tread) makeTires()
    fitted.tires = on
    for (const corner of corners) {
      if (on) settle(corner)
      for (const { mesh, stock } of corner.tires) {
        if (!on) mesh.geometry = stock
        Object.assign(mesh.material, { map: on ? tread : null, bumpMap: on ? bump : null, bumpScale: 3, needsUpdate: true })
      }
    }
  }

  return { spacers, tires }
}
