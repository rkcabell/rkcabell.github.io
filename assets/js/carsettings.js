// The places the car can stand in, & the button that changes between them.
//
// carmodel.js calls createSettings() before it makes any car material. It returns the reflection maps
// those materials use. Changing the setting repaints the same two maps, so every part of the car,
// including parts other modules add later, always reflects the place it is standing in.
import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

const DEFAULT_SETTING = 'rig'
const STORAGE_KEY = 'car-setting'
// The cartoon magnet hangs here (see setupUnderView in underbody.js)
const MAGNET_TOP = 5.05
const MAGNET_Z = -0.28

// underbody.js reads the key light's height & the hemisphere light's ground colour once, then moves both
// with the car. So every setting shares these two values.
const KEY_HEIGHT = 8
const BOUNCE_COLOUR = 0x14161a

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const touchScreen = window.matchMedia('(hover: none) and (pointer: coarse)').matches

export function createSettings({ scene, camera, renderer, groundMesh, floorRing, hemiLight, keyLight, rimLight, frontFill }) {
  scene.fog = null
  hemiLight.groundColor.set(BOUNCE_COLOUR)
  const maps = reflectionMaps(renderer)

  const settings = {
    rig: {
      label: 'Light Rig',
      build: () => buildLightRig({ camera, renderer, groundMesh, floorRing }),
      background: 0x060709,
      exposure: 1.1,
      key: { from: [3.5, 8, 3.5], colour: 0xffffff, intensity: 2.0 },
      sky: { colour: 0xdfe6f0, intensity: 0.7 },
      rim: { from: [-4.5, 4.0, -4.5], colour: 0xffffff, intensity: 1.4 },
      fill: { colour: 0xfff1e0, intensity: 0.5 },
      reflections: { ruby: 1.9, lens: 1.5 }
    },
    sunrise: {
      label: 'Sunrise Lake',
      build: () => buildSunriseLake({ camera, renderer }),
      background: 0x6f9ccc,
      exposure: 1.0,
      // Comes from further forward than the sun itself, or the nose would be in its own shade
      key: { from: [-15, KEY_HEIGHT, 9], colour: 0xffc45e, intensity: 3.6 },
      sky: { colour: 0x8fbcf2, intensity: 2.0 },
      rim: { from: [5.5, 3.0, 2.5], colour: 0xb4d3ff, intensity: 2.0 },
      fill: { colour: 0xffdfae, intensity: 0.9 },
      reflections: { ruby: 1.1, lens: 1.2 }
    }
  }

  let current = null
  function use(name) {
    const setting = settings[name]
    if (!setting || name === current) return
    if (current) settings[current].group.visible = false
    if (!setting.group) {
      setting.group = setting.build()
      setting.group.name = `setting_${name}`
    }
    setting.group.visible = true
    groundMesh.visible = floorRing.visible = name === 'rig'
    current = name

    scene.background = new THREE.Color(setting.background)
    renderer.toneMappingExposure = setting.exposure
    keyLight.position.set(...setting.key.from)
    keyLight.position.y = KEY_HEIGHT + keyLight.target.position.y // the car may be up at the magnet
    keyLight.color.set(setting.key.colour)
    keyLight.intensity = setting.key.intensity
    const reach = Math.hypot(...setting.key.from)
    keyLight.shadow.camera.near = Math.max(0.5, reach - 9)
    keyLight.shadow.camera.far = reach + 9
    keyLight.shadow.camera.updateProjectionMatrix()
    hemiLight.color.set(setting.sky.colour)
    hemiLight.intensity = setting.sky.intensity
    rimLight.position.set(...setting.rim.from)
    rimLight.color.set(setting.rim.colour)
    rimLight.intensity = setting.rim.intensity
    frontFill.color.set(setting.fill.colour)
    frontFill.intensity = setting.fill.intensity

    maps.paint(setting)
    scene.add(setting.group)
  }

  use(readChoice(settings))
  const listeners = []
  return {
    rubyEnvMap: maps.ruby.texture,
    lensEnvMap: maps.lens.texture,
    // For the Scenery tab (carmenu.js)
    settings: Object.entries(settings).map(([name, { label }]) => ({ name, label })),
    current: () => current,
    // For carredraw.js: whether the place is never still, & a word that drawing starts again after a rest
    moves: () => current === 'sunrise' && !reducedMotion,
    rested: () => { watch.last = 0 },
    use(name) {
      use(name)
      if (watch.step) {
        Object.assign(watch, { step: 0, last: 0 })
        for (const { group } of Object.values(settings)) group?.getObjectByName('floor_mirror')?.userData.retry()
      }
      try { localStorage.setItem(STORAGE_KEY, current) } catch { /* private browsing */ }
      listeners.forEach(tell => tell(current))
    },
    onChange: tell => listeners.push(tell)
  }
}

function readChoice(settings) {
  let saved = null
  try { saved = localStorage.getItem(STORAGE_KEY) } catch { /* private browsing */ }
  return settings[saved] ? saved : DEFAULT_SETTING
}

// ============================================================================
// Reflections
// ============================================================================
// Two maps that live as long as the page: one for paint & metal, one for glass. paint() photographs a
// setting from body height & copies the result into both, each at its own strength.
function reflectionMaps(renderer) {
  const copy = new THREE.ShaderMaterial({
    uniforms: { source: { value: null }, strength: { value: 1 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 at; uniform sampler2D source; uniform float strength; void main() { gl_FragColor = vec4(texture2D(source, at).rgb * strength, 1.0); }',
    depthTest: false, depthWrite: false, blending: THREE.NoBlending
  })
  const sheet = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy)
  quad.frustumCulled = false
  sheet.add(quad)
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  // Same size & layout as the maps PMREMGenerator makes from a scene
  const target = () => {
    const t = new THREE.WebGLRenderTarget(768, 1024, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: false, colorSpace: THREE.LinearSRGBColorSpace
    })
    t.texture.mapping = THREE.CubeUVReflectionMapping
    return t
  }
  const ruby = target()
  const lens = target()

  return {
    ruby,
    lens,
    paint(setting) {
      const surroundings = new THREE.Scene()
      surroundings.background = new THREE.Color(setting.background)
      surroundings.add(setting.group)
      setting.group.position.y = -0.8
      const pmrem = new THREE.PMREMGenerator(renderer)
      setting.group.userData.whilePainting?.(true)
      const shot = pmrem.fromScene(surroundings)
      setting.group.userData.whilePainting?.(false)
      pmrem.dispose()
      setting.group.position.y = 0
      surroundings.remove(setting.group)

      const before = renderer.getRenderTarget()
      copy.uniforms.source.value = shot.texture
      for (const [map, strength] of [[ruby, setting.reflections.ruby], [lens, setting.reflections.lens]]) {
        copy.uniforms.strength.value = strength
        renderer.setRenderTarget(map)
        renderer.render(sheet, flat)
      }
      renderer.setRenderTarget(before)
      shot.dispose()
    }
  }
}

// ============================================================================
// Floor mirror
// ============================================================================
// Drawing the whole car a second time makes each frame about 2.5 times slower. Two things bring most of
// that back:
// - Only the larger parts are mirrored. They carry an extra layer, the one the mirror's camera looks at.
// - Those parts swap to copies of their materials for the mirror. three.js prepares a material differently
//   for a mirror & for the screen, & would otherwise redo that work for every material, twice a frame.
const MIRRORED = 1
const SMALLEST_MIRRORED = touchScreen ? 0.25 : 0.12 // radius, metres

// On a slow computer the mirror gives way in steps. Choosing a setting gives it another chance:
// 0 full, 1 half the resolution & only panels & wheels, 2 off.
const TOO_SLOW = 20 // frames a second
const PATIENCE = 5000 // ms it has to stay that slow
const watch = { step: 0, parts: 0, since: 0, frames: 0, last: 0 }

// Called once a drawn frame. partCount changes while models are still arriving, which is slow for everyone.
function watchSpeed(partCount) {
  const now = performance.now()
  const gap = now - watch.last
  watch.last = now
  // Browsers slow down pages nobody is using. That, or a scene just being built, says nothing of the computer.
  const paused = gap > 1000 || gap > 200 && !document.hasFocus()
  if (paused || partCount !== watch.parts) {
    watch.parts = partCount
    watch.since = now
    watch.frames = 0
    return
  }
  watch.frames++
  const elapsed = now - watch.since
  if (elapsed < PATIENCE) return
  if (watch.frames * 1000 / elapsed < TOO_SLOW && watch.step < 2) watch.step++
  watch.since = now
  watch.frames = 0
}

// show(mirror, on) changes how the floor looks with & without a mirror picture
function buildMirror(radius, camera, { show, ...options }) {
  const mirror = new Reflector(new THREE.CircleGeometry(radius, 72), { clipBias: 0.002, ...options })
  mirror.name = 'floor_mirror'
  mirror.rotation.x = -Math.PI / 2
  mirror.camera.layers.set(MIRRORED)
  const reflect = mirror.onBeforeRender

  // Parts load late, so the scene is searched again now & then
  let parts = []
  let partCount = 0
  let searched = -Infinity
  let step = 0
  function findParts(scene) {
    const smallest = step ? Math.max(0.22, SMALLEST_MIRRORED) : SMALLEST_MIRRORED
    parts = []
    partCount = 0
    scene.traverse(o => {
      if (o.isLight) o.layers.enable(MIRRORED)
      if (!o.isMesh || o === mirror) return
      partCount++
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
      const size = o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis()
      if (!o.isInstancedMesh && size < smallest) {
        o.layers.disable(MIRRORED)
        return
      }
      o.layers.enable(MIRRORED)
      parts.push(o)
    })
  }

  function setStep(next) {
    step = next
    searched = -Infinity
    const shrink = step ? 2 : 1
    mirror.getRenderTarget().setSize(Math.ceil(options.textureWidth / shrink), Math.ceil(options.textureHeight / shrink))
    show(mirror, step < 2)
  }
  mirror.userData.retry = () => setStep(0)

  const copies = new WeakMap()
  function copyOf(material) {
    if (material.isShaderMaterial) return material
    let copy = copies.get(material)
    if (!copy || copy.userData.copiedVersion !== material.version) {
      copy ??= material.clone()
      copy.copy(material)
      copy.onBeforeCompile = material.onBeforeCompile
      copy.customProgramCacheKey = material.customProgramCacheKey
      copy.userData = { copiedVersion: material.version }
      copy.needsUpdate = true
      copies.set(material, copy)
    }
    // What the other modules animate
    copy.opacity = material.opacity
    copy.color?.copy(material.color)
    copy.emissive?.copy(material.emissive)
    if (material.emissiveIntensity !== undefined) copy.emissiveIntensity = material.emissiveIntensity
    // For the view from below, the underside's reflections are turned over so it catches the lights overhead
    // (underbody.js). Seen in the floor it is in the car's own shade.
    if (Math.abs(material.envMapRotation?.x) > 3) copy.envMapIntensity = material.envMapIntensity * 0.15
    return copy
  }

  const originals = []
  mirror.onBeforeRender = (renderer, scene, activeCamera) => {
    if (activeCamera !== camera || activeCamera.matrixWorld.elements[13] <= mirror.position.y) return
    watchSpeed(partCount)
    if (step !== watch.step) setStep(watch.step)
    if (step === 2) return
    if (performance.now() - searched > 500) {
      findParts(scene)
      searched = performance.now()
    }
    // The other modules animate & move the camera in scene.onBeforeRender, which must run once a frame
    const everyFrame = scene.onBeforeRender
    scene.onBeforeRender = () => {}
    parts.forEach((part, i) => {
      originals[i] = part.material
      part.material = Array.isArray(part.material) ? part.material.map(copyOf) : copyOf(part.material)
    })
    try {
      reflect.call(mirror, renderer, scene, activeCamera)
    } finally {
      parts.forEach((part, i) => { part.material = originals[i] })
      scene.onBeforeRender = everyFrame
    }
  }
  return mirror
}

// Shows the mirror picture evenly dimmed. Reflector's own shader raises the contrast, which turns pale metal gold.
const DARK_GLASS = {
  name: 'DarkGlass',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 seen;
    void main() {
      seen = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 seen;
    void main() {
      gl_FragColor = vec4(min(texture2DProj(tDiffuse, seen).rgb, 6.0) * color * 5.0, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}

function mirrorSize(renderer) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2())
  const scale = Math.min(1, (touchScreen ? 900 : 1600) / Math.max(size.x, size.y, 1))
  return { textureWidth: Math.max(64, Math.round(size.x * scale)), textureHeight: Math.max(64, Math.round(size.y * scale)) }
}

// Links the magnet hangs from
function buildChain(top, material) {
  const pitch = 0.1
  const count = Math.max(1, Math.round((top - MAGNET_TOP) / pitch))
  const links = new THREE.InstancedMesh(new THREE.TorusGeometry(0.05, 0.016, 6, 12), material, count)
  const link = new THREE.Object3D()
  for (let i = 0; i < count; i++) {
    link.position.set(0, MAGNET_TOP + 0.04 + i * pitch, MAGNET_Z)
    link.rotation.y = i % 2 ? Math.PI / 2 : 0
    link.scale.y = 1.4
    link.updateMatrix()
    links.setMatrixAt(i, link.matrix)
  }
  links.frustumCulled = false
  return links
}

// ============================================================================
// Light rig: a dark studio lit by rows of light tubes
// ============================================================================
const STAGE_RADIUS = 16
// Which way each tube runs, its side of the car, distance out, height, length & brightness
const TUBES = [-1, 1].flatMap(side => [
  { along: 'z', side, out: 2.2, y: 5.0, length: 7.2, glow: 26 },
  { along: 'z', side, out: 3.4, y: 4.5, length: 7.6, glow: 20 },
  { along: 'z', side, out: 4.7, y: 3.7, length: 8.0, glow: 16 },
  { along: 'z', side, out: 5.6, y: 2.7, length: 8.0, glow: 10 },
  { along: 'x', side, out: 3.95, y: 5.0, length: 4.0, glow: 26 }
])

function buildLightRig({ camera, renderer, groundMesh, floorRing }) {
  const rig = new THREE.Group()
  const tubes = TUBES.map(spec => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(spec.glow), transparent: true })
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, spec.length, 6, 12), material)
    if (spec.along === 'z') mesh.rotation.x = Math.PI / 2
    else mesh.rotation.z = Math.PI / 2
    mesh.position.set(spec.along === 'z' ? spec.side * spec.out : 0, spec.y, spec.along === 'z' ? 0 : spec.side * spec.out)
    rig.add(mesh)
    return { ...spec, mesh, material }
  })
  const frame = buildTruss()
  const backdrop = buildBackdrop()
  rig.add(frame, backdrop)

  // Floor: gloss black, with the red circle from the original studio
  floorRing.material.opacity = 0.75
  floorRing.material.depthWrite = false
  floorRing.position.y = 0.008
  groundMesh.scale.setScalar(STAGE_RADIUS / 14)
  Object.assign(groundMesh.material, { metalness: 0, roughness: 0.8, transparent: true, opacity: 0.4, depthWrite: false })
  groundMesh.material.color.set(0x0b0c0f)
  groundMesh.position.y = 0.004
  // Phones do without the reflection: it means drawing the car twice
  if (!touchScreen) rig.add(buildMirror(STAGE_RADIUS, camera, {
    ...mirrorSize(renderer), color: 0x343639, shader: DARK_GLASS, show: (mirror, on) => { mirror.visible = on }
  }))

  // Whatever hangs between the viewer & the car fades out. The backdrop is drawn every frame, & by then
  // the camera is final (the driver's seat moves it just before each frame).
  const eye = new THREE.Vector3()
  let last = performance.now()
  backdrop.frustumCulled = false
  backdrop.onBeforeRender = (_renderer, _scene, activeCamera) => {
    if (activeCamera !== camera) return
    const now = performance.now()
    const change = Math.min(now - last, 100) / 250
    last = now
    eye.setFromMatrixPosition(camera.matrixWorld)
    for (const t of tubes) {
      const outward = (t.along === 'z' ? eye.x : eye.z) * t.side
      const inTheWay = eye.y > t.y - 0.3 || outward > t.out - 0.3
      t.material.opacity = THREE.MathUtils.clamp(t.material.opacity + (inTheWay ? -change : change), 0, 1)
      t.mesh.visible = t.material.opacity > 0
    }
    frame.visible = eye.y < 4.7
  }
  return rig
}

// Black steel truss that carries the tubes & the magnet
function buildTruss() {
  const group = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.5, metalness: 0.7 })
  const bars = []
  const bar = (size, position, tilt = 0) => bars.push(new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)),
    new THREE.Vector3(...size)
  ))
  for (const x of [-0.9, 0.9]) {
    for (const y of [5.35, 5.75]) bar([0.05, 0.05, 11], [x, y, 0])
    for (let i = 0; i < 20; i++) bar([0.03, 0.66, 0.03], [x, 5.55, -5.2 + i * 0.547], i % 2 ? 0.9 : -0.9)
  }
  for (const z of [-3.95, MAGNET_Z, 3.95]) bar([1.85, 0.06, 0.06], [0, 5.35, z])
  const truss = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, bars.length)
  bars.forEach((matrix, i) => truss.setMatrixAt(i, matrix))
  group.add(truss, buildChain(5.35, steel))
  return group
}

// Wall all round, glowing dark red at the bottom
function buildBackdrop() {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const g = canvas.getContext('2d')
  const fade = g.createLinearGradient(0, canvas.height, 0, 0)
  fade.addColorStop(0, '#4a0b0d')
  fade.addColorStop(0.35, '#1c0708')
  fade.addColorStop(1, '#060709')
  g.fillStyle = fade
  g.fillRect(0, 0, canvas.width, canvas.height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 24, 14, 72, 1, true),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide })
  )
  wall.position.y = 7
  return wall
}

// ============================================================================
// Sunrise lake: 1 mm of still water running flat to the horizon, just after dawn
// ============================================================================
// Low behind the car's passenger side, so the opening view has the sun beside the car
const SUN = new THREE.Vector3(-0.877, 0.048, -0.479).normalize()

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // Light lost by the water at a grazing angle. The step down from the sky is what draws the horizon.
  const vec3 FAR_WATER = vec3(0.60, 0.68, 0.80);
  const vec3 GOLD = vec3(1.0, 0.58, 0.14);
  float fbm(vec2 p) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 5; i++) { sum += size * noise(p); p = p * 2.03 + 7.1; size *= 0.5; }
    return sum;
  }`

// Colour of the sky in direction v (v.y >= 0)
const SKY = `
  vec3 skyColour(vec3 v, vec3 sun) {
    float toSun = max(dot(v, sun), 0.0);
    float side = dot(normalize(v.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5;

    vec3 horizon = mix(vec3(0.30, 0.47, 0.70), vec3(1.00, 0.56, 0.10), smoothstep(0.30, 0.95, side));
    vec3 low = mix(vec3(0.16, 0.35, 0.66), vec3(0.72, 0.55, 0.24), smoothstep(0.35, 1.0, side));
    vec3 c = mix(horizon, low, smoothstep(0.0, 0.13, v.y));
    c = mix(c, vec3(0.075, 0.23, 0.55), smoothstep(0.08, 0.34, v.y));
    c = mix(c, vec3(0.022, 0.095, 0.32), smoothstep(0.30, 0.95, v.y));

    // Long thin clouds, lit yellow from below on the sun's side
    vec2 q = v.xz / (v.y + 0.14);
    float cloud = smoothstep(0.54, 0.80, fbm(q * vec2(0.55, 1.7) + 3.0)) * smoothstep(0.015, 0.10, v.y) * (1.0 - smoothstep(0.35, 0.8, v.y));
    c = mix(c, mix(vec3(0.30, 0.42, 0.62), vec3(1.30, 0.74, 0.24), smoothstep(0.35, 1.0, side)), cloud * 0.7);

    c += GOLD * (pow(toSun, 10.0) * 0.22 + pow(toSun, 160.0) * 1.1);
    return c + vec3(1.0, 0.86, 0.55) * smoothstep(0.99970, 0.99984, dot(v, sun)) * 40.0;
  }`

function buildSunriseLake({ camera, renderer }) {
  const lake = new THREE.Group()

  // The sky is endless: it is drawn by direction alone, behind everything. Below the horizon it shows what
  // the farthest water would (the sky upside down, a little darker), so the edge of the water never appears.
  // glow is up only while the reflection maps are painted. A photo of a sunrise is far brighter towards the
  // sun than a screen can show, & that difference is what puts the gold streaks on the paint.
  const glow = { value: 0 }
  lake.userData.whilePainting = on => { glow.value = on ? 1 : 0 }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { sun: { value: SUN }, glow },
    vertexShader: `
      varying vec3 way;
      void main() {
        way = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position.z = 0.0; // the mirror's camera cuts away everything below the water, sky included
      }`,
    fragmentShader: `
      varying vec3 way;
      uniform vec3 sun;
      uniform float glow;
      ${NOISE}
      ${SKY}
      void main() {
        vec3 v = normalize(way);
        bool belowHorizon = v.y < 0.0;
        v.y = abs(v.y);
        vec3 c = skyColour(v, sun);
        float toSun = max(dot(v, sun), 0.0);
        float side = dot(normalize(v.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5;
        c += glow * GOLD * (3.2 * pow(toSun, 5.0) + 2.6 * exp(-v.y * 9.0) * smoothstep(0.62, 1.0, side));
        if (belowHorizon) c *= FAR_WATER;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder = -10
  sky.frustumCulled = false
  lake.add(sky)

  const time = { value: 0 }
  const water = buildMirror(100, camera, {
    ...mirrorSize(renderer),
    // Without the mirror the water still shows the sky, but not the car
    show: (mirror, on) => { mirror.material.uniforms.mirrored.value = on },
    shader: {
      name: 'ThinWater',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time, mirrored: { value: true }, sun: { value: SUN } },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 seen;
        varying vec3 place;
        void main() {
          seen = textureMatrix * vec4(position, 1.0);
          vec4 world = modelMatrix * vec4(position, 1.0);
          place = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float time;
        uniform bool mirrored;
        uniform vec3 sun;
        varying vec4 seen;
        varying vec3 place;
        ${NOISE}
        ${SKY}
        void main() {
          vec3 toEye = cameraPosition - place;
          float far = length(toEye);
          toEye /= far;
          // Barely a ripple: water this thin cannot carry a wave
          vec2 p = place.xz;
          vec2 ripple = vec2(noise(p * 2.3 + time * 0.10), noise(p * 2.3 + 40.0 - time * 0.08)) - 0.5;
          ripple += 0.5 * (vec2(noise(p * 7.0 - time * 0.16), noise(p * 7.0 + 90.0 + time * 0.13)) - 0.5);
          ripple *= 0.010 / (1.0 + far * 0.10);
          vec3 above;
          if (mirrored) above = texture2D(tDiffuse, seen.xy / seen.w + ripple).rgb;
          else above = skyColour(normalize(vec3(-toEye.x + ripple.x, max(toEye.y, 0.0), -toEye.z + ripple.y)), sun);

          // Looking down you see the pale lake bed through it; towards the horizon only the sky
          vec3 bed = vec3(0.10, 0.16, 0.25) * (0.78 + 0.44 * fbm(p * 0.9)) * (0.92 + 0.16 * noise(p * 26.0));
          float shine = clamp(0.42 + 0.58 * pow(1.0 - max(toEye.y, 0.0), 2.2), 0.0, 1.0);
          vec3 c = mix(bed, above * FAR_WATER, shine);
          // Path of sparks towards the sun
          float path = pow(max(dot(normalize(-toEye.xz), normalize(sun.xz)), 0.0), 220.0);
          c += vec3(1.0, 0.62, 0.20) * path * smoothstep(0.62, 0.90, noise(p * 9.0 + time * 0.35)) * smoothstep(8.0, 26.0, far) * 0.6;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }
  })
  const chain = buildChain(40, new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.45, metalness: 0.8 }))
  lake.add(water, chain)

  const eye = new THREE.Vector3()
  sky.onBeforeRender = (_renderer, _scene, activeCamera) => {
    if (activeCamera !== camera) return
    eye.setFromMatrixPosition(camera.matrixWorld)
    chain.visible = eye.y < 4.7
    if (!reducedMotion) water.material.uniforms.time.value = (performance.now() / 1000) % 1000
  }
  return lake
}
