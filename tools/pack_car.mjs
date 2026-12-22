// Packs assets/models/car/scene.gltf + scene.bin (51 MB) into scene_packed.glb, which is what the page loads.
//
//   npm install --no-save meshoptimizer
//   node tools/pack_car.mjs
//
// Names, order & float data stay as they were, because the viewer's scripts look meshes up by name & read
// their vertices. Positions are rounded to a few hundredths of a millimetre.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'

const FOLDER = new URL('../assets/models/car/', import.meta.url)
const BITS = { POSITION: 18, NORMAL: 11, TEXCOORD_0: 15 }

await MeshoptEncoder.ready
const gltf = JSON.parse(readFileSync(new URL('scene.gltf', FOLDER), 'utf8'))
const bin = readFileSync(new URL('scene.bin', FOLDER))

// Which buffer views hold triangles
const kinds = gltf.bufferViews.map(() => new Set())
for (const { primitives } of gltf.meshes) {
  for (const { attributes, indices } of primitives) {
    kinds[gltf.accessors[indices].bufferView].add('index')
    for (const [name, accessor] of Object.entries(attributes)) kinds[gltf.accessors[accessor].bufferView].add(name)
  }
}

const packed = []
let packedLength = 0
let plainLength = 0
function add(source, attributes, count, stride, mode, filter) {
  const bytes = MeshoptEncoder.encodeGltfBuffer(source, count, stride, mode)
  const view = {
    buffer: 1,
    byteOffset: plainLength,
    byteLength: count * stride,
    ...attributes,
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: packedLength, byteLength: bytes.length, byteStride: stride, count, mode, ...(filter && { filter }) } }
  }
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4)
  padded.set(bytes)
  packed.push(padded)
  packedLength += padded.length
  plainLength += count * stride
  return view
}

const views = []
gltf.accessors.forEach(accessor => {
  const old = gltf.bufferViews[accessor.bufferView]
  const names = [...kinds[accessor.bufferView]]
  const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[accessor.type]
  if (![5125, 5126].includes(accessor.componentType)) throw new Error('expected 32-bit data')
  const stride = size * 4
  if ((old.byteStride ?? stride) !== stride) throw new Error('expected tightly packed data')
  const from = (old.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
  const bytes = new Uint8Array(bin.subarray(from, from + accessor.count * stride)) // a copy, so it is aligned
  delete accessor.byteOffset
  accessor.bufferView = views.length
  if (names.includes('index')) {
    views.push(add(bytes, { target: 34963 }, accessor.count, stride, 'TRIANGLES'))
    return
  }
  // Positions & normals share a view, so ask the meshes which this is
  const name = kindOf(gltf.accessors.indexOf(accessor))
  const filtered = MeshoptEncoder.encodeFilterExp(new Float32Array(bytes.buffer), accessor.count, stride, BITS[name])
  views.push(add(filtered, { byteStride: stride, target: 34962 }, accessor.count, stride, 'ATTRIBUTES', 'EXPONENTIAL'))
})

function kindOf(index) {
  for (const { primitives } of gltf.meshes) {
    for (const { attributes } of primitives) {
      for (const [name, accessor] of Object.entries(attributes)) if (accessor === index) return name
    }
  }
  throw new Error(`accessor ${index} is not used`)
}

gltf.bufferViews = views
gltf.buffers = [{ byteLength: packedLength }, { byteLength: plainLength, extensions: { EXT_meshopt_compression: { fallback: true } } }]
gltf.extensionsUsed = gltf.extensionsRequired = ['EXT_meshopt_compression']

const json = Buffer.from(JSON.stringify(gltf))
const jsonPadded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, ' ')])
const chunk = (type, data) => {
  const head = Buffer.alloc(8)
  head.writeUInt32LE(data.length, 0)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, data])
}
const body = Buffer.concat([chunk('JSON', jsonPadded), chunk('BIN\0', Buffer.concat(packed))])
const header = Buffer.alloc(12)
header.write('glTF', 0, 'latin1')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(12 + body.length, 8)
writeFileSync(new URL('scene_packed.glb', FOLDER), Buffer.concat([header, body]))
console.log(`scene_packed.glb: ${((12 + body.length) / 1e6).toFixed(1)} MB, was ${((bin.length + 389418) / 1e6).toFixed(1)} MB`)
