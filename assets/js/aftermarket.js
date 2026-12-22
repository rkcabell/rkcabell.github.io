// Optional aftermarket parts for the 124 Spider Abarth, switched on and off from the "Parts" panel.
// Called by carmodel.js once scene.gltf is in the scene. The car is stock until a part is chosen.
// Models: assets/models/car/sculta/aftermarket_*.sculta. Products & links: plans/aftermarket-parts.md
import * as THREE from 'three'

const GLB_VERSION = 5 // raise after rebuilding any aftermarket_*.glb
const LID_HOME = [0, 0.905, -1.210] // where trunkPivot sits with the lid shut; its parts are drawn in car space

const VIEWS = {
  front: [new THREE.Vector3(1.75, 0.85, 3.75), new THREE.Vector3(0, 0.45, 0.9)],
  rear: [new THREE.Vector3(2.0, 1.45, -3.7), new THREE.Vector3(0, 0.72, -1.1)],
  tips: [new THREE.Vector3(1.25, 0.62, -3.25), new THREE.Vector3(0.3, 0.36, -1.85)],
  side: [new THREE.Vector3(3.4, 1.75, -2.4), new THREE.Vector3(0, 0.75, -0.3)]
}

// slots: parts that share one cannot be fitted together. on: 'lid' rides on the trunk lid, 'car' does not.
const PARTS = [
  {
    id: 'frontlip',
    label: 'Front Lip',
    follows: 'Three Hundred carbon front lip',
    link: 'https://drivendistrict.com/products/three-hundred-abarth-124-spider-carbon-fiber-front-lip',
    slots: ['nose'],
    on: 'car',
    view: 'front'
  },
  {
    id: 'ducktail',
    label: 'Duck Tail',
    follows: 'Three Hundred carbon duckbill',
    link: 'https://drivendistrict.com/products/three-hundred-fiat-abarth-124-spider-carbon-fiber-duckbill-spoiler',
    slots: ['lid edge'],
    on: 'lid',
    view: 'rear'
  },
  {
    id: 'lowwing',
    label: 'Low Wing',
    follows: 'Three Hundred carbon wing',
    link: 'https://drivendistrict.com/products/three-hundred-fiat-abarth-124-spider-carbon-fiber-rear-wing-spoiler',
    slots: ['lid'], // made to stand in front of the same maker's duck tail
    on: 'lid',
    view: 'rear'
  },
  {
    id: 'gtwing',
    label: 'GT Wing',
    follows: 'APR Performance GTC-200',
    link: 'https://www.vividracing.com/store/exterior/192824/apr-performance-gtc-200-carbon-fiber-adjustable-wing-fiat-124-spyder-2016-2020',
    slots: ['lid', 'lid edge'],
    on: 'lid',
    view: 'rear'
  },
  {
    id: 'luggagerack',
    label: 'Luggage Rack',
    follows: 'ClassicBootRacks CT/F124SA',
    link: 'https://sites.google.com/site/classicbootracks/cars/modern-post-1996/fiat/fiat-124-spider-2016-onwards',
    slots: ['lid', 'lid edge'],
    on: 'lid',
    view: 'rear'
  },
  {
    id: 'bikerack',
    label: 'Bike Rack',
    follows: 'Curt C11435 hitch, Saris Bones 2',
    link: 'https://www.etrailer.com/Trailer-Hitch/Fiat/124+Spider/2020/C11435.html?vehicleid=20206003598',
    slots: ['hitch'],
    on: 'car',
    view: 'rear'
  },
  {
    id: 'hardtop',
    label: 'Carbon Hard Top',
    follows: 'Abarth 124 GT factory roof',
    link: 'https://www.designboom.com/technology/fiat-abarth-124-gt-geneva-motor-show-03-05-2018/',
    slots: ['roof'],
    on: 'car',
    view: 'side'
  },
  {
    id: 'exhaust',
    label: 'Titanium Exhaust Tips',
    follows: 'Three Hundred titanium tails',
    link: 'https://www.nengun.com/three-hundred/muffler-tail-finisher-titanium-tail-for-abarth-124-spider',
    slots: ['tips'], // sleeves over the stock tips, so those stay
    on: 'car',
    view: 'tips'
  }
]

// Heat colours of titanium, [metres from the hot end, colour]
const BLUING = [[0, '#2a3f9e'], [0.018, '#2446c4'], [0.034, '#3a55d8'], [0.044, '#5a4cc0'], [0.051, '#85489f'], [0.057, '#a8637a'], [0.063, '#c08e5c'], [0.071, '#cdb07c'], [0.084, '#c6bba6'], [0.1, '#bdb8b0']]
const TIP_SLASH = Math.tan(18 * Math.PI / 180)

const STYLE = `
.car-parts-panel {
  position: absolute;
  left: 0.75rem;
  bottom: 0.75rem;
  z-index: 24;
  width: 290px;
  max-height: calc(100% - 9rem);
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 0.4rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(15, 18, 24, 0.9);
  backdrop-filter: blur(12px);
  text-align: left;
}
.car-parts-panel[hidden] { display: none; }
.car-parts-row { display: flex; align-items: center; gap: 0.3rem; }
.car-parts-row + .car-parts-row { border-top: 1px solid rgba(255, 255, 255, 0.08); }
.car-parts-toggle {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.3rem 0.4rem;
  border: 0;
  border-radius: 8px;
  background: none;
  color: #f3f4f6;
  font-size: 0.82rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.car-parts-toggle:hover { background: rgba(255, 255, 255, 0.07); }
.car-parts-toggle:focus-visible, .car-parts-link:focus-visible { outline: 2px solid #facc15; outline-offset: -2px; }
.car-parts-toggle small { display: block; color: #9ca3af; font-size: 0.7rem; font-weight: 400; }
.car-parts-switch {
  flex: 0 0 auto;
  width: 30px;
  height: 18px;
  border-radius: 999px;
  background: #4b5563;
  position: relative;
  transition: background-color 0.16s ease;
}
.car-parts-switch::after {
  content: '';
  position: absolute;
  inset: 2px auto 2px 2px;
  width: 14px;
  border-radius: 50%;
  background: #fff;
  transition: translate 0.16s ease;
}
.car-parts-toggle[aria-pressed="true"] .car-parts-switch { background: #c4161c; }
.car-parts-toggle[aria-pressed="true"] .car-parts-switch::after { translate: 12px 0; }
.car-parts-toggle[aria-busy="true"] .car-parts-switch { opacity: 0.5; }
.car-parts-link {
  flex: 0 0 auto;
  width: 36px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  color: #9ca3af;
  text-decoration: none;
}
.car-parts-link:hover { color: #fff; }
@media (max-width: 640px) {
  .car-parts-panel { left: 0.5rem; right: 0.5rem; bottom: 0.5rem; width: auto; max-height: 40%; }
}
@media (prefers-reduced-motion: reduce) {
  .car-parts-switch, .car-parts-switch::after { transition: none; }
}
`

function createBluingTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0)
  for (const [d, color] of BLUING) gradient.addColorStop(d / BLUING.at(-1)[0], color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, 1)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function setupAftermarket({
  scene, camera, controls, // TEMP-DEV
  renderer, loader, carRoot, trunkPivot, startCameraGlide,
  createCarbonTrimMaterial, assignBoxUVs, rubyEnvMap
}) {
  const pressed = id => document.getElementById(id)?.getAttribute('aria-pressed') === 'true'
  const carbon = createCarbonTrimMaterial()
  // Sculta exports plain colours: these get something to reflect as well
  const metal = (color, roughness, metalness, envMapIntensity) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: rubyEnvMap, envMapIntensity })
    return mesh => { mesh.material = material }
  }
  // Tinted window: dark see-through colour with full-strength reflections on top
  const roofGlass = new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    roughness: 0.12,
    metalness: 0,
    envMap: rubyEnvMap,
    envMapIntensity: 0.18,
    transparent: true,
    opacity: 0.3,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false
  })
  const blued = new THREE.MeshStandardMaterial({ map: createBluingTexture(), roughness: 0.17, metalness: 1, envMap: rubyEnvMap, envMapIntensity: 1.5 })
  const finishes = {
    tip_bore: metal(0x0c0c0d, 0.85, 0.2, 0.3),
    // u runs forward from the slash-cut end, whatever the height of the point
    blued_titanium: mesh => {
      const at = mesh.geometry.attributes.position
      mesh.geometry.computeBoundingBox()
      const { min, max } = mesh.geometry.boundingBox
      const rim = max.z - min.z < 0.05
      const uv = new Float32Array(at.count * 2)
      for (let i = 0; i < at.count; i++) {
        uv[i * 2] = rim ? 0 : (at.getZ(i) - min.z - (max.y - at.getY(i)) * TIP_SLASH) / BLUING.at(-1)[0]
        uv[i * 2 + 1] = 0.5
      }
      mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      mesh.material = blued
    },
    powder_black: metal(0x141416, 0.55, 0.25, 0.7),
    bolt_steel: metal(0xb9bcc1, 0.3, 0.85, 1),
    polished_steel: metal(0xe8eaee, 0.09, 1, 1.15),
    strap_grey: metal(0x4a4c50, 0.7, 0, 0.4),
    amber_plastic: metal(0xd07c10, 0.45, 0, 0.5),
    rubber: metal(0x0f0f10, 0.9, 0, 0.3),
    roof_lining: metal(0x17181a, 0.95, 0, 0.25),
    black_glass: metal(0x050506, 0.08, 0, 1),
    heater_wire: metal(0x6e3c1c, 0.5, 0.4, 0.5),
    roof_glass: mesh => {
      mesh.material = roofGlass
      mesh.userData.clear = true
    },
    carbon: mesh => {
      assignBoxUVs(mesh, 0.024)
      mesh.material = carbon
    }
  }

  // Each model is fetched the first time its part is switched on
  function load(part) {
    part.loading ??= loader.loadAsync(`glb/aftermarket_${part.id}.glb?v=${GLB_VERSION}`).then(({ scene: root }) => {
      root.name = `aftermarket_${part.id}`
      root.traverse(child => {
        if (!child.isMesh) return
        finishes[child.material.name]?.(child)
        child.castShadow = !child.userData.clear
        child.receiveShadow = true
      })
      if (part.on === 'lid') {
        root.position.fromArray(LID_HOME).negate()
        trunkPivot.add(root)
      } else {
        carRoot.add(root)
      }
      part.root = root
      show(part) // the hard top stays out of sight until the soft top has folded
    })
    return part.loading
  }

  function setFitted(part, fitted) {
    if (part.fitted === fitted) return
    part.fitted = fitted
    if (fitted) {
      for (const other of PARTS) {
        if (other !== part && other.fitted && other.slots.some(s => part.slots.includes(s))) setFitted(other, false)
      }
      Promise.all([load(part), clearTheWay(part)]).catch(err => {
        console.warn(`aftermarket_${part.id}.glb could not be loaded:`, err)
        part.loading = null // so the next press tries again
        part.fitted = false
      }).finally(() => show(part))
    } else if (part.id === 'hardtop') {
      softTop()?.lock?.(false)
    }
    show(part)
  }

  // The hard top sits where the raised soft top goes: softtop.js folds that first and keeps it down
  const softTop = () => carRoot.getObjectByName('soft_top')?.userData
  async function clearTheWay(part) {
    if (part.id !== 'hardtop') return
    part.waiting = true
    if (await softTop()?.lock?.(true) !== false) part.waiting = false
  }

  function show(part) {
    const ready = Boolean(part.root) && !part.waiting
    if (part.root) part.root.visible = part.fitted && ready
    part.button.setAttribute('aria-pressed', String(part.fitted))
    part.button.setAttribute('aria-busy', String(part.fitted && !ready))
  }

  buildPanel()

  function buildPanel() {
    const bar = document.querySelector('.car-hud-bar')
    if (!bar) return
    const style = document.createElement('style')
    style.textContent = STYLE
    document.head.append(style)

    const panel = document.createElement('div')
    panel.id = 'car-parts-panel'
    panel.className = 'car-parts-panel'
    panel.setAttribute('role', 'group')
    panel.setAttribute('aria-label', 'Aftermarket parts')
    panel.hidden = true
    for (const part of PARTS) {
      part.fitted = false
      const row = document.createElement('div')
      row.className = 'car-parts-row'
      part.button = document.createElement('button')
      part.button.type = 'button'
      part.button.className = 'car-parts-toggle'
      part.button.innerHTML = `<span class="car-parts-switch" aria-hidden="true"></span><span>${part.label}<small>${part.follows}</small></span>`
      part.button.addEventListener('click', () => {
        setFitted(part, !part.fitted)
        // Turn to the part, unless the visitor is in a view of its own
        if (part.fitted && !pressed('btn-underside') && !pressed('btn-driver-seat')) startCameraGlide(...VIEWS[part.view], 780)
      })
      const link = document.createElement('a')
      link.className = 'car-parts-link'
      link.href = part.link
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = '\u2197'
      link.title = `See the ${part.follows}`
      link.setAttribute('aria-label', link.title)
      row.append(part.button, link)
      panel.append(row)
      show(part)
    }
    renderer.domElement.parentElement.append(panel)

    const open = document.createElement('button')
    open.type = 'button'
    open.id = 'btn-parts'
    open.className = 'car-hud-btn'
    open.textContent = 'Parts'
    open.setAttribute('aria-controls', panel.id)
    const setOpen = on => {
      panel.hidden = !on
      if (on) document.getElementById('inspector-close')?.click() // on a phone both sit at the bottom
      open.setAttribute('aria-expanded', String(on))
    }
    open.addEventListener('click', () => setOpen(panel.hidden))
    panel.addEventListener('keydown', evt => {
      if (evt.key !== 'Escape') return
      evt.stopPropagation()
      setOpen(false)
      open.focus()
    })
    setOpen(false)
    const before = document.getElementById('btn-rear-view')
    if (before) before.before(open)
    else bar.append(open)
  }

  // TEMP-DEV start
  if (location.hash === '#dev') {
    const sheet = (views, cols = 2) => {
      const c = document.getElementById('am-sheet') || document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'am-sheet' }))
      c.style.cssText = 'position:fixed;inset:0;z-index:99999;width:100vw;height:100vh;background:#000'
      c.width = innerWidth * 1.5
      c.height = innerHeight * 1.5
      const w = Math.floor(c.width / cols)
      const h = Math.floor(c.height / Math.ceil(views.length / cols))
      const size = renderer.getSize(new THREE.Vector2())
      const ratio = renderer.getPixelRatio()
      renderer.setPixelRatio(1)
      renderer.setSize(w, h, false)
      views.forEach(([p, t, f = 35], i) => {
        const cam = new THREE.PerspectiveCamera(f, w / h, 0.02, 60)
        cam.position.set(...p)
        cam.lookAt(new THREE.Vector3(...t))
        cam.updateMatrixWorld(true)
        renderer.render(scene, cam)
        c.getContext('2d').drawImage(renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h)
      })
      renderer.setPixelRatio(ratio)
      renderer.setSize(size.x, size.y, false)
    }
    const fit = async (...ids) => {
      for (const p of PARTS) setFitted(p, ids.includes(p.id))
      while (PARTS.some(p => p.fitted && (!p.root || p.waiting))) await new Promise(resolve => setTimeout(resolve, 100))
    }
    window.am = { fit, THREE, scene, camera, controls, renderer, carRoot, trunkPivot, PARTS, sheet, setFitted: (id, on) => setFitted(PARTS.find(p => p.id === id), on) }
  }
  // TEMP-DEV end
  return { parts: PARTS, setFitted: (id, on) => setFitted(PARTS.find(p => p.id === id), on) }
}
