// Trunk lid hinges and gas struts for the 124 Spider Abarth, plus the short CravenSpeed "Stubby"
// antenna beside the lid. Called by carmodel.js once scene.gltf is in the scene.
// trunkPivot = the group the lid hangs on. carmodel.js turns it about X (0 = shut); the two-link hinge
// here adds the shift that goes with each angle.
// Models: assets/models/car/sculta/trunk_hinges.sculta and stubby_antenna.sculta
import * as THREE from 'three'

// Pins as [z, y] in car metres with the lid shut; the same points are listed in trunk_hinges.sculta
const FRONT_LINK = { body: [-1.3815, 0.8631], lid: [-1.3120, 0.8798] }
const REAR_LINK = { body: [-1.5965, 0.8568], lid: [-1.3480, 0.8842] }
const STRUT = { body: [-1.5240, 0.8500], lid: [-1.3980, 0.8700] }
const GLB_VERSION = 2 // raise after rebuilding trunk_hinges.glb or stubby_antenna.glb
const STEP = THREE.MathUtils.degToRad(1)

// Where a lid point ends up when the lid's pivot group sits at `at` = [z, y], turned by `angle`
function carry([z, y], home, at, angle) {
  const dz = z - home[0]
  const dy = y - home[1]
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [at[0] + dy * s + dz * c, at[1] + dy * c - dz * s]
}

// Two links of fixed length leave the lid one way to move. For each degree of opening, find where
// its pivot group has to sit so that both links keep their length (Newton's method, continued from
// the previous degree). Returns [z, y] for 0, 1, 2 ... 80 degrees.
function solveLidPath(home) {
  const links = [FRONT_LINK, REAR_LINK].map(({ body, lid }) => ({ body, lid, length: Math.hypot(lid[0] - body[0], lid[1] - body[1]) }))
  const path = [home]
  let at = home
  for (let i = 1; i <= 80; i++) {
    for (let pass = 0; pass < 20; pass++) {
      const [a, b] = links.map(({ body, lid, length }) => {
        const p = carry(lid, home, at, i * STEP)
        const d = [p[0] - body[0], p[1] - body[1]]
        const now = Math.hypot(...d)
        return { error: now - length, z: d[0] / now, y: d[1] / now }
      })
      const det = a.z * b.y - a.y * b.z
      at = [at[0] - (a.error * b.y - b.error * a.y) / det, at[1] - (a.z * b.error - b.z * a.error) / det]
      if (Math.abs(a.error) + Math.abs(b.error) < 1e-9) break
    }
    path.push(at)
  }
  return path
}

export function setupTrunkHinges({ carRoot, carExterior, trunkPivot, loader, rubyEnvMap }) {
  const finish = (color, roughness, metalness, reflection) => new THREE.MeshStandardMaterial({
    color, roughness, metalness, envMap: rubyEnvMap, envMapIntensity: reflection
  })
  const materials = {
    antenna_foot: finish(0x18181a, 0.75, 0, 0.3),
    antenna_powdercoat: finish(0x151516, 0.55, 0.25, 0.5),
    hinge_paint: bodyPaint(),
    hinge_bolt: finish(0xb4b7bc, 0.34, 0.7, 0.9),
    strut_cylinder: finish(0x131315, 0.3, 0.3, 0.8),
    strut_end: finish(0x161617, 0.7, 0, 0.3),
    strut_rod: finish(0xe2e4e8, 0.1, 1, 1.1)
  }

  function load(file, onReady) {
    loader.load(`glb/${file}.glb?v=${GLB_VERSION}`, gltf => {
      gltf.scene.name = `sculta_${file}`
      gltf.scene.traverse(child => {
        if (!child.isMesh) return
        child.material = materials[child.material.name] || child.material
        child.castShadow = true
        child.receiveShadow = true
      })
      carRoot.add(gltf.scene)
      onReady(gltf.scene)
    }, undefined, err => console.warn(`${file} could not be loaded:`, err))
  }

  load('stubby_antenna', () => {
    carExterior.traverse(child => {
      if (child.name.startsWith('antenna_part')) child.visible = false
    })
  })

  load('trunk_hinges', root => {
    // The lid brackets ride on the lid; attach them with it shut, whatever it is doing now
    const home = trunkPivot.position.clone()
    const angle = trunkPivot.rotation.x
    trunkPivot.rotation.x = 0
    carRoot.updateMatrixWorld(true)
    trunkPivot.attach(root.getObjectByName('trunk_hinge_lid'))
    trunkPivot.rotation.x = angle
    animateHinge(home, name => root.getObjectByName(name))
  })

  function bodyPaint() {
    let paint = finish(0x9d1818, 0.4, 0, 0.3)
    carExterior.traverse(child => {
      if (child.isMesh && child.name.startsWith('body_fender_rear')) paint = child.material
    })
    return paint
  }

  // Put a part's own pin at `from` and point it at `to`; both are [z, y]
  function aim(part, from, to) {
    part.position.set(0, from[1], from[0])
    part.rotation.x = Math.atan2(to[0] - from[0], to[1] - from[1])
    part.updateMatrixWorld(true)
  }

  function animateHinge(homePosition, part) {
    const home = [homePosition.z, homePosition.y]
    const path = solveLidPath(home)
    let posedAt = null
    const pose = () => {
      const angle = trunkPivot.rotation.x
      if (angle === posedAt) return
      posedAt = angle
      const step = THREE.MathUtils.clamp(angle / STEP, 0, path.length - 1.001)
      const i = Math.floor(step)
      const at = [0, 1].map(k => path[i][k] + (path[i + 1][k] - path[i][k]) * (step - i))
      trunkPivot.position.set(homePosition.x, at[1], at[0])
      trunkPivot.updateMatrixWorld(true)
      const onLid = ({ lid }) => carry(lid, home, at, angle)
      aim(part('trunk_link_front'), FRONT_LINK.body, onLid(FRONT_LINK))
      aim(part('trunk_link_rear'), REAR_LINK.body, onLid(REAR_LINK))
      aim(part('trunk_strut_cylinder'), onLid(STRUT), STRUT.body)
      aim(part('trunk_strut_rod'), STRUT.body, onLid(STRUT))
    }
    const scene = carRoot.parent
    const previous = scene.onBeforeRender
    scene.onBeforeRender = function (...args) {
      previous.apply(this, args)
      pose()
    }
  }
}
