// Draws the car only when the picture would change.
//
// A parked car nobody is touching costs nothing this way, & the shadows are made again only when
// something that casts one has moved. Parts animate from many places (carmodel.js, & the other modules
// just before each frame), so instead of asking them all this looks at the scene itself.
//
// For new parts: an easing that never quite reaches its goal keeps the page drawing for good, so end it
// on the goal. Movement made only inside a shader is not noticed here: see `moves` in carsettings.js.

const AWAKE = 3000 // ms of drawing after the last change or input: time for a click's animation to begin
const LOOK_AGAIN = 250 // ms between looks at a resting scene, for parts that arrive on their own
const SCENERY_FRAME = 30 // ms between frames when only the water moves. carsettings.js calls under 20 a second slow.

export function createRedraw({ scene, camera, renderer, controls, container, scenery }) {
  const look = watchScene(scene, camera)
  let awakeUntil = 0
  let resting = false
  let lastLook = 0
  let lastFrame = 0
  let onScreen = true

  const wake = () => { awakeUntil = performance.now() + AWAKE }
  for (const type of ['pointerdown', 'pointerup', 'click', 'wheel', 'keydown', 'input', 'change', 'visibilitychange']) {
    document.addEventListener(type, wake, { capture: true, passive: true })
  }
  // The driver's seat view turns the camera itself, without the orbit controls
  document.addEventListener('pointermove', evt => { if (evt.buttons) wake() }, { capture: true, passive: true })
  controls.addEventListener('change', wake)
  renderer.domElement.addEventListener('webglcontextrestored', wake)
  new IntersectionObserver(entries => {
    onScreen = entries[entries.length - 1].isIntersecting
    wake()
  }).observe(container)

  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  function check() {
    const { picture, shadows } = look()
    if (shadows) renderer.shadowMap.needsUpdate = true
    if (picture || shadows) wake()
  }

  return {
    wake,
    // Called on every animation frame
    draw(now) {
      if (!onScreen) {
        resting = true
        return
      }
      if (performance.now() > awakeUntil) {
        if (now - lastLook > LOOK_AGAIN) {
          lastLook = now
          scene.updateMatrixWorld()
          check()
        }
        const sceneryDue = scenery.moves() && now - lastFrame > SCENERY_FRAME
        if (performance.now() > awakeUntil && !sceneryDue) {
          resting = !scenery.moves()
          return
        }
      }
      if (resting) scenery.rested()
      resting = false
      lastFrame = now
      renderer.render(scene, camera)
      // Looked at after drawing, when every module has had its turn. What moved in this frame is still
      // moving in the next, which then has new shadows.
      check()
    }
  }
}

// Returns a function that says whether the picture or the shadows have changed since it was last called
function watchScene(scene, camera) {
  let seen = new Float64Array(1 << 16)
  let length = 0
  let at = 0
  let changed = false

  function put(value) {
    if (at === seen.length) {
      const larger = new Float64Array(seen.length * 2)
      larger.set(seen)
      seen = larger
    }
    if (seen[at] !== value) {
      seen[at] = value
      changed = true
    }
    at++
  }
  const putAll = values => { for (let i = 0; i < values.length; i++) put(values[i]) }
  const putColour = colour => { if (colour) { put(colour.r); put(colour.g); put(colour.b) } }

  const casts = object => object.isMesh && object.castShadow
  function shape(object) {
    put(object.id)
    putAll(object.matrixWorld.elements)
    if (object.isMesh) {
      put(object.geometry.id)
      put(object.geometry.attributes.position?.version ?? 0)
      put(object.instanceMatrix?.version ?? 0)
    } else if (object.target) putAll(object.target.matrixWorld.elements)
  }
  function finish(object) {
    if (object.isLight) {
      put(object.intensity)
      putColour(object.color)
      putColour(object.groundColor)
      return
    }
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      put(material.id) // not its version: three.js raises that on every frame for two-sided glass
      put(material.opacity)
      put(material.emissiveIntensity ?? 0)
      putColour(material.color)
      putColour(material.emissive)
    }
  }

  const casters = []
  const others = []
  function sort(object) {
    if (casts(object) || object.isLight && object.castShadow) casters.push(object)
    else if (object.isMesh || object.isLight) others.push(object)
  }

  return () => {
    casters.length = others.length = 0
    scene.traverseVisible(sort)
    at = 0
    changed = false
    put(casters.length)
    casters.forEach(shape)
    const shadows = changed

    changed = false
    put(others.length)
    others.forEach(shape)
    casters.forEach(finish)
    others.forEach(finish)
    putAll(camera.matrixWorld.elements)
    putAll(camera.projectionMatrix.elements)
    const picture = changed || at !== length
    length = at
    return { picture, shadows }
  }
}
