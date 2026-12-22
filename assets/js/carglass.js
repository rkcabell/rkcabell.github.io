// Keeps see-through glass (materials with `transmission`, the ruby tail lamps) from slowing the page down.
//
// To show what is behind such glass, three.js first draws the whole scene into a picture of its own: the car
// twice over, & twice more in the floor mirror. Only what sits inside the lamps can be seen through them, so
// here that picture gets just the meshes on the BEHIND_GLASS layer. The glass itself has to be on it too.
import * as THREE from 'three'

export const BEHIND_GLASS = 2 // 1 is the floor mirror's (carsettings.js)

export function limitRefraction(renderer) {
  const { render, setRenderTarget } = renderer
  let camera = null
  let layers = null // the camera's own, while the picture is being drawn

  renderer.render = function (scene, viewCamera) {
    const before = camera
    camera = viewCamera
    try {
      render.call(this, scene, viewCamera)
    } finally {
      camera = before
    }
  }

  // three.js 0.163 has no hook for this pass, but it is the only one drawn into a target like this
  const isPicture = target => target?.samples === 4 && target.texture.minFilter === THREE.LinearMipmapLinearFilter

  renderer.setRenderTarget = function (target, ...rest) {
    if (layers !== null) {
      camera.layers.mask = layers
      layers = null
    }
    if (camera && isPicture(target)) {
      layers = camera.layers.mask
      camera.layers.set(BEHIND_GLASS)
    }
    return setRenderTarget.call(this, target, ...rest)
  }
}
