// Surface grain for the cabin, worked out as height fields and turned into normal maps.
//
// A bump map is worked out from neighbouring screen pixels, so close up it breaks into blocks. A normal
// map stays smooth at any distance, which matters here because the driver's seat view is so near.
// Every field is a square Float32Array of heights from 0 to 1 that repeats without a seam. The random
// numbers are seeded, so the cabin looks the same on each visit.
import * as THREE from 'three'

function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (from, to, v) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// Hide or moulded grain: rounded pebbles, `cells` to a side, with creases where they meet.
// `crease` is the width of the creases as a share of a pebble; `uneven` how much the pebbles differ in height.
export function pebbles({ size = 512, cells, crease = 0.35, uneven = 0.35, seed = 1 }) {
  const random = randomFrom(seed)
  const px = new Float32Array(cells * cells)
  const py = new Float32Array(cells * cells)
  const tall = new Float32Array(cells * cells)
  for (let i = 0; i < px.length; i++) {
    px[i] = 0.12 + random() * 0.76
    py[i] = 0.12 + random() * 0.76
    tall[i] = 1 - random() * uneven
  }
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const v = (y / size) * cells
    const row = Math.floor(v)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells
      const col = Math.floor(u)
      let first = 9
      let second = 9
      let owner = 0
      for (let r = row - 1; r <= row + 1; r++) {
        for (let c = col - 1; c <= col + 1; c++) {
          const i = ((r + cells) % cells) * cells + ((c + cells) % cells)
          const dx = c + px[i] - u
          const dy = r + py[i] - v
          const d = dx * dx + dy * dy // squared until the nearest two are known
          if (d < first) {
            second = first
            first = d
            owner = i
          } else if (d < second) second = d
        }
      }
      const edge = smooth(0, crease, Math.sqrt(second) - Math.sqrt(first))
      out[y * size + x] = edge * tall[owner] * (1 - 0.35 * first)
    }
  }
  return out
}

// Punched holes in staggered rows, cut into a finished field
export function punch(field, { size = 512, rows, cols, radius }) {
  const out = field.slice()
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cx = ((col + (row % 2) / 2 + 0.25) / cols) * size
      const cy = ((row + 0.5) / rows) * size
      const reach = Math.ceil(radius * 1.8)
      for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
        for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
          const i = ((y + size) % size) * size + ((x + size) % size)
          const d = Math.hypot(x - cx, y - cy) / radius
          out[i] = out[i] * smooth(0.95, 1.7, d) + (smooth(0.75, 1.7, d) - 1) * 0.5
        }
      }
    }
  }
  return out
}

// Carbon fibre, `tows` flat ribbons each way, each going over two and under two
export function twill({ size = 256, tows = 8 } = {}) {
  const out = new Float32Array(size * size)
  const width = size / tows
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const over = isWarp(Math.floor(y / width), Math.floor(x / width))
      const across = ((over ? x : y) % width) / width
      out[y * size + x] = Math.sin(Math.PI * across) ** 0.5 * (over ? 1 : 0.8)
    }
  }
  return out
}
export const isWarp = (row, col) => (row + col) % 4 < 2

function texture(data, width, height, anisotropy) {
  const tex = new THREE.DataTexture(data, width, height)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = anisotropy
  tex.needsUpdate = true
  return tex
}

// `depth` is the height of the field in pixels
export function normalMap(field, { width = 512, height = width, depth = 4, anisotropy = 8 } = {}) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const row = y * width
    const up = ((y + 1) % height) * width
    const down = ((y + height - 1) % height) * width
    for (let x = 0; x < width; x++) {
      const left = x ? x - 1 : width - 1
      const right = x === width - 1 ? 0 : x + 1
      const nx = (field[row + left] - field[row + right]) * depth * 0.5
      const ny = (field[down + x] - field[up + x]) * depth * 0.5
      const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1)
      const i = (row + x) * 4
      data[i] = 127.5 + nx * k
      data[i + 1] = 127.5 + ny * k
      data[i + 2] = 127.5 + k
      data[i + 3] = 255
    }
  }
  return texture(data, width, height, anisotropy)
}

// Creases dull, crowns polished by use. Multiplies the material's own roughness.
export function roughnessMap(field, { size = 512, crease = 1, crown = 0.8, anisotropy = 8 } = {}) {
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < field.length; i++) {
    const value = 255 * (crease + (crown - crease) * Math.min(1, Math.max(0, field[i])))
    data.fill(value, i * 4, i * 4 + 3)
    data[i * 4 + 3] = 255
  }
  return texture(data, size, size, anisotropy)
}

// The field as a grey picture, to use as a brush in painted textures
export function toCanvas(field, size = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  for (let i = 0; i < field.length; i++) {
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 255 * field[i]
    image.data[i * 4 + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

// A painted grey height picture as a field. Pictures are stored top row first, textures bottom row first.
export function fromCanvas(canvas) {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
  const field = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) field[(height - 1 - y) * width + x] = data[(y * width + x) * 4] / 255
  }
  return field
}
