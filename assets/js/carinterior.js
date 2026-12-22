// Cabin detail for the 124 Spider Abarth. Called by carmodel.js once scene.gltf is in the scene.
// carExterior = the scene.gltf group (geometry in cm, already placed); add new parts to carRoot (metres).
//
// This car: automatic, black leather seats with ribbed suede centres and red stitching, Bose
// (headrest and door speakers), Abarth shield on the steering wheel.
// Also adds the "Open Doors" and "Driver's Seat" buttons, the folding seats, the storage
// compartments and the movable cupholder, and what happens when each is clicked.
// Reference: owner's manual p.11-12, p.77, p.158, p.163 and photos of a 2017 US-market Abarth.
//
// Car coordinates: x = left/driver, y = up from ground, z = front.
import * as THREE from 'three'
import { buildDoorShell, poseLinks } from './doorshell.js'

const GLB_PARTS = ['dash', 'wheel', 'console', 'doors', 'jambs', 'storage']
const GLB_VERSION = 13 // raise after rebuilding any interior_*.glb so browsers fetch it again

// scene.gltf meshes that the modelled parts replace
const REPLACED_MESHES = new Set([
  'interior_steering_wheel_part05_interior_second_0',
  'interior_display_interior_second_0',
  'interior_handle01_interior_second_0',
  'interior_handle02_interior_second_0'
])

const RED_THREAD = '#c4262d'
const SEAT_CENTRE_X = 0.3435
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function setupInterior({ carRoot, carExterior, loader, renderer, rubyEnvMap, lensEnvMap }) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const cabin = new THREE.Group()
  cabin.name = 'interior_detail'
  carRoot.add(cabin)

  // ==========================================================================
  // Texture helpers
  // ==========================================================================
  function makeCanvas(w, h = w) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    return [canvas, canvas.getContext('2d')]
  }

  function toTexture(canvas, { srgb = false, repeat = false } = {}) {
    const tex = new THREE.CanvasTexture(canvas)
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace
    if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = anisotropy
    return tex
  }

  // Draw `count` marks at random spots, repeated across the edges so the tile has no seam
  function scatter(ctx, size, count, reach, draw) {
    for (let i = 0; i < count; i++) {
      const x = Math.random() * size
      const y = Math.random() * size
      const seed = [Math.random(), Math.random(), Math.random()]
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = x + ox
          const py = y + oy
          if (px < -reach || py < -reach || px > size + reach || py > size + reach) continue
          draw(px, py, seed)
        }
      }
    }
  }

  // Pebbled hide: raised cells on a darker ground
  function leatherGrain() {
    const [canvas, ctx] = makeCanvas(256)
    ctx.fillStyle = '#5a5a5a'
    ctx.fillRect(0, 0, 256, 256)
    scatter(ctx, 256, 1500, 8, (x, y, [a, b, c]) => {
      const v = Math.round(120 + a * 90)
      ctx.fillStyle = `rgba(${v},${v},${v},0.6)`
      ctx.beginPath()
      ctx.ellipse(x, y, 2 + b * 3, 1.6 + c * 2.2, a * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    })
    return canvas
  }

  // Moulded plastic: very fine even stipple
  function plasticGrain() {
    const [canvas, ctx] = makeCanvas(256)
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, 256, 256)
    scatter(ctx, 256, 5000, 3, (x, y, [a, b]) => {
      const v = Math.round(70 + a * 130)
      ctx.fillStyle = `rgba(${v},${v},${v},0.5)`
      ctx.beginPath()
      ctx.arc(x, y, 0.8 + b * 1.2, 0, Math.PI * 2)
      ctx.fill()
    })
    return canvas
  }

  function fibres(count, base, length) {
    const [canvas, ctx] = makeCanvas(256)
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 256, 256)
    scatter(ctx, 256, count, 8, (x, y, [a, b, c]) => {
      const v = Math.round(60 + a * 195)
      const len = length * (0.5 + c)
      ctx.strokeStyle = `rgba(${v},${v},${v},0.5)`
      ctx.lineWidth = 0.8 + c * 0.7
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(b * Math.PI) * len, y + Math.sin(b * Math.PI) * len)
      ctx.stroke()
    })
    return canvas
  }

  // Over-under weave for the seat belts
  function weave() {
    const [canvas, ctx] = makeCanvas(64)
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const v = (row + col) % 2 ? 205 : 120
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(col * 8, row * 8, 7, 7)
      }
    }
    return canvas
  }

  const leatherCanvas = leatherGrain()
  const plasticCanvas = plasticGrain()
  const carpetCanvas = fibres(9000, '#8a8a8a', 4)
  const suedeCanvas = fibres(7000, '#8c8c8c', 2)
  const weaveCanvas = weave()
  const tiled = canvas => toTexture(canvas, { repeat: true })
  const tiledColor = canvas => toTexture(canvas, { repeat: true, srgb: true })

  // ==========================================================================
  // Materials
  // ==========================================================================
  const leather = new THREE.MeshPhysicalMaterial({
    name: 'cabin_leather',
    color: 0x1c1c1e,
    roughness: 0.52,
    bumpMap: tiled(leatherCanvas),
    bumpScale: 0.6,
    sheen: 0.25,
    sheenRoughness: 0.5,
    sheenColor: 0x6d7078,
    envMap: rubyEnvMap,
    envMapIntensity: 0.4,
    side: THREE.DoubleSide
  })
  const soft = new THREE.MeshStandardMaterial({
    name: 'cabin_soft_plastic',
    color: 0x1d1d1f,
    roughness: 0.74,
    bumpMap: tiled(leatherCanvas),
    bumpScale: 0.45,
    envMap: rubyEnvMap,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide
  })
  const plastic = new THREE.MeshStandardMaterial({
    name: 'cabin_plastic',
    color: 0x161617,
    roughness: 0.62,
    bumpMap: tiled(plasticCanvas),
    bumpScale: 0.3,
    envMap: rubyEnvMap,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide
  })
  const gloss = new THREE.MeshPhysicalMaterial({
    name: 'cabin_gloss_black',
    color: 0x0a0a0b,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMap: lensEnvMap,
    envMapIntensity: 0.4
  })
  const trim = new THREE.MeshStandardMaterial({
    name: 'cabin_dark_trim',
    color: 0x303236,
    metalness: 0.55,
    roughness: 0.42,
    envMap: rubyEnvMap,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide
  })
  const silver = new THREE.MeshStandardMaterial({
    name: 'cabin_satin_silver',
    color: 0xb4b7bc,
    metalness: 0.68,
    roughness: 0.34,
    envMap: rubyEnvMap,
    envMapIntensity: 0.95
  })
  const chrome = new THREE.MeshStandardMaterial({ name: 'cabin_chrome', color: 0xe4e6e9, metalness: 1, roughness: 0.12, envMap: rubyEnvMap, envMapIntensity: 1 })
  const red = new THREE.MeshStandardMaterial({ name: 'cabin_red', color: 0xb3121a, roughness: 0.45, envMap: rubyEnvMap, envMapIntensity: 0.3 })
  const dark = new THREE.MeshStandardMaterial({ name: 'cabin_recess', color: 0x060607, roughness: 0.95 })
  const carpet = new THREE.MeshStandardMaterial({
    name: 'cabin_carpet',
    color: 0x26262a,
    map: tiledColor(carpetCanvas),
    bumpMap: tiled(carpetCanvas),
    bumpScale: 1.2,
    roughness: 1,
    side: THREE.DoubleSide
  })
  const headliner = new THREE.MeshStandardMaterial({
    name: 'cabin_headliner',
    color: 0x1f1f21,
    roughness: 0.92,
    bumpMap: tiled(plasticCanvas),
    bumpScale: 0.4,
    side: THREE.DoubleSide
  })
  const belt = new THREE.MeshStandardMaterial({
    name: 'belt_webbing',
    color: 0x2b2b2e,
    map: tiledColor(weaveCanvas),
    bumpMap: tiled(weaveCanvas),
    bumpScale: 0.5,
    roughness: 0.8,
    envMap: rubyEnvMap,
    envMapIntensity: 0.2,
    side: THREE.DoubleSide
  })
  const weatherstrip = new THREE.MeshPhysicalMaterial({
    name: 'weatherstrip_rubber',
    color: 0x1b1b1c,
    roughness: 0.8,
    sheen: 0.3,
    sheenRoughness: 0.6,
    sheenColor: 0x7c7f86,
    side: THREE.DoubleSide
  })
  // Pale and glossy like the outer mirrors; a true reflection would mean drawing the car twice
  const mirrorGlass = new THREE.MeshPhysicalMaterial({
    name: 'rear_view_mirror',
    color: 0x66727a,
    metalness: 0.2,
    roughness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMap: rubyEnvMap,
    envMapIntensity: 1
  })
  // Reflections stay visible while the pane itself is almost clear (same idea as the windshield)
  const clearGlass = (name, tint, reflection, roughness) => new THREE.MeshPhysicalMaterial({
    name,
    color: 0x000000,
    roughness,
    envMap: lensEnvMap,
    envMapIntensity: reflection,
    transparent: true,
    opacity: tint,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide
  })
  const quarterGlass = clearGlass('quarter_glass', 0.18, 0.16, 0.08)
  quarterGlass.specularIntensity = 0.35
  const gaugeGlass = clearGlass('gauge_glass', 0.03, 0.5, 0.03)
  const screenGlass = clearGlass('screen_glass', 0.04, 0.15, 0.22)
  // Lean the softbox studio so its rear strip shows in the flat screen from the front seats
  screenGlass.envMapRotation.x = THREE.MathUtils.degToRad(-22)
  const navCard = new THREE.MeshStandardMaterial({ name: 'nav_sd_card', color: 0x14284f, roughness: 0.45, envMap: rubyEnvMap, envMapIntensity: 0.4 })

  // ==========================================================================
  // UV projection in car metres
  // ==========================================================================
  carRoot.updateMatrixWorld(true)
  const carInverse = carRoot.matrixWorld.clone().invert()

  // One texture repeat every `tile` metres along each face's dominant axis. `split(centroid, normal)`
  // may return { group, uv(point) } to send a triangle to another material with its own projection.
  function projectUVs(mesh, tile, split = null) {
    mesh.updateWorldMatrix(true, false)
    const toCar = new THREE.Matrix4().multiplyMatrices(carInverse, mesh.matrixWorld)
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
    const pos = geo.attributes.position
    const uvs = new Float32Array(pos.count * 2)
    const groups = [[], []]
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const e1 = new THREE.Vector3()
    const e2 = new THREE.Vector3()
    const normal = new THREE.Vector3()
    const centroid = new THREE.Vector3()
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(pos, i + k).applyMatrix4(toCar)
      normal.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0])).normalize()
      centroid.copy(p[0]).add(p[1]).add(p[2]).divideScalar(3)
      const special = split ? split(centroid, normal) : null
      const nx = Math.abs(normal.x)
      const ny = Math.abs(normal.y)
      const nz = Math.abs(normal.z)
      for (let k = 0; k < 3; k++) {
        const v = p[k]
        const uv = special
          ? special.uv(v)
          : nx > ny && nx > nz ? [v.z / tile, v.y / tile] : ny > nz ? [v.x / tile, v.z / tile] : [v.x / tile, v.y / tile]
        uvs[(i + k) * 2] = uv[0]
        uvs[(i + k) * 2 + 1] = uv[1]
      }
      groups[special ? 1 : 0].push(i)
    }
    if (split) {
      // Reorder triangles so each material gets one contiguous run
      const order = [...groups[0], ...groups[1]]
      const reorder = (array, size) => {
        const out = new Float32Array(array.length)
        order.forEach((from, to) => out.set(array.subarray(from * size, (from + 3) * size), to * 3 * size))
        return out
      }
      const nor = geo.attributes.normal
      geo.setAttribute('position', new THREE.BufferAttribute(reorder(pos.array, 3), 3))
      geo.setAttribute('normal', new THREE.BufferAttribute(reorder(nor.array, 3), 3))
      geo.setAttribute('uv', new THREE.BufferAttribute(reorder(uvs, 2), 2))
      geo.clearGroups()
      geo.addGroup(0, groups[0].length * 3, 0)
      geo.addGroup(groups[0].length * 3, groups[1].length * 3, 1)
    } else {
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    }
    mesh.geometry = geo
  }

  // ==========================================================================
  // Seats: leather shells with a painted front (ribbed suede centre, seams, red stitching)
  // ==========================================================================
  // Canvas area in metres, measured from the seat centreline
  const BACK = { x0: -0.27, x1: 0.27, v0: 0.28, v1: 1.18, w: 1024, h: 1707 }
  const CUSHION = { x0: -0.27, x1: 0.27, v0: -0.50, v1: 0.12, w: 1024, h: 1176 }

  function paintSeatFace(area, paint) {
    const [colour, c] = makeCanvas(area.w, area.h)
    const [bump, b] = makeCanvas(area.w, area.h)
    const [rough, r] = makeCanvas(area.w, area.h)
    const scale = area.w / (area.x1 - area.x0)
    const X = x => (x - area.x0) * scale
    const Y = v => area.h - (v - area.v0) * scale

    const fillAll = (ctx, style) => {
      ctx.fillStyle = style
      ctx.fillRect(0, 0, area.w, area.h)
    }
    fillAll(c, '#1d1d1f')
    fillAll(b, '#808080')
    const hide = b.createPattern(leatherCanvas, 'repeat')
    hide.setTransform(new DOMMatrix().scale(0.34))
    b.globalAlpha = 0.4
    fillAll(b, hide)
    b.globalAlpha = 1
    fillAll(r, 'rgb(0,135,0)')

    const trace = (ctx, points, close = false) => {
      ctx.beginPath()
      points.forEach(([x, v], i) => (i ? ctx.lineTo(X(x), Y(v)) : ctx.moveTo(X(x), Y(v))))
      if (close) ctx.closePath()
    }
    const seam = points => {
      for (const [ctx, style, width] of [[c, 'rgba(0,0,0,0.75)', 4], [b, '#000000', 7]]) {
        trace(ctx, points)
        ctx.strokeStyle = style
        ctx.lineWidth = width
        ctx.lineJoin = 'round'
        ctx.stroke()
      }
    }
    const stitch = (points, style, width = 3.4) => {
      for (const [ctx, colourStyle] of [[c, style], [b, '#ffffff']]) {
        ctx.save()
        trace(ctx, points)
        ctx.setLineDash([9, 5])
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.strokeStyle = colourStyle
        ctx.lineWidth = width
        ctx.stroke()
        ctx.restore()
      }
    }
    const suede = outline => {
      trace(c, outline, true)
      c.save()
      c.clip()
      fillAll(c, '#19191b')
      c.globalAlpha = 0.16
      fillAll(c, c.createPattern(suedeCanvas, 'repeat'))
      c.restore()
      trace(b, outline, true)
      b.save()
      b.clip()
      fillAll(b, '#8a8a8a')
      b.globalAlpha = 0.25
      fillAll(b, b.createPattern(suedeCanvas, 'repeat'))
      b.restore()
      trace(r, outline, true)
      r.fillStyle = 'rgb(0,240,0)'
      r.fill()
    }
    // A padded rib between two heights, inside a given outline
    const rib = (outline, vA, vB) => {
      const top = Y(vB)
      const bottom = Y(vA)
      const g = b.createLinearGradient(0, top, 0, bottom)
      g.addColorStop(0, '#000000')
      g.addColorStop(0.18, '#a0a0a0')
      g.addColorStop(0.5, '#e8e8e8')
      g.addColorStop(0.82, '#a0a0a0')
      g.addColorStop(1, '#000000')
      const shade = c.createLinearGradient(0, top, 0, bottom)
      shade.addColorStop(0, 'rgba(0,0,0,0.7)')
      shade.addColorStop(0.2, 'rgba(120,122,130,0.05)')
      shade.addColorStop(0.45, 'rgba(140,142,150,0.08)')
      shade.addColorStop(0.85, 'rgba(0,0,0,0.12)')
      shade.addColorStop(1, 'rgba(0,0,0,0.7)')
      for (const [ctx, style] of [[b, g], [c, shade]]) {
        ctx.save()
        trace(ctx, outline, true)
        ctx.clip()
        ctx.fillStyle = style
        ctx.fillRect(0, top, area.w, bottom - top)
        ctx.restore()
      }
    }
    paint({ c, b, r, X, Y, seam, stitch, suede, rib })

    return new THREE.MeshPhysicalMaterial({
      name: 'seat_face',
      map: toTexture(colour, { srgb: true }),
      bumpMap: toTexture(bump),
      bumpScale: 1.6,
      roughnessMap: toTexture(rough),
      roughness: 1,
      sheen: 0.3,
      sheenRoughness: 0.6,
      sheenColor: 0x5a5d64,
      envMap: rubyEnvMap,
      envMapIntensity: 0.35,
      side: THREE.DoubleSide
    })
  }

  const mirrored = half => [...half, ...half.slice().reverse().map(([x, v]) => [-x, v])]
  const bothSides = (half, draw) => {
    draw(half)
    draw(half.map(([x, v]) => [-x, v]))
  }

  const seatBackMat = paintSeatFace(BACK, ({ c, b, X, Y, seam, stitch, suede, rib }) => {
    const insert = mirrored([[0.112, 0.36], [0.115, 0.50], [0.113, 0.62], [0.103, 0.72], [0.088, 0.79], [0.062, 0.828], [0.030, 0.838]])
    suede(insert)
    for (let v = 0.37; v < 0.70; v += 0.052) {
      rib(insert, v, v + 0.040)
      rib(insert, v + 0.040, v + 0.052)
    }
    seam([...insert, insert[0]])
    // Bolster seams run up and over the shoulders; the outer pair is sewn in red
    bothSides([[0.150, 0.36], [0.158, 0.50], [0.156, 0.62], [0.142, 0.74], [0.122, 0.84], [0.106, 0.875]], line => {
      seam(line)
      stitch(line.map(([x, v]) => [x + Math.sign(x) * 0.004, v]), RED_THREAD)
      stitch(line.map(([x, v]) => [x - Math.sign(x) * 0.004, v]), RED_THREAD)
    })
    // Headrest: two seams, with perforated Bose speaker patches outside them
    seam([[-0.20, 0.882], [0.20, 0.882]])
    bothSides([[0.066, 0.884], [0.070, 0.96], [0.062, 1.05], [0.046, 1.14]], line => {
      seam(line)
      stitch(line.map(([x, v]) => [x - Math.sign(x) * 0.004, v]), '#55565a', 2.4)
    })
    for (const side of [-1, 1]) {
      for (let v = 0.90; v < 1.0; v += 0.0055) {
        for (let x = 0.076; x < 0.116; x += 0.0055) {
          const offset = Math.round(v / 0.0055) % 2 ? 0.00275 : 0
          for (const [ctx, style] of [[c, '#050505'], [b, '#000000']]) {
            ctx.fillStyle = style
            ctx.beginPath()
            ctx.arc(X(side * (x + offset)), Y(v), 2.5, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
    }
    // Debossed name on the plain panel above the ribs
    for (const [ctx, style] of [[c, 'rgba(0,0,0,0.6)'], [b, '#101010']]) {
      ctx.fillStyle = style
      ctx.font = '900 52px "Arial Black", "Segoe UI", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('ABARTH', X(0), Y(0.765))
    }
  })

  const seatCushionMat = paintSeatFace(CUSHION, ({ seam, stitch, suede, rib }) => {
    const insert = mirrored([[0.118, -0.46], [0.124, -0.25], [0.132, -0.05], [0.136, 0.10]])
    suede(insert)
    for (let v = -0.42; v < 0.0; v += 0.056) {
      rib(insert, v, v + 0.043)
      rib(insert, v + 0.043, v + 0.056)
    }
    bothSides([[0.118, -0.46], [0.124, -0.25], [0.132, -0.05], [0.136, 0.10]], seam)
    bothSides([[0.172, -0.46], [0.180, -0.25], [0.184, -0.05], [0.172, 0.06], [0.150, 0.11]], line => {
      seam(line)
      stitch(line.map(([x, v]) => [x + Math.sign(x) * 0.004, v]), RED_THREAD)
      stitch(line.map(([x, v]) => [x - Math.sign(x) * 0.004, v]), RED_THREAD)
    })
  })

  const seatUV = (area, axis) => {
    const width = area.x1 - area.x0
    const height = (area.h / area.w) * width
    // Both seats use the same picture the right way round, so shift the passenger seat over
    return v => [
      ((v.x > 0 ? v.x - SEAT_CENTRE_X : v.x + SEAT_CENTRE_X) - area.x0) / width,
      (v[axis] - area.v0) / height
    ]
  }
  const backUV = seatUV(BACK, 'y')
  const cushionUV = seatUV(CUSHION, 'z')

  function dressSeats(mesh) {
    const isBack = mesh.name.startsWith('interior_chair_part02')
    projectUVs(mesh, 0.05, (centroid, normal) => {
      if (isBack) {
        // Triangle winding is not reliable here, so also require the triangle to be on the front half
        const front = Math.abs(normal.z) > 0.32 && centroid.z > seatBackMidZ(centroid.y)
        return front ? { uv: backUV } : null
      }
      return Math.abs(normal.y) > 0.5 && centroid.y > 0.30 ? { uv: cushionUV } : null
    })
    mesh.material = [leather, isBack ? seatBackMat : seatCushionMat]
  }
  // Midway between the front and rear faces of the backrest at a given height
  function seatBackMidZ(y) {
    return y > 0.88 ? -0.71 : THREE.MathUtils.mapLinear(y, 0.42, 0.86, -0.53, -0.72)
  }

  // ==========================================================================
  // scene.gltf cabin meshes
  // ==========================================================================
  const surfaces = [
    [/^interior_torpedo/, soft, 0.05],
    [/^interior_part01/, headliner, 0.05],
    [/^interior_part0[23]/, headliner, 0.05],
    [/^interior_part04/, soft, 0.05],
    [/^interior_part05/, soft, 0.05],
    [/^interior_part06/, soft, 0.05],
    [/^interior_part07/, carpet, 0.09],
    [/^interior_steering_wheel_part0[234]/, plastic, 0.05],
    [/^interior_mirror_part0[134]/, plastic, 0.05],
    [/^interior_mirror_part02/, mirrorGlass, 0],
    [/^interior_safety_belts_part0[23]/, belt, 0.012],
    [/^interior_safety_belts_part0[14]/, plastic, 0.05],
    [/^glass_door_interior/, quarterGlass, 0],
    [/^compaction_part/, weatherstrip, 0]
  ]

  const seats = setupSeats()

  carExterior.traverse(child => {
    if (!child.isMesh) return
    if (REPLACED_MESHES.has(child.name)) {
      child.userData.replacedByInterior = true
      return
    }
    const match = surfaces.find(([pattern]) => pattern.test(child.name))
    if (!match) return
    const [, material, tile] = match
    if (tile) projectUVs(child, tile)
    child.material = material
    if (material === quarterGlass) child.castShadow = false
  })

  // Hide a stock part only once its replacement has arrived, so a failed download never leaves a gap
  function hideReplaced(prefixes) {
    carExterior.traverse(child => {
      if (child.userData.replacedByInterior && prefixes.some(p => child.name.startsWith(p))) child.visible = false
    })
  }
  const REPLACES = {
    dash: ['interior_display'],
    wheel: ['interior_steering_wheel_part05'],
    console: ['interior_handle'],
    doors: [],
    jambs: [],
    storage: []
  }

  // ==========================================================================
  // Modelled parts (assets/models/car/sculta/interior_*.sculta)
  // ==========================================================================
  // Painted metal inside the door openings: the body colour (shared, so it follows any change of
  // paint), with more reflected light, because these faces are always in the shade of the door
  const jambPaint = bodyPaint().clone()
  jambPaint.name = 'jamb_paint'
  jambPaint.color = bodyPaint().color
  jambPaint.envMapIntensity = 0.8
  jambPaint.emissive = jambPaint.color
  jambPaint.emissiveIntensity = 0.12
  jambPaint.side = THREE.DoubleSide
  const rubber = new THREE.MeshStandardMaterial({ name: 'door_rubber', color: 0x131314, roughness: 0.7, envMap: rubyEnvMap, envMapIntensity: 0.4, side: THREE.DoubleSide })
  const brass = new THREE.MeshStandardMaterial({ name: 'door_latch_claw', color: 0xa8956a, metalness: 0.7, roughness: 0.4, envMap: rubyEnvMap, envMapIntensity: 0.8 })

  const partMaterials = {
    int_soft: [soft, 0.05],
    int_leather: [leather, 0.05],
    int_plastic: [plastic, 0.05],
    int_gloss: [gloss, 0],
    int_trim: [trim, 0],
    int_silver: [silver, 0],
    int_chrome: [chrome, 0],
    int_red: [red, 0],
    int_dark: [dark, 0],
    int_carpet: [carpet, 0.09],
    int_card: [navCard, 0],
    int_body: [jambPaint, 0]
  }
  const doors = setupDoors()
  const cabinView = setupCabinView()
  addCabinLight()
  const storage = setupStorage()
  setupPicking()

  const dressers = { dash: dressDash, wheel: dressWheel, console: dressConsole, doors: dressDoors, jambs: dressJambs, storage: storage.dress }

  for (const part of GLB_PARTS) {
    loader.load(
      `glb/interior_${part}.glb?v=${GLB_VERSION}`,
      gltf => {
        const root = gltf.scene
        root.name = `sculta_interior_${part}`
        cabin.add(root)
        root.traverse(child => {
          if (!child.isMesh) return
          const entry = partMaterials[child.material.name]
          if (entry) {
            const [material, tile] = entry
            if (tile) projectUVs(child, tile)
            child.material = material
          }
          child.castShadow = true
          child.receiveShadow = true
        })
        dressers[part](root)
        hideReplaced(REPLACES[part])
      },
      undefined,
      err => console.warn(`Interior part "${part}" could not be loaded:`, err)
    )
  }

  // ==========================================================================
  // Placement helpers for printed faces and stitching
  // ==========================================================================
  // Flat face looking back at the driver, leaning `tilt` degrees upwards
  function facing(mesh, x, y, z, tilt = 0) {
    const t = THREE.MathUtils.degToRad(tilt)
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, Math.cos(t), Math.sin(t)),
      new THREE.Vector3(0, Math.sin(t), -Math.cos(t))
    )
    mesh.quaternion.setFromRotationMatrix(basis)
    mesh.position.set(x, y, z)
    cabin.add(mesh)
    return mesh
  }

  // Printed face; `glow` makes it readable in shade, as if backlit
  function printed(w, h, paint, { geometry = null, glow = 0.35, clear = false, size = 512, coat = 0 } = {}) {
    const [canvas, ctx] = makeCanvas(size, Math.round((size * h) / w))
    const map = toTexture(canvas, { srgb: true })
    const redraw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      paint(ctx, canvas.width, canvas.height)
      map.needsUpdate = true
    }
    redraw()
    const material = new THREE.MeshPhysicalMaterial({
      map,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: glow,
      roughness: 0.4,
      clearcoat: coat,
      clearcoatRoughness: 0.05,
      envMap: lensEnvMap,
      envMapIntensity: coat ? 0.25 : 0.1,
      transparent: clear,
      alphaTest: clear ? 0.02 : 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    })
    const mesh = new THREE.Mesh(geometry || new THREE.PlaneGeometry(w, h), material)
    mesh.userData.redraw = redraw
    return mesh
  }

  // Raised thread along a path of [x, y, z] points; `up` is the surface normal
  const threadGeometry = new THREE.BoxGeometry(0.0011, 0.0011, 0.0042)
  const threadMaterial = new THREE.MeshStandardMaterial({ name: 'red_thread', color: RED_THREAD, roughness: 0.6 })
  function stitchPath(points, { up = [0, 1, 0], spacing = 0.0062, closed = false } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed)
    const count = Math.max(2, Math.floor(curve.getLength() / spacing))
    const mesh = new THREE.InstancedMesh(threadGeometry, threadMaterial, count)
    const matrix = new THREE.Matrix4()
    const upVec = new THREE.Vector3(...up)
    const origin = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count
      matrix.lookAt(curve.getTangentAt(u), origin, upVec)
      matrix.setPosition(curve.getPointAt(u))
      mesh.setMatrixAt(i, matrix)
    }
    mesh.name = 'interior_stitching'
    cabin.add(mesh)
    return mesh
  }

  // ==========================================================================
  // Abarth scorpion artwork
  // ==========================================================================
  const scorpion = new Image()
  const scorpionUsers = []
  scorpion.onload = () => scorpionUsers.forEach(mesh => mesh.userData.redraw())
  scorpion.src = 'assets/models/car/abarth-scorpion.png'
  function withScorpion(mesh) {
    if (scorpion.complete && scorpion.naturalWidth) mesh.userData.redraw()
    else scorpionUsers.push(mesh)
    return mesh
  }
  function drawScorpion(ctx, cx, cy, h, tint) {
    if (!scorpion.complete || !scorpion.naturalWidth) return
    const w = h * (scorpion.naturalWidth / scorpion.naturalHeight)
    const [canvas, x] = makeCanvas(Math.ceil(w), Math.ceil(h))
    x.drawImage(scorpion, 0, 0, canvas.width, canvas.height)
    x.globalCompositeOperation = 'source-in'
    x.fillStyle = tint
    x.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(canvas, cx - w / 2, cy - h / 2)
  }

  // ==========================================================================
  // Dash: gauges, touchscreen, climate dials, stitching
  // ==========================================================================
  // Angles in degrees clockwise from 12 o'clock
  function polar(cx, cy, radius, degrees) {
    const a = ((degrees - 90) * Math.PI) / 180
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]
  }
  function tick(ctx, cx, cy, r0, r1, degrees, width) {
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(...polar(cx, cy, r0, degrees))
    ctx.lineTo(...polar(cx, cy, r1, degrees))
    ctx.stroke()
  }
  function dialText(ctx, text, x, y, px, colour = '#ffffff', style = 'italic 700') {
    ctx.fillStyle = colour
    ctx.font = `${style} ${px}px "Segoe UI", Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y)
  }
  function needle(ctx, cx, cy, radius, degrees) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate((degrees * Math.PI) / 180)
    ctx.fillStyle = '#f4f5f6'
    ctx.beginPath()
    ctx.moveTo(-5, 34)
    ctx.lineTo(5, 34)
    ctx.lineTo(3, -radius)
    ctx.lineTo(-3, -radius)
    ctx.fill()
    ctx.restore()
    const g = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, 32)
    g.addColorStop(0, '#55585c')
    g.addColorStop(1, '#0a0a0b')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, 30, 0, Math.PI * 2)
    ctx.fill()
  }

  function paintTach(ctx, S) {
    const m = S / 2
    const angle = rpm => 180 + rpm * 32.5
    ctx.fillStyle = '#c3111d'
    ctx.fillRect(0, 0, S, S)
    ctx.fillStyle = '#101011'
    ctx.beginPath()
    ctx.arc(m, m, S * 0.265, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(m, m, S * 0.462, ((angle(0) - 90) * Math.PI) / 180, ((angle(8) - 90) * Math.PI) / 180)
    ctx.stroke()
    for (let i = 0; i <= 80; i += 2) {
      const major = i % 10 === 0
      tick(ctx, m, m, S * (major ? 0.415 : 0.437), S * 0.462, angle(i / 10), major ? 6 : 2.5)
    }
    for (let n = 0; n <= 8; n++) dialText(ctx, String(n), ...polar(m, m, S * 0.352, angle(n)), S * 0.078)
    dialText(ctx, 'rpm', m, S * 0.135, S * 0.026)
    dialText(ctx, 'x1000', m, S * 0.162, S * 0.022)
    // Gear display cut into the lower right of the dial
    ctx.fillStyle = '#0b0b0c'
    ctx.strokeStyle = '#33080b'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(S * 0.60, S * 0.60)
    ctx.lineTo(S * 0.86, S * 0.60)
    ctx.quadraticCurveTo(S * 0.80, S * 0.80, S * 0.60, S * 0.86)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    dialText(ctx, 'P', S * 0.675, S * 0.675, S * 0.085, '#e9ecef', '700')
    needle(ctx, m, m, S * 0.40, angle(0))
  }

  function paintSpeedo(ctx, S) {
    const m = S / 2
    const angle = mph => 180 + mph * (270 / 160)
    ctx.fillStyle = '#0d0d0e'
    ctx.fillRect(0, 0, S, S)
    ctx.strokeStyle = '#ffffff'
    for (let v = 0; v <= 160; v += 4) {
      const major = v % 20 === 0
      tick(ctx, m, m, S * (major ? 0.415 : 0.44), S * 0.465, angle(v), major ? 5 : 2)
    }
    for (let v = 0; v <= 160; v += 20) dialText(ctx, String(v), ...polar(m, m, S * 0.345, angle(v)), S * 0.066)
    ctx.strokeStyle = '#8b8e93'
    for (let v = 10; v <= 250; v += 30) {
      const deg = angle(v / 1.609)
      tick(ctx, m, m, S * 0.255, S * 0.275, deg, 2)
      dialText(ctx, String(v), ...polar(m, m, S * 0.205, deg), S * 0.036, '#9b9ea3')
    }
    dialText(ctx, 'mph', m, S * 0.222, S * 0.034)
    needle(ctx, m, m, S * 0.40, angle(0))
  }

  function paintInfoDisplay(ctx, S) {
    const m = S / 2
    ctx.fillStyle = '#08080a'
    ctx.fillRect(0, 0, S, S)
    ctx.fillStyle = '#15171b'
    ctx.beginPath()
    ctx.roundRect(S * 0.18, S * 0.10, S * 0.64, S * 0.80, 40)
    ctx.fill()
    ctx.strokeStyle = '#e8ebef'
    for (const [centreY, from, to] of [[S * 0.40, -52, 52], [S * 0.60, 232, 128]]) {
      ctx.lineWidth = 4
      for (let i = 0; i <= 8; i++) {
        const deg = from + ((to - from) * i) / 8
        tick(ctx, m, centreY, S * (i % 4 ? 0.245 : 0.225), S * 0.265, deg, i % 4 ? 3 : 6)
      }
    }
    tick(ctx, m, S * 0.40, S * 0.10, S * 0.22, -6, 5)
    tick(ctx, m, S * 0.60, S * 0.10, S * 0.22, 158, 5)
    ctx.lineWidth = 3
    for (const y of [0.425, 0.575]) {
      ctx.beginPath()
      ctx.moveTo(S * 0.22, S * y)
      ctx.lineTo(S * 0.78, S * y)
      ctx.stroke()
    }
    dialText(ctx, '72°F', m, S * 0.365, S * 0.07, '#e8ebef', '600')
    dialText(ctx, 'RANGE', S * 0.34, S * 0.462, S * 0.036, '#e8ebef', '600')
    dialText(ctx, '318 mi', S * 0.56, S * 0.515, S * 0.072, '#e8ebef', '600')
    dialText(ctx, 'E', S * 0.27, S * 0.75, S * 0.05, '#e8ebef', '700')
    dialText(ctx, 'F', S * 0.73, S * 0.75, S * 0.05, '#e8ebef', '700')
  }

  // Start-up picture: red outline of the car's nose over the model name
  function paintScreen(ctx, W, H) {
    ctx.fillStyle = '#07080a'
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#d5202c'
    ctx.lineWidth = H * 0.009
    ctx.lineJoin = 'round'
    const outline = (points, close = false) => {
      for (const side of close === 'both' ? [-1, 1] : [1]) {
        ctx.beginPath()
        points.forEach(([x, y], i) => {
          const px = W / 2 + side * x * H
          const py = y * H
          if (i) ctx.lineTo(px, py)
          else ctx.moveTo(px, py)
        })
        if (close === true) ctx.closePath()
        ctx.stroke()
      }
    }
    outline([[0, 0.12], [0.16, 0.13], [0.21, 0.16], [0.27, 0.27], [0.36, 0.32], [0.39, 0.40], [0.38, 0.52], [0.34, 0.57], [0, 0.58]], 'both') // body
    outline([[0, 0.15], [0.15, 0.16], [0.21, 0.265], [0, 0.275]], 'both') // windshield
    outline([[0.05, 0.30], [0.07, 0.37], [0.16, 0.41]], 'both') // hood bulges
    outline([[0.22, 0.36], [0.34, 0.355], [0.36, 0.40], [0.31, 0.43], [0.24, 0.41], [0.22, 0.36]], 'both') // headlights
    outline([[0, 0.42], [0.17, 0.42], [0.21, 0.455], [0.16, 0.49], [0, 0.49]], 'both') // upper grille
    outline([[0, 0.52], [0.20, 0.52], [0.23, 0.555]], 'both') // lower grille
    outline([[0.27, 0.27], [0.33, 0.23], [0.39, 0.24], [0.37, 0.28], [0.30, 0.29]], 'both') // mirrors
    dialText(ctx, 'ABARTH', W / 2, H * 0.67, H * 0.085, '#f2f3f5', 'italic 800')
    ctx.textAlign = 'left'
    ctx.fillStyle = '#f2f3f5'
    ctx.font = `italic 900 ${H * 0.19}px "Segoe UI", Arial, sans-serif`
    ctx.fillText('124', W * 0.30, H * 0.82)
    const numberWidth = ctx.measureText('124').width
    ctx.font = `italic 600 ${H * 0.10}px "Segoe UI", Arial, sans-serif`
    ctx.fillText('spider', W * 0.30 + numberWidth + H * 0.02, H * 0.85)
  }

  function paintClimate(kind) {
    return (ctx, S) => {
      const m = S / 2
      ctx.fillStyle = '#0c0c0d'
      ctx.fillRect(0, 0, S, S)
      ctx.lineCap = 'round'
      const arc = (from, to, style, width) => {
        ctx.strokeStyle = style
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.arc(m, m, S * 0.36, ((from - 90) * Math.PI) / 180, ((to - 90) * Math.PI) / 180)
        ctx.stroke()
      }
      if (kind === 'temp') {
        arc(-130, -8, '#2f7fd6', 12)
        arc(8, 130, '#d5202c', 12)
        dialText(ctx, 'A/C', m, S * 0.64, S * 0.10, '#e6e8eb', '600')
        dialText(ctx, '72', m, S * 0.44, S * 0.16, '#e6e8eb', '600')
      } else if (kind === 'fan') {
        ctx.strokeStyle = '#e6e8eb'
        for (let i = 0; i < 9; i++) tick(ctx, m, m, S * (0.36 - i * 0.008), S * 0.40, -100 + i * 25, 7)
        dialText(ctx, 'AUTO', S * 0.30, S * 0.50, S * 0.075, '#e6e8eb', '600')
        dialText(ctx, 'FAN', m, S * 0.66, S * 0.10, '#e6e8eb', '600')
      } else {
        ctx.fillStyle = '#e6e8eb'
        for (let i = 0; i < 5; i++) {
          const [x, y] = polar(m, m, S * 0.34, -80 + i * 45)
          ctx.beginPath()
          ctx.arc(x, y - 10, 9, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillRect(x - 7, y, 14, 24)
        }
        dialText(ctx, 'MODE', m, S * 0.62, S * 0.10, '#e6e8eb', '600')
      }
      ctx.strokeStyle = '#e07a1f'
      tick(ctx, m, m, S * 0.43, S * 0.48, kind === 'temp' ? 0 : kind === 'fan' ? -100 : -80, 10)
    }
  }

  function roundedRect(w, h, r) {
    const shape = new THREE.Shape()
    shape.moveTo(-w / 2 + r, -h / 2)
    shape.lineTo(w / 2 - r, -h / 2)
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
    shape.lineTo(w / 2, h / 2 - r)
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
    shape.lineTo(-w / 2 + r, h / 2)
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
    shape.lineTo(-w / 2, -h / 2 + r)
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
    return shape
  }

  function dressDash() {
    const dial = (radius, paint) => printed(1, 1, paint, { geometry: new THREE.CircleGeometry(radius, 72), glow: 0.42, size: 1024 })
    facing(dial(0.0457, paintTach), 0.340, 0.866, 0.1700)
    facing(dial(0.0342, paintSpeedo), 0.250, 0.857, 0.1720)
    facing(dial(0.0342, paintInfoDisplay), 0.430, 0.857, 0.1720)

    // Domed glass over each gauge
    for (const [x, y, z, radius] of [[0.340, 0.866, 0.1645, 0.0458], [0.250, 0.857, 0.1668, 0.0343], [0.430, 0.857, 0.1668, 0.0343]]) {
      const ball = radius * 2.1
      const dome = new THREE.SphereGeometry(ball, 48, 12, 0, Math.PI * 2, 0, Math.asin(radius / ball))
      dome.rotateX(Math.PI / 2)
      dome.translate(0, 0, -ball * Math.cos(Math.asin(radius / ball)))
      facing(new THREE.Mesh(dome, gaugeGlass), x, y, z)
    }

    const lean = THREE.MathUtils.degToRad(8)
    const screen = printed(0.160, 0.090, paintScreen, { glow: 0.75, size: 1024 })
    facing(screen, 0, 0.905 + 0.0086 * Math.sin(lean) + 0.002, 0.166 - 0.0086 * Math.cos(lean), 8)
    // Edge-to-edge glass across the display and its black border
    const pane = new THREE.ShapeGeometry(roundedRect(0.1845, 0.1065, 0.007), 8)
    facing(new THREE.Mesh(pane, screenGlass), 0, 0.905 + 0.0100 * Math.sin(lean), 0.166 - 0.0100 * Math.cos(lean), 8)

    for (const [x, kind] of [[0.074, 'temp'], [0, 'fan'], [-0.074, 'mode']]) {
      facing(printed(1, 1, paintClimate(kind), { geometry: new THREE.CircleGeometry(0.0255, 48) }), x, 0.702, 0.1332)
    }
    facing(printed(0.024, 0.024, (ctx, S) => {
      dialText(ctx, 'ENGINE', S / 2, S * 0.30, S * 0.15, '#e6e8eb', '700')
      dialText(ctx, 'START', S / 2, S * 0.50, S * 0.17, '#e6e8eb', '700')
      dialText(ctx, 'STOP', S / 2, S * 0.70, S * 0.17, '#e6e8eb', '700')
    }, { clear: true }), 0.150, 0.722, 0.1525)
    facing(printed(0.020, 0.016, (ctx, W, H) => {
      ctx.strokeStyle = '#d5202c'
      ctx.lineWidth = W * 0.06
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(W / 2, H * 0.12)
      ctx.lineTo(W * 0.86, H * 0.86)
      ctx.lineTo(W * 0.14, H * 0.86)
      ctx.closePath()
      ctx.stroke()
    }, { clear: true }), 0.066, 0.825, 0.1528)

    // Twin red rows along the lower pad, either side of the climate panel
    for (const [from, to] of [[-0.51, -0.13], [0.21, 0.51]]) {
      for (const [y, z] of [[0.7665, 0.1402], [0.7605, 0.1404]]) {
        const row = []
        for (let i = 0; i <= 16; i++) {
          const x = from + ((to - from) * i) / 16
          const curl = (Math.max(Math.abs(x) - 0.55, 0) / 0.15) ** 2 * 0.02
          row.push([x, y, z + curl])
        }
        stitchPath(row, { up: [0, 0, -1] })
      }
    }
  }

  // ==========================================================================
  // Steering wheel: Abarth shield, switch legends, red inner stitching
  // ==========================================================================
  const WHEEL = { x: 0.343, y: 0.792, z: 0.054, tilt: 16.7 }
  // Wheel-face coordinates (right, up, towards the driver) to car coordinates
  function onWheel(right, up, out) {
    const t = THREE.MathUtils.degToRad(WHEEL.tilt)
    return [
      WHEEL.x - right,
      WHEEL.y + up * Math.cos(t) + out * Math.sin(t),
      WHEEL.z + up * Math.sin(t) - out * Math.cos(t)
    ]
  }

  function normaliseUV(geo) {
    geo.computeBoundingBox()
    const { min, max } = geo.boundingBox
    const pos = geo.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x)
      uv[i * 2 + 1] = (pos.getY(i) - min.y) / (max.y - min.y)
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    return geo
  }

  // Square with bulging sides, matching the chrome badge surround
  function badgeShape(a, b, n) {
    const points = []
    for (let i = 0; i < 64; i++) {
      const t = (i / 64) * Math.PI * 2
      const c = Math.cos(t)
      const k = Math.sin(t)
      points.push(new THREE.Vector2(a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(k) * Math.abs(k) ** (2 / n)))
    }
    return new THREE.Shape(points)
  }

  // Abarth shield on dark mesh, as on the airbag cover
  function paintBadge(ctx, W, H) {
    ctx.fillStyle = '#8d9196'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#1b1c1e'
    for (let row = 0; row < H / 9; row++) {
      for (let col = 0; col < W / 9; col++) {
        ctx.beginPath()
        ctx.arc(col * 9 + (row % 2) * 4.5, row * 9, 3.9, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const shield = grow => {
      ctx.beginPath()
      ctx.moveTo(W * 0.14 - grow, H * 0.13 - grow)
      ctx.quadraticCurveTo(W * 0.5, H * 0.08 - grow, W * 0.86 + grow, H * 0.13 - grow)
      ctx.quadraticCurveTo(W * 0.88 + grow, H * 0.24, W * 0.83 + grow, H * 0.33)
      ctx.lineTo(W * 0.83 + grow, H * 0.62)
      ctx.quadraticCurveTo(W * 0.80 + grow, H * 0.82, W * 0.5, H * 0.93 + grow)
      ctx.quadraticCurveTo(W * 0.20 - grow, H * 0.82, W * 0.17 - grow, H * 0.62)
      ctx.lineTo(W * 0.17 - grow, H * 0.33)
      ctx.quadraticCurveTo(W * 0.12 - grow, H * 0.24, W * 0.14 - grow, H * 0.13 - grow)
      ctx.closePath()
    }
    shield(W * 0.014)
    ctx.fillStyle = '#dfe3e8'
    ctx.fill()
    ctx.save()
    shield(0)
    ctx.clip()
    // Yellow above a rising diagonal, red below
    ctx.fillStyle = '#f0c417'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#c3141f'
    ctx.beginPath()
    ctx.moveTo(0, H * 0.70)
    ctx.lineTo(W, H * 0.44)
    ctx.lineTo(W, H)
    ctx.lineTo(0, H)
    ctx.fill()
    ctx.fillStyle = '#0d0e10'
    ctx.fillRect(0, 0, W, H * 0.315)
    ctx.fillStyle = '#dfe3e8'
    ctx.fillRect(0, H * 0.315, W, H * 0.014)
    drawScorpion(ctx, W / 2, H * 0.61, H * 0.50, '#0c0d10')
    ctx.restore()
    dialText(ctx, 'ABARTH', W / 2, H * 0.225, W * 0.165, '#ffffff', '900')
  }

  const RIM = { radius: 0.1660, tube: 0.0185 }
  // Extra thickness towards the hub where the thumbs rest, just above the side spokes
  function thumbSwell(theta) {
    const bump = centre => Math.exp(-(((theta - centre) / 0.20) ** 2))
    return 0.0060 * (bump(0.50) + bump(Math.PI - 0.50))
  }

  // Smooth leather over the top, perforated leather round the grips and bottom
  function dressRim(mesh) {
    mesh.updateWorldMatrix(true, false)
    const toCar = new THREE.Matrix4().multiplyMatrices(carInverse, mesh.matrixWorld)
    const fromCar = toCar.clone().invert()
    const cos = Math.cos(THREE.MathUtils.degToRad(WHEEL.tilt))
    const sin = Math.sin(THREE.MathUtils.degToRad(WHEEL.tilt))
    const toFace = p => {
      const dy = p.y - WHEEL.y
      const dz = p.z - WHEEL.z
      return [WHEEL.x - p.x, dy * cos + dz * sin, dy * sin - dz * cos]
    }
    const pos = mesh.geometry.attributes.position
    const p = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const [right, up, out] = toFace(p.fromBufferAttribute(pos, i).applyMatrix4(toCar))
      const rho = Math.hypot(right, up)
      if (rho >= RIM.radius) continue
      const pushed = rho - thumbSwell(Math.atan2(up, right)) * ((RIM.radius - rho) / RIM.tube)
      p.set(...onWheel((right * pushed) / rho, (up * pushed) / rho, out)).applyMatrix4(fromCar)
      pos.setXYZ(i, p.x, p.y, p.z)
    }

    const near = (angle, reference) => angle - Math.PI * 2 * Math.round((angle - reference) / (Math.PI * 2))
    const angles = v => {
      const [right, up, out] = toFace(v)
      return [Math.atan2(up, right), Math.atan2(out, RIM.radius - Math.hypot(right, up))]
    }
    projectUVs(mesh, 0.03, centroid => {
      const [theta, around] = angles(centroid)
      if (theta > 0.91 && theta < 2.32) return null
      return {
        uv: v => {
          const [t, a] = angles(v)
          return [(near(t, theta) * RIM.radius) / 0.02, (near(a, around) * RIM.tube) / 0.02]
        }
      }
    })

    const [holes, h] = makeCanvas(128)
    h.fillStyle = '#ffffff'
    h.fillRect(0, 0, 128, 128)
    h.fillStyle = '#1a1a1a'
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 4; col++) {
        h.beginPath()
        h.arc(col * 32 + (row % 2) * 16 + 8, row * 16 + 8, 3.4, 0, Math.PI * 2)
        h.fill()
      }
    }
    const smooth = leather.clone()
    smooth.name = 'wheel_leather'
    smooth.bumpScale = 0.22
    smooth.roughness = 0.46
    const perforated = smooth.clone()
    perforated.name = 'wheel_leather_perforated'
    perforated.map = tiledColor(holes)
    perforated.bumpMap = tiled(holes)
    perforated.bumpScale = 0.8
    mesh.material = [smooth, perforated]
  }

  // Red cross-stitch round the inside of the rim, left out where the spokes meet it
  function crossStitchRim() {
    const thread = new THREE.BoxGeometry(0.0009, 0.0009, 0.0058)
    const tuck = 0.55 // how far round the tube, from its innermost line towards the driver
    const matrices = []
    const steps = 150
    const at = (theta, a) => {
      const rho = RIM.radius - (RIM.tube + 0.0002 + thumbSwell(theta)) * Math.cos(a)
      return new THREE.Vector3(...onWheel(Math.cos(theta) * rho, Math.sin(theta) * rho, (RIM.tube + 0.0002) * Math.sin(a)))
    }
    for (let i = 0; i < steps; i++) {
      const theta = (i / steps) * Math.PI * 2
      const deg = THREE.MathUtils.radToDeg(theta)
      if (deg < 16 || deg > 352 || (deg > 164 && deg < 188) || (deg > 257 && deg < 283)) continue
      for (const lean of [-1, 1]) {
        const a = tuck + lean * 0.10
        const start = at(theta - 0.014 , a + lean * 0.10)
        const end = at(theta + 0.014, a - lean * 0.10)
        const inward = new THREE.Vector3(...onWheel(0, 0, 0.06)).sub(at(theta, a)).normalize()
        const m = new THREE.Matrix4().lookAt(end, start, inward)
        m.setPosition(start.add(end).multiplyScalar(0.5))
        matrices.push(m)
      }
    }
    const mesh = new THREE.InstancedMesh(thread, threadMaterial, matrices.length)
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.name = 'interior_stitching'
    cabin.add(mesh)
  }

  function dressWheel(root) {
    root.traverse(child => {
      if (!child.isMesh) return
      const named = name => {
        for (let o = child; o && o !== root; o = o.parent) if (o.name === name) return true
        return false
      }
      if (named('wheel_rim')) dressRim(child)
      if (named('wheel_hub')) {
        child.material = leather.clone()
        child.material.name = 'airbag_cover'
        child.material.bumpScale = 0.6
      }
    })
    crossStitchRim()

    // Leather panel joins
    const joint = new THREE.MeshStandardMaterial({ name: 'wheel_seam', color: 0x060606, roughness: 0.9 })
    for (const deg of [52, 133, 233, 270, 312]) {
      const a = THREE.MathUtils.degToRad(deg)
      const centre = new THREE.Vector3(...onWheel(Math.cos(a) * RIM.radius, Math.sin(a) * RIM.radius, 0))
      const radial = centre.clone().sub(new THREE.Vector3(...onWheel(0, 0, 0))).normalize()
      const out = new THREE.Vector3(...onWheel(0, 0, 1)).sub(new THREE.Vector3(...onWheel(0, 0, 0))).normalize()
      const ring = new THREE.Mesh(new THREE.TorusGeometry(RIM.tube, 0.0005, 6, 48), joint)
      ring.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(radial, out, new THREE.Vector3().crossVectors(radial, out)))
      ring.position.copy(centre)
      cabin.add(ring)
    }

    const badgeFace = normaliseUV(new THREE.ShapeGeometry(badgeShape(0.0270, 0.0282, 2.7), 4))
    const badge = withScorpion(printed(0.0540, 0.0564, paintBadge, { geometry: badgeFace, glow: 0.12, coat: 1 }))
    facing(badge, ...onWheel(0, 0, 0.0121), WHEEL.tilt)
    facing(printed(0.022, 0.010, (ctx, W, H) => {
      dialText(ctx, 'SRS', W / 2, H * 0.30, H * 0.46, '#050506', '800')
      dialText(ctx, 'AIRBAG', W / 2, H * 0.74, H * 0.34, '#050506', '800')
    }, { clear: true, glow: 0, size: 256 }), ...onWheel(0, -0.0560, 0.0056), WHEEL.tilt - 24)

    // Switch legends; each entry is [text, right, up, size] in millimetres on the wheel face
    const legends = (mirror, rows) => printed(0.080, 0.046, (ctx, W, H) => {
      for (const [text, right, up, size] of rows) {
        dialText(ctx, text, W * (0.5 + (mirror * right - mirror * 106) / 80), H * (0.5 - (up - 13) / 46), (size * H) / 46, '#e6e8eb', '600')
      }
    }, { clear: true })
    facing(legends(-1, [
      ['▶▶|', 90.5, 24, 4], ['INFO', 90.5, 14, 4], ['|◀◀', 90.5, 4, 4],
      ['+', 122, 19, 7], ['VOICE', 122, 10.5, 3.2], ['−', 122, 2, 7]
    ]), ...onWheel(-0.106, 0.013, -0.0092), WHEEL.tilt)
    facing(legends(1, [
      ['ON', 90.5, 24, 4], ['CRUISE', 90.5, 14, 3.4], ['OFF/CAN', 90.5, 4, 3.6],
      ['RES/+', 122, 17, 4], ['SET/−', 122, 4, 4]
    ]), ...onWheel(0.106, 0.013, -0.0092), WHEEL.tilt)
  }

  // ==========================================================================
  // Console: gear window, SPORT legend, red seams on boot, grip and armrest
  // ==========================================================================
  // Face lying flat on the console, readable from the seats
  function onDeck(mesh, x, y, z) {
    mesh.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))
    )
    mesh.position.set(x, y, z)
    cabin.add(mesh)
  }

  function dressConsole() {
    onDeck(printed(0.020, 0.058, (ctx, W, H) => {
      ;['P', 'R', 'N', 'D'].forEach((gear, i) => {
        dialText(ctx, gear, W * 0.66, H * (0.12 + i * 0.19), W * 0.40, gear === 'P' ? '#ff3b3b' : '#eef0f2', '700')
      })
      dialText(ctx, '−', W * 0.24, H * 0.52, W * 0.36, '#eef0f2', '700')
      dialText(ctx, 'M', W * 0.24, H * 0.69, W * 0.36, '#eef0f2', '700')
      dialText(ctx, '+', W * 0.24, H * 0.86, W * 0.36, '#eef0f2', '700')
    }, { clear: true, glow: 0.6, size: 256 }), 0.012 + 0.036, 0.5002, -0.062)

    onDeck(printed(0.026, 0.006, (ctx, W, H) => dialText(ctx, 'SPORT', W / 2, H / 2, H * 0.95, '#17181a', '800'), { clear: true, glow: 0, size: 256 }), 0.012, 0.5042, -0.1185)

    // Navigation card label, on the part that sticks out of the slot
    onDeck(printed(0.022, 0.009, (ctx, W, H) => {
      ctx.fillStyle = '#e9ecf1'
      ctx.fillRect(0, 0, W, H)
      dialText(ctx, 'NAVIGATION', W / 2, H / 2, H * 0.40, '#14284f', '800')
    }, { glow: 0.1, size: 256 }), -0.0495, 0.63115, 0.1205)

    // Boot seam, facing the armrest
    stitchPath([[-0.001, 0.501, -0.1065], [0.000, 0.512, -0.1010], [0.006, 0.526, -0.0885], [0.010, 0.543, -0.0800], [0.012, 0.560, -0.0745]], { up: [0, 0.5, -0.85] })
    // Seam along the top of the handbrake grip
    stitchPath([[-0.083, 0.5628, -0.1802], [-0.083, 0.6099, -0.0646]], { up: [0, 0.93, -0.37] })
    // Twin seams on the armrest lid
    for (const x of [-0.052, 0.076]) stitchPath([[x, 0.5214, -0.276], [x, 0.5214, -0.460]])
  }

  // ==========================================================================
  // Doors: sculpted cards, speaker mesh, plus belts, buckles and floor mats
  // ==========================================================================
  function dressDoors(root) {
    hangOnDoors(root, () => true)
    const speakerCanvas = (ctx, S) => {
      ctx.fillStyle = '#141416'
      ctx.fillRect(0, 0, S, S)
      ctx.fillStyle = '#000000'
      for (let row = 0; row < S / 10; row++) {
        for (let col = 0; col < S / 10; col++) {
          ctx.beginPath()
          ctx.arc(col * 10 + (row % 2) * 5, row * 10, 3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    for (const side of [-1, 1]) {
      buildDoorCard(side)
      buildShell(side)
      const grille = printed(1, 1, speakerCanvas, { geometry: new THREE.CircleGeometry(0.0802, 56), glow: 0 })
      const bose = printed(0.034, 0.009, (ctx, W, H) => dialText(ctx, 'BOSE', W / 2, H / 2, H * 0.95, '#c9ccd1', 'italic 900'), { clear: true, glow: 0.1, size: 256 })
      for (const [face, y, out] of [[grille, 0.415, 0.0024], [bose, 0.366, 0.0030]]) {
        face.rotation.y = -side * (Math.PI / 2 + 0.122) // the door narrows towards the dash
        face.position.set(side * (0.6390 - out), y, 0.080)
        doorItem(side, face)
      }
      addBelt(side)
      addMat(side)
    }
  }

  // ---- Sculpted door card ----------------------------------------------------
  // Replaces the door area of the stock side panel, which was one flat sheet. A height field:
  // for each point (z along the door, y up) `cardDepth` says how far it stands into the cabin.
  const PANEL_X = [[-0.65, 0.687], [-0.5, 0.692], [-0.4, 0.693], [-0.3, 0.694], [-0.2, 0.689], [-0.1, 0.679], [0, 0.666], [0.1, 0.653], [0.2, 0.644], [0.3, 0.640], [0.4, 0.638]]
  function panelX(z) {
    let i = 1
    while (i < PANEL_X.length - 1 && PANEL_X[i][0] < z) i++
    const [z0, x0] = PANEL_X[i - 1]
    const [z1, x1] = PANEL_X[i]
    return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0)
  }
  const CARD = { zFront: 0.385, yBottom: 0.2985, yTop: 0.847 }
  // Rear edge of the card, [height, z]: 12 mm inside the painted skin's own edge all the way round
  const CARD_REAR = [[0.2985, -0.290], [0.301, -0.350], [0.305, -0.400], [0.312, -0.448], [0.3226, -0.499], [0.336, -0.5395], [0.3504, -0.569], [0.366, -0.5937], [0.385, -0.6045], [0.4055, -0.6155], [0.44, -0.634], [0.50, -0.661], [0.54, -0.679], [0.60, -0.704], [0.66, -0.733], [0.70, -0.743], [0.74, -0.751], [0.78, -0.747], [0.82, -0.728], [0.85, -0.703]]
  function cardRear(y) {
    let i = 1
    while (i < CARD_REAR.length - 1 && CARD_REAR[i][0] < y) i++
    const [y0, z0] = CARD_REAR[i - 1]
    const [y1, z1] = CARD_REAR[i]
    // Stops short of the bulkhead behind the seats
    return Math.max(-0.738, blend(z0, z1, THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1)))
  }
  // Ovals on the card: centre, half length, half height, tilt (degrees, front end up) and roundness
  const RELEASE = { z: 0.040, y: 0.776, a: 0.088, b: 0.031, tilt: 5, n: 1.75 }
  const SWITCHES = { z: 0.055, y: 0.597, a: 0.118, b: 0.036, tilt: 24, n: 1.8 }
  const ARMREST = { z: -0.345, y: 0.622, a: 0.245, b: 0.033, tilt: 0, n: 3.4 }
  // 0 at the centre, 1 on the outline
  function ovalDistance(o, z, y) {
    const t = THREE.MathUtils.degToRad(o.tilt)
    const u = (z - o.z) * Math.cos(t) + (y - o.y) * Math.sin(t)
    const v = -(z - o.z) * Math.sin(t) + (y - o.y) * Math.cos(t)
    return (Math.abs(u / o.a) ** o.n + Math.abs(v / o.b) ** o.n) ** (1 / o.n)
  }
  const step = (from, to, v) => {
    const t = THREE.MathUtils.clamp((v - from) / (to - from), 0, 1)
    return t * t * (3 - 2 * t)
  }
  const blend = (a, b, t) => a + (b - a) * t

  function cardDepth(z, y) {
    // Feature line: dives under the release at the front, runs back just below the window line
    const crease = 0.722 + 0.040 * step(0.02, -0.26, z)
    // Upper pad: full just under the window, leaning in towards the feature line
    const upper = 0.030 - 0.010 * step(0.80, 0.848, y) + 0.004 * Math.sin(Math.PI * THREE.MathUtils.clamp((y - crease) / (0.848 - crease), 0, 1))
    // Middle: scooped hollow behind the armrest
    const middle = 0.013 - 0.007 * Math.sin(Math.PI * THREE.MathUtils.clamp((y - 0.60) / (crease - 0.60), 0, 1))
    let d = blend(middle, upper, step(crease - 0.010, crease + 0.006, y))
    // Lower moulding swells out below a groove that sweeps up towards the front
    const groove = 0.556 + 0.022 * step(-0.10, 0.20, z) - 0.018 * step(-0.35, -0.62, z)
    const lower = 0.010 + 0.017 * Math.sin(Math.PI * THREE.MathUtils.clamp((y - 0.300) / (groove - 0.300), 0, 1) ** 0.8)
    d = blend(lower, d, step(groove - 0.004, groove + 0.012, y))
    d -= 0.005 * Math.exp(-(((y - groove) / 0.006) ** 2))
    // Map pocket in the lower rear
    d -= 0.016 * step(0.0, 0.10, z + 0.60) * step(0.0, 0.10, -0.10 - z) * step(0.350, 0.385, y) * (1 - step(0.470, 0.482, y))
    // Armrest ledge carrying the padded top, running forward into the switch panel
    const arm = ovalDistance({ ...ARMREST, a: 0.268, b: 0.050, y: 0.610, n: 3 }, z, y)
    d = Math.max(d, blend(d, 0.044, 1 - step(0.70, 1.05, arm)))
    const pad = ovalDistance(ARMREST, z, y)
    d += 0.013 * (1 - step(0.45, 1.02, pad)) - 0.004 * Math.exp(-(((pad - 1.03) / 0.05) ** 2))
    const leaf = ovalDistance(SWITCHES, z, y)
    d = Math.max(d, blend(d, 0.034, 1 - step(0.96, 1.22, leaf)))
    // Speaker pad
    d = blend(d, 0.017, 1 - step(0.088, 0.106, Math.hypot(z - 0.080, y - 0.415)))
    // Release recess, dished out of the upper pad
    const cup = ovalDistance(RELEASE, z, y)
    d = blend(d, 0.006, 1 - step(0.74, 1.0, cup))
    d += 0.0025 * Math.exp(-(((cup - 1.10) / 0.07) ** 2))
    // Thin out where the card slips behind the dash, and roll the outer edges back to the panel
    d *= blend(0.12, 1, step(0.205, 0.125, z))
    d *= step(-0.002, 0.016, z - cardRear(y)) * step(CARD.yBottom - 0.002, CARD.yBottom + 0.016, y) * step(CARD.yTop + 0.003, CARD.yTop - 0.012, y)
    return d + 0.0012
  }

  // Surface through a grid of [z, y] samples, lifted `raise` off the card
  function cardSurface(side, rows, cols, sample, raise, material, tile) {
    const positions = []
    const index = []
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const [z, y] = sample(r / rows, c / cols)
        positions.push(side * (panelX(z) - cardDepth(z, y) - raise), y, z)
        if (r === rows || c === cols) continue
        const a = r * (cols + 1) + c
        const b = a + 1
        const d = a + cols + 1
        const e = d + 1
        index.push(...(side > 0 ? [a, d, b, b, d, e] : [a, b, d, b, e, d]))
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, material)
    mesh.name = 'interior_door_card'
    mesh.castShadow = true
    mesh.receiveShadow = true
    cabin.add(mesh)
    if (tile) projectUVs(mesh, tile)
    doorItem(side, mesh)
  }
  // Points filling an oval, from its centre (r = 0) to its outline (r = 1)
  function insideOval(o, scale = 1) {
    const t = THREE.MathUtils.degToRad(o.tilt)
    return (r, c) => {
      const angle = c * Math.PI * 2
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const u = o.a * scale * r * Math.sign(cos) * Math.abs(cos) ** (2 / o.n)
      const v = o.b * scale * r * Math.sign(sin) * Math.abs(sin) ** (2 / o.n)
      return [o.z + u * Math.cos(t) - v * Math.sin(t), o.y + u * Math.sin(t) + v * Math.cos(t)]
    }
  }

  // Outline of the card, seen as four edges: rear going up, top going forward, front going down,
  // bottom going back. `f` runs 0-1 along each.
  function cardPath(edge, f) {
    const { yBottom, yTop, zFront } = CARD
    const y = [blend(yBottom, yTop, f), yTop, blend(yTop, yBottom, f), yBottom][edge]
    const z = [cardRear(y), blend(cardRear(yTop), zFront, f), zFront, blend(zFront, cardRear(yBottom), f)][edge]
    return new THREE.Vector3(panelX(z) - cardDepth(z, y), y, z)
  }

  // Painted shell between the skin and the card (doorshell.js), and the edge that gives the card its thickness
  function buildShell(side) {
    const pivot = doors.pivots[side]
    const skin = pivot.children.find(child => child.name.startsWith('body_door_carpaint'))
    skin.updateMatrix()
    const toCar = new THREE.Matrix4().makeTranslation(pivot.position).multiply(skin.matrix)
    const { meshes, links } = buildDoorShell({ side, skin, toCar, cardPath, materials: { paint: jambPaint, rubber, dark, metal: silver, brass } })
    for (const mesh of meshes) doorItem(side, mesh)
    for (const { mesh } of links) cabin.add(mesh)
    doors.links[side] = links
    poseLinks(links, pivot)

    const positions = []
    const index = []
    const steps = 240
    for (let edge = 0; edge < 4; edge++) {
      for (let i = 0; i <= steps; i++) {
        const p = cardPath(edge, i / steps)
        const at = positions.length / 3
        positions.push(side * p.x, p.y, p.z, side * (p.x + 0.013), p.y, p.z)
        if (i < steps) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const skirt = new THREE.Mesh(geo, rubber)
    skirt.name = 'interior_door_card_edge'
    skirt.castShadow = true
    doorItem(side, skirt)
  }

  function buildDoorCard(side) {
    const across = (r, c) => {
      const y = blend(CARD.yTop, CARD.yBottom, r)
      return [blend(cardRear(y), CARD.zFront, c), y]
    }
    cardSurface(side, 178, 254, across, 0, soft, 0.05)
    cardSurface(side, 40, 192, insideOval(ARMREST, 0.97), 0.0012, leather, 0.05)
    cardSurface(side, 12, 96, insideOval(SWITCHES, 0.95), 0.0007, trim, 0)
    cardSurface(side, 14, 96, insideOval(RELEASE, 0.93), 0.0007, gloss, 0)

    // Seam round the armrest pad
    const seam = []
    const outline = insideOval(ARMREST, 0.90)
    for (let i = 0; i < 64; i++) {
      const [z, y] = outline(1, i / 64)
      seam.push([side * (panelX(z) - cardDepth(z, y) - 0.0016), y, z])
    }
    doorItem(side, stitchPath(seam, { up: [-side, 0, 0], closed: true }))

    // Pull handle: a satin blade, broad at the top, that sweeps back and down into the armrest
    const inward = new THREE.Vector3(-side, 0, 0)
    const curve = new THREE.CatmullRomCurve3([
      [0.128, 0.712, 0.012], [0.112, 0.700, 0.040], [0.082, 0.674, 0.064], [0.040, 0.644, 0.072], [-0.008, 0.622, 0.064], [-0.055, 0.610, 0.030]
    ].map(([z, y, d]) => new THREE.Vector3(side * (panelX(z) - d), y, z)))
    const rings = 48
    const around = 24
    const positions = []
    const index = []
    const point = new THREE.Vector3()
    for (let i = 0; i <= rings; i++) {
      const u = i / rings
      const tangent = curve.getTangentAt(u)
      const width = new THREE.Vector3().crossVectors(tangent, inward).normalize()
      const depth = new THREE.Vector3().crossVectors(width, tangent).normalize()
      const round = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, u / 0.06, (1 - u) / 0.06)) ** 2)) // closes both ends
      const half = blend(0.0185, 0.0100, step(0, 1, u)) * round
      for (let k = 0; k < around; k++) {
        const a = (k / around) * Math.PI * 2
        point.copy(curve.getPointAt(u))
          .addScaledVector(width, Math.cos(a) * half)
          .addScaledVector(depth, Math.sin(a) * 0.0065 * round)
        positions.push(point.x, point.y, point.z)
        if (i === rings) continue
        const p = i * around + k
        const q = i * around + ((k + 1) % around)
        index.push(p, q, p + around, q, q + around, p + around)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const blade = silver.clone()
    blade.side = THREE.DoubleSide
    const pull = new THREE.Mesh(geo, blade)
    pull.name = 'interior_door_pull'
    pull.castShadow = true
    doorItem(side, pull)
  }

  // Belt hanging from the shoulder guide to the floor anchor beside the seat
  function addBelt(side) {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.605, 0.800, -0.655),
      new THREE.Vector3(side * 0.612, 0.690, -0.645),
      new THREE.Vector3(side * 0.618, 0.520, -0.625),
      new THREE.Vector3(side * 0.624, 0.300, -0.590),
      new THREE.Vector3(side * 0.626, 0.190, -0.570)
    ])
    const rows = 24
    const positions = []
    const uvs = []
    const index = []
    for (let i = 0; i <= rows; i++) {
      const p = path.getPointAt(i / rows)
      for (const edge of [-1, 1]) {
        positions.push(p.x + side * edge * 0.004, p.y, p.z + edge * 0.023)
        uvs.push((edge * 0.023) / 0.012, (i / rows) * (path.getLength() / 0.012))
      }
      if (i < rows) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const strap = new THREE.Mesh(geo, belt)
    strap.castShadow = true
    strap.receiveShadow = true
    cabin.add(strap)

    const release = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.010, 0.030), red)
    release.position.set(side * 0.105, 0.372, -0.345)
    cabin.add(release)
    seats.slideWith(side, release)
  }

  function addMat(side) {
    const shape = new THREE.Shape()
    const w = 0.205
    const r = 0.04
    shape.moveTo(-w + r, 0)
    shape.lineTo(w - r, 0)
    shape.quadraticCurveTo(w, 0, w, r)
    shape.lineTo(w, 0.36)
    shape.lineTo(-w, 0.36)
    shape.lineTo(-w, r)
    shape.quadraticCurveTo(-w, 0, -w + r, 0)
    const mat = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false }), carpet)
    mat.rotation.x = Math.PI / 2
    mat.position.set(side * 0.36, 0.194, 0.06)
    mat.receiveShadow = true
    projectUVs(mat, 0.09)
    cabin.add(mat)
  }

  // ==========================================================================
  // Opening doors
  // ==========================================================================
  // Cut a mesh along a car-space plane. Returns [part above `value` on `axis`, part below];
  // the original is taken out of the scene. An empty part comes back as null.
  function sliceMesh(mesh, axis, value) {
    mesh.updateWorldMatrix(true, false)
    const toCar = new THREE.Matrix4().multiplyMatrices(carInverse, mesh.matrixWorld)
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const names = Object.keys(geo.attributes)
    const sizes = names.map(n => geo.attributes[n].itemSize)
    const read = i => names.map((n, a) => {
      const attr = geo.attributes[n]
      return Array.from({ length: sizes[a] }, (_, c) => attr.getComponent(i, c))
    })
    const out = [names.map(() => []), names.map(() => [])]
    const push = (part, vertex) => vertex.forEach((values, a) => part[a].push(...values))
    const point = new THREE.Vector3()
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i += 3) {
      const d = [0, 1, 2].map(k => point.fromBufferAttribute(pos, i + k).applyMatrix4(toCar)[axis] - value)
      const corners = [read(i), read(i + 1), read(i + 2)]
      for (const [part, sign] of [[out[0], 1], [out[1], -1]]) {
        const polygon = []
        for (let k = 0; k < 3; k++) {
          const n = (k + 1) % 3
          const a = d[k] * sign
          const b = d[n] * sign
          if (a >= 0) polygon.push(corners[k])
          if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
            const t = a / (a - b)
            polygon.push(corners[k].map((values, q) => values.map((v, c) => v + (corners[n][q][c] - v) * t)))
          }
        }
        for (let k = 1; k + 1 < polygon.length; k++) {
          push(part, polygon[0])
          push(part, polygon[k])
          push(part, polygon[k + 1])
        }
      }
    }
    const parts = out.map(arrays => {
      if (!arrays[0].length) return null
      const partGeo = new THREE.BufferGeometry()
      names.forEach((n, a) => partGeo.setAttribute(n, new THREE.Float32BufferAttribute(arrays[a], sizes[a])))
      const copy = new THREE.Mesh(partGeo, mesh.material)
      copy.name = mesh.name
      copy.castShadow = mesh.castShadow
      copy.receiveShadow = mesh.receiveShadow
      copy.position.copy(mesh.position)
      copy.quaternion.copy(mesh.quaternion)
      copy.scale.copy(mesh.scale)
      mesh.parent.add(copy)
      copy.updateMatrixWorld(true)
      return copy
    })
    mesh.removeFromParent()
    return parts
  }

  function bodyPaint() {
    let paint = red
    carExterior.traverse(child => {
      if (child.isMesh && child.name.startsWith('body_fender_front')) paint = child.material
    })
    return paint
  }

  // Both doors hang on vertical hinges just inside the front fenders and swing 62 degrees
  function setupDoors() {
    const OPEN = THREE.MathUtils.degToRad(62)
    const state = { open: false, progress: 0, pivots: {}, links: {} }
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group()
      pivot.name = side > 0 ? 'door_pivot_left' : 'door_pivot_right'
      pivot.position.set(side * 0.800, 0.55, 0.430)
      carRoot.add(pivot)
      pivot.updateMatrixWorld(true)
      state.pivots[side] = pivot
    }

    const find = pattern => {
      const found = []
      carExterior.traverse(child => {
        if (child.isMesh && pattern.test(child.name)) found.push(child)
      })
      return found
    }
    for (const mesh of find(/^(body_door_|mirror_part0|glass_frame_door_|glass_door_|glass_frame_front_part06_|compaction_part02_)/)) {
      const [left, right] = sliceMesh(mesh, 'x', 0)
      if (left) state.pivots[1].attach(left)
      if (right) state.pivots[-1].attach(right)
    }
    // The seal around the cabin is one loop; its run along the door top belongs to the door
    for (const mesh of find(/^compaction_part01_/)) {
      const [ahead] = sliceMesh(mesh, 'z', -0.655)
      const [left, right] = sliceMesh(ahead, 'x', 0)
      state.pivots[1].attach(left)
      state.pivots[-1].attach(right)
    }
    // The stock side panel runs from floor to window; keep only the sill and kick panel
    for (const mesh of find(/^interior_part04_/)) {
      const [upper] = sliceMesh(mesh, 'y', 0.302)
      const [, doorArea] = sliceMesh(upper, 'z', 0.385)
      doorArea.removeFromParent() // buildDoorCard() makes the real card
    }
    // The stock pillar trim stands where the rear of the door card goes; jamb_rear replaces it
    for (const mesh of find(/^interior_part06_/)) {
      const [ahead] = sliceMesh(mesh, 'z', -0.738)
      const [outerLeft, rest] = sliceMesh(ahead, 'x', 0.662)
      const [, outerRight] = sliceMesh(rest, 'x', -0.662)
      outerLeft?.removeFromParent()
      outerRight?.removeFromParent()
    }
    // Clear the stock console out of the way of the open storage bay
    for (const mesh of find(/^interior_part05_/)) {
      const [ahead] = sliceMesh(mesh, 'z', 0)
      const [, bay] = sliceMesh(ahead, 'z', 0.212)
      if (bay) bay.removeFromParent()
    }

    state.pose = () => {
      const t = state.progress
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      for (const side of [-1, 1]) {
        state.pivots[side].rotation.y = -side * OPEN * eased
        if (state.links[side]) poseLinks(state.links[side], state.pivots[side])
      }
    }
    // Things can arrive after the doors were opened, so hang them with the doors shut
    state.hang = (side, object) => {
      const pivot = state.pivots[side]
      const angle = pivot.rotation.y
      pivot.rotation.y = 0
      pivot.updateMatrixWorld(true)
      object.updateWorldMatrix(true, false)
      pivot.attach(object)
      pivot.rotation.y = angle
    }
    const button = addButton('btn-toggle-doors', 'Open Doors', () => {
      state.open = !state.open
      button.setLabel(state.open ? 'Close Doors' : 'Open Doors')
      button.el.setAttribute('aria-pressed', String(state.open))
    })
    onFrame((now, camera, dt) => {
      // Shutting waits until the seats and whatever is behind them are back in place
      const goal = state.open ? 1 : seats.stowed() ? 0 : state.progress
      const next = approach(state.progress, goal, dt / 1.1)
      if (next === state.progress) return
      state.progress = next
      state.pose()
    })
    return state
  }

  function doorItem(side, object) {
    if (!object.parent) cabin.add(object)
    doors.hang(side, object)
  }
  // Split each matching mesh of a two-door GLB down the middle and hang the halves
  function hangOnDoors(root, wanted) {
    const meshes = []
    root.traverse(child => {
      if (child.isMesh && wanted(child)) meshes.push(child)
    })
    for (const mesh of meshes) {
      const [left, right] = sliceMesh(mesh, 'x', 0)
      if (left) doors.hang(1, left)
      if (right) doors.hang(-1, right)
    }
  }

  // The stock dash is open at both ends, which shows once a door is open. [z, y] follows its outline.
  function capDashEnds() {
    const outline = [
      [0.230, 0.868], [0.225, 0.866], [0.215, 0.859], [0.202, 0.840], [0.190, 0.815], [0.180, 0.797], [0.177, 0.774], [0.180, 0.744],
      [0.191, 0.727], [0.216, 0.702], [0.242, 0.680], [0.254, 0.669], [0.272, 0.664], [0.315, 0.658], [0.387, 0.651], [0.492, 0.644],
      [0.503, 0.643], [0.503, 0.830], [0.420, 0.838], [0.350, 0.845], [0.304, 0.862], [0.267, 0.865]
    ]
    const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)))
    for (const side of [-1, 1]) {
      const geo = new THREE.ShapeGeometry(shape)
      geo.rotateY(-Math.PI / 2) // shape x runs along the car
      geo.translate(side * 0.7025, 0, 0)
      const cap = new THREE.Mesh(geo, soft)
      cap.name = 'dash_end_cap'
      cap.receiveShadow = true
      cabin.add(cap)
      projectUVs(cap, 0.05)
    }
  }

  function dressJambs(root) {
    capDashEnds()
    const slope = THREE.MathUtils.degToRad(9.5) // the sill falls away outwards
    for (const side of [-1, 1]) {
      const plate = printed(0.150, 0.026, (ctx, W, H) => dialText(ctx, 'ABARTH', W / 2, H / 2, H * 0.72, '#17181a', '900'), { clear: true, glow: 0 })
      plate.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(
          new THREE.Vector3(0, 0, -side),
          new THREE.Vector3(-side * Math.cos(slope), Math.sin(slope), 0),
          new THREE.Vector3(side * Math.sin(slope), Math.cos(slope), 0)
        )
      )
      plate.position.set(side * 0.7383, 0.2944, -0.120)
      cabin.add(plate)
    }
  }

  // ==========================================================================
  // Folding seats
  // ==========================================================================
  // Each seat folds its back down and slides forward in one movement. How far was worked out from the
  // meshes: the passenger's headrest stops 7 cm short of the dash, the driver's 5 cm short of the
  // steering wheel, and both pass under the sun visors because most of the fold comes before the slide.
  function setupSeats() {
    const HINGE = new THREE.Vector3(0, 0.36, -0.455)
    const SLIDE = 0.14
    const FOLD = { 1: THREE.MathUtils.degToRad(47), [-1]: THREE.MathUtils.degToRad(57) }
    const list = {}
    for (const side of [1, -1]) {
      const slide = new THREE.Group()
      slide.name = side > 0 ? 'seat_left' : 'seat_right'
      const fold = new THREE.Group()
      fold.name = `${slide.name}_back`
      fold.position.copy(HINGE)
      slide.add(fold)
      carRoot.add(slide)
      slide.updateMatrixWorld(true)
      list[side] = { slide, fold, want: false, progress: 0 }
    }

    const parts = []
    carExterior.traverse(child => {
      if (child.isMesh && /^interior_(chair_|safety_belts_part04)/.test(child.name)) parts.push(child)
    })
    for (const mesh of parts) {
      const [left, right] = sliceMesh(mesh, 'x', 0)
      for (const [side, half] of [[1, left], [-1, right]]) {
        if (mesh.name.startsWith('interior_chair_')) {
          dressSeats(half)
        } else {
          projectUVs(half, 0.05) // the belt buckle travels with the cushion
          half.material = plastic
        }
        const isBack = mesh.name.startsWith('interior_chair_part02')
        ;(isBack ? list[side].fold : list[side].slide).attach(half)
      }
    }

    const pose = side => {
      const seat = list[side]
      const p = seat.progress
      seat.fold.rotation.x = FOLD[side] * smoothRange(0, 0.90, p)
      seat.slide.position.z = SLIDE * smoothRange(0.45, 1, p)
    }
    const allowed = () => doors.open && !cabinView.isActive()
    onFrame((now, camera, dt) => {
      for (const side of [1, -1]) {
        const seat = list[side]
        if (!allowed()) seat.want = false
        let goal = seat.want && doors.progress > 0.6 ? 1 : 0
        // A seat cannot come back while the compartment behind it is open
        if (goal === 0 && storage.cubbies[side].progress > 0) goal = seat.progress
        const next = approach(seat.progress, goal, dt / 1.4)
        if (next === seat.progress) continue
        seat.progress = next
        pose(side)
      }
    })
    return {
      list,
      allowed,
      stowed: () => list[1].progress === 0 && list[-1].progress === 0,
      toggle: side => {
        if (allowed()) list[side].want = !list[side].want
      },
      slideWith(side, object) {
        const { slide } = list[side]
        const z = slide.position.z
        slide.position.z = 0
        slide.updateMatrixWorld(true)
        slide.attach(object)
        slide.position.z = z
      }
    }
  }

  function smoothRange(from, to, v) {
    const t = THREE.MathUtils.clamp((v - from) / (to - from), 0, 1)
    return t * t * (3 - 2 * t)
  }

  // ==========================================================================
  // Storage: a compartment behind each seat, glovebox between the seats, movable cupholder
  // ==========================================================================
  function setupStorage() {
    const cubbies = { 1: { want: false, progress: 0, lid: null }, [-1]: { want: false, progress: 0, lid: null } }
    const glove = { want: false, progress: 0 }
    const cup = { want: false, progress: 0 } // want = behind the armrest; otherwise on the console's side
    let gloveLid = null
    let holder = null

    // Real openings: cut the stock panels away behind the two frames
    const removeWindow = (pattern, x0, x1, y0, y1, front) => {
      const found = []
      carExterior.traverse(child => {
        if (child.isMesh && pattern.test(child.name)) found.push(child)
      })
      for (const mesh of found) {
        const [ahead] = sliceMesh(mesh, 'z', front)
        if (!ahead) continue
        const [upper] = sliceMesh(ahead, 'y', y0)
        if (!upper) continue
        const [, band] = sliceMesh(upper, 'y', y1)
        if (!band) continue
        const [inner] = sliceMesh(band, 'x', x0)
        if (!inner) continue
        const [, window] = sliceMesh(inner, 'x', x1)
        window?.removeFromParent()
      }
    }
    removeWindow(/^interior_part06_/, -0.456, -0.214, 0.351, 0.559, -0.760)
    removeWindow(/^interior_part06_/, 0.214, 0.456, 0.351, 0.559, -0.760)
    removeWindow(/^interior_part05_/, -0.071, 0.071, 0.655, 0.800, -0.800)

    const CUP_FRONT = new THREE.Vector3(-0.176, 0.474, 0.020)
    const CUP_REAR = new THREE.Vector3(-0.0445, 0.529, -0.497)
    const cupPath = new THREE.CubicBezierCurve3(
      CUP_FRONT, new THREE.Vector3(-0.170, 0.80, 0.000), new THREE.Vector3(-0.050, 0.86, -0.450), CUP_REAR
    )
    const poseCup = () => {
      const t = smoothRange(0, 1, cup.progress)
      cupPath.getPoint(t, holder.position)
    }

    function dress(root) {
      // Hinge groups were drawn around the origin; put each on its hinge
      const cubbyLid = root.getObjectByName('cubby_lid')
      cubbies[-1].lid = cubbyLid
      cubbies[1].lid = cubbyLid.clone()
      cubbies[1].lid.name = 'cubby_lid_left'
      root.add(cubbies[1].lid)
      for (const side of [1, -1]) cubbies[side].lid.position.set(side * 0.335, 0.3625, -0.7215)
      gloveLid = root.getObjectByName('glove_lid')
      const slope = THREE.MathUtils.degToRad(-31.2)
      const hinge = new THREE.Vector3(0, -0.0740, 0.0040).applyAxisAngle(new THREE.Vector3(1, 0, 0), slope)
      gloveLid.position.set(0, 0.7270 + hinge.y, -0.6560 + hinge.z)
      gloveLid.userData.closed = slope
      holder = root.getObjectByName('cupholder')
      // The second cupholder only fits between the seats, so it stays there
      const fixedCup = holder.clone()
      fixedCup.name = 'cupholder_rear'
      fixedCup.position.copy(CUP_REAR).setX(-CUP_REAR.x)
      fixedCup.rotation.y = Math.PI
      root.add(fixedCup)
      poseLids()
      poseCup()
    }
    function poseLids() {
      for (const side of [1, -1]) cubbies[side].lid.rotation.x = THREE.MathUtils.degToRad(80) * smoothRange(0, 1, cubbies[side].progress)
      gloveLid.rotation.x = gloveLid.userData.closed + THREE.MathUtils.degToRad(114) * smoothRange(0, 1, glove.progress)
    }

    onFrame((now, camera, dt) => {
      if (!holder) return
      // The open glovebox lid sits where the cupholder passes, so only one of them moves at a time
      const cupGoal = cup.want ? 1 : 0
      const cupBusy = cup.progress !== cupGoal
      if (cupBusy) glove.want = false
      for (const side of [1, -1]) {
        const seat = seats.list[side]
        const cubby = cubbies[side]
        if (!seat.want) cubby.want = false
        cubby.progress = approach(cubby.progress, cubby.want && seat.progress === 1 ? 1 : 0, dt / 0.7)
      }
      glove.progress = approach(glove.progress, glove.want ? 1 : 0, dt / 0.7)
      poseLids()
      if (cupBusy && glove.progress === 0) {
        cup.progress = approach(cup.progress, cupGoal, dt / 1.3)
        poseCup()
      }
    })
    const flip = item => () => {
      item.want = !item.want
    }
    return {
      dress,
      cubbies,
      glove,
      cup,
      parts: () => ({ gloveLid, holder }),
      toggleCubby: side => {
        const cubby = cubbies[side]
        if (seats.list[side].progress === 1 || cubby.want) cubby.want = !cubby.want
      },
      toggleGlove: flip(glove),
      moveCup: flip(cup)
    }
  }

  // ==========================================================================
  // Clicking cabin parts, and the "+" pins that point them out while the doors are open
  // ==========================================================================
  function setupPicking() {
    const container = renderer.domElement.parentElement
    const seatName = { 1: "driver's seat", [-1]: 'passenger seat' }
    const at = (object, x, y, z) => v => object.localToWorld(v.set(x, y, z))
    const items = [
      ...[1, -1].map(side => ({
        id: side > 0 ? 'seat_left' : 'seat_right',
        objects: () => [seats.list[side].slide],
        label: () => (seats.list[side].want ? `Return ${seatName[side]}` : `Fold ${seatName[side]} forward`),
        on: () => seats.list[side].want,
        usable: () => seats.allowed() && doors.progress > 0.6,
        pin: at(seats.list[side].fold, side * SEAT_CENTRE_X, 0.42, -0.14),
        run: () => seats.toggle(side)
      })),
      ...[1, -1].map(side => ({
        id: side > 0 ? 'cubby_left' : 'cubby_right',
        objects: () => [storage.cubbies[side].lid],
        label: () => `${storage.cubbies[side].want ? 'Close' : 'Open'} storage behind ${seatName[side]}`,
        on: () => storage.cubbies[side].want,
        usable: () => seats.list[side].progress === 1,
        pin: at(carRoot, side * 0.335, 0.500, -0.700),
        run: () => storage.toggleCubby(side)
      })),
      {
        id: 'glovebox',
        objects: () => [storage.parts().gloveLid],
        label: () => (storage.glove.want ? 'Close glovebox' : 'Open glovebox'),
        on: () => storage.glove.want,
        usable: () => true,
        pin: at(carRoot, 0, 0.760, -0.650),
        run: storage.toggleGlove
      },
      {
        id: 'cupholder',
        objects: () => [storage.parts().holder],
        label: () => (storage.cup.want ? 'Move cupholder to front' : 'Move cupholder between seats'),
        on: () => storage.cup.want,
        usable: () => true,
        pin: v => storage.parts().holder.localToWorld(v.set(0, 0.085, 0)),
        run: storage.moveCup
      }
    ]

    // Direct clicks. The first thing under the pointer has to be the part itself, not something in front
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let viewCamera = null
    let down = null
    const visibleMeshes = (root, keep = () => true) => {
      const out = []
      root.traverseVisible(o => {
        if (o.isMesh && !o.isInstancedMesh && keep(o)) out.push(o)
      })
      return out
    }
    const solid = mesh => ![].concat(mesh.material).some(m => m.transparent)
    container.addEventListener('pointerdown', evt => {
      down = evt.target === renderer.domElement && evt.button === 0 ? [evt.clientX, evt.clientY] : null
    }, true)
    container.addEventListener('pointerup', evt => {
      if (evt.defaultPrevented || !down || !viewCamera || Math.hypot(evt.clientX - down[0], evt.clientY - down[1]) > 6) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.set(((evt.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((evt.clientY - rect.top) / rect.height) * 2)
      raycaster.setFromCamera(pointer, viewCamera)
      raycaster.near = 0
      raycaster.far = Infinity
      let best = null
      for (const item of items) {
        if (!item.usable()) continue
        const objects = item.objects().filter(Boolean).flatMap(o => visibleMeshes(o))
        const hit = raycaster.intersectObjects(objects, false)[0]
        if (hit && (!best || hit.distance < best.distance)) best = { item, distance: hit.distance }
      }
      if (!best) return
      raycaster.far = best.distance - 0.004
      if (raycaster.intersectObjects(visibleMeshes(carRoot, solid), false).length) return
      evt.preventDefault() // tells carmodel.js this click has been used
      best.item.run()
    }, true)

    const layer = document.getElementById('hotspot-layer')
    const spot = new THREE.Vector3()
    const eye = new THREE.Vector3()
    if (layer) {
      for (const item of items) {
        const el = document.createElement('button')
        el.type = 'button'
        el.className = 'car-hotspot car-hotspot--cargo'
        el.dataset.hotspotId = item.id
        el.hidden = true
        item.sign = document.createTextNode('+')
        item.tooltip = document.createElement('span')
        item.tooltip.className = 'car-hotspot-tooltip'
        el.append(item.sign, item.tooltip)
        el.addEventListener('click', evt => {
          evt.stopPropagation()
          item.run()
        })
        layer.append(el)
        item.el = el
      }
    }
    const pressed = id => document.getElementById(id)?.getAttribute('aria-pressed') === 'true'
    onFrame((now, camera) => {
      viewCamera = camera
      if (!layer) return
      const showing = doors.progress > 0.6 && !cabinView.isActive() && storage.parts().holder &&
        !pressed('btn-toggle-hood') && !pressed('btn-toggle-trunk')
      eye.setFromMatrixPosition(camera.matrixWorld)
      for (const item of items) {
        let visible = Boolean(showing && item.usable())
        if (visible) {
          item.pin(spot)
          visible = eye.distanceTo(spot) < 7
          spot.project(camera)
          visible = visible && Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1 && Math.abs(spot.z) < 1
        }
        if (item.el.hidden === visible) item.el.hidden = !visible
        if (!visible) continue
        item.el.style.setProperty('--hx', `${(((spot.x + 1) / 2) * layer.clientWidth).toFixed(1)}px`)
        item.el.style.setProperty('--hy', `${(((1 - spot.y) / 2) * layer.clientHeight).toFixed(1)}px`)
        const text = item.label()
        if (item.tooltip.textContent === text) continue
        item.tooltip.textContent = text
        item.sign.nodeValue = item.on() ? '\u2212' : '+'
        item.el.setAttribute('aria-label', text)
        item.el.setAttribute('aria-pressed', String(item.on()))
      }
    })
  }

  // ==========================================================================
  // Driver's seat view
  // ==========================================================================
  // carmodel.js owns the camera and orbit controls. Rather than fight them, the seat view leaves
  // both alone and swaps in its own camera pose just before each frame is drawn. That pose is
  // fixed to the car, so it also follows the turntable.
  function setupCabinView() {
    const EYE = new THREE.Vector3(SEAT_CENTRE_X, 1.075, -0.455)
    const START = { yaw: 0, pitch: -0.22 }
    const FOV = 64
    const GLIDE_MS = 1100
    const container = renderer.domElement.parentElement
    const hotspots = document.getElementById('hotspot-layer')
    const view = { active: false, blend: 0, from: 0, start: 0, yaw: START.yaw, pitch: START.pitch, fov: FOV, orbitFov: 0 }
    const rotation = new THREE.Quaternion()
    const carQuat = new THREE.Quaternion()
    const orbitQuat = new THREE.Quaternion()
    const orbitPos = new THREE.Vector3()
    const seatPos = new THREE.Vector3()
    const unit = new THREE.Vector3(1, 1, 1)
    const euler = new THREE.Euler(0, 0, 0, 'YXZ')

    const button = addButton('btn-driver-seat', "Driver's Seat", () => setActive(!view.active))

    function setActive(active) {
      if (view.active === active) return
      view.active = active
      view.from = view.blend
      view.start = performance.now()
      if (active) {
        view.yaw = START.yaw
        view.pitch = START.pitch
        view.fov = FOV
      }
      button.setLabel(active ? 'Leave Seat' : "Driver's Seat")
      button.el.setAttribute('aria-pressed', String(active))
      if (hotspots) hotspots.style.visibility = active ? 'hidden' : ''
    }

    onFrame((now, camera) => {
      // The seat has to be back in place before anyone can sit in it
      if (view.active && view.blend === 0 && !seats.stowed()) {
        view.start = now
        return
      }
      const goal = view.active ? 1 : 0
      if (view.blend !== goal) {
        const t = reducedMotion ? 1 : Math.min(1, (now - view.start) / GLIDE_MS)
        view.blend = t >= 1 ? goal : view.from + (goal - view.from) * t
      }
      if (view.blend === 0) {
        if (view.orbitFov) {
          camera.fov = view.orbitFov
          camera.updateProjectionMatrix()
          view.orbitFov = 0
        }
        return
      }
      if (!view.orbitFov) view.orbitFov = camera.fov
      const k = view.blend * view.blend * (3 - 2 * view.blend)
      orbitPos.setFromMatrixPosition(camera.matrixWorld)
      orbitQuat.setFromRotationMatrix(camera.matrixWorld)
      carQuat.setFromRotationMatrix(carRoot.matrixWorld)
      // Cameras look along -Z and the car faces +Z, hence the half turn
      rotation.setFromEuler(euler.set(view.pitch, Math.PI + view.yaw, 0)).premultiply(carQuat)
      seatPos.copy(EYE).applyMatrix4(carRoot.matrixWorld)
      orbitPos.lerp(seatPos, k)
      orbitPos.y += Math.sin(Math.PI * k) * 0.45 // clear the windshield frame and door on the way in
      orbitQuat.slerp(rotation, k)
      camera.matrixWorld.compose(orbitPos, orbitQuat, unit)
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
      const fov = THREE.MathUtils.lerp(view.orbitFov, view.fov, k)
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    })

    // While seated, dragging looks around and the wheel zooms; the orbit controls never see these
    let drag = null
    const seated = evt => view.active && evt.target === renderer.domElement
    const claim = (type, handler) => container.addEventListener(type, evt => {
      if (!seated(evt)) return
      evt.stopPropagation()
      handler(evt)
    }, { capture: true, passive: false })
    claim('pointerdown', evt => {
      drag = { id: evt.pointerId, x: evt.clientX, y: evt.clientY }
      renderer.domElement.setPointerCapture(evt.pointerId)
    })
    claim('pointermove', evt => {
      if (!drag || drag.id !== evt.pointerId) return
      const perPixel = THREE.MathUtils.degToRad(view.fov) / container.clientHeight
      view.yaw = THREE.MathUtils.clamp(view.yaw + (evt.clientX - drag.x) * perPixel, -2.2, 2.2)
      view.pitch = THREE.MathUtils.clamp(view.pitch + (evt.clientY - drag.y) * perPixel, -1.2, 0.8)
      drag.x = evt.clientX
      drag.y = evt.clientY
    })
    const release = () => {
      drag = null
    }
    claim('pointerup', release)
    claim('pointercancel', release)
    claim('wheel', evt => {
      evt.preventDefault()
      view.fov = THREE.MathUtils.clamp(view.fov + evt.deltaY * 0.03, 28, 80)
    })
    window.addEventListener('keydown', evt => {
      if (evt.key === 'Escape') setActive(false)
    })
    // These show something outside the car, so they take you out of the seat. Closing the hood or
    // trunk, or refitting the wheels, does not: carmodel.js has already updated aria-pressed here.
    for (const id of ['btn-toggle-hood', 'btn-toggle-trunk', 'btn-toggle-wheels']) {
      const el = document.getElementById(id)
      el?.addEventListener('click', () => {
        if (el.getAttribute('aria-pressed') === 'true') setActive(false)
      })
    }
    for (const id of ['btn-rear-view', 'btn-reset-view']) {
      document.getElementById(id)?.addEventListener('click', () => setActive(false))
    }
    return { isActive: () => view.active }
  }

  // Low, short-range fill so the black cabin keeps its shape under the windshield's shadow
  function addCabinLight() {
    for (const [x, y, z, power, range] of [[0, 0.98, -0.44, 0.5, 1.6], [0.36, 0.40, 0.08, 0.10, 0.7], [-0.36, 0.40, 0.08, 0.10, 0.7]]) {
      const light = new THREE.PointLight(0xfff3e4, power, range, 1.4)
      light.position.set(x, y, z)
      cabin.add(light)
    }
  }

  // ==========================================================================
  // Page hooks
  // ==========================================================================
  function addButton(id, label, onClick) {
    const el = document.createElement('button')
    el.type = 'button'
    el.id = id
    el.className = 'car-hud-btn'
    el.setAttribute('aria-pressed', 'false')
    const text = document.createElement('span')
    text.textContent = label
    el.append(text)
    el.addEventListener('click', onClick)
    const before = document.getElementById('btn-rear-view')
    if (before) before.before(el)
    return { el, setLabel: value => { text.textContent = value } }
  }

  // Runs right before each frame is drawn, after carmodel.js has moved its camera
  function onFrame(update) {
    const scene = carRoot.parent
    const previous = scene.onBeforeRender
    let last = performance.now()
    scene.onBeforeRender = function (rendererArg, sceneArg, camera, target) {
      previous.call(this, rendererArg, sceneArg, camera, target)
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      update(now, camera, reducedMotion ? 60 : dt)
    }
  }

  // Move `value` towards `goal` by at most `amount`; reversing half way just turns round
  function approach(value, goal, amount) {
    return value < goal ? Math.min(goal, value + amount) : Math.max(goal, value - amount)
  }
}
