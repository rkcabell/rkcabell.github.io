// Turn signals: the silver ring in each tail lamp, the amber bulbs in the front bumper, & their blinking.
// carmodel.js dresses the lamps as they load & calls update() every frame; the buttons are in carmenu.js.
import * as THREE from 'three'

const BEAT = 700 // ms from one flash to the next, about 85 a minute
const LIT = 370 // ms of it that the bulbs are on
const WARM = 70 // ms for a bulb to come up
const COOL = 110 // & to go out
const AMBER = new THREE.Color(0xff7a10)

// The silver tray in the tail lamp (metres, on the car's left; the right one is its mirror image)
const TRAY = { x: 0.478, y: 0.688, w: 0.250, h: 0.080 }
// The bulbs behind it, as scene.gltf places them (its headlight_rear_LED02)
const BULBS = [
  [0.709, 0.707], [0.674, 0.704], [0.635, 0.702], [0.596, 0.702], [0.558, 0.702], [0.522, 0.707],
  [0.506, 0.738], [0.533, 0.752], [0.571, 0.754], [0.609, 0.755], [0.647, 0.754], [0.683, 0.752]
]
const FRONT_BULB = { x: 0.656, y: 0.44, reach: 0.055 }

export function createSignals({ tailLights }) {
  let mode = 'off'
  let started = 0
  let last = 0
  const sides = {}
  for (const side of ['left', 'right']) {
    const light = tailLights[side] // the lamp's own red glow on the bodywork, which turns amber with the signal
    sides[side] = { level: 0, bulbs: [], light, red: light.color.clone(), rest: light.intensity }
  }
  const flashes = side => mode === side || mode === 'hazard'

  function show({ level, bulbs, light, red, rest }) {
    for (const { material, off, on } of bulbs) material.emissiveIntensity = off + (on - off) * level
    light.color.lerpColors(red, AMBER, level)
    light.intensity = rest + 0.35 * level
  }
  const addBulb = (side, material, on) => sides[side].bulbs.push({ material, off: material.emissiveIntensity, on })

  return {
    mode: () => mode,
    lit: side => sides[side].level > 0.5,
    // 'left', 'right' or 'hazard'; the one already on switches it off, as does 'off'
    press(wanted) {
      mode = wanted === mode ? 'off' : wanted
      started = performance.now()
    },
    update(now) {
      const passed = Math.max(0, now - last)
      last = now
      const on = Math.max(0, now - started) % BEAT < LIT
      for (const [name, side] of Object.entries(sides)) {
        const goal = on && flashes(name) ? 1 : 0
        if (side.level === goal) continue
        side.level = goal ? Math.min(1, side.level + passed / WARM) : Math.max(0, side.level - passed / COOL)
        show(side)
      }
    },

    // scene.gltf's tail lamps have the ring's silver tray & a clear cover over it
    dressTail({ carRoot, tray, cover, clearGlass, envMap }) {
      cover.material = clearGlass
      cover.castShadow = false
      const { map, emissiveMap } = trayTextures()
      const silver = () => new THREE.MeshStandardMaterial({
        name: 'signal_tray', map, metalness: 1, roughness: 0.12, flatShading: true, envMap, envMapIntensity: 1.3,
        emissive: 0xffffff, emissiveMap, emissiveIntensity: 0, side: THREE.DoubleSide
      })
      splitSides(tray, carRoot)
      tray.material = [silver(), silver()]
      addBulb('left', tray.material[0], 2.6)
      addBulb('right', tray.material[1], 2.6)
    },

    // The bumper's signals (corner_lights.glb), once they have their finishes
    dressFront(root) {
      const glow = frontGlowTexture()
      const own = { left: new Map(), right: new Map() }
      root.traverse(mesh => {
        const [, part, letter] = /^cl_signal_(bulb|mirror).*_([lr])$/.exec(mesh.name) ?? []
        if (!mesh.isMesh || !part) return
        const side = letter === 'l' ? 'left' : 'right'
        if (!own[side].has(part)) {
          const material = mesh.material.clone()
          if (part === 'mirror') Object.assign(material, { emissive: new THREE.Color(0xffffff), emissiveMap: glow, emissiveIntensity: 0 })
          own[side].set(part, material)
          addBulb(side, material, part === 'bulb' ? 9 : 2.6)
        }
        mesh.material = own[side].get(part)
        if (part === 'mirror') {
          setUVs(mesh, (x, y) => [(Math.abs(x) - FRONT_BULB.x) / FRONT_BULB.reach / 2 + 0.5, (y - FRONT_BULB.y) / FRONT_BULB.reach / 2 + 0.5])
        }
      })
    }
  }
}

function setUVs(mesh, at, matrix = new THREE.Matrix4()) {
  const { position } = mesh.geometry.attributes
  const uv = new Float32Array(position.count * 2)
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(matrix)
    uv.set(at(p.x, p.y), i * 2)
  }
  mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

// One mesh holds both lamps' trays: gives each its own material, & lays the textures over them
function splitSides(mesh, carRoot) {
  mesh.geometry = mesh.geometry.clone()
  mesh.updateWorldMatrix(true, false)
  carRoot.updateWorldMatrix(true, false)
  const toCar = carRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  setUVs(mesh, (x, y) => [(Math.abs(x) - TRAY.x) / TRAY.w, (y - TRAY.y) / TRAY.h], toCar)
  const { index, attributes: { position } } = mesh.geometry
  const triangles = [[], []]
  const p = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    const right = p.fromBufferAttribute(position, index.getX(i)).applyMatrix4(toCar).x < 0
    triangles[Number(right)].push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  }
  mesh.geometry.setIndex(triangles.flat())
  mesh.geometry.clearGroups()
  mesh.geometry.addGroup(0, triangles[0].length, 0)
  mesh.geometry.addGroup(triangles[0].length, triangles[1].length, 1)
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function spot(ctx, x, y, radius, stops) {
  const fade = ctx.createRadialGradient(x, y, 0, x, y, radius)
  for (const [at, colour] of stops) fade.addColorStop(at, colour)
  ctx.fillStyle = fade
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

// Silver with fine flutes across the ring & a hint of the amber bulbs; & the same bulbs lit
function trayTextures() {
  const W = 1024
  const H = 328
  const bulbs = BULBS.map(([x, y]) => [(x - TRAY.x) / TRAY.w * W, (1 - (y - TRAY.y) / TRAY.h) * H])
  const map = canvasTexture(W, H, ctx => {
    ctx.fillStyle = '#eef1f5'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#6f7580'
    const end = 0.13 * W
    for (let x = end; x < W - end; x += 9) ctx.fillRect(x, 0, 3, H)
    for (let y = 0; y < H; y += 9) {
      ctx.fillRect(0, y, end, 3)
      ctx.fillRect(W - end, y, end, 3)
    }
    for (const [x, y] of bulbs) spot(ctx, x, y, 30, [[0, 'rgba(255,140,30,0.55)'], [0.5, 'rgba(255,150,50,0.25)'], [1, 'rgba(255,150,50,0)']])
  })
  const emissiveMap = canvasTexture(W, H, ctx => {
    ctx.fillStyle = '#8c2000'
    ctx.fillRect(0, 0, W, H)
    for (const [x, y] of bulbs) spot(ctx, x, y, 74, [[0, '#ff8a14'], [0.25, '#ff5a00'], [1, 'rgba(255,90,0,0)']])
  })
  return { map, emissiveMap }
}

function frontGlowTexture() {
  return canvasTexture(128, 128, ctx => {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, 128, 128)
    spot(ctx, 64, 64, 64, [[0, '#ffa030'], [0.3, '#ff7a08'], [0.98, '#000000']])
  })
}
