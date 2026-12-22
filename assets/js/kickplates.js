// Kick plates on both door sills: satin carbon fibre with the Abarth shield, the name and a pair of thin lines
// running out to each end. Graphics follow the plates the owner picked; the shape follows this car's sills.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { twill, isWarp, normalMap } from './cabintextures.js'

const PLATE = { length: 0.600, width: 0.064, x: 0.738, z: -0.130, corner: 0.009, lift: 0.0016 } // metres
const WEAVE = 0.0128 // metres to one repeat of the weave
const TOWS = 8

function weaveTile() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  const w = 256 / TOWS
  for (let row = 0; row < TOWS; row++) {
    for (let col = 0; col < TOWS; col++) {
      // Counted from the bottom, like the relief in twill()
      const warp = isWarp(TOWS - 1 - row, col)
      const x = col * w
      const y = row * w
      const shade = warp ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + w)
      const [edge, middle] = warp ? ['#131417', '#34373d'] : ['#08090a', '#17191c']
      shade.addColorStop(0, edge)
      shade.addColorStop(0.5, middle)
      shade.addColorStop(1, edge)
      ctx.fillStyle = shade
      ctx.fillRect(x, y, w, w)
    }
  }
  return canvas
}

function painter(paintShield) {
  const tile = weaveTile()
  return (ctx, W, H) => {
    const mm = W / (PLATE.length * 1000)
    const weave = ctx.createPattern(tile, 'repeat')
    weave.setTransform(new DOMMatrix().scale((WEAVE * 1000 * mm) / tile.width))
    ctx.fillStyle = weave
    ctx.fillRect(0, 0, W, H)
    const middle = H / 2
    // Each pair is stepped, one line starting & ending further out than the other
    ctx.fillStyle = '#f4f5f7'
    for (const x of [24, 416]) {
      ctx.fillRect(x * mm, middle - 4.6 * mm, 148 * mm, 1.7 * mm)
      ctx.fillRect((x + 12) * mm, middle + 2.9 * mm, 148 * mm, 1.7 * mm)
    }
    paintShield(ctx, 196 * mm, middle - 24 * mm, 45 * mm, 48 * mm)
    ctx.font = `900 ${29 * mm}px "Arial Black", "Segoe UI", sans-serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#ffffff'
    ctx.save()
    ctx.translate(252 * mm, middle + 10.4 * mm)
    ctx.scale((150 * mm) / ctx.measureText('ABARTH').width, 1)
    ctx.fillText('ABARTH', 0, 0)
    ctx.restore()
  }
}

// Lies on the sill, whose height is measured with rays. u runs from left to right for someone standing outside
// that door & v runs in towards the seat, so the name reads the right way round on both sides.
function plateGeometry(side, sill, toWorld) {
  const { length, width, corner, lift } = PLATE
  const ray = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0).transformDirection(toWorld)
  const toCar = toWorld.clone().invert()
  const heightAt = (x, z) => {
    ray.set(new THREE.Vector3(x, 0.5, z).applyMatrix4(toWorld), down)
    const hit = ray.intersectObject(sill, false)[0]
    return hit ? hit.point.applyMatrix4(toCar).y : null
  }
  // Along the plate, closer together round the corners; the first and last of each are the edge folded down
  const ends = [0, 0.03, 0.12, 0.27, 0.47, 0.72, 1].map(f => f * corner)
  const alongs = [0, ...ends, ...Array.from({ length: 39 }, (_, i) => corner + ((i + 1) / 40) * (length - corner * 2)), ...ends.map(d => length - d).reverse(), length]
  const acrosses = [0, 0, 0.02, 0.08, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.92, 0.98, 1, 1]
  const position = []
  const uv = []
  const index = []
  alongs.forEach((d, i) => {
    const fromEnd = Math.min(d, length - d)
    const half = width / 2 - corner + Math.sqrt(corner ** 2 - Math.max(0, corner - fromEnd) ** 2)
    acrosses.forEach((f, k) => {
      const v = (f - 0.5) * 2 * half
      const x = side * (PLATE.x - v)
      const z = PLATE.z - side * (d - length / 2)
      const edge = i === 0 || i === alongs.length - 1 || k === 0 || k === acrosses.length - 1
      position.push(x, heightAt(x, z) + (edge ? 0 : lift), z)
      uv.push(d / length, v / width + 0.5)
      if (i === alongs.length - 1 || k === acrosses.length - 1) return
      const at = i * acrosses.length + k
      const next = at + acrosses.length
      index.push(at, next, at + 1, at + 1, next, next + 1)
    })
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// sill: the mesh of both sills. toWorld: from car coordinates to the world.
// printed(w, h, paint, options), withScorpion(mesh) & paintShield(ctx, x, y, w, h) come from carinterior.js
export function buildKickPlates({ sill, toWorld, printed, withScorpion, paintShield, envMap, anisotropy }) {
  const plates = withScorpion(printed(PLATE.length, PLATE.width, painter(paintShield), {
    geometry: mergeGeometries([1, -1].map(side => plateGeometry(side, sill, toWorld))),
    size: 4096,
    glow: 0.10,
    coat: 0.35
  }))
  const { material } = plates
  material.name = 'kick_plate_carbon'
  material.metalness = 0.15
  material.roughness = 0.5
  material.clearcoatRoughness = 0.45 // any smoother & a studio light tube blots out the lettering
  material.normalMap = normalMap(twill({ tows: TOWS }), { width: 256, depth: 5, anisotropy })
  material.normalMap.repeat.set(PLATE.length / WEAVE, PLATE.width / WEAVE)
  material.normalScale.setScalar(0.5)
  material.envMap = envMap
  material.envMapIntensity = 0.35
  plates.name = 'kick_plates'
  plates.castShadow = true
  plates.receiveShadow = true
  return plates
}
