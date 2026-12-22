import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.163.0/build/three.module.js'
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.163.0/examples/jsm/controls/OrbitControls.js'

document.addEventListener('DOMContentLoaded', function () {
  // Select container
  const container = document.getElementById('three-container')

  // Scene, Camera, Renderer
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(
    75,
    container.clientWidth / container.clientHeight,
    0.1,
    1000
  )
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(container.clientWidth, container.clientHeight)
  container.appendChild(renderer.domElement)

    // Ambient Light - Softly lights everything
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7); // Soft overall light
    scene.add(ambientLight);

    // Directional Light - Adds depth and shading
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    // Create an "atmosphere" glow sphere
    const glowGeometry = new THREE.SphereGeometry(1.32, 64, 64); // Slightly larger than main sphere
    const glowMaterial = new THREE.MeshBasicMaterial({
        color: 0x6699ff, // Light blue glow
        transparent: true,
        opacity: 0.2, // Adjust for desired glow strength
        side: THREE.BackSide // Makes the glow appear around the edges
    });
    const atmosphere = new THREE.Mesh(glowGeometry, glowMaterial);
    scene.add(atmosphere);


  // Create Sphere
  const geometry = new THREE.SphereGeometry(1.3, 64, 64)
  const sphere = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())
  scene.add(sphere)

  // The maps are flat 2:1 drawings. Wrapped straight onto the sphere, their top and
  // bottom rows get squeezed into a point and the poles turn into spokes. So each map
  // is first copied onto the six faces of a cube, which has no poles, and the planet
  // looks its colour up by direction from the centre. Places stay where they were.
  const cubeMap = new THREE.WebGLCubeRenderTarget(1024)
  cubeMap.texture.anisotropy = renderer.capabilities.getMaxAnisotropy()

  const planetMaterial = new THREE.MeshStandardMaterial()
  planetMaterial.onBeforeCompile = function (shader) {
    shader.uniforms.planetMap = { value: cubeMap.texture }
    shader.vertexShader = 'varying vec3 vPlanetDir;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vPlanetDir = vec3(position.xy, -position.z);'
    )
    shader.fragmentShader = 'uniform samplerCube planetMap;\nvarying vec3 vPlanetDir;\n' + shader.fragmentShader.replace(
      // the -0.5 keeps small lettering crisp
      '#include <map_fragment>',
      'diffuseColor *= textureCube(planetMap, vPlanetDir, -0.5);'
    )
  }

  // Load Initial Texture
  const textureLoader = new THREE.TextureLoader()
  function updateTexture(texturePath) {
    textureLoader.load(texturePath, function (newTexture) {
        newTexture.wrapS = THREE.RepeatWrapping // left and right edges blend into each other
        cubeMap.fromEquirectangularTexture(renderer, newTexture)
        newTexture.dispose()
        sphere.material = planetMaterial
        console.log(`✅ Loaded texture: ${texturePath}`);
    }, undefined, function (error) {
        console.error("❌ Texture loading error:", error);
    });
  }

  // Load the default texture
  updateTexture("/assets/images/maps/default.png");

  // Handle Map Selection
  const mapSelector = document.getElementById("map-selector");
  if (mapSelector) {
      mapSelector.addEventListener("change", function (event) {
          updateTexture(event.target.value);
      });
  }

  // Camera Position
  camera.position.z = 2.5

  // Controls (Mouse Interaction)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true // Smooth movement

  // The view angle is measured top to bottom, so a narrow screen would cut off the
  // globe's sides. Widen it there until the whole globe fits.
  function fitGlobe () {
    camera.aspect = container.clientWidth / container.clientHeight
    const squeeze = Math.min(1, camera.aspect / 0.9)
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(75 / 2)) / squeeze))
    camera.updateProjectionMatrix()
  }
  fitGlobe()

  // Resize Handler
  window.addEventListener('resize', () => {
    fitGlobe()
    renderer.setSize(container.clientWidth, container.clientHeight)
  })

  // Animation Loop
  function animate () {
    requestAnimationFrame(animate)
    controls.update()
    renderer.render(scene, camera)
  }
  animate()
})
