// Gets the shader programs ready before they are needed.
//
// The graphics card needs about half a second for each of the car's programs. Drawing with one that is
// not ready stops the whole page until it is, one program after another: minutes on a first visit.
// Asked for ahead of time, they are made side by side while the page stays free.
//
// A program is made for one exact number of lights, so this has to wait until every part that brings a
// light has been added. A light added later makes all of them again: change its intensity instead.
import * as THREE from 'three'

// Programs being made at a time. Each keeps a processor core busy, & the page needs one too.
const AT_ONCE = Math.max(2, (navigator.hardwareConcurrency || 4) - 2)
const SLICE = 20 // ms of asking before the page gets a turn

export function createShaderWarmup({ renderer, scene, camera }) {
  // Pictures drawn for the floor mirror & for the view through glass skip the screen's colour treatment,
  // so they need programs of their own. Any render target gives those.
  const offscreen = new THREE.WebGLRenderTarget(1, 1)

  const { programs } = renderer.info
  const waiting = () => programs.filter(program => !program.isReady()).length
  const newest = () => programs.reduce((id, program) => Math.max(id, program.id), -1)
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  const materialsOf = mesh => [mesh.material].flat().filter(Boolean)

  // Asks for a mesh's programs, as they will be once `change` is made to its materials
  function askOne(mesh, target, change) {
    const materials = change ? materialsOf(mesh) : []
    const before = materials.map(material => Object.fromEntries(Object.keys(change).map(key => [key, material[key]])))
    const set = values => materials.forEach((material, i) => {
      Object.assign(material, values(i))
      material.needsUpdate = true
    })
    const targetBefore = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    set(() => change)
    renderer.compile(mesh, camera, scene)
    set(i => before[i])
    renderer.setRenderTarget(targetBefore)
  }

  async function ask(meshes, change, progress = () => {}) {
    let sliceStart = performance.now()
    let asked = 0
    for (const target of [null, offscreen]) {
      for (const mesh of meshes) {
        while (waiting() >= AT_ONCE) await pause(10)
        if (performance.now() - sliceStart > SLICE) {
          progress(asked / meshes.length / 2)
          await pause(0)
          sliceStart = performance.now()
        }
        askOne(mesh, target, change)
        asked++
      }
    }
    while (waiting()) await pause(10)
  }

  return {
    // Resolves once everything in the scene can be drawn without a wait. progress(share) runs meanwhile.
    async everything(progress) {
      for (let last = -2; last !== newest();) {
        // Asked again until nothing new turns up: some parts get their final finish a moment after they arrive
        last = newest()
        const meshes = []
        scene.traverse(object => { if (object.material) meshes.push(object) })
        await ask(meshes, null, progress)
        // The inside of two-sided glass is drawn on its own
        await ask(meshes.filter(mesh => materialsOf(mesh).some(m => m.transmission > 0 && m.side === THREE.DoubleSide)), { side: THREE.BackSide })
      }
    },
    // Solid parts that fade away need other programs while they are see-through
    fading: meshes => ask(meshes, { transparent: true })
  }
}
