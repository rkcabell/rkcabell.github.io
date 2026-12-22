// Shapes shared by the steering wheel, the dash controls and the kick plates. All are built facing the viewer:
// x = right, y = up, z = towards the viewer. Every geometry comes back without an index, ready to be merged.
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// Rounds off the shading across any edge that bends by less than `crease` radians. toCreasedNormals treats points
// within a hundredth of a unit as one, so the shape is worked on in millimetres.
export function smoothed(geometry, crease) {
  return toCreasedNormals(geometry.scale(1000, 1000, 1000), crease).scale(0.001, 0.001, 0.001)
}

// Closed outline from [x, y, corner radius] points
export function rounded(points, PathType = THREE.Shape) {
  const path = new PathType()
  const corner = new THREE.Vector2()
  const towards = (from, to, r) => {
    const d = new THREE.Vector2(to[0] - from[0], to[1] - from[1])
    const length = d.length()
    return d.multiplyScalar(Math.min(r, length * 0.49) / length).add(corner.set(from[0], from[1]))
  }
  points.forEach((point, i) => {
    const before = points[(i + points.length - 1) % points.length]
    const after = points[(i + 1) % points.length]
    const r = point[2] ?? 0.002
    const enter = towards(point, before, r)
    const leave = towards(point, after, r)
    if (i) path.lineTo(enter.x, enter.y)
    else path.moveTo(enter.x, enter.y)
    path.quadraticCurveTo(point[0], point[1], leave.x, leave.y)
  })
  path.closePath()
  return path
}
export const flip = points => points.map(([x, y, r]) => [-x, y, r]).reverse()
export const symmetrical = half => [...half, ...flip(half)]

const CURVE_STEPS = 7 // points to a rounded corner

// Closed outline moved sideways by `distance`, to the left of its direction of travel
function moved(points, distance) {
  return points.map((point, i) => {
    const before = points[(i + points.length - 1) % points.length]
    const after = points[(i + 1) % points.length]
    const a = new THREE.Vector2(before.y - point.y, point.x - before.x).normalize()
    const b = new THREE.Vector2(point.y - after.y, after.x - point.x).normalize()
    const reach = distance / (1 + a.dot(b)) // corners move further than straights
    return a.add(b).multiplyScalar(reach).add(point)
  })
}

// The flat front of a plate, inside its rolled edge. ExtrudeGeometry cuts it into triangles before it draws the outline
// in by the width of the edge, which leaves folded triangles across the corners; this cuts up the finished outline.
// `crown` leans the normals outwards, which gives satin metal the soft change of light a slightly domed face has.
function plateFront(outline, holes, edge, z, crown, middle, size) {
  const outer = moved(outline, edge)
  const inner = holes.map(hole => moved(hole, edge))
  const points = [outer, ...inner].flat()
  const position = []
  const normal = []
  const uv = []
  const n = new THREE.Vector3()
  for (const face of THREE.ShapeUtils.triangulateShape(outer, inner)) {
    if (THREE.ShapeUtils.area(face.map(i => points[i])) < 0) face.reverse()
    for (const { x, y } of face.map(i => points[i])) {
      n.set(((x - middle.x) / size.x) * crown, ((y - middle.y) / size.y) * crown, 1).normalize()
      position.push(x, y, z)
      normal.push(n.x, n.y, n.z)
      uv.push(x, y)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return geo
}

// Plate between two depths with rolled edges
export function plate(shape, back, front, { edge = 0.0012, crown = 0, segments = 4 } = {}) {
  // Outline anticlockwise & holes clockwise, so metal is always on the left. ExtrudeGeometry rolls the edge of a hole
  // the wrong way if they run in the same direction.
  const wound = (points, clockwise) => {
    const open = points[0].distanceTo(points[points.length - 1]) < 1e-7 ? points.slice(0, -1) : points
    return THREE.ShapeUtils.isClockWise(open) === clockwise ? open : open.slice().reverse()
  }
  const sampled = shape.extractPoints(CURVE_STEPS)
  const outline = wound(sampled.shape, false)
  const holes = sampled.holes.map(hole => wound(hole, true))
  const polygon = new THREE.Shape(outline)
  polygon.holes = holes.map(hole => new THREE.Path(hole))
  const raw = new THREE.ExtrudeGeometry(polygon, {
    depth: front - back - edge * 2, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: segments
  })
  raw.translate(0, 0, back + edge)
  raw.computeBoundingBox()
  const middle = raw.boundingBox.getCenter(new THREE.Vector3())
  const size = raw.boundingBox.getSize(new THREE.Vector3())
  const cut = (from, to) => {
    const piece = new THREE.BufferGeometry()
    for (const name of ['position', 'normal', 'uv']) {
      const { array, itemSize } = raw.attributes[name]
      piece.setAttribute(name, new THREE.BufferAttribute(array.slice(from * itemSize, to * itemSize), itemSize))
    }
    return piece
  }
  // Extruded shapes hold the back first, then the front, then the sides
  const flats = raw.groups[0].count
  return mergeGeometries([cut(0, flats / 2), plateFront(outline, holes, edge, front, crown, middle, size), smoothed(cut(flats, raw.attributes.position.count), 0.7)])
}

// Skin through a stack of closed outlines, each an array of [x, y] with the same number of points, at depth z.
// With `run`, the distance along the skin from its centre, the UVs lay a texture out flat from there.
export function loft(rings) {
  const count = rings[0].points.length
  const position = []
  const uv = []
  const index = []
  rings.forEach(({ points, z, run }, r) => {
    for (let i = 0; i <= count; i++) {
      const [x, y] = points[i % count]
      position.push(x, y, z)
      const reach = run / Math.hypot(x, y) / 0.05
      uv.push(...(run ? [x * reach, y * reach] : [i / count, r / (rings.length - 1)]))
      if (r === rings.length - 1 || i === count) continue
      const at = r * (count + 1) + i
      index.push(at, at + 1, at + count + 1, at + 1, at + count + 2, at + count + 1)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  // Same normal on both sides of the join
  const { normal } = geo.attributes
  const n = new THREE.Vector3()
  const m = new THREE.Vector3()
  for (let r = 0; r < rings.length; r++) {
    const first = r * (count + 1)
    n.fromBufferAttribute(normal, first).add(m.fromBufferAttribute(normal, first + count)).normalize()
    normal.setXYZ(first, n.x, n.y, n.z)
    normal.setXYZ(first + count, n.x, n.y, n.z)
  }
  return geo.toNonIndexed()
}
// Square with bulging sides (n = 2 is an ellipse)
export function bulging(a, b, n, count = 96) {
  return Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2
    const c = Math.cos(t)
    const s = Math.sin(t)
    return [a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n)]
  })
}
export const circle = r => bulging(r, r, 2)

// Turned part from a half section of [radius, z] or [radius, z, share of the ribbing], listed up the outside, across
// the front and down the inside. `ribs` are narrow grooves cut `depth` deep, as on a grip.
export function turned(section, { ribs = 0, depth = 0, around = ribs ? ribs * 8 : 96 } = {}) {
  return loft(section.map(([r, z, share = 0]) => ({
    z,
    points: Array.from({ length: around }, (_, i) => {
      const t = (i / around) * Math.PI * 2
      const radius = r - depth * share * Math.max(0, Math.cos(t * ribs)) ** 3
      return [Math.cos(t) * radius, Math.sin(t) * radius]
    })
  })))
}
