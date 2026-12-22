import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createSettings } from './carsettings.js'
import { setupMenu } from './carmenu.js'
import { createShaderWarmup } from './carshaders.js'
import { createRedraw } from './carredraw.js'
import { BEHIND_GLASS, limitRefraction } from './carglass.js'
import { createSignals } from './carsignals.js'
import { buildLampInside } from './taillamp.js'

// ============================================================================
// 2019 Fiat 124 Spider Abarth — Step 4 Hybrid Interactive 3D Showcase
//   Step 2: 1.4L MultiAir Turbo Engine Bay & hood liner (built in enginebay.js)
//   Step 3: Suspension, Bilstein Coilovers, Brembo Calipers & Quad Exhaust
//           (suspension_abarth.glb + abarth_wheel.glb)
//   Step 4: Trunk Interior, Scissor Jack, Tools, Tire Service Kit & Lid Liner
//           (trunk_bay.glb + trunk_liner.glb)
//   Exterior detail: red front tow eye cap in the upper grille (front_tow_cap.glb)
//   and the hexagon mesh with its filled outer cells (grille_blanks.glb);
//   Abarth lower bumper: corner frames, fog light rings, lower grille & splitter (front_bumper.glb);
//   crystal-cut turn signal & fog light optics (corner_lights.glb)
// Coordinates locked to assets/models/car/sculta/rig_spec.json:
//   Three.js Y-up, +Z front, +X left/driver, ground Y = 0.000
//   Sculta (x, y, z) -> Three.js (x, z, -y)
// ============================================================================

const RIG_SPEC = {
  sceneOffset: new THREE.Vector3(0.0, 0.679, -0.556),
  hoodPivot: new THREE.Vector3(0.0, 0.87, 0.4),
  hoodOpenRad: THREE.MathUtils.degToRad(-50),
  hoodMeshNames: ['body_bonnet_front_carpaint_0'],
  trunkPivot: new THREE.Vector3(0.0, 0.905, -1.210),
  trunkOpenRad: THREE.MathUtils.degToRad(75),
  trunkMeshNames: [
    'body_bonnet_rear_part01_carpaint_0',
    'body_bonnet_rear_part02_carpaint_0',
    'logo_124_spider_chrome_0',
    'logo_FIAT_rear_part01_chrome_0',
    'logo_FIAT_rear_part02_chrome_0',
    'logo_FIAT_rear_part03_chrome_0',
    'logo_FIAT_rear_part04_red_0',
    'logo_FIAT_rear_part05_clearglass_0',
    'stoplight_rear_LED_clearglass_0',
    'stoplight_rear_part01_chrome_0',
    'stoplight_rear_part02_clearglass_0',
    'stoplight_rear_part03_redglass_0'
  ],
  tireKitCenter: new THREE.Vector3(-0.178, 0.688, -1.340),
  jackCenter: new THREE.Vector3(-0.552, 0.648, -1.592),
  coverCenter: new THREE.Vector3(0.0, 0.72, 1.07),
  propRodPivot: new THREE.Vector3(-0.520, 0.714, 1.522),
  wheelHubFL: new THREE.Vector3(0.755, 0.308, 1.195),
  wheelHubFR: new THREE.Vector3(-0.755, 0.308, 1.195),
  wheelHubRL: new THREE.Vector3(0.755, 0.308, -1.12),
  wheelHubRR: new THREE.Vector3(-0.755, 0.308, -1.12),
  caliperFLCenter: new THREE.Vector3(0.760, 0.356, 1.076),
  caliperRLCenter: new THREE.Vector3(0.758, 0.355, -1.003),
  upperArmFLPivot: new THREE.Vector3(0.518, 0.468, 1.195),
  upperArmRLPivot: new THREE.Vector3(0.515, 0.435, -1.085),
  lowerHingeFL: new THREE.Vector3(0.495, 0.220, 1.195),
  lowerHingeRL: new THREE.Vector3(0.495, 0.195, -1.120),
  axleInnerCVRL: new THREE.Vector3(0.145, 0.220, -1.120),
  // Coilover pivots locked to exact bottom eyelet (zero-clipping real extraction pivot!)
  coiloverFLEyelet: new THREE.Vector3(0.585, 0.228, 1.195),
  coiloverRLEyelet: new THREE.Vector3(0.608, 0.212, -1.185),
  // Meshes replaced by suspension_abarth.glb (note scene.gltf typo: "frot")
  hiddenStockMeshes: [
    'brakes_left_front_part02_black_0',
    'brakes_right_frot_part02_black_0',
    'brakes_left_rear_part02_black_0',
    'brakes_right_rear_part02_black_0',
    'silencer_chrome_0'
  ],
  leftFrontWheelPrefix: ['tire_left_front_', 'wheel_left_front_'],
  leftRearWheelPrefix: ['tire_left_rear_', 'wheel_left_rear_'],
  rightFrontWheelPrefix: ['tire_right_front_', 'wheel_right_front_'],
  rightRearWheelPrefix: ['tire_right_rear_', 'wheel_right_rear_'],
  leftFrontRotorName: 'brakes_left_front_part01_brakedisk_0',
  leftRearRotorName: 'brakes_left_rear_part01_brakedisk_0',
  leftFrontCaliperPrefix: 'brembo_fl_',
  leftRearCaliperPrefix: 'cal_rl_',
  leftFrontUpperArmNames: ['fr_upper_arm_l', 'fr_ubj_boot_l'],
  leftRearUpperArmNames: ['rr_upper_link_l'],
  leftFrontDroopNames: [
    'fr_lower_arm_l', 'fr_lbj_boot_l', 'fr_knuckle_l', 'fr_shield_l',
    'fr_hub_nuts_l', 'fr_tie_rod_l', 'fr_tie_end_l', 'fr_endlink_l', 'fr_endlink_joints_l'
  ],
  leftRearDroopNames: ['rr_links_l', 'rr_upright_l', 'rr_shield_l', 'rr_hub_nut_l', 'rr_endlink_l'],
  leftRearAxleNames: ['rr_axle_l'],
  leftFrontCoiloverNames: [
    'fr_bil_body_l', 'fr_bil_band_l', 'fr_bil_eye_l', 'fr_bil_shaft_l',
    'fr_bil_bump_l', 'fr_perch_lo_l', 'fr_perch_hi_l', 'fr_tophat_l', 'fr_coil_l'
  ],
  leftRearCoiloverNames: [
    'rr_bil_body_l', 'rr_bil_band_l', 'rr_bil_eye_l', 'rr_bil_shaft_l',
    'rr_bil_bump_l', 'rr_perch_lo_l', 'rr_perch_hi_l', 'rr_tophat_l', 'rr_coil_l'
  ]
}

const VIEWS = {
  exterior: {
    pos: new THREE.Vector3(2.95, 1.38, 3.45),
    target: new THREE.Vector3(0.0, 0.62, 0.2)
  },
  engineBay: {
    pos: new THREE.Vector3(1.15, 1.88, 2.38),
    target: new THREE.Vector3(0.0, 0.62, 1.15)
  },
  rear: {
    pos: new THREE.Vector3(0.76, 0.56, -3.55),
    target: new THREE.Vector3(-0.08, 0.30, -1.85)
  },
  trunkBay: {
    pos: new THREE.Vector3(0.36, 2.12, -3.35),
    target: new THREE.Vector3(0.0, 0.86, -1.50)
  }
}

// Stock 2017 Fiat 124 Spider Abarth engine bay hotspots & Owner's Manual specs
const ENGINE_PARTS = [
  {
    id: 'valve_cover',
    label: 'A',
    name: '1.4L MultiAir Turbo Engine',
    badge: 'Powertrain',
    variant: 'abarth',
    pos: [0.02, 0.728, 0.93],
    cameraPos: [0.72, 1.48, 1.98],
    groupKeys: ['engine/engine_cover', 'engine_cover', 'engine/valve_cover', 'valve_cover', 'engine/block_and_head', 'block_and_head'],
    namePrefixes: ['cover_', 'eng_'],
    description:
      '1.4L MultiAir Turbo four-cylinder: single overhead cam, 16 valves, cast-iron block, with electro-hydraulic control of the intake valves.',
    removedDescription:
      'Cover off: four black ignition coils with yellow connector locks, the yellow oil cap, the pink dipstick loop, and the ball mounts the cover snaps onto.',
    specs: [
      ['Output', '164 hp (122 kW) @ 5,500 rpm'],
      ['Peak Torque', '184 lb-ft (250 Nm) @ 2,500 rpm'],
      ['Displacement / Comp.', '1,368 cc (9.8:1)'],
      ['Fuel Spec', '91 Octane Rec. (87 Min.)']
    ],
    manualRef: 'Owner’s Manual p. 237, 276 (PDF p. 239, 278)'
  },
  {
    id: 'strut_brace',
    label: 'S',
    name: 'Front Strut Tower Brace',
    badge: 'Chassis',
    variant: 'abarth',
    pos: [0, 0.764, 0.772],
    cameraPos: [0.05, 1.52, 1.82],
    groupKeys: ['engine/strut_brace', 'strut_brace'],
    namePrefixes: ['brace_'],
    description:
      'Factory Abarth brace in satin black. Two curved bars run from the strut towers to two mounts on the cowl, and a flat cross bar joins them.',
    specs: [
      ['Layout', 'Two side bars + cross bar'],
      ['Finish', 'Satin black'],
      ['Mounts', 'Two towers, two cowl studs']
    ],
    manualRef: '2019 124 Spider Abarth OEM Equipment'
  },
  {
    id: 'turbocharger',
    label: 'T',
    name: 'Garrett Turbocharger',
    badge: 'Forced Induction',
    variant: 'abarth',
    pos: [0.243, 0.705, 1.075],
    cameraPos: [1.0, 1.24, 1.72],
    groupKeys: ['engine/turbocharger', 'turbocharger'],
    namePrefixes: ['turbo_'],
    description:
      'Garrett turbocharger on the driver side of the engine. The silver compressor faces forward, with its round wastegate actuator beside it and the hot turbine behind.',
    specs: [
      ['Maker', 'Garrett'],
      ['Location', 'Driver side'],
      ['Intercooler', 'Front-mounted']
    ],
    manualRef: 'Stock 1.4L MultiAir Turbo Assembly'
  },
  {
    id: 'intake_airbox',
    label: 'I',
    name: 'Air Filter Box, Intake & FMIC',
    badge: 'Induction',
    variant: 'abarth',
    pos: [-0.07, 0.732, 1.44],
    cameraPos: [-0.9, 1.32, 2.22],
    groupKeys: ['engine/intake_airbox', 'intake_airbox'],
    namePrefixes: ['airbox_', 'intake_', 'fmic_', 'charge_'],
    description:
      'Air is drawn through a duct at the front passenger corner into the airbox, then through a ribbed hose to the turbo. From there it passes through the front-mounted intercooler to the electronic throttle.',
    specs: [
      ['Intercooler', 'Front-mount air-to-air (FMIC)'],
      ['Throttle', 'Electronic drive-by-wire'],
      ['Air Filter Interval', '30,000 mi / 3 yr (inspect often)']
    ],
    manualRef: 'Owner’s Manual p. 236–237 (PDF p. 238–239)'
  },
  {
    id: 'washer_tank',
    label: '1',
    name: 'Window Washer Fluid Reservoir',
    badge: 'Manual #1',
    variant: 'manual',
    pos: [-0.46, 0.728, 1.42],
    cameraPos: [-1.05, 1.3, 2.12],
    groupKeys: ['engine/washer_tank', 'washer_tank'],
    namePrefixes: ['washer_'],
    description:
      'White washer fluid bottle with a blue cap, in the front passenger corner of the engine bay.',
    specs: [
      ['Manual Callout', '#1 Window Washer Reservoir'],
      ['Fluid Type', 'Automotive windshield washer fluid']
    ],
    manualRef: 'Owner’s Manual p. 237, 240 (PDF p. 239, 242)'
  },
  {
    id: 'dipstick',
    label: '2',
    name: 'Engine Oil Dipstick',
    badge: 'Manual #2',
    variant: 'manual',
    pos: [-0.112, 0.722, 1.139],
    cameraPos: [-0.72, 1.38, 1.94],
    groupKeys: ['engine/dipstick', 'dipstick'],
    namePrefixes: ['dipstick_'],
    description:
      'Engine oil dipstick with a pink loop handle, in a notch on the passenger side of the engine cover, just ahead of the oil cap.',
    specs: [
      ['Manual Callout', '#2 Engine Oil Dipstick'],
      ['Check Procedure', 'Level ground, ≥5 min after warm shutoff'],
      ['Safe Zone', 'Between Low and Full marks']
    ],
    manualRef: 'Owner’s Manual p. 237–238 (PDF p. 239–240)'
  },
  {
    id: 'oil_cap',
    label: '3',
    name: 'Engine Oil Filler Cap',
    badge: 'Manual #3',
    variant: 'manual',
    pos: [-0.055, 0.73, 1.058],
    cameraPos: [-0.45, 1.4, 1.96],
    groupKeys: ['engine/oil_cap', 'oil_cap'],
    namePrefixes: ['oil_'],
    description:
      'Yellow oil filler cap, set in the round opening in the engine cover.',
    specs: [
      ['Manual Callout', '#3 Engine Oil Cap'],
      ['Viscosity', 'SAE 5W-40 Full Synthetic'],
      ['FCA Standard', 'MS-12991 (API Certified)'],
      ['Capacity (w/ filter)', '4.0 US qt (3.8 L)']
    ],
    manualRef: 'Owner’s Manual p. 237–238, 283–284 (PDF p. 239–240, 285–286)'
  },
  {
    id: 'coolant_tank',
    label: '4',
    name: 'Engine Coolant Expansion Tank',
    badge: 'Manual #4',
    variant: 'manual',
    pos: [0.395, 0.722, 1.19],
    cameraPos: [1.08, 1.36, 1.66],
    groupKeys: ['engine/coolant_tank', 'coolant_tank'],
    namePrefixes: ['coolant_'],
    description:
      'Pressurized coolant bottle between the turbo and the driver-side strut tower. The level should sit between F and L when the engine is cold. Never open it hot.',
    specs: [
      ['Manual Callout', '#4 Engine Coolant Reservoir'],
      ['Coolant Spec', 'Mopar OAT 50/50 (MS.90032)'],
      ['Total Capacity', '7.5 US qt (7.1 L) with automatic']
    ],
    manualRef: 'Owner’s Manual p. 237, 239, 283–285 (PDF p. 239, 241, 285–287)'
  },
  {
    id: 'brake_reservoir',
    label: '5',
    name: 'Brake Fluid Reservoir',
    badge: 'Manual #5',
    variant: 'manual',
    pos: [0.506, 0.73, 0.88],
    cameraPos: [1.12, 1.42, 1.45],
    groupKeys: ['engine/brake_reservoir', 'brake_reservoir'],
    namePrefixes: ['brake_'],
    description:
      'Brake fluid reservoir on the driver side of the firewall, on top of the master cylinder and in front of the brake booster. On manual cars it also supplies the clutch.',
    specs: [
      ['Manual Callout', '#5 Brake Fluid Reservoir'],
      ['Fluid Spec', 'Mopar DOT 3 (DOT 4 acceptable)'],
      ['Capacity', '0.57 US qt (0.55 L)']
    ],
    manualRef: 'Owner’s Manual p. 237, 239, 283–284 (PDF p. 239, 241, 285–286)'
  },
  {
    id: 'battery',
    label: '6',
    name: '12V Battery & Jump Ground Stud',
    badge: 'Manual #6',
    variant: 'manual',
    pos: [0.27, 0.612, 1.44],
    cameraPos: [0.95, 1.28, 2.08],
    groupKeys: ['engine/battery', 'battery'],
    namePrefixes: ['batt_'],
    description:
      '12-volt battery between the airbox and the fuse box. The positive terminal is at the rear under a black cover, and the negative terminal is at the front.',
    specs: [
      ['Manual Callout', '#6 Battery'],
      ['Positive Terminal', 'Rear, under black cover'],
      ['Jump-Start Ground', 'Metal stud by the driver-side strut tower']
    ],
    manualRef: 'Owner’s Manual p. 223–224, 237 (PDF p. 225–226, 239)'
  },
  {
    id: 'fuse_box',
    label: 'F',
    name: 'Underhood Fuse Box & Engine Computer',
    badge: 'Electrical',
    variant: 'abarth',
    pos: [0.48, 0.688, 1.41],
    cameraPos: [1.12, 1.32, 1.98],
    groupKeys: ['engine/fuse_box', 'fuse_box'],
    namePrefixes: ['fuse_', 'ecu_'],
    description:
      'Main fuse and relay box in the front driver corner, holding fuses F01 to F52. The engine computer is separate, in a metal bracket under the airbox.',
    specs: [
      ['Fuse Range', 'F01 – F52 + relays'],
      ['Engine Computer', 'Under the airbox']
    ],
    manualRef: 'Owner’s Manual p. 201–205 (PDF p. 203–207)'
  },
  {
    id: 'radiator',
    label: 'R',
    name: 'Radiator & Cooling Fan',
    badge: 'Cooling',
    variant: 'abarth',
    pos: [-0.1, 0.65, 1.575],
    cameraPos: [0.15, 1.7, 1.75],
    groupKeys: ['engine/radiator', 'radiator'],
    namePrefixes: ['rad_'],
    description:
      'Radiator with a single electric cooling fan behind it. The fan can start at any time while the ignition is on.',
    specs: [
      ['Fan', 'One, electric'],
      ['Flow', 'Side to side']
    ],
    manualRef: 'Owner’s Manual p. 238 (PDF p. 240)'
  },
  {
    id: 'hood_rod',
    label: 'P',
    name: 'Hood Support Prop Rod',
    badge: 'Hardware',
    variant: 'abarth',
    pos: [-0.487, 1.016, 1.461],
    cameraPos: [-1.1, 1.45, 2.25],
    groupKeys: ['engine/hood_rod', 'hood_rod'],
    namePrefixes: ['hood_prop_', 'hood_rod_'],
    description:
      'Steel rod that holds the hood open. It hinges at the front passenger corner, lies in a clip across the front when stowed, and is lifted by hand into a hole under the hood.',
    specs: [
      ['Stowed', 'In a clip across the front panel'],
      ['Handle', 'Padded sleeve on the rod']
    ],
    manualRef: 'Owner’s Manual p. 69 (PDF p. 71)'
  }
]

// Step 3 Chassis, Braking, Exhaust & Aero hotspots (Owner's Manual p. 278–282)
const CHASSIS_PARTS = [
  {
    id: 'steering',
    label: 'T',
    name: 'Electric Power Steering & Tie Rods',
    badge: 'Steering',
    variant: 'chassis',
    facing: 'below',
    pos: [0.600, 0.243, 1.346],
    cameraPos: [1.35, 0.42, 2.00],
    lookAtPos: [0.52, 0.26, 1.32],
    groupKeys: ['suspension/steering', 'steering'],
    namePrefixes: ['fr_rack_', 'fr_tie_'],
    description:
      'Dual-pinion electric power steering rack bolted to the front of the subframe, ahead of the axle. Ribbed boots seal its ends. Each tie rod has a threaded adjuster with lock nuts, which sets the toe, and ends in a ball joint under the knuckle’s steering arm.',
    specs: [
      ['Type', 'DP-EPAS rack & pinion'],
      ['Rack Position', 'Ahead of the front axle'],
      ['Toe Adjustment', 'Threaded tie rods, both sides'],
      ['Turning Circle', '30.8 ft (9.4 m)']
    ],
    manualRef: 'Owner’s Manual p. 279–280 (PDF p. 281–282)'
  },
  {
    id: 'front_suspension',
    label: 'W',
    name: 'Front Double-Wishbone & Bilstein Coilovers',
    badge: 'Suspension',
    variant: 'chassis',
    facing: 'left',
    pos: [0.855, 0.50, 1.24],
    wheelsOffPos: [0.585, 0.49, 1.195],
    cameraPos: [1.72, 0.42, 1.44],
    lookAtPos: [0.64, 0.39, 1.00],
    groupKeys: ['suspension/front_left', 'suspension/front_right', 'suspension/front_sway_bar', 'front_left', 'front_right', 'front_sway_bar'],
    namePrefixes: ['fr_'],
    hasWheelToggle: true,
    description:
      'Forged aluminum upper and lower A-arms, cast steering knuckle, stabilizer bar with end-links, dual-pinion EPAS rack and tie-rods, and Bilstein yellow monotube dampers with helical coil springs.',
    specs: [
      ['Front Geometry', 'Double wishbone w/ stabilizer bar'],
      ['Dampers', 'Bilstein monotube'],
      ['Steering', 'DP-EPAS rack & pinion'],
      ['Turning Circle', '30.8 ft (9.4 m)']
    ],
    manualRef: 'Owner’s Manual p. 279–280 (PDF p. 281–282)'
  },
  {
    id: 'brembo_front',
    label: 'B',
    name: 'Brembo 4-Piston Front & Rear Brakes',
    badge: 'Braking',
    variant: 'braking',
    facing: 'left',
    pos: [0.865, 0.285, 1.07],
    wheelsOffPos: [0.805, 0.245, 1.035],
    cameraPos: [1.60, 0.40, 1.14],
    lookAtPos: [0.76, 0.35, 0.90],
    groupKeys: ['suspension/brembo_front', 'suspension/calipers_rear', 'brembo_front', 'calipers_rear'],
    namePrefixes: ['brembo_', 'cal_'],
    hasWheelToggle: true,
    description:
      'Red 4-piston fixed aluminum Brembo front calipers with opposed piston housings, pad retaining pins, and braided lines straddling ventilated rotors; red single-piston floating rear calipers integrate the mechanical parking brake lever.',
    specs: [
      ['Front Calipers', 'Brembo 4-piston fixed aluminum (opt.)'],
      ['Front Rotors', '11 in (280 mm) ventilated'],
      ['Rear Brakes', '11 in (280 mm) solid floating'],
      ['Parking Brake', 'Mechanical lever type']
    ],
    manualRef: 'Owner’s Manual p. 278 (PDF p. 280)'
  },
  {
    id: 'rear_suspension',
    label: 'M',
    name: 'Rear Multilink, LSD & Bilstein Dampers',
    badge: 'Suspension',
    variant: 'chassis',
    facing: 'left',
    pos: [0.855, 0.44, -1.12],
    wheelsOffPos: [0.60, 0.45, -1.185],
    cameraPos: [1.82, 0.46, -1.32],
    lookAtPos: [0.66, 0.36, -1.32],
    groupKeys: ['suspension/rear_left', 'suspension/rear_right', 'suspension/rear_sway_bar', 'suspension/rear_subframe_diff', 'rear_left', 'rear_right', 'rear_sway_bar', 'rear_subframe_diff'],
    namePrefixes: ['rr_'],
    hasWheelToggle: true,
    description:
      'Pressed-steel rear subframe cradling a finned aluminum mechanical limited-slip differential, CV half-shafts, forged multilink control arms, stabilizer bar, and Bilstein yellow monotube coilovers.',
    specs: [
      ['Rear Geometry', 'Multilink w/ stabilizer bar'],
      ['Dampers', 'Bilstein monotube'],
      ['Differential', 'Mechanical LSD'],
      ['Curb Weight', '2,477 lb (6MT) / 2,516 lb (6AT)']
    ],
    manualRef: 'Owner’s Manual p. 279, 282 (PDF p. 281, 284)'
  },
  {
    id: 'abarth_exhaust',
    label: 'E',
    name: 'Abarth Quad-Tip Sport Exhaust',
    badge: 'Exhaust',
    variant: 'exhaust',
    facing: 'rear',
    pos: [0.476, 0.285, -2.01],
    cameraPos: [0.62, 0.46, -3.28],
    lookAtPos: [-0.22, 0.28, -1.94],
    groupKeys: ['suspension/abarth_exhaust', 'abarth_exhaust'],
    namePrefixes: ['exh_'],
    description:
      'Downpipe crossing under the bellhousing, a pipe down the passenger side of the tunnel with one resonator, and a wide transverse stainless silencer with one outlet each side, each splitting into twin chrome tips.',
    specs: [
      ['Configuration', 'Dual-outlet, quad chrome tips'],
      ['Tip Diameter', '51 mm OD staggered rolled-edge'],
      ['Muffler', 'Transverse, two pressed stainless shells'],
      ['Rated Output', '164 hp (+4 hp vs. Classica/Lusso)']
    ],
    manualRef: '2019 US-Spec 124 Spider Abarth Equipment'
  },
  {
    id: 'abarth_diffuser',
    label: 'D',
    name: 'Rear Diffuser Panel',
    badge: 'Aero',
    variant: 'exhaust',
    facing: 'rear',
    pos: [0.0, 0.255, -2.00],
    cameraPos: [0.36, 0.44, -3.22],
    lookAtPos: [-0.22, 0.27, -1.94],
    groupKeys: ['suspension/abarth_diffuser', 'abarth_diffuser'],
    namePrefixes: ['diff_'],
    description:
      'Smooth matte-black panel under the rear lamp, falling forward to a straight lower edge with a deeper foot at each end.',
    specs: [
      ['Finish', 'Matte black composite']
    ],
    manualRef: 'Owner’s Manual p. 281 (PDF p. 283) — Rear Overhang'
  }
]

// Step 4 Trunk Interior, Emergency Tools & Safety hotspots (Owner's Manual p. 63, 68, 208–218, 281)
const TRUNK_PARTS = [
  {
    id: 'cargo_bay',
    label: 'C',
    name: 'Carpeted Cargo Bay',
    badge: 'Cargo',
    variant: 'cargo',
    pos: [0.0, 0.43, -1.68],
    cameraPos: [0.32, 1.88, -2.86],
    lookAtPos: [0.0, 0.46, -1.62],
    groupKeys: ['trunk/cargo_bay', 'cargo_bay'],
    namePrefixes: ['cb_'],
    description:
      'One-piece molded charcoal carpet tub: a flat bench runs around a wide, rounded cargo pit, with bowed side walls and a broad black sill trim at the latch.',
    specs: [
      ['Trunk Volume', '4.9 cu. ft. (140 L)'],
      ['Opening Mouth', '36 in × 18 in (91 × 45 cm)'],
      ['Floor Profile', 'Rounded pit with a flat bench around it']
    ],
    manualRef: 'Owner’s Manual p. 281 (PDF p. 283)'
  },
  {
    id: 'tire_kit',
    label: 'K',
    name: 'Tire Service Kit',
    badge: 'Emergency',
    variant: 'emergency',
    pos: [-0.178, 0.708, -1.39],
    liftedPos: [0.120, 1.05, -1.91],
    cameraPos: [0.44, 1.66, -2.68],
    lookAtPos: [-0.15, 0.66, -1.46],
    liftedLookAt: [0.10, 1.01, -1.89],
    groupKeys: ['trunk/tire_kit', 'tire_kit'],
    namePrefixes: ['tk_', 'tkp_'],
    trunkAction: 'tireKit',
    description:
      'Red-zippered nylon kit pouch strapped onto a ledge at the front right, containing a 12V electric air compressor with analog pressure gauge, hose, and accessory plug paired with a latex sealant bottle and coiled injection hose.',
    specs: [
      ['Spare Tire', 'Not equipped (kit replaces spare)'],
      ['Max Puncture Size', '1/4 in (6 mm) tread only'],
      ['Temp. Speed Limit', '50 mph (80 km/h) max'],
      ['Check After Drive', '10 min / 3 mi (5 km)']
    ],
    manualRef: 'Owner’s Manual p. 213–218 (PDF p. 215–220)'
  },
  {
    id: 'jack_kit',
    label: 'J',
    name: 'Scissor Jack & Tow Kit',
    badge: 'Tools',
    variant: 'tools',
    pos: [-0.475, 0.64, -1.59],
    liftedPos: [-0.172, 1.00, -2.02],
    cameraPos: [0.46, 1.32, -2.14],
    lookAtPos: [-0.54, 0.62, -1.59],
    liftedLookAt: [-0.17, 0.94, -2.00],
    groupKeys: ['trunk/jack_kit', 'jack_kit'],
    namePrefixes: ['jk_', 'tl_'],
    trunkAction: 'jack',
    description:
      'Carpeted cover in the right side wall; pull its tab to reach a collapsed steel scissor jack secured with a wing bolt and jack screw, hooked crank lever, L-shaped lug wrench, and long/short screw-in tow eyes.',
    specs: [
      ['Storage Side', 'Right side wall, behind the cover'],
      ['Jack Tools', 'Crank lever & lug wrench'],
      ['Tow Recovery', 'Long front & short rear tow eyes'],
      ['Operating Range', 'Above −40°F (−40°C), level ground']
    ],
    manualRef: 'Owner’s Manual p. 208–211 (PDF p. 210–213)'
  },
  {
    id: 'emergency_release',
    label: 'L',
    name: 'Emergency Release & Trunk Light',
    badge: 'Safety',
    variant: 'safety',
    pos: [-0.155, 1.235, -1.53],
    cameraPos: [-0.02, 1.42, -2.72],
    lookAtPos: [-0.37, 1.27, -1.50],
    groupKeys: ['trunk/emergency_release', 'emergency_release'],
    namePrefixes: ['er_', 'tlight_'],
    description:
      'Glow-in-the-dark internal emergency trunk release pull handle mounted to the inner trunk lid trim alongside the rear tail-panel release bezel and switched courtesy lamp with 30-minute battery saver.',
    specs: [
      ['Emergency Handle', 'Glow-in-the-dark pull release'],
      ['Courtesy Light', 'On w/ lid open, manual switch'],
      ['Battery Saver', 'Auto-off after ~30 minutes'],
      ['Manual Location', 'Rear tail panel lever (p. 68)']
    ],
    manualRef: 'Owner’s Manual p. 63, 68 (PDF p. 65, 70)'
  }
]

const ALL_PARTS = [...ENGINE_PARTS, ...CHASSIS_PARTS, ...TRUNK_PARTS]

// ============================================================================
// DOM References
// ============================================================================
const container = document.getElementById('three-container')
const progressOverlay = document.getElementById('progress')
const progressText = document.getElementById('progress-text')
const hotspotLayer = document.getElementById('hotspot-layer')
const btnToggleHood = document.getElementById('btn-toggle-hood')
const btnToggleHoodLabel = document.getElementById('btn-toggle-hood-label')
const btnToggleCover = document.getElementById('btn-toggle-cover')
const btnToggleCoverLabel = document.getElementById('btn-toggle-cover-label')
const btnToggleTrunk = document.getElementById('btn-toggle-trunk')
const btnToggleTrunkLabel = document.getElementById('btn-toggle-trunk-label')
const trunkActionsBar = document.getElementById('trunk-actions-bar')
const btnToggleTireKit = document.getElementById('btn-toggle-tire-kit')
const btnToggleTireKitLabel = document.getElementById('btn-toggle-tire-kit-label')
const btnToggleJack = document.getElementById('btn-toggle-jack')
const btnToggleJackLabel = document.getElementById('btn-toggle-jack-label')
const btnToggleWheels = document.getElementById('btn-toggle-wheels')
const btnToggleWheelsLabel = document.getElementById('btn-toggle-wheels-label')
// Stock silver wheel toggle disabled — car runs OEM 17" Abarth alloys
// const btnSwapWheels = document.getElementById('btn-swap-wheels')
// const btnSwapWheelsLabel = document.getElementById('btn-swap-wheels-label')
const cornerTeardownBar = document.getElementById('corner-teardown-bar')
const btnToggleCalipers = document.getElementById('btn-toggle-calipers')
const btnToggleCalipersLabel = document.getElementById('btn-toggle-calipers-label')
const btnToggleRotors = document.getElementById('btn-toggle-rotors')
const btnToggleRotorsLabel = document.getElementById('btn-toggle-rotors-label')
const btnToggleUpperArm = document.getElementById('btn-toggle-upper-arm')
const btnToggleUpperArmLabel = document.getElementById('btn-toggle-upper-arm-label')
const btnToggleCoilovers = document.getElementById('btn-toggle-coilovers')
const btnToggleCoiloversLabel = document.getElementById('btn-toggle-coilovers-label')
const btnRearView = document.getElementById('btn-rear-view')
const btnToggleSpin = document.getElementById('btn-toggle-spin')
const btnToggleSpinLabel = document.getElementById('btn-toggle-spin-label')
const btnResetView = document.getElementById('btn-reset-view')
const btnFullscreen = document.getElementById('btn-fullscreen')
const inspectorCard = document.getElementById('part-inspector')
const inspectorBadge = document.getElementById('inspector-badge')
const inspectorTitle = document.getElementById('inspector-title')
const inspectorDesc = document.getElementById('inspector-desc')
const inspectorSpecs = document.getElementById('inspector-specs')
const inspectorManual = document.getElementById('inspector-manual')
const inspectorClose = document.getElementById('inspector-close')
const statusBanner = document.getElementById('bay-status-banner')

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ============================================================================
// Renderer, Scene, Camera & Studio Lighting
// ============================================================================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
renderer.setClearColor(0x0d1015)
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
renderer.setSize(container.clientWidth, container.clientHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
container.appendChild(renderer.domElement)
limitRefraction(renderer)

const scene = new THREE.Scene()
scene.fog = new THREE.Fog(0x0d1015, 11, 28)

const camera = new THREE.PerspectiveCamera(
  42,
  Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
  0.05,
  120
)
camera.position.copy(VIEWS.exterior.pos)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.enablePan = true
controls.minDistance = 0.55
controls.maxDistance = 14
controls.minPolarAngle = 0.12
controls.maxPolarAngle = Math.PI / 2 - 0.03
controls.target.copy(VIEWS.exterior.target)
controls.update()

// Studio floor
const groundGeometry = new THREE.CircleGeometry(14, 64)
groundGeometry.rotateX(-Math.PI / 2)
const groundMaterial = new THREE.MeshStandardMaterial({
  color: 0x22262e,
  roughness: 0.72,
  metalness: 0.15
})
const groundMesh = new THREE.Mesh(groundGeometry, groundMaterial)
groundMesh.receiveShadow = true
scene.add(groundMesh)

// Subtle turntable ring
const ringGeo = new THREE.RingGeometry(2.35, 2.38, 72)
ringGeo.rotateX(-Math.PI / 2)
const ringMat = new THREE.MeshBasicMaterial({
  color: 0xb91c1c,
  transparent: true,
  opacity: 0.45
})
const floorRing = new THREE.Mesh(ringGeo, ringMat)
floorRing.position.y = 0.002
scene.add(floorRing)

// Balanced studio lighting + dedicated under-hood & wheel-well inspection fills
const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x262933, 0.85)
scene.add(hemiLight)

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2)
keyLight.position.set(4.5, 7.5, 5.0)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(2048, 2048)
keyLight.shadow.camera.near = 1
keyLight.shadow.camera.far = 20
keyLight.shadow.camera.left = -3.2
keyLight.shadow.camera.right = 3.2
keyLight.shadow.camera.top = 3.2
keyLight.shadow.camera.bottom = -3.2
keyLight.shadow.bias = -0.00025
keyLight.shadow.normalBias = 0.015 // stops curved panels striping themselves with shadow ("3D print" ridges)
scene.add(keyLight)

const rimLight = new THREE.DirectionalLight(0xbfd8ff, 1.05)
rimLight.position.set(-4.5, 4.0, -4.5)
scene.add(rimLight)

const frontFill = new THREE.DirectionalLight(0xfff1e0, 0.75)
frontFill.position.set(0.0, 2.4, 5.5)
scene.add(frontFill)

// ============================================================================
// Vehicle Rig State (Lazy-Susan Turntable Root)
// ============================================================================
const carRoot = new THREE.Group()
carRoot.name = 'fiat_124_abarth_root'
scene.add(carRoot)

// Engine bay overhead fill light ramps up smoothly as the hood opens (rotates with car)
const bayLight = new THREE.PointLight(0xfff7ed, 0.0, 4.5, 1.4)
bayLight.position.set(0.0, 1.42, 1.18)
carRoot.add(bayLight)

// Trunk interior courtesy light ramps up smoothly as the trunk lid opens (rotates with car)
const trunkLight = new THREE.PointLight(0xfff5dc, 0.0, 3.6, 1.25)
trunkLight.position.set(0.22, 0.82, -1.66)
carRoot.add(trunkLight)

// Secondary elevated soft fill so dark carpeted corners, jack bay & lid liner read clearly (rotates with car)
const trunkOverheadFill = new THREE.PointLight(0xeef4ff, 0.0, 4.2, 1.3)
trunkOverheadFill.position.set(0.20, 1.28, -1.86)
carRoot.add(trunkOverheadFill)

// Side fill light ramps up when left wheels pop off to showcase Bilsteins & Brembos (rotates with car)
const wheelWellLight = new THREE.PointLight(0xfff7ed, 0.0, 5.2, 1.5)
wheelWellLight.position.set(2.05, 0.68, 0.25)
carRoot.add(wheelWellLight)

// Subtle rear under-bumper fill so diffuser strakes and quad exhaust chrome pop (rotates with car)
const rearFill = new THREE.PointLight(0xeef4ff, 0.85, 3.6, 1.5)
rearFill.position.set(0.0, 0.38, -2.75)
carRoot.add(rearFill)

// Warm crimson ruby halo lights tucked behind left & right taillights (rotate with car)
const tailRubyLightL = new THREE.PointLight(0xff1232, 0.55, 1.2, 1.8)
tailRubyLightL.position.set(0.62, 0.72, -1.96)
carRoot.add(tailRubyLightL)

const tailRubyLightR = new THREE.PointLight(0xff1232, 0.55, 1.2, 1.8)
tailRubyLightR.position.set(-0.62, 0.72, -1.96)
carRoot.add(tailRubyLightR)

const signals = createSignals({ tailLights: { left: tailRubyLightL, right: tailRubyLightR } })

// Studio PMREM reflection map + cut-gemstone diamond-facet bump map for ruby taillights
const pmremGenerator = new THREE.PMREMGenerator(renderer)
// Where the car is parked: floor, light, backdrop & the reflections that go with them
const scenery = createSettings({
  scene, camera, renderer, groundMesh, floorRing, hemiLight, keyLight, rimLight, frontFill
})
const { rubyEnvMap, lensEnvMap } = scenery
setupMenu(scenery, {
  takePhoto,
  signals,
  readouts: () => ({
    hood: Math.abs(THREE.MathUtils.radToDeg(hoodPivot.rotation.x)),
    trunk: Math.abs(THREE.MathUtils.radToDeg(trunkPivot.rotation.x)),
    lift: carRoot.position.y
  })
})
const crystalEnvMap = pmremGenerator.fromScene(buildCrystalStudioScene()).texture
pmremGenerator.dispose()

function createRubyFacetBumpTexture() {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)

  const cell = 16
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const cx = x + cell * 0.5
      const cy = y + cell * 0.5
      // Four beveled triangular prism facets per diamond cell
      const facets = [
        { pts: [[x, y], [x + cell, y], [cx, cy]], fill: '#d8d8d8' },
        { pts: [[x + cell, y], [x + cell, y + cell], [cx, cy]], fill: '#9c9c9c' },
        { pts: [[x + cell, y + cell], [x, y + cell], [cx, cy]], fill: '#484848' },
        { pts: [[x, y + cell], [x, y], [cx, cy]], fill: '#b8b8b8' }
      ]
      for (const f of facets) {
        ctx.beginPath()
        ctx.moveTo(f.pts[0][0], f.pts[0][1])
        ctx.lineTo(f.pts[1][0], f.pts[1][1])
        ctx.lineTo(f.pts[2][0], f.pts[2][1])
        ctx.closePath()
        ctx.fillStyle = f.fill
        ctx.fill()
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(9, 9)
  return tex
}

function createBrakeDiscPBRTextures() {
  const size = 1024
  const half = size * 0.5
  const invHalf = 1 / half

  const colorCanvas = document.createElement('canvas')
  const roughCanvas = document.createElement('canvas')
  const metalCanvas = document.createElement('canvas')
  const bumpCanvas = document.createElement('canvas')
  for (const c of [colorCanvas, roughCanvas, metalCanvas, bumpCanvas]) {
    c.width = size
    c.height = size
  }

  const cCtx = colorCanvas.getContext('2d')
  const rCtx = roughCanvas.getContext('2d')
  const mCtx = metalCanvas.getContext('2d')
  const bCtx = bumpCanvas.getContext('2d')

  const cImg = cCtx.createImageData(size, size)
  const rImg = rCtx.createImageData(size, size)
  const mImg = mCtx.createImageData(size, size)
  const bImg = bCtx.createImageData(size, size)

  // Deterministic PRNG for organic concentric lathe & brake-pad wear tracks
  let seed = 1242017
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  // Precompute 1024 radial bins of fine concentric machining & pad-sweep variation
  const radialBins = 1024
  const grooveAl = new Float32Array(radialBins)
  const grooveRg = new Float32Array(radialBins)
  const grooveBp = new Float32Array(radialBins)
  for (let i = 0; i < radialBins; i++) {
    const t = i / radialBins
    const fineLathe = (rand() - 0.5) * 18
    const microScratch = Math.sin(i * 1.95) * 5.5 + Math.sin(i * 4.7 + 1.1) * 3.5
    const padBand = Math.sin(t * 42.0) * 6.5 + Math.cos(t * 95.0 + 0.7) * 4.0
    const darkTrack = rand() > 0.91 ? -(10 + rand() * 14) : 0
    grooveAl[i] = fineLathe * 0.65 + microScratch + padBand + darkTrack
    grooveRg[i] = -fineLathe * 0.9 - padBand * 1.1 + (darkTrack < 0 ? 18 : 0)
    grooveBp[i] = fineLathe * 1.45 + microScratch * 1.8 + (darkTrack < 0 ? -24 : 0)
  }

  const cData = cImg.data
  const rData = rImg.data
  const mData = mImg.data
  const bData = bImg.data

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5 - half) * invHalf
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) * invHalf
      const r = Math.hypot(nx, ny)
      const ang = Math.atan2(ny, nx)
      const idx = (y * size + x) * 4

      let cr = 180, cg = 185, cb = 192
      let rv = 82
      let mv = 212
      let bv = 128

      if (r >= 0.985) {
        // Outer ventilated cooling-vane edge rim (36 vanes around circumference)
        const vanePhase = Math.sin(ang * 36)
        const isVent = vanePhase > 0.12
        if (isVent) {
          cr = 18; cg = 20; cb = 24
          rv = 215
          mv = 55
          bv = 45
        } else {
          cr = 62; cg = 65; cb = 71
          rv = 175
          mv = 150
          bv = 165
        }
      } else if (r >= 0.966) {
        // Outer unworn heat-oxidized cast-iron chamfer lip
        const noise = Math.sin(nx * 180) * Math.cos(ny * 180) * 6
        cr = 114 + noise; cg = 112 + noise; cb = 112 + noise
        rv = 158
        mv = 168
        bv = 116 + noise
      } else if (r >= 0.596) {
        // Swept machined cast-iron friction face (radial brushed anisotropy + concentric lathe grooves)
        const bin = Math.min(radialBins - 1, Math.max(0, Math.floor(r * radialBins)))
        const aniso =
          Math.cos(2 * ang - 0.75) * 18 +
          Math.cos(4 * ang + 0.35) * 7 +
          Math.sin(6 * ang - 1.1) * 3
        const radialGrain = Math.sin(ang * 90 + r * 12) * 2.2
        const baseIron = 184 + aniso + grooveAl[bin] + radialGrain

        // Faint realistic warm cast-iron tint near inner/outer wear boundaries
        const edgeWear = Math.max(0, 1 - (r - 0.596) / 0.03) + Math.max(0, 1 - (0.966 - r) / 0.025)
        cr = baseIron + edgeWear * 4
        cg = baseIron + 1 + edgeWear * 1
        cb = baseIron + 5 - edgeWear * 4
        rv = 74 - aniso * 0.75 + grooveRg[bin] + edgeWear * 26
        mv = 214 - edgeWear * 18
        bv = 128 + grooveBp[bin]
      } else if (r >= 0.576) {
        // Inner undercut relief shadow & heat-tinted step between swept face and center hat
        const t = (r - 0.576) / 0.020
        cr = 44 + t * 52; cg = 46 + t * 50; cb = 52 + t * 48
        rv = 176 - t * 20
        mv = 120 + t * 45
        bv = 82 + t * 34
      } else {
        // Anodized dark satin e-coated center hat (exact R_hat / R_outer = 0.577)
        const pebble = Math.sin(nx * 240 + ny * 90) * Math.cos(ny * 230 - nx * 80) * 3.5
        if (r >= 0.558) {
          // Crisp machined bevel collar ring along the hat rim
          cr = 92 + pebble; cg = 97 + pebble; cb = 106 + pebble
          rv = 104
          mv = 178
          bv = 156
        } else if (r >= 0.212 && r <= 0.244) {
          // Machined steel hub pilot flange ring
          cr = 148 + pebble; cg = 153 + pebble; cb = 162 + pebble
          rv = 76
          mv = 216
          bv = 164
        } else if (r < 0.212) {
          // Center hub bore recess
          cr = 26; cg = 29; cb = 34
          rv = 185
          mv = 70
          bv = 92
        } else {
          // Satin dark charcoal coated hat face
          const hatAniso = Math.cos(2 * ang - 0.6) * 4.5
          cr = 39 + hatAniso + pebble
          cg = 43 + hatAniso + pebble
          cb = 50 + hatAniso + pebble
          rv = 142
          mv = 78
          bv = 128 + pebble * 1.4
        }
      }

      cData[idx]     = Math.max(0, Math.min(255, cr))
      cData[idx + 1] = Math.max(0, Math.min(255, cg))
      cData[idx + 2] = Math.max(0, Math.min(255, cb))
      cData[idx + 3] = 255

      const rc = Math.max(24, Math.min(245, rv))
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rc
      rData[idx + 3] = 255

      const mc = Math.max(10, Math.min(248, mv))
      mData[idx] = mData[idx + 1] = mData[idx + 2] = mc
      mData[idx + 3] = 255

      const bc = Math.max(0, Math.min(255, bv))
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bc
      bData[idx + 3] = 255
    }
  }

  cCtx.putImageData(cImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)
  mCtx.putImageData(mImg, 0, 0)
  bCtx.putImageData(bImg, 0, 0)

  // Draw crisp 4x100 PCD (R = 50 / 146.9 = 0.3404) lug-stud collars + 2 countersunk rotor retaining screws
  const pcdR = 0.3404 * half
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.25 + i * Math.PI * 0.5
    const px = half + Math.cos(a) * pcdR
    const py = half + Math.sin(a) * pcdR

    // Chamfered machined ring around stud hole
    cCtx.beginPath()
    cCtx.arc(px, py, 24, 0, Math.PI * 2)
    cCtx.fillStyle = '#5a606c'
    cCtx.fill()

    cCtx.beginPath()
    cCtx.arc(px, py, 16, 0, Math.PI * 2)
    cCtx.fillStyle = '#15181e'
    cCtx.fill()

    mCtx.beginPath()
    mCtx.arc(px, py, 24, 0, Math.PI * 2)
    mCtx.fillStyle = '#c8c8c8'
    mCtx.fill()

    rCtx.beginPath()
    rCtx.arc(px, py, 24, 0, Math.PI * 2)
    rCtx.fillStyle = '#585858'
    rCtx.fill()

    bCtx.beginPath()
    bCtx.arc(px, py, 24, 0, Math.PI * 2)
    bCtx.fillStyle = '#9a9a9a'
    bCtx.fill()
    bCtx.beginPath()
    bCtx.arc(px, py, 16, 0, Math.PI * 2)
    bCtx.fillStyle = '#383838'
    bCtx.fill()
  }

  // Two small OEM countersunk stainless rotor-retaining screws at 0° & 180°
  for (let i = 0; i < 2; i++) {
    const a = i * Math.PI
    const px = half + Math.cos(a) * pcdR
    const py = half + Math.sin(a) * pcdR

    cCtx.beginPath()
    cCtx.arc(px, py, 11, 0, Math.PI * 2)
    cCtx.fillStyle = '#a4abb6'
    cCtx.fill()
    cCtx.strokeStyle = '#1e222a'
    cCtx.lineWidth = 2.5
    cCtx.stroke()
    // Cross-head Phillips slot
    cCtx.beginPath()
    cCtx.moveTo(px - 6, py); cCtx.lineTo(px + 6, py)
    cCtx.moveTo(px, py - 6); cCtx.lineTo(px, py + 6)
    cCtx.strokeStyle = '#252932'
    cCtx.lineWidth = 2.2
    cCtx.stroke()

    mCtx.beginPath()
    mCtx.arc(px, py, 11, 0, Math.PI * 2)
    mCtx.fillStyle = '#dcdcdc'
    mCtx.fill()

    rCtx.beginPath()
    rCtx.arc(px, py, 11, 0, Math.PI * 2)
    rCtx.fillStyle = '#484848'
    rCtx.fill()

    bCtx.beginPath()
    bCtx.arc(px, py, 11, 0, Math.PI * 2)
    bCtx.fillStyle = '#606060'
    bCtx.fill()
  }

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = maxAniso

  const roughnessMap = new THREE.CanvasTexture(roughCanvas)
  roughnessMap.anisotropy = maxAniso

  const metalnessMap = new THREE.CanvasTexture(metalCanvas)
  metalnessMap.anisotropy = maxAniso

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.anisotropy = maxAniso

  return { map, roughnessMap, metalnessMap, bumpMap }
}

function upgradeBrakeDiscMaterials(carExterior) {
  const rotorTex = createBrakeDiscPBRTextures()
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rotorTex.map,
    roughnessMap: rotorTex.roughnessMap,
    metalnessMap: rotorTex.metalnessMap,
    bumpMap: rotorTex.bumpMap,
    bumpScale: 0.0028,
    metalness: 1.0,
    roughness: 1.0,
    envMap: rubyEnvMap,
    envMapIntensity: 1.25
  })

  carExterior.traverse(child => {
    if (!child.isMesh) return
    if (!child.name.toLowerCase().includes('brakedisk')) return

    // Recompute exact planar radial UVs directly from local disc (y, z) coordinates
    const geo = child.geometry.clone()
    const pos = geo.attributes.position
    const nrm = geo.attributes.normal
    geo.computeBoundingBox()
    const bb = geo.boundingBox
    const cy = 0.5 * (bb.min.y + bb.max.y)
    const cz = 0.5 * (bb.min.z + bb.max.z)

    let rMax = 1e-6
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getY(i) - cy, pos.getZ(i) - cz)
      if (r > rMax) rMax = r
    }

    const uvs = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      const dy = pos.getY(i) - cy
      const dz = pos.getZ(i) - cz
      const r = Math.hypot(dy, dz)
      const ang = Math.atan2(dy, dz)
      const absNx = nrm ? Math.abs(nrm.getX(i)) : 1.0

      let rNorm = r / rMax
      if (absNx < 0.45) {
        // Map outer perimeter wall cleanly onto the ventilated cooling-vane band,
        // and the inner hat step wall cleanly onto the dark e-coated hat collar
        rNorm = rNorm > 0.80 ? 0.994 : 0.568
      }
      uvs[i * 2] = 0.5 + Math.cos(ang) * rNorm * 0.5
      uvs[i * 2 + 1] = 0.5 + Math.sin(ang) * rNorm * 0.5
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    child.geometry = geo
    child.material = rotorMat.clone()
  })
}

function buildHubWheelStuds(hubWorldPos, namePrefix) {
  const studGroup = new THREE.Group()
  studGroup.name = `${namePrefix}_wheel_studs`
  studGroup.position.copy(hubWorldPos)

  // Threaded metallic steel M12x1.5 studs at exact 4x100 PCD (R = 50mm)
  const threadCanvas = document.createElement('canvas')
  threadCanvas.width = 64
  threadCanvas.height = 128
  const tCtx = threadCanvas.getContext('2d')
  for (let y = 0; y < 128; y++) {
    const stripe = Math.sin(y * 1.15) * 0.5 + 0.5
    const v = Math.round(70 + stripe * 155)
    tCtx.fillStyle = `rgb(${v},${v},${v})`
    tCtx.fillRect(0, y, 64, 1)
  }
  const threadBump = new THREE.CanvasTexture(threadCanvas)
  threadBump.wrapS = THREE.RepeatWrapping
  threadBump.wrapT = THREE.RepeatWrapping

  const studMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8d2,
    metalness: 0.86,
    roughness: 0.28,
    bumpMap: threadBump,
    bumpScale: 0.0018,
    envMap: rubyEnvMap,
    envMapIntensity: 1.3
  })
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x363b44,
    metalness: 0.65,
    roughness: 0.45
  })

  const shaftGeo = new THREE.CylinderGeometry(0.0056, 0.0056, 0.022, 16)
  shaftGeo.rotateZ(-Math.PI / 2)
  const tipGeo = new THREE.ConeGeometry(0.0056, 0.0038, 16)
  tipGeo.rotateZ(-Math.PI / 2)
  const collarGeo = new THREE.CylinderGeometry(0.0074, 0.0074, 0.004, 16)
  collarGeo.rotateZ(-Math.PI / 2)

  const pcd = 0.050
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.25 + i * Math.PI * 0.5
    const dy = Math.sin(a) * pcd
    const dz = Math.cos(a) * pcd

    const collar = new THREE.Mesh(collarGeo, collarMat)
    collar.position.set(0.0125, dy, dz)
    collar.castShadow = true
    studGroup.add(collar)

    const shaft = new THREE.Mesh(shaftGeo, studMat)
    shaft.position.set(0.0235, dy, dz)
    shaft.castShadow = true
    studGroup.add(shaft)

    const tip = new THREE.Mesh(tipGeo, studMat)
    tip.position.set(0.0364, dy, dz)
    tip.castShadow = true
    studGroup.add(tip)
  }

  return studGroup
}

function applyRubyTaillightMaterials(carExterior) {
  const facetBump = createRubyFacetBumpTexture()

  const rubyCrystalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x9b0618),
    emissive: new THREE.Color(0x6e0014),
    emissiveIntensity: 0.42,
    metalness: 0.04,
    roughness: 0.05,
    ior: 1.77, // real corundum / ruby refractive index
    reflectivity: 1.0,
    transmission: 0.72,
    thickness: 0.08,
    attenuationColor: new THREE.Color(0xc8001e),
    attenuationDistance: 0.055,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    bumpMap: facetBump,
    bumpScale: 0.0034,
    envMap: rubyEnvMap,
    envMapIntensity: 2.5,
    side: THREE.DoubleSide
  })

  // The big lamps' lens is thinner & clearer than the solid ruby, to show what taillamp.js puts behind it
  const rubyLensMat = rubyCrystalMat.clone()
  rubyLensMat.color.set(0xe8303a)
  rubyLensMat.emissiveIntensity = 0.03
  rubyLensMat.transmission = 1
  rubyLensMat.bumpScale = 0.0008
  rubyLensMat.thickness = 0.004
  rubyLensMat.roughness = 0.02

  const rubyInnerCrystalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xa6081c),
    emissive: new THREE.Color(0x620012),
    emissiveIntensity: 0.38,
    metalness: 0.03,
    roughness: 0.06,
    ior: 1.77,
    reflectivity: 1.0,
    transmission: 0.76,
    thickness: 0.06,
    attenuationColor: new THREE.Color(0xd20020),
    attenuationDistance: 0.058,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    bumpMap: facetBump,
    bumpScale: 0.0028,
    envMap: rubyEnvMap,
    envMapIntensity: 2.3,
    side: THREE.DoubleSide
  })

  const rubyLedCoreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xff2846),
    emissive: new THREE.Color(0xe80028),
    emissiveIntensity: 2.35,
    metalness: 0.05,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMap: rubyEnvMap,
    envMapIntensity: 1.6
  })

  const rubyReflectorChromeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffd8df),
    metalness: 0.98,
    roughness: 0.05,
    envMap: rubyEnvMap,
    envMapIntensity: 2.3
  })

  // As on the real car: ruby outside, a clear ring with a silver tray set back behind it (carsignals.js),
  // body paint in the middle (applyGlossBodyPaint) & a black rim round the edge
  const outerRubyNames = new Set([
    'headlight_rear_part06_redglass_0',
    'stoplight_rear_part03_redglass_0',
    'driving_light_rear_part05_redglass_0'
  ])
  const innerCrystalNames = new Set([
    'stoplight_rear_part02_clearglass_0'
  ])
  const ledCoreNames = new Set([
    'stoplight_rear_LED_clearglass_0'
  ])
  const reflectorNames = new Set([
    'headlight_rear_part01_chrome_0',
    'headlight_rear_part05_chrome_0',
    'stoplight_rear_part01_chrome_0',
    'driving_light_rear_part01_chrome_0',
    'driving_light_rear_part02_chrome_0',
    'driving_light_rear_part03_chrome_0',
    'driving_light_rear_part07_chrome_0'
  ])

  // Behind the painted inside of the lamp (taillamp.js), where nobody can see them: 155,000 triangles
  const sealedInNames = new Set([
    'headlight_rear_LED01_clearglass_0',
    'headlight_rear_LED02_clearglass_0',
    'headlight_rear_part02_chrome_0',
    'headlight_rear_part04_chrome_0'
  ])
  const seenThroughRuby = new Set([
    'headlight_rear_part03_clearglass_0',
    'headlight_rear_part08_carpaint_0',
    'headlight_rear_part09_black_0'
  ])
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.25, envMap: rubyEnvMap, envMapIntensity: 0.5 })

  // scene.gltf taillight meshes ship with zeroed (0,0) UVs; project continuous spatial UVs
  // so the ruby facet bump flows seamlessly across outer lens, inner bevel, and inside face
  const assignContinuousRubyUVs = mesh => {
    const geo = mesh.geometry.clone()
    const pos = geo.attributes.position
    const uvs = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      uvs[i * 2] = (Math.abs(x) + 0.65 * z) * 0.011
      uvs[i * 2 + 1] = (y + 0.15 * z) * 0.011
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    mesh.geometry = geo
  }

  carExterior.traverse(child => {
    if (!child.isMesh) return
    // The glass refracts the parts of the lamp & nothing else (carglass.js)
    if ([outerRubyNames, innerCrystalNames, ledCoreNames, reflectorNames, seenThroughRuby].some(names => names.has(child.name))) {
      child.layers.enable(BEHIND_GLASS)
    }
    if (outerRubyNames.has(child.name)) {
      assignContinuousRubyUVs(child)
      child.material = child.name === 'headlight_rear_part06_redglass_0' ? rubyLensMat : rubyCrystalMat
    } else if (innerCrystalNames.has(child.name)) {
      assignContinuousRubyUVs(child)
      child.material = rubyInnerCrystalMat
    } else if (ledCoreNames.has(child.name)) {
      child.material = rubyLedCoreMat
    } else if (reflectorNames.has(child.name)) {
      child.material = rubyReflectorChromeMat
    } else if (child.name === 'headlight_rear_part09_black_0') {
      child.material = rimMat
    } else if (sealedInNames.has(child.name)) {
      child.visible = false
    }
  })
  const lens = carExterior.getObjectByName('headlight_rear_part06_redglass_0')
  lens.castShadow = false // or the inside would be dark
  buildLampInside({ lens, leds: carExterior.getObjectByName('headlight_rear_LED01_clearglass_0'), carRoot, envMap: rubyEnvMap })
  signals.dressTail({
    carRoot,
    tray: carExterior.getObjectByName('headlight_rear_part03_clearglass_0'),
    cover: carExterior.getObjectByName('headlight_rear_part07_clearglass_0'),
    clearGlass: createClearGlassMaterial({ tint: 0.04, reflection: 1.0, roughness: 0.03 }),
    envMap: crystalEnvMap
  })
}

// scene.gltf's glass fades its reflections along with its tint, so clear lenses vanish and the
// windshield reads as a black panel. Here reflections are added at full strength on top of
// whatever is behind, which is darkened only by `tint` (0 = perfectly clear).
// Bright room full of small lamps & dark gaps: gives cut glass its sparkle from every angle
function buildCrystalStudioScene() {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0.1, 0.108, 0.12)
  const golden = Math.PI * (3 - Math.sqrt(5))
  const count = 90
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count
    const r = Math.sqrt(1 - y * y)
    const level = [8, 0.02, 1.0, 0.25, 3, 0.04, 0.5][i % 7]
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    mat.color.setRGB(0.97, 0.985, 1).multiplyScalar(level)
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.75), mat)
    panel.position.set(Math.cos(i * golden) * r * 6, y * 6, Math.sin(i * golden) * r * 6)
    panel.lookAt(0, 0, 0)
    studio.add(panel)
  }
  return studio
}

function createClearGlassMaterial({ tint, reflection, roughness }) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    metalness: 0,
    roughness,
    ior: 1.5,
    envMap: lensEnvMap,
    envMapIntensity: reflection,
    transparent: true,
    opacity: tint,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    fog: false
  })
}

// Project flat UVs along each face's dominant axis; `tile` is one texture repeat in mesh units
function assignBoxUVs(mesh, tile) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  const pos = geo.attributes.position
  const uvs = new Float32Array(pos.count * 2)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1).sub(a)
    c.fromBufferAttribute(pos, i + 2).sub(a)
    b.cross(c)
    const nx = Math.abs(b.x)
    const ny = Math.abs(b.y)
    const nz = Math.abs(b.z)
    const [u, v] = nx > ny && nx > nz ? ['getZ', 'getY'] : ny > nz ? ['getX', 'getZ'] : ['getX', 'getY']
    for (let k = i; k < i + 3; k++) {
      uvs[k * 2] = pos[u](k) / tile
      uvs[k * 2 + 1] = pos[v](k) / tile
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  mesh.geometry = geo
}

// Carbon fiber windshield surround, mirror backs and the hoops behind the headrests
// Glossy carbon fiber; the mesh needs UVs from assignBoxUVs
function createCarbonTrimMaterial() {
  const { map, bumpMap } = createCarbonFiberTextures()
  map.repeat.set(1, 1)
  bumpMap.repeat.set(1, 1)
  return new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.0018,
    metalness: 0.22,
    roughness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMap: rubyEnvMap,
    envMapIntensity: 1.0,
    side: THREE.DoubleSide
  })
}

function applyCarbonTrim(carExterior) {
  const carbonTrimMat = createCarbonTrimMaterial()
  const carbonNames = new Set([
    'glass_frame_front_part04_mattemetal_0',
    'mirror_part02_carpaint_0',
    'chair_rear_arc_part01_mattemetal_0'
  ])
  carExterior.traverse(child => {
    if (child.isMesh && carbonNames.has(child.name)) {
      assignBoxUVs(child, 2.4) // scene.gltf geometry is in cm
      child.material = carbonTrimMat
    }
  })
}

// Looped charcoal carpet for the trunk tub, skirt & lid liner
let _carpetTextures = null
function getCarpetTextures() {
  if (_carpetTextures) return _carpetTextures
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#8a8a8a'
  ctx.fillRect(0, 0, size, size)
  // Short random fibers, drawn wrapped so the tile repeats without a seam
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const ang = Math.random() * Math.PI
    const len = 2 + Math.random() * 4
    const v = Math.round(60 + Math.random() * 195)
    ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`
    ctx.lineWidth = 0.8 + Math.random() * 0.8
    for (const ox of [0, -size, size]) {
      for (const oy of [0, -size, size]) {
        if (x + ox < -8 || x + ox > size + 8 || y + oy < -8 || y + oy > size + 8) continue
        ctx.beginPath()
        ctx.moveTo(x + ox, y + oy)
        ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len)
        ctx.stroke()
      }
    }
  }
  const make = srgb => {
    const tex = new THREE.CanvasTexture(canvas)
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return tex
  }
  _carpetTextures = { map: make(true), bumpMap: make(false) }
  return _carpetTextures
}

function applyTrunkFinishes(root) {
  const { map, bumpMap } = getCarpetTextures()
  const carpetMats = new Map()
  const carpetColors = {
    trunk_carpet: 0x35363b,
    trunk_carpet_dk: 0x2e2f33,
    trunk_carpet_hi: 0x393a40,
    trunk_felt: 0x36373c,
    trunk_felt_rib: 0x2f3034
  }
  root.traverse(child => {
    if (!child.isMesh) return
    const name = child.material.name
    if (name === 'trunk_rosso') {
      child.material = createBodyPaintMaterial()
    } else if (name in carpetColors) {
      if (!carpetMats.has(name)) {
        carpetMats.set(name, new THREE.MeshStandardMaterial({
          name,
          color: carpetColors[name],
          map,
          bumpMap,
          bumpScale: 1.2,
          metalness: 0,
          roughness: 1.0
        }))
      }
      assignBoxUVs(child, 0.09) // Sculta geometry is in metres
      child.material = carpetMats.get(name)
    }
  })
}

// Glossy clear coat over a slightly deeper red (stock carpaint was matte, roughness 0.75).
function createBodyPaintMaterial() {
  return new THREE.MeshPhysicalMaterial({
    name: 'carpaint',
    color: 0x9d1818,
    metalness: 0,
    roughness: 0.6,
    specularIntensity: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    envMap: lensEnvMap,
    envMapIntensity: 0.28,
    side: THREE.DoubleSide
  })
}

function applyGlossBodyPaint(carExterior) {
  const paintMat = createBodyPaintMaterial()
  carExterior.traverse(child => {
    if (child.isMesh && child.material.name === 'carpaint') child.material = paintMat
  })
}

// Matte charcoal rubber with a soft sheen (stock tires were a flat mid-grey)
function applyTireRubber(carExterior) {
  const rubberMat = new THREE.MeshPhysicalMaterial({
    color: 0x29292b,
    metalness: 0,
    roughness: 0.82,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: 0x8a8d94
  })
  carExterior.traverse(child => {
    if (child.isMesh && child.name.startsWith('tire_')) child.material = rubberMat
  })
}

function applyFrontGlass(carExterior) {
  const lensMat = createClearGlassMaterial({ tint: 0, reflection: 1.0, roughness: 0.03 })
  const windshieldMat = createClearGlassMaterial({ tint: 0.22, reflection: 0.14, roughness: 0.16 })
  const glassByName = {
    headlight_front_part17_clearglass_0: lensMat,
    driving_light01_front_part04_clearglass_0: lensMat,
    driving_light02_front_part05_clearglass_0: lensMat,
    glass_front_windowglass_0: windshieldMat
  }
  carExterior.traverse(child => {
    if (child.isMesh && glassByName[child.name]) {
      child.material = glassByName[child.name]
      child.castShadow = false // clear glass must not shade what is behind it
    }
  })
}

// ============================================================================
// Carbon Fiber License Plate Frame + North Carolina "First in Flight" Plate
// Custom plate text: ROTOMCAR (mounted cleanly in rear bumper recess)
// ============================================================================
function createCarbonFiberTextures() {
  const size = 64
  const diffCanvas = document.createElement('canvas')
  diffCanvas.width = size
  diffCanvas.height = size
  const dCtx = diffCanvas.getContext('2d')

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = size
  bumpCanvas.height = size
  const bCtx = bumpCanvas.getContext('2d')

  const step = 8 // 8x8 tile -> 2x2 diagonal twill pattern
  for (let row = 0; row < size / step; row++) {
    for (let col = 0; col < size / step; col++) {
      const phase = (row + col) % 4
      const isWarp = phase < 2 // 2-over-2 twill weave
      const x = col * step
      const y = row * step

      // Diffuse anisotropic sheen gradient per fiber tow
      const grad = isWarp
        ? dCtx.createLinearGradient(x, y, x + step, y)
        : dCtx.createLinearGradient(x, y, x, y + step)
      if (isWarp) {
        grad.addColorStop(0.0, '#14161a')
        grad.addColorStop(0.45, '#343840')
        grad.addColorStop(1.0, '#101216')
      } else {
        grad.addColorStop(0.0, '#0c0d10')
        grad.addColorStop(0.5, '#22252b')
        grad.addColorStop(1.0, '#0a0b0e')
      }
      dCtx.fillStyle = grad
      dCtx.fillRect(x, y, step, step)

      // Matching bump height gradient for subtle woven micro-relief under clearcoat
      const bGrad = isWarp
        ? bCtx.createLinearGradient(x, y, x + step, y)
        : bCtx.createLinearGradient(x, y, x, y + step)
      bGrad.addColorStop(0.0, '#555555')
      bGrad.addColorStop(0.5, isWarp ? '#e0e0e0' : '#b8b8b8')
      bGrad.addColorStop(1.0, '#555555')
      bCtx.fillStyle = bGrad
      bCtx.fillRect(x, y, step, step)
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(36, 36)
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.repeat.set(36, 36)
  bumpMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  return { map, bumpMap }
}

function createNCFirstInFlightTextures(plateText = 'ROTOMCAR') {
  const W = 1024
  const H = 512

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  const NC_RED = '#c4121f'
  const NC_BLUE = '#0a4da8'
  const NC_BLUE_BRIGHT = '#0e5bc2'

  // 1. Crisp reflective white aluminum background with subtle top/bottom sheen
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0.0, '#f4f6f8')
  bg.addColorStop(0.14, '#ffffff')
  bg.addColorStop(0.86, '#fdfefe')
  bg.addColorStop(1.0, '#eef1f5')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Subtle stamped perimeter rim bead
  ctx.strokeStyle = 'rgba(180, 188, 198, 0.55)'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.roundRect(18, 16, W - 36, H - 32, 24)
  ctx.stroke()

  // Helper for crisp explicit per-character tracking with optional auto-fit maxWidth
  const drawTrackedText = (targetCtx, text, cx, cy, font, fillStyle, tracking = 0, scaleX = 1, scaleY = 1, maxWidth = 0) => {
    targetCtx.save()
    targetCtx.font = font
    targetCtx.fillStyle = fillStyle
    targetCtx.textAlign = 'left'
    targetCtx.textBaseline = 'middle'
    const chars = Array.from(text)
    const widths = chars.map(ch => targetCtx.measureText(ch).width)
    const totalW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1)
    let sx = scaleX
    if (maxWidth > 0 && totalW * sx > maxWidth) {
      sx = maxWidth / totalW
    }
    targetCtx.translate(cx, cy)
    targetCtx.scale(sx, scaleY)
    let x = -totalW * 0.5
    for (let i = 0; i < chars.length; i++) {
      targetCtx.fillText(chars[i], x, 0)
      x += widths[i] + tracking
    }
    targetCtx.restore()
  }

  // 2. Clean medium-bold sans-serif crimson header: "First in Flight"
  drawTrackedText(
    ctx,
    'First in Flight',
    W * 0.50,
    74,
    '700 50px "Arial", "Helvetica Neue", "Segoe UI", sans-serif',
    NC_RED,
    3,
    1.0,
    1.0
  )

  // 3. Vibrant NC royal-blue Wright Flyer biplane overlapping center-top ("in Fl")
  ctx.save()
  ctx.translate(W * 0.495, 114)
  ctx.rotate(-0.30) // iconic climbing pitch up-right across "First in Flight"
  ctx.strokeStyle = NC_BLUE_BRIGHT
  ctx.fillStyle = NC_BLUE_BRIGHT
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Upper wing (solid angled biplane airfoil with subtle rib framing)
  ctx.beginPath()
  ctx.moveTo(-148, -36)
  ctx.lineTo(108, -46)
  ctx.lineTo(132, -32)
  ctx.lineTo(-124, -20)
  ctx.closePath()
  ctx.fill()

  // Lower wing
  ctx.beginPath()
  ctx.moveTo(-136, 22)
  ctx.lineTo(118, 10)
  ctx.lineTo(140, 24)
  ctx.lineTo(-112, 36)
  ctx.closePath()
  ctx.fill()

  // Wingtip end-caps & double-edge struts
  ctx.lineWidth = 4.2
  const strutXs = [-130, -98, -66, -34, -4, 28, 60, 92, 118]
  for (const sx of strutXs) {
    ctx.beginPath()
    ctx.moveTo(sx - 4, -28)
    ctx.lineTo(sx + 4, 28)
    ctx.stroke()
  }
  // Fine diagonal rigging cross-wires between interplane bays
  ctx.lineWidth = 2.0
  for (let i = 0; i < strutXs.length - 1; i++) {
    const a = strutXs[i]
    const b = strutXs[i + 1]
    ctx.beginPath()
    ctx.moveTo(a - 4, -26); ctx.lineTo(b + 4, 26)
    ctx.moveTo(b - 4, -26); ctx.lineTo(a + 4, 26)
    ctx.stroke()
  }

  // Central pilot & engine block silhouette resting on lower wing
  ctx.fillRect(-34, -2, 46, 26)
  ctx.beginPath()
  ctx.arc(8, 2, 11, 0, Math.PI * 2)
  ctx.fill()

  // Landing skids underneath lower wing
  ctx.lineWidth = 4.5
  ctx.beginPath()
  ctx.moveTo(-82, 44); ctx.quadraticCurveTo(10, 40, 128, 18)
  ctx.moveTo(-64, 52); ctx.quadraticCurveTo(22, 48, 134, 26)
  ctx.moveTo(-48, 30); ctx.lineTo(-56, 48)
  ctx.moveTo(16, 24); ctx.lineTo(10, 44)
  ctx.stroke()

  // Forward twin-surface elevator canard (out front-right)
  ctx.lineWidth = 3.5
  ctx.beginPath()
  ctx.moveTo(96, -24); ctx.lineTo(156, 4)
  ctx.moveTo(96, 22); ctx.lineTo(156, 22)
  ctx.moveTo(116, 16); ctx.lineTo(164, 34)
  ctx.stroke()
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(136, 4); ctx.lineTo(186, 12)
  ctx.moveTo(132, 22); ctx.lineTo(182, 30)
  ctx.stroke()

  // Rear twin vertical rudder box (left side)
  ctx.lineWidth = 3.5
  ctx.beginPath()
  ctx.moveTo(-124, -24); ctx.lineTo(-172, -10)
  ctx.moveTo(-116, 28); ctx.lineTo(-168, 34)
  ctx.stroke()
  ctx.lineWidth = 4.5
  ctx.strokeRect(-182, -16, 20, 52)
  ctx.beginPath()
  ctx.moveTo(-172, -16); ctx.lineTo(-172, 36)
  ctx.stroke()
  ctx.restore()

  // 4. Kitty Hawk coastal dune grass & sand edge along bottom (deterministic seeded strokes)
  const drawDuneGrass = (alpha = 1.0, frontLayer = false) => {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = NC_BLUE_BRIGHT
    ctx.fillStyle = NC_BLUE_BRIGHT
    ctx.lineCap = 'round'

    if (!frontLayer) {
      // Solid wavy blue dune shoreline base along very bottom edge
      ctx.beginPath()
      ctx.moveTo(14, H - 14)
      for (let x = 14; x <= W - 14; x += 24) {
        const wave = Math.sin(x * 0.022) * 5 + Math.cos(x * 0.051) * 3.5
        ctx.lineTo(x, H - 24 + wave)
      }
      ctx.lineTo(W - 14, H - 14)
      ctx.closePath()
      ctx.fill()
    }

    // Sweeping wind-blown sea-oats blades curving mostly upward & left
    let seed = frontLayer ? 9137 : 4219
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    const count = frontLayer ? 54 : 135
    for (let i = 0; i < count; i++) {
      const bx = 22 + rand() * (W - 44)
      // Taller tufts on left, center-left, and right edges matching the real NC plate
      const edgeBoost = (bx < 175 || bx > W - 165) ? 1.22 : 0.94
      const tall = (62 + rand() * 118) * edgeBoost * (frontLayer ? 0.78 : 1.0)
      const lean = -(36 + rand() * 82) // swept left by coastal breeze
      const sway = lean * (0.35 + rand() * 0.25)
      ctx.lineWidth = frontLayer ? (1.4 + rand() * 1.4) : (1.6 + rand() * 2.4)
      ctx.beginPath()
      ctx.moveTo(bx, H - 16)
      ctx.quadraticCurveTo(bx + sway, H - 16 - tall * 0.62, bx + lean, H - 16 - tall)
      ctx.stroke()

      // Occasional delicate seed-head flick on taller blades
      if (!frontLayer && tall > 130 && rand() > 0.45) {
        ctx.lineWidth = 1.3
        ctx.beginPath()
        ctx.moveTo(bx + lean, H - 16 - tall)
        ctx.lineTo(bx + lean - 14, H - 16 - tall + 8)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  // Back dune grass layer behind bottom wordmark & main character feet
  drawDuneGrass(0.95, false)

  // 5. Clean crimson sans-serif bottom wordmark: "NORTH CAROLINA"
  const ncFont = '700 58px "Arial", "Helvetica Neue", "Segoe UI", sans-serif'
  drawTrackedText(ctx, 'NORTH CAROLINA', W * 0.50, H - 64, ncFont, NC_RED, 6, 1.02, 0.96)

  // Delicate foreground dune grass wisps crossing over bottom of "NORTH CAROLINA" (authentic print layer!)
  drawDuneGrass(0.85, true)

  // Exact North Carolina stamped-die monoline vector glyph renderer (matched to NC DMV alphabet die)
  // Normalized coordinates in [0..1] x [0..1] per glyph cell, drawn with uniform rounded-die stroke!
  const drawNCDieGlyph = (targetCtx, ch, x, y, w, h) => {
    const px = nx => x + nx * w
    const py = ny => y + ny * h
    const r = Math.min(w * 0.28, h * 0.13) // signature tight NC squircle corner radius

    targetCtx.beginPath()
    switch (ch) {
      case 'O': {
        targetCtx.moveTo(px(0) + r, py(0))
        targetCtx.lineTo(px(1) - r, py(0))
        targetCtx.quadraticCurveTo(px(1), py(0), px(1), py(0) + r)
        targetCtx.lineTo(px(1), py(1) - r)
        targetCtx.quadraticCurveTo(px(1), py(1), px(1) - r, py(1))
        targetCtx.lineTo(px(0) + r, py(1))
        targetCtx.quadraticCurveTo(px(0), py(1), px(0), py(1) - r)
        targetCtx.lineTo(px(0), py(0) + r)
        targetCtx.quadraticCurveTo(px(0), py(0), px(0) + r, py(0))
        targetCtx.closePath()
        break
      }
      case 'C': {
        targetCtx.moveTo(px(1), py(0.22))
        targetCtx.lineTo(px(1), py(0) + r)
        targetCtx.quadraticCurveTo(px(1), py(0), px(1) - r, py(0))
        targetCtx.lineTo(px(0) + r, py(0))
        targetCtx.quadraticCurveTo(px(0), py(0), px(0), py(0) + r)
        targetCtx.lineTo(px(0), py(1) - r)
        targetCtx.quadraticCurveTo(px(0), py(1), px(0) + r, py(1))
        targetCtx.lineTo(px(1) - r, py(1))
        targetCtx.quadraticCurveTo(px(1), py(1), px(1), py(1) - r)
        targetCtx.lineTo(px(1), py(0.78))
        break
      }
      case 'R': {
        // Vertical left stem + squircle upper bowl + straight diagonal leg
        targetCtx.moveTo(px(0), py(1))
        targetCtx.lineTo(px(0), py(0))
        targetCtx.lineTo(px(1) - r, py(0))
        targetCtx.quadraticCurveTo(px(1), py(0), px(1), py(0) + r)
        targetCtx.lineTo(px(1), py(0.50) - r)
        targetCtx.quadraticCurveTo(px(1), py(0.50), px(1) - r, py(0.50))
        targetCtx.lineTo(px(0), py(0.50))
        targetCtx.moveTo(px(0.56), py(0.50))
        targetCtx.lineTo(px(0.96), py(1))
        break
      }
      case 'T': {
        targetCtx.moveTo(px(0), py(0))
        targetCtx.lineTo(px(1), py(0))
        targetCtx.moveTo(px(0.5), py(0))
        targetCtx.lineTo(px(0.5), py(1))
        break
      }
      case 'M': {
        targetCtx.moveTo(px(0), py(1))
        targetCtx.lineTo(px(0), py(0))
        targetCtx.lineTo(px(0.5), py(0.84))
        targetCtx.lineTo(px(1), py(0))
        targetCtx.lineTo(px(1), py(1))
        break
      }
      case 'A': {
        targetCtx.moveTo(px(0), py(1))
        targetCtx.lineTo(px(0.42), py(0))
        targetCtx.lineTo(px(0.58), py(0))
        targetCtx.lineTo(px(1), py(1))
        targetCtx.moveTo(px(0.14), py(0.71))
        targetCtx.lineTo(px(0.86), py(0.71))
        break
      }
      default: {
        // Fallback for any other character
        targetCtx.save()
        targetCtx.font = `600 ${Math.round(h)}px "Arial Narrow", sans-serif`
        targetCtx.textAlign = 'center'
        targetCtx.textBaseline = 'middle'
        targetCtx.fillText(ch, x + w * 0.5, y + h * 0.5)
        targetCtx.restore()
        return
      }
    }
    targetCtx.stroke()
  }

  const drawNCDieText = (targetCtx, text, cx, cy, strokeStyle, strokeW = 19.0, dx = 0, dy = 0) => {
    const chars = Array.from(text.toUpperCase())
    const cellH = 204
    const baseW = 78
    const gap = 32
    const widths = chars.map(ch => (ch === 'M' ? baseW * 1.18 : ch === 'T' ? baseW * 0.96 : baseW))
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, chars.length - 1)
    const maxAllowed = 852
    const fit = totalW > maxAllowed ? maxAllowed / totalW : 1.0

    targetCtx.save()
    targetCtx.strokeStyle = strokeStyle
    targetCtx.fillStyle = strokeStyle
    targetCtx.lineWidth = strokeW
    targetCtx.lineCap = 'butt'
    targetCtx.lineJoin = 'round'

    let cursorX = cx + dx - (totalW * fit) * 0.5
    const topY = cy + dy - cellH * 0.5
    for (let i = 0; i < chars.length; i++) {
      const cw = widths[i] * fit
      drawNCDieGlyph(targetCtx, chars[i], cursorX, topY, cw, cellH)
      cursorX += cw + gap * fit
    }
    targetCtx.restore()
  }

  // 6. Exact NC stamped-die monoline royal-blue main characters: "ROTOMCAR"
  const drawPlateChars = (targetCtx, strokeStyle, dx = 0, dy = 0) => {
    drawNCDieText(targetCtx, plateText, W * 0.50, H * 0.525, strokeStyle, 19.0, dx, dy)
  }

  // Subtle stamped aluminum bevel highlight & drop shadow
  drawPlateChars(ctx, 'rgba(255, 255, 255, 0.85)', -2.5, -2.5)
  drawPlateChars(ctx, 'rgba(8, 30, 74, 0.34)', 3.5, 3.5)
  drawPlateChars(ctx, NC_BLUE, 0, 0)

  // 7. Matching embossed bump map for raised aluminum characters, wordmark & perimeter rim
  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = W
  bumpCanvas.height = H
  const bCtx = bumpCanvas.getContext('2d')
  bCtx.fillStyle = '#606060'
  bCtx.fillRect(0, 0, W, H)
  bCtx.strokeStyle = '#dcdcdc'
  bCtx.lineWidth = 14
  bCtx.beginPath()
  bCtx.roundRect(18, 16, W - 36, H - 32, 24)
  bCtx.stroke()
  drawPlateChars(bCtx, '#f5f5f5', 0, 0)
  drawTrackedText(bCtx, 'NORTH CAROLINA', W * 0.50, H - 64, ncFont, '#d8d8d8', 6, 1.02, 0.96)

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  return { map, bumpMap }
}

function buildRoundedRectPath(w, h, r) {
  const hw = w * 0.5
  const hh = h * 0.5
  const path = new THREE.Shape()
  path.moveTo(-hw + r, -hh)
  path.lineTo(hw - r, -hh)
  path.quadraticCurveTo(hw, -hh, hw, -hh + r)
  path.lineTo(hw, hh - r)
  path.quadraticCurveTo(hw, hh, hw - r, hh)
  path.lineTo(-hw + r, hh)
  path.quadraticCurveTo(-hw, hh, -hw, hh - r)
  path.lineTo(-hw, -hh + r)
  path.quadraticCurveTo(-hw, -hh, -hw + r, -hh)
  return path
}

function buildCarbonLicensePlate() {
  const plateGroup = new THREE.Group()
  plateGroup.name = 'rear_carbon_license_plate'

  // Standard US license plate: 12" x 6" (0.3048 m x 0.1524 m)
  const plateW = 0.3048
  const plateH = 0.1524
  const frameOuterW = plateW + 0.018
  const frameOuterH = plateH + 0.018
  const windowW = plateW - 0.016
  const windowH = plateH - 0.016

  // 1. Matte black mounting backing pad sitting flush against bumper recess
  const backGeo = new THREE.BoxGeometry(plateW + 0.008, plateH + 0.008, 0.010)
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x111317,
    roughness: 0.78,
    metalness: 0.12
  })
  const backMesh = new THREE.Mesh(backGeo, backMat)
  backMesh.position.z = -0.005
  backMesh.castShadow = true
  backMesh.receiveShadow = true
  plateGroup.add(backMesh)

  // 2. Stamped aluminum North Carolina "First in Flight" — ROTOMCAR plate
  const { map: plateMap, bumpMap: plateBump } = createNCFirstInFlightTextures('ROTOMCAR')
  const plateGeo = new THREE.PlaneGeometry(plateW, plateH)
  const plateMat = new THREE.MeshPhysicalMaterial({
    map: plateMap,
    bumpMap: plateBump,
    bumpScale: 0.0035,
    metalness: 0.26,
    roughness: 0.26,
    clearcoat: 0.45,
    clearcoatRoughness: 0.20,
    envMap: rubyEnvMap,
    envMapIntensity: 0.95
  })
  const plateMesh = new THREE.Mesh(plateGeo, plateMat)
  plateMesh.position.z = 0.0012
  plateMesh.receiveShadow = true
  plateGroup.add(plateMesh)

  // 3. True 3D beveled gloss 2x2 twill carbon fiber perimeter frame
  const outerShape = buildRoundedRectPath(frameOuterW, frameOuterH, 0.012)
  const innerHole = buildRoundedRectPath(windowW, windowH, 0.007)
  outerShape.holes.push(innerHole)

  const frameGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.0065,
    bevelEnabled: true,
    bevelThickness: 0.0022,
    bevelSize: 0.0022,
    bevelSegments: 3,
    curveSegments: 16
  })
  const { map: carbonMap, bumpMap: carbonBump } = createCarbonFiberTextures()
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: carbonMap,
    bumpMap: carbonBump,
    bumpScale: 0.0018,
    color: 0xffffff,
    metalness: 0.22,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMap: rubyEnvMap,
    envMapIntensity: 1.9
  })
  const frameMesh = new THREE.Mesh(frameGeo, carbonMat)
  frameMesh.position.z = -0.001
  frameMesh.castShadow = true
  frameMesh.receiveShadow = true
  plateGroup.add(frameMesh)

  // 4. Four stainless SAE-spaced mounting screws with black washers (7" x 4.75")
  const boltGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.004, 16)
  boltGeo.rotateX(Math.PI / 2)
  const washerGeo = new THREE.CylinderGeometry(0.0064, 0.0064, 0.002, 16)
  washerGeo.rotateX(Math.PI / 2)
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    metalness: 0.92,
    roughness: 0.20,
    envMap: rubyEnvMap,
    envMapIntensity: 1.5
  })
  const washerMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    metalness: 0.35,
    roughness: 0.45
  })
  for (const bx of [-0.0889, 0.0889]) {
    for (const by of [-0.0603, 0.0603]) {
      const washer = new THREE.Mesh(washerGeo, washerMat)
      washer.position.set(bx, by, 0.0022)
      plateGroup.add(washer)
      const bolt = new THREE.Mesh(boltGeo, boltMat)
      bolt.position.set(bx, by, 0.0036)
      plateGroup.add(bolt)
    }
  }

  // Seat cleanly inside the measured rear bumper recess (Y = 0.58..0.76, Z = -1.911..-1.894, rake 6.7 deg)
  plateGroup.position.set(0.0, 0.672, -1.913)
  plateGroup.rotation.order = 'YXZ'
  plateGroup.rotation.set(-0.117, Math.PI, 0)
  carRoot.add(plateGroup)
}

// ============================================================================
// Abarth Scorpion Shield Badges in Gloss 2x2 Twill Carbon Fiber Holders
// + Wheel Center Cap Medallions using uploaded vector scorpion graphic
// ============================================================================
const _scorpionReadyCallbacks = []
let _scorpionImgLoaded = false
const _scorpionImg = new Image()
_scorpionImg.crossOrigin = 'anonymous'
_scorpionImg.onload = () => {
  _scorpionImgLoaded = true
  while (_scorpionReadyCallbacks.length > 0) {
    const cb = _scorpionReadyCallbacks.shift()
    cb(_scorpionImg)
  }
}
_scorpionImg.src = 'assets/models/car/abarth-scorpion.png'

function onScorpionImageReady(cb) {
  if (_scorpionImgLoaded) {
    cb(_scorpionImg)
  } else {
    _scorpionReadyCallbacks.push(cb)
  }
}

function renderTintedScorpion(img, w, h, tintColor) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')
  x.drawImage(img, 0, 0, w, h)
  x.globalCompositeOperation = 'source-in'
  x.fillStyle = tintColor
  x.fillRect(0, 0, w, h)
  return c
}

function createAbarthShieldTextures() {
  const W = 512
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = W
  bumpCanvas.height = H
  const bCtx = bumpCanvas.getContext('2d')

  const traceShield = (c, inset = 0) => {
    const l = 68 + inset
    const r = W - 68 - inset
    const t = 44 + inset
    const midY = 304
    const b = H - 36 - inset
    c.beginPath()
    c.moveTo(l + 14, t)
    c.lineTo(r - 14, t)
    c.quadraticCurveTo(r, t, r, t + 16)
    c.lineTo(r, midY)
    c.quadraticCurveTo(r - 8, b - 68, W * 0.5, b)
    c.quadraticCurveTo(l + 8, b - 68, l, midY)
    c.lineTo(l, t + 16)
    c.quadraticCurveTo(l, t, l + 14, t)
    c.closePath()
  }

  const paintShield = scorpionImg => {
    // Transparent outer margin + chrome border shield base
    ctx.clearRect(0, 0, W, H)
    const rimGrad = ctx.createLinearGradient(0, 0, W, H)
    rimGrad.addColorStop(0.0, '#f4f6f9')
    rimGrad.addColorStop(0.45, '#b8c0ca')
    rimGrad.addColorStop(0.7, '#eef2f6')
    rimGrad.addColorStop(1.0, '#7c8591')
    traceShield(ctx, 0)
    ctx.fillStyle = rimGrad
    ctx.fill()

    // Clip inner enamel field
    ctx.save()
    traceShield(ctx, 18)
    ctx.clip()

    // Diagonal split lower field: Racing Yellow (left) & Abarth Crimson Red (right)
    ctx.fillStyle = '#f2c214'
    ctx.fillRect(0, 152, W, H)
    ctx.fillStyle = '#c4121f'
    ctx.beginPath()
    ctx.moveTo(W * 0.50, 152)
    ctx.lineTo(W, 152)
    ctx.lineTo(W, H)
    ctx.lineTo(W * 0.50, H)
    ctx.closePath()
    ctx.fill()

    // Subtle metallic enamel gloss gradient across split field
    const enamelSheen = ctx.createLinearGradient(68, 152, W - 68, H - 36)
    enamelSheen.addColorStop(0.0, 'rgba(255,255,255,0.22)')
    enamelSheen.addColorStop(0.5, 'rgba(255,255,255,0.0)')
    enamelSheen.addColorStop(1.0, 'rgba(0,0,0,0.18)')
    ctx.fillStyle = enamelSheen
    ctx.fillRect(0, 152, W, H)

    // Italian tricolor top strip (green | white | red)
    const triY = 62
    const triH = 22
    const innerW = W - 172
    const triX = 86
    ctx.fillStyle = '#008c45'
    ctx.fillRect(triX, triY, innerW / 3 + 1, triH)
    ctx.fillStyle = '#f4f5f0'
    ctx.fillRect(triX + innerW / 3, triY, innerW / 3 + 1, triH)
    ctx.fillStyle = '#cd212a'
    ctx.fillRect(triX + (2 * innerW) / 3, triY, innerW / 3 + 1, triH)

    // Crimson red "ABARTH" header banner
    ctx.fillStyle = '#b9101c'
    ctx.fillRect(68, 84, W - 136, 72)
    ctx.fillStyle = '#d8dee6'
    ctx.fillRect(68, 152, W - 136, 6)

    ctx.fillStyle = '#ffffff'
    ctx.font = '900 56px "Arial Black", "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('ABARTH', W * 0.5, 121)

    // Official uploaded Abarth Scorpion centered across the yellow/red split field
    const sw = 246
    const sh = Math.round(sw * (571 / 512))
    const sx = Math.round((W - sw) * 0.5)
    const sy = 172
    if (scorpionImg) {
      const silverRim = renderTintedScorpion(scorpionImg, sw, sh, '#e8edf4')
      const jetBlack = renderTintedScorpion(scorpionImg, sw, sh, '#0c0d10')
      for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1.5, -1.5], [1.5, 1.5]]) {
        ctx.drawImage(silverRim, sx + ox, sy + oy, sw, sh)
      }
      ctx.drawImage(jetBlack, sx, sy, sw, sh)
    }
    ctx.restore()

    // Crisp metallic inner rim outline
    traceShield(ctx, 18)
    ctx.strokeStyle = '#dce2ea'
    ctx.lineWidth = 4
    ctx.stroke()

    // Matching bump map for raised chrome rim, ABARTH letters & uploaded scorpion relief
    bCtx.fillStyle = '#505050'
    bCtx.fillRect(0, 0, W, H)
    traceShield(bCtx, 0)
    bCtx.fillStyle = '#e4e4e4'
    bCtx.fill()
    traceShield(bCtx, 18)
    bCtx.fillStyle = '#686868'
    bCtx.fill()
    bCtx.fillStyle = '#f0f0f0'
    bCtx.font = '900 56px "Arial Black", "Segoe UI", sans-serif'
    bCtx.textAlign = 'center'
    bCtx.textBaseline = 'middle'
    bCtx.fillText('ABARTH', W * 0.5, 121)
    if (scorpionImg) {
      const bumpScorp = renderTintedScorpion(scorpionImg, sw, sh, '#f2f2f2')
      bCtx.drawImage(bumpScorp, sx, sy, sw, sh)
    }
  }

  paintShield(_scorpionImgLoaded ? _scorpionImg : null)

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  onScorpionImageReady(img => {
    paintShield(img)
    map.needsUpdate = true
    bumpMap.needsUpdate = true
  })

  return { map, bumpMap }
}

function createAbarthWheelCapTextures() {
  const S = 512
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = S
  bumpCanvas.height = S
  const bCtx = bumpCanvas.getContext('2d')

  const paintCap = scorpionImg => {
    ctx.clearRect(0, 0, S, S)

    // Deep glossy Abarth crimson center cap field with radial depth gradient
    const redGrad = ctx.createRadialGradient(S * 0.42, S * 0.38, 24, S * 0.5, S * 0.5, S * 0.5)
    redGrad.addColorStop(0.0, '#d81622')
    redGrad.addColorStop(0.75, '#aa0b16')
    redGrad.addColorStop(1.0, '#6e050c')
    ctx.beginPath()
    ctx.arc(S * 0.5, S * 0.5, S * 0.495, 0, Math.PI * 2)
    ctx.fillStyle = redGrad
    ctx.fill()

    // Brushed chrome inner perimeter ring
    ctx.beginPath()
    ctx.arc(S * 0.5, S * 0.5, S * 0.45, 0, Math.PI * 2)
    ctx.strokeStyle = '#e5ebf2'
    ctx.lineWidth = 14
    ctx.stroke()

    // Official uploaded Abarth Scorpion centered in crisp metallic silver/white
    const sw = 270
    const sh = Math.round(sw * (571 / 512))
    const sx = Math.round((S - sw) * 0.5)
    const sy = Math.round((S - sh) * 0.5) + 4
    if (scorpionImg) {
      const darkShadow = renderTintedScorpion(scorpionImg, sw, sh, 'rgba(15, 0, 4, 0.55)')
      const chromeScorp = renderTintedScorpion(scorpionImg, sw, sh, '#f2f5f9')
      ctx.drawImage(darkShadow, sx + 4, sy + 6, sw, sh)
      ctx.drawImage(chromeScorp, sx, sy, sw, sh)
    }

    // Matching embossed bump map
    bCtx.fillStyle = '#606060'
    bCtx.fillRect(0, 0, S, S)
    bCtx.beginPath()
    bCtx.arc(S * 0.5, S * 0.5, S * 0.45, 0, Math.PI * 2)
    bCtx.strokeStyle = '#e2e2e2'
    bCtx.lineWidth = 14
    bCtx.stroke()
    if (scorpionImg) {
      const bumpScorp = renderTintedScorpion(scorpionImg, sw, sh, '#f4f4f4')
      bCtx.drawImage(bumpScorp, sx, sy, sw, sh)
    }
  }

  paintCap(_scorpionImgLoaded ? _scorpionImg : null)

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  onScorpionImageReady(img => {
    paintCap(img)
    map.needsUpdate = true
    bumpMap.needsUpdate = true
  })

  return { map, bumpMap }
}

const _abarthWheelCapTextures = createAbarthWheelCapTextures()

function createAbarthShieldShape(scale) {
  const s = new THREE.Shape()
  // Normalized 5-sided Abarth shield centered at (0, 0), height ~ 1.0, width ~ 0.86
  const hw = 0.43 * scale
  const topY = 0.50 * scale
  const midY = -0.06 * scale
  const botY = -0.52 * scale
  const cr = 0.05 * scale
  s.moveTo(-hw + cr, topY)
  s.lineTo(hw - cr, topY)
  s.quadraticCurveTo(hw, topY, hw, topY - cr)
  s.lineTo(hw, midY)
  s.quadraticCurveTo(hw * 0.94, botY + 0.16 * scale, 0, botY)
  s.quadraticCurveTo(-hw * 0.94, botY + 0.16 * scale, -hw, midY)
  s.lineTo(-hw, topY - cr)
  s.quadraticCurveTo(-hw, topY, -hw + cr, topY)
  return s
}

function createAbarthTrunkPlinthShape(scale) {
  // OEM 124 Spider Abarth rear trunk shield plinth: arched wide top across ABARTH,
  // tapering rounded sides sweeping down to a softly rounded shield apex (-Y)
  const s = new THREE.Shape()
  const topHW = 0.49 * scale
  const midHW = 0.36 * scale
  const topEdgeY = 0.42 * scale
  const topCrownY = 0.50 * scale
  const cornerY = 0.28 * scale
  const lowerY = -0.26 * scale
  const botY = -0.52 * scale

  s.moveTo(-topHW + 0.12 * scale, topEdgeY + 0.04 * scale)
  s.quadraticCurveTo(0, topCrownY, topHW - 0.12 * scale, topEdgeY + 0.04 * scale)
  s.quadraticCurveTo(topHW, topEdgeY + 0.01 * scale, topHW - 0.01 * scale, cornerY)
  s.bezierCurveTo(
    topHW - 0.02 * scale, 0.04 * scale,
    midHW + 0.04 * scale, -0.14 * scale,
    midHW - 0.02 * scale, lowerY
  )
  s.quadraticCurveTo(midHW * 0.62, botY + 0.08 * scale, 0, botY)
  s.quadraticCurveTo(-midHW * 0.62, botY + 0.08 * scale, -midHW + 0.02 * scale, lowerY)
  s.bezierCurveTo(
    -midHW - 0.04 * scale, -0.14 * scale,
    -topHW + 0.02 * scale, 0.04 * scale,
    -topHW + 0.01 * scale, cornerY
  )
  s.quadraticCurveTo(-topHW, topEdgeY + 0.01 * scale, -topHW + 0.12 * scale, topEdgeY + 0.04 * scale)
  return s
}

function createAbarthCarbonBadgeMesh(outerRadius, carbonMat, shieldMat, chromeMat, plinthStyle = 'circle') {
  const group = new THREE.Group()

  if (plinthStyle === 'shield') {
    // 1. Sculpted beveled OEM shield-shaped gloss 2x2 twill carbon fiber trunk plinth
    const plinthScale = outerRadius * 2.08
    const holderShape = createAbarthTrunkPlinthShape(plinthScale)
    const holderGeo = new THREE.ExtrudeGeometry(holderShape, {
      depth: 0.0072,
      bevelEnabled: true,
      bevelThickness: 0.0040,
      bevelSize: 0.0038,
      bevelSegments: 5,
      curveSegments: 28
    })
    const holderMesh = new THREE.Mesh(holderGeo, carbonMat)
    holderMesh.position.z = -0.0025
    holderMesh.castShadow = true
    holderMesh.receiveShadow = true
    group.add(holderMesh)

    // Raised contoured carbon shield perimeter lip framing the badge recess
    const lipOuter = createAbarthTrunkPlinthShape(plinthScale * 0.94)
    const lipHole = new THREE.Path(createAbarthTrunkPlinthShape(plinthScale * 0.81).getPoints(48).reverse())
    lipOuter.holes.push(lipHole)
    const lipGeo = new THREE.ExtrudeGeometry(lipOuter, {
      depth: 0.0028,
      bevelEnabled: true,
      bevelThickness: 0.0014,
      bevelSize: 0.0012,
      bevelSegments: 3,
      curveSegments: 24
    })
    const lipMesh = new THREE.Mesh(lipGeo, carbonMat)
    lipMesh.position.z = 0.0062
    lipMesh.castShadow = true
    group.add(lipMesh)

    // Fine bright-chrome inner shield outline & subtle horizontal side accent bars
    const trimOuter = createAbarthTrunkPlinthShape(plinthScale * 0.815)
    const trimHole = new THREE.Path(createAbarthTrunkPlinthShape(plinthScale * 0.772).getPoints(48).reverse())
    trimOuter.holes.push(trimHole)
    const trimGeo = new THREE.ExtrudeGeometry(trimOuter, {
      depth: 0.0022,
      bevelEnabled: true,
      bevelThickness: 0.0007,
      bevelSize: 0.0006,
      bevelSegments: 2,
      curveSegments: 24
    })
    const trimMesh = new THREE.Mesh(trimGeo, chromeMat)
    trimMesh.position.z = 0.0064
    group.add(trimMesh)

    // 2. 3D Chrome-bezel Abarth shield plinth seated proudly inside the shield cradle
    const shieldScale = plinthScale * 0.68
    const shieldShape = createAbarthShieldShape(shieldScale)
    const plinthGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.0046,
      bevelEnabled: true,
      bevelThickness: 0.0016,
      bevelSize: 0.0014,
      bevelSegments: 3,
      curveSegments: 16
    })
    const plinthMesh = new THREE.Mesh(plinthGeo, chromeMat)
    plinthMesh.position.set(0, 0.002, 0.0062)
    plinthMesh.castShadow = true
    group.add(plinthMesh)

    // 3. Gloss-enamel embossed Abarth Scorpion shield faceplate
    const faceSize = shieldScale * 1.15
    const faceGeo = new THREE.PlaneGeometry(faceSize, faceSize)
    const faceMesh = new THREE.Mesh(faceGeo, shieldMat)
    faceMesh.position.set(0, 0.002, 0.0128)
    group.add(faceMesh)

    return group
  }

  // 1. Sculpted circular gloss 2x2 twill carbon fiber holder / bezel housing (front nose)
  const holderShape = new THREE.Shape()
  holderShape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false)
  const holderGeo = new THREE.ExtrudeGeometry(holderShape, {
    depth: 0.0065,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0028,
    bevelSegments: 4,
    curveSegments: 36
  })
  const holderMesh = new THREE.Mesh(holderGeo, carbonMat)
  holderMesh.position.z = -0.002
  holderMesh.castShadow = true
  holderMesh.receiveShadow = true
  group.add(holderMesh)

  // Raised carbon outer lip ring framing the badge pocket
  const lipOuter = new THREE.Shape()
  lipOuter.absarc(0, 0, outerRadius * 0.98, 0, Math.PI * 2, false)
  const lipHole = new THREE.Path()
  lipHole.absarc(0, 0, outerRadius * 0.80, 0, Math.PI * 2, true)
  lipOuter.holes.push(lipHole)
  const lipGeo = new THREE.ExtrudeGeometry(lipOuter, {
    depth: 0.0032,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0014,
    bevelSegments: 3,
    curveSegments: 36
  })
  const lipMesh = new THREE.Mesh(lipGeo, carbonMat)
  lipMesh.position.z = 0.0055
  lipMesh.castShadow = true
  group.add(lipMesh)

  // 2. 3D Chrome-bezel Abarth shield plinth seated proudly inside the carbon holder
  const shieldScale = outerRadius * 1.48
  const shieldShape = createAbarthShieldShape(shieldScale)
  const plinthGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.0045,
    bevelEnabled: true,
    bevelThickness: 0.0016,
    bevelSize: 0.0014,
    bevelSegments: 3,
    curveSegments: 16
  })
  const plinthMesh = new THREE.Mesh(plinthGeo, chromeMat)
  plinthMesh.position.set(0, 0.001, 0.0048)
  plinthMesh.castShadow = true
  group.add(plinthMesh)

  // 3. Gloss-enamel embossed Abarth Scorpion shield faceplate
  const faceSize = shieldScale * 1.15
  const faceGeo = new THREE.PlaneGeometry(faceSize, faceSize)
  const faceMesh = new THREE.Mesh(faceGeo, shieldMat)
  faceMesh.position.set(0, 0.001, 0.0114)
  group.add(faceMesh)

  return group
}

function buildAbarthCarbonBadges(carExterior) {
  const { map: cMap, bumpMap: cBump } = createCarbonFiberTextures()
  cMap.repeat.set(44, 44)
  cBump.repeat.set(44, 44)

  const badgeCarbonMat = new THREE.MeshPhysicalMaterial({
    map: cMap,
    bumpMap: cBump,
    bumpScale: 0.0016,
    color: 0xffffff,
    metalness: 0.24,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMap: rubyEnvMap,
    envMapIntensity: 2.0
  })

  const { map: sMap, bumpMap: sBump } = createAbarthShieldTextures()
  const shieldFaceMat = new THREE.MeshPhysicalMaterial({
    map: sMap,
    bumpMap: sBump,
    bumpScale: 0.003,
    transparent: true,
    alphaTest: 0.25,
    metalness: 0.18,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMap: rubyEnvMap,
    envMapIntensity: 1.7
  })

  const shieldChromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    metalness: 0.94,
    roughness: 0.14,
    envMap: rubyEnvMap,
    envMapIntensity: 1.8
  })

  const invisibleMat = new THREE.MeshBasicMaterial({ visible: false })
  let rearAnchorMesh = null

  carExterior.traverse(child => {
    if (!child.isMesh) return
    if (child.name.startsWith('logo_FIAT_front_')) {
      child.visible = false
    } else if (child.name === 'logo_FIAT_rear_part01_chrome_0') {
      // Keep node visible=true with invisible material so child Abarth badge follows any future trunk pivot!
      child.material = invisibleMat
      rearAnchorMesh = child
    } else if (child.name.startsWith('logo_FIAT_rear_')) {
      child.visible = false
    }
  })

  // Front nose Abarth Scorpion badge in shield-shaped carbon fiber plinth (exact measured center & -53.5 deg nose rake)
  const frontBadge = createAbarthCarbonBadgeMesh(0.047, badgeCarbonMat, shieldFaceMat, shieldChromeMat, 'shield')
  frontBadge.name = 'abarth_carbon_badge_front'
  frontBadge.position.set(0.0, 0.6685, 1.9285)
  frontBadge.rotation.set(-0.934, 0, 0)
  carRoot.add(frontBadge)

  // Rear trunk-deck Abarth Scorpion badge in shield-shaped carbon fiber plinth (exact measured center & -4.4 deg deck rake)
  const rearBadge = createAbarthCarbonBadgeMesh(0.051, badgeCarbonMat, shieldFaceMat, shieldChromeMat, 'shield')
  rearBadge.name = 'abarth_carbon_badge_rear'
  rearBadge.position.set(0.0, 0.8965, -1.7735)
  rearBadge.rotation.order = 'YXZ'
  rearBadge.rotation.set(-1.494, Math.PI, 0)
  carRoot.add(rearBadge)
  if (rearAnchorMesh) {
    carRoot.updateMatrixWorld(true)
    rearAnchorMesh.attach(rearBadge)
  }
}

const hoodPivot = new THREE.Group()
hoodPivot.name = 'hood_hinge_pivot'
hoodPivot.position.copy(RIG_SPEC.hoodPivot)
carRoot.add(hoodPivot)

const trunkPivot = new THREE.Group()
trunkPivot.name = 'trunk_hinge_pivot'
trunkPivot.position.copy(RIG_SPEC.trunkPivot)
carRoot.add(trunkPivot)

const tireKitPivot = new THREE.Group()
tireKitPivot.name = 'trunk_tire_kit_pivot'
tireKitPivot.position.copy(RIG_SPEC.tireKitCenter)
carRoot.add(tireKitPivot)

const jackPivot = new THREE.Group()
jackPivot.name = 'trunk_jack_pivot'
jackPivot.position.copy(RIG_SPEC.jackCenter)
carRoot.add(jackPivot)

const coverPivot = new THREE.Group()
coverPivot.name = 'engine_cover_pivot'
coverPivot.position.copy(RIG_SPEC.coverCenter)
carRoot.add(coverPivot)

const propRodPivot = new THREE.Group()
propRodPivot.name = 'hood_prop_rod_pivot'
propRodPivot.position.copy(RIG_SPEC.propRodPivot)
carRoot.add(propRodPivot)

const wheelFLPivot = new THREE.Group()
wheelFLPivot.name = 'wheel_fl_pivot'
wheelFLPivot.position.copy(RIG_SPEC.wheelHubFL)
carRoot.add(wheelFLPivot)

const wheelFRPivot = new THREE.Group()
wheelFRPivot.name = 'wheel_fr_pivot'
wheelFRPivot.position.copy(RIG_SPEC.wheelHubFR)
carRoot.add(wheelFRPivot)

const wheelRLPivot = new THREE.Group()
wheelRLPivot.name = 'wheel_rl_pivot'
wheelRLPivot.position.copy(RIG_SPEC.wheelHubRL)
carRoot.add(wheelRLPivot)

const wheelRRPivot = new THREE.Group()
wheelRRPivot.name = 'wheel_rr_pivot'
wheelRRPivot.position.copy(RIG_SPEC.wheelHubRR)
carRoot.add(wheelRRPivot)

const caliperFLPivot = new THREE.Group()
caliperFLPivot.name = 'caliper_fl_pivot'
caliperFLPivot.position.copy(RIG_SPEC.caliperFLCenter)
carRoot.add(caliperFLPivot)

const caliperRLPivot = new THREE.Group()
caliperRLPivot.name = 'caliper_rl_pivot'
caliperRLPivot.position.copy(RIG_SPEC.caliperRLCenter)
carRoot.add(caliperRLPivot)

const rotorFLPivot = new THREE.Group()
rotorFLPivot.name = 'rotor_fl_pivot'
rotorFLPivot.position.copy(RIG_SPEC.wheelHubFL)
carRoot.add(rotorFLPivot)

const rotorRLPivot = new THREE.Group()
rotorRLPivot.name = 'rotor_rl_pivot'
rotorRLPivot.position.copy(RIG_SPEC.wheelHubRL)
carRoot.add(rotorRLPivot)

const upperArmFLPivot = new THREE.Group()
upperArmFLPivot.name = 'upper_arm_fl_pivot'
upperArmFLPivot.position.copy(RIG_SPEC.upperArmFLPivot)
carRoot.add(upperArmFLPivot)

const upperArmRLPivot = new THREE.Group()
upperArmRLPivot.name = 'upper_arm_rl_pivot'
upperArmRLPivot.position.copy(RIG_SPEC.upperArmRLPivot)
carRoot.add(upperArmRLPivot)

const droopFLPivot = new THREE.Group()
droopFLPivot.name = 'droop_fl_pivot'
droopFLPivot.position.copy(RIG_SPEC.lowerHingeFL)
carRoot.add(droopFLPivot)

const droopRLPivot = new THREE.Group()
droopRLPivot.name = 'droop_rl_pivot'
droopRLPivot.position.copy(RIG_SPEC.lowerHingeRL)
carRoot.add(droopRLPivot)

const axleRLPivot = new THREE.Group()
axleRLPivot.name = 'axle_rl_pivot'
axleRLPivot.position.copy(RIG_SPEC.axleInnerCVRL)
carRoot.add(axleRLPivot)

const coiloverFLPivot = new THREE.Group()
coiloverFLPivot.name = 'coilover_fl_pivot'
coiloverFLPivot.position.copy(RIG_SPEC.coiloverFLEyelet)
carRoot.add(coiloverFLPivot)

const coiloverRLPivot = new THREE.Group()
coiloverRLPivot.name = 'coilover_rl_pivot'
coiloverRLPivot.position.copy(RIG_SPEC.coiloverRLEyelet)
carRoot.add(coiloverRLPivot)

function smoothRange(t, edge0, edge1) {
  const u = Math.max(0, Math.min(1, (t - edge0) / (edge1 - edge0)))
  return u * u * (3 - 2 * u)
}

// Physically-verified sequential left-corner disassembly / reassembly registry.
// Every trajectory (p in [0..1]: 0 = bolted on car, 1 = extracted) reverses cleanly
// when installing stock or future custom replacement parts.
const REMOVABLE_ORDER = ['wheels', 'calipers', 'rotors', 'upperArms', 'coilovers']
const removableAssemblies = {
  wheels: {
    removed: false,
    progress: 0,
    anim: null,
    removeDuration: 680,
    installDuration: 700,
    cascadeGapMs: 420,
    slots: [
      { pivot: wheelFLPivot, basePos: RIG_SPEC.wheelHubFL, meshes: [] },
      { pivot: wheelRLPivot, basePos: RIG_SPEC.wheelHubRL, meshes: [] }
    ],
    applyPose(p) {
      // Phase 1 (0..0.52): Pull strictly straight horizontally (+X) off lug studs, clearing caliper & fender
      // Phase 2 (0.48..1.0): Float clear & fade out
      const pSlide = smoothRange(p, 0.0, 0.52)
      const pClear = smoothRange(p, 0.48, 1.0)
      const opacity = 1 - smoothRange(p, 0.66, 1.0)
      for (const slot of this.slots) {
        slot.pivot.position.set(
          slot.basePos.x + 0.30 * pSlide + 0.28 * pClear,
          slot.basePos.y + 0.06 * pClear,
          slot.basePos.z
        )
        slot.pivot.rotation.set(0, 0, -0.08 * pClear)
        slot.pivot.scale.setScalar(1 - 0.12 * pClear)
        slot.pivot.visible = opacity > 0.01
        applyMeshOpacity(slot.meshes, opacity)
      }
    }
  },
  calipers: {
    removed: false,
    progress: 0,
    anim: null,
    removeDuration: 760,
    installDuration: 780,
    cascadeGapMs: 440,
    slots: [
      { pivot: caliperFLPivot, basePos: RIG_SPEC.caliperFLCenter, radialDZ: -0.095, radialDY: 0.038, meshes: [] },
      { pivot: caliperRLPivot, basePos: RIG_SPEC.caliperRLCenter, radialDZ: 0.095, radialDY: 0.038, meshes: [] }
    ],
    applyPose(p) {
      // Phase 1 (0..0.48): Slide RADIALLY off the outer circumference of the brake disc so pads clear rotor
      // Phase 2 (0.46..1.0): Pull straight outward (+X) cleanly out of wheel arch & fade out
      const pRadial = smoothRange(p, 0.0, 0.48)
      const pPull = smoothRange(p, 0.46, 1.0)
      const opacity = 1 - smoothRange(p, 0.72, 1.0)
      for (const slot of this.slots) {
        slot.pivot.position.set(
          slot.basePos.x + 0.44 * pPull,
          slot.basePos.y + slot.radialDY * pRadial + 0.03 * pPull,
          slot.basePos.z + slot.radialDZ * pRadial
        )
        slot.pivot.rotation.set(0, 0, 0)
        slot.pivot.scale.setScalar(1 - 0.10 * smoothRange(p, 0.72, 1.0))
        slot.pivot.visible = opacity > 0.01
        applyMeshOpacity(slot.meshes, opacity)
      }
    }
  },
  rotors: {
    removed: false,
    progress: 0,
    anim: null,
    removeDuration: 640,
    installDuration: 660,
    cascadeGapMs: 380,
    slots: [
      { pivot: rotorFLPivot, basePos: RIG_SPEC.wheelHubFL, meshes: [] },
      { pivot: rotorRLPivot, basePos: RIG_SPEC.wheelHubRL, meshes: [] }
    ],
    applyPose(p) {
      // Phase 1 (0..0.60): Slide strictly straight horizontally (+X) off hub studs & hub nut
      // Phase 2 (0.56..1.0): Continue clear & fade out
      const pSlide = smoothRange(p, 0.0, 0.60)
      const pClear = smoothRange(p, 0.56, 1.0)
      const opacity = 1 - smoothRange(p, 0.68, 1.0)
      for (const slot of this.slots) {
        slot.pivot.position.set(
          slot.basePos.x + 0.32 * pSlide + 0.18 * pClear,
          slot.basePos.y + 0.02 * pClear,
          slot.basePos.z
        )
        slot.pivot.rotation.set(0, 0, 0)
        slot.pivot.scale.setScalar(1 - 0.10 * pClear)
        slot.pivot.visible = opacity > 0.01
        applyMeshOpacity(slot.meshes, opacity)
      }
    }
  },
  upperArms: {
    removed: false,
    progress: 0,
    anim: null,
    removeDuration: 820,
    installDuration: 840,
    cascadeGapMs: 560,
    slots: [
      { pivot: upperArmFLPivot, basePos: RIG_SPEC.upperArmFLPivot, liftY: 0.022, meshes: [] },
      { pivot: upperArmRLPivot, basePos: RIG_SPEC.upperArmRLPivot, liftY: 0.018, meshes: [] }
    ],
    applyPose(p) {
      // Phase 1 (0..0.28): Lift upper A-arm off ball-joint taper stud
      // Phase 2 (0.24..0.92): Slide V-arm straight outward (+X) cleanly past both sides of coilover
      // Simultaneously droop lower A-arm + knuckle + dust shield down into service clearance (-25 deg FL, -23 deg RL)
      const pLift = smoothRange(p, 0.0, 0.28)
      const pPull = smoothRange(p, 0.24, 0.96)
      const pDroop = smoothRange(p, 0.18, 0.86)
      const opacity = 1 - smoothRange(p, 0.72, 1.0)

      for (const slot of this.slots) {
        slot.pivot.position.set(
          slot.basePos.x + 0.46 * pPull,
          slot.basePos.y + slot.liftY * pLift,
          slot.basePos.z
        )
        slot.pivot.rotation.set(0, 0, 0)
        slot.pivot.scale.setScalar(1 - 0.10 * smoothRange(p, 0.72, 1.0))
        slot.pivot.visible = opacity > 0.01
        applyMeshOpacity(slot.meshes, opacity)
      }

      droopFLPivot.rotation.z = THREE.MathUtils.degToRad(-25) * pDroop
      droopRLPivot.rotation.z = THREE.MathUtils.degToRad(-23) * pDroop
      axleRLPivot.rotation.z = THREE.MathUtils.degToRad(-7) * pDroop
    }
  },
  coilovers: {
    removed: false,
    progress: 0,
    anim: null,
    removeDuration: 1220,
    installDuration: 1220,
    cascadeGapMs: 760,
    slots: [
      {
        pivot: coiloverFLPivot,
        basePos: RIG_SPEC.coiloverFLEyelet,
        dropDX: 0.036, dropDY: -0.075, dropDZ: 0.0,
        tiltDeg: 86, tiltDX: 0.010, tiltDY: 0.258, tiltDZ: 0.035,
        pullDX: 0.46,
        meshes: []
      },
      {
        pivot: coiloverRLPivot,
        basePos: RIG_SPEC.coiloverRLEyelet,
        dropDX: 0.025, dropDY: -0.070, dropDZ: -0.020,
        tiltDeg: 86, tiltDX: 0.010, tiltDY: 0.262, tiltDZ: -0.050,
        pullDX: 0.46,
        meshes: []
      }
    ],
    applyPose(p) {
      // Verified zero-collision 3-phase extraction around bottom-eyelet pivot:
      //   Phase 1 (0.00..0.30): Drop straight down out of strut tower & clear inner apron
      //   Phase 2 (0.26..0.66): Swing top-hat outward (-86 deg) while lifting bottom eyelet above drooped dust shield
      //   Phase 3 (0.62..1.00): Pull horizontal coilover straight out (+X) under fender arch lip & fade out
      const pDrop = smoothRange(p, 0.0, 0.30)
      const pTilt = smoothRange(p, 0.26, 0.66)
      const pPull = smoothRange(p, 0.62, 1.0)
      const opacity = 1 - smoothRange(p, 0.78, 1.0)

      for (const slot of this.slots) {
        slot.pivot.position.set(
          slot.basePos.x + slot.dropDX * pDrop + slot.tiltDX * pTilt + slot.pullDX * pPull,
          slot.basePos.y + slot.dropDY * pDrop + slot.tiltDY * pTilt,
          slot.basePos.z + slot.dropDZ * pDrop + slot.tiltDZ * pTilt
        )
        slot.pivot.rotation.set(0, 0, THREE.MathUtils.degToRad(-slot.tiltDeg) * pTilt)
        slot.pivot.scale.setScalar(1 - 0.10 * smoothRange(p, 0.78, 1.0))
        slot.pivot.visible = opacity > 0.01
        applyMeshOpacity(slot.meshes, opacity)
      }
    }
  }
}

const trunkItems = {
  tireKit: {
    lifted: false,
    progress: 0,
    anim: null,
    duration: 880,
    pivot: tireKitPivot,
    basePos: RIG_SPEC.tireKitCenter,
    meshes: [],
    applyPose(p) {
      // Phase 1 (0..0.38): Emerge smoothly rearward out of red-zippered cubby pouch into the 35"x14" opening
      // Phase 2 (0.34..0.72): Lift strictly straight UP clearing rear sill & weatherstrip
      // Phase 3 (0.66..1.00): Glide cleanly rearward & slightly left (+X) tilted toward viewer
      const pSlide = smoothRange(p, 0.0, 0.38)
      const pUp = smoothRange(p, 0.34, 0.72)
      const pOut = smoothRange(p, 0.66, 1.0)
      const opacity = smoothRange(p, 0.05, 0.28)
      this.pivot.position.set(
        this.basePos.x + 0.30 * pOut,
        this.basePos.y + 0.33 * pUp + 0.02 * pOut,
        this.basePos.z - 0.24 * pSlide - 0.34 * pOut
      )
      this.pivot.rotation.set(0.42 * pOut, -0.18 * pOut, 0)
      this.pivot.scale.setScalar(0.55 + 0.45 * smoothRange(p, 0.04, 0.36))
      this.pivot.visible = opacity > 0.01
      applyMeshOpacity(this.meshes, opacity)
    }
  },
  jack: {
    lifted: false,
    progress: 0,
    anim: null,
    duration: 920,
    pivot: jackPivot,
    basePos: RIG_SPEC.jackCenter,
    meshes: [],
    coverMeshes: [],
    applyPose(p) {
      // Phase 0 (0..0.16): Carpeted cover comes off the right wall
      // Phase 1 (0.10..0.40): Pull strictly inward (+X) out of the recess behind it
      // Phase 2 (0.30..0.74): Lift straight UP clearing rear sill & weatherstrip
      // Phase 3 (0.66..1.00): Glide cleanly rearward above bumper lip & yaw to show diamond arms
      const pCover = smoothRange(p, 0.0, 0.16)
      for (const mesh of this.coverMeshes) mesh.position.x = 0.09 * pCover
      applyMeshOpacity(this.coverMeshes, 1 - pCover)
      const pIn = smoothRange(p, 0.10, 0.40)
      const pUp = smoothRange(p, 0.30, 0.74)
      const pOut = smoothRange(p, 0.66, 1.0)
      this.pivot.position.set(
        this.basePos.x + 0.38 * pIn,
        this.basePos.y + 0.32 * pUp,
        this.basePos.z - 0.08 * pUp - 0.34 * pOut
      )
      this.pivot.rotation.set(0, 0.52 * pOut, 0)
    }
  }
}

const state = {
  hoodOpen: false,
  hoodProgress: 0,
  trunkOpen: false,
  trunkProgress: 0,
  trunkCloseTimer: null,
  trunkBayRoot: null,
  trunkBayLoaded: false,
  trunkLinerRoot: null,
  trunkLightLensMats: [],
  trunkGlowMats: [],
  spinEnabled: false,
  spinSpeed: 0,
  coverRemoved: false,
  coverAnim: null, // { startTime, duration, removing }
  coverMeshes: [],
  wheelsRemoved: false,
  wheelStyle: 'abarth', // OEM 17" Abarth alloys active (stock silver rims commented out)
  wheelSwapTimer: null,
  abarthWheelLoaded: false,
  wheelCorners: {
    fl: { pivot: wheelFLPivot, tires: [], stockRims: [], abarthRims: [] },
    fr: { pivot: wheelFRPivot, tires: [], stockRims: [], abarthRims: [] },
    rl: { pivot: wheelRLPivot, tires: [], stockRims: [], abarthRims: [] },
    rr: { pivot: wheelRRPivot, tires: [], stockRims: [], abarthRims: [] }
  },
  wheelLightLevel: 0,
  selectedPartId: null,
  exteriorRoot: null,
  engineBayRoot: null,
  engineBayLoaded: false,
  suspensionRoot: null,
  suspensionLoaded: false,
  partMeshes: new Map(), // partId -> Set<THREE.Mesh>
  cameraTween: null
}

for (const part of ALL_PARTS) {
  state.partMeshes.set(part.id, new Set())
}

// ============================================================================
// Smooth Camera Glide & Bouncy Pop-Off Curves
// ============================================================================
const _yAxis = new THREE.Vector3(0, 1, 0)
const _localCamPos = new THREE.Vector3()
const SPIN_TARGET_RAD_PER_SEC = 0.28 // ~22.4 s per full lazy-susan revolution

function setSpinEnabled(enabled) {
  state.spinEnabled = Boolean(enabled)
  if (btnToggleSpin) {
    btnToggleSpin.setAttribute('aria-pressed', String(state.spinEnabled))
  }
  if (btnToggleSpinLabel) {
    btnToggleSpinLabel.textContent = state.spinEnabled ? 'Stop Spin' : 'Spin'
  }
}

function focusTurntableForSpin() {
  // Smoothly center the camera target on the lazy-susan pivot (0, 0.62, 0)
  // while preserving the user's current viewing angle and ensuring enough
  // distance so an open hood / whole car stays framed as it rotates.
  const center = new THREE.Vector3(0.0, 0.62, 0.0)
  const offset = camera.position.clone().sub(center)
  const minDist = (state.hoodOpen || state.trunkOpen) ? 4.4 : 3.9
  if (offset.length() < minDist) {
    if (offset.lengthSq() < 0.001) {
      offset.set(2.95, 0.95, 3.45)
    }
    offset.setLength(minDist)
  }
  offset.y = Math.max(offset.y, (state.hoodOpen || state.trunkOpen) ? 1.15 : 0.72)
  const targetCamPos = center.clone().add(offset)
  startCameraGlideWorld(targetCamPos, center, 680)
}

function startCameraGlideWorld(worldPos, worldTarget, durationMs = 750) {
  if (prefersReducedMotion || durationMs <= 0) {
    camera.position.copy(worldPos)
    controls.target.copy(worldTarget)
    controls.update()
    state.cameraTween = null
    return
  }
  state.cameraTween = {
    startTime: performance.now(),
    duration: durationMs,
    fromPos: camera.position.clone(),
    toPos: worldPos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: worldTarget.clone()
  }
}

function startCameraGlide(targetPos, targetLookAt, durationMs = 750) {
  const rotY = carRoot.rotation.y
  const worldPos = targetPos.clone().applyAxisAngle(_yAxis, rotY)
  const worldTarget = targetLookAt.clone().applyAxisAngle(_yAxis, rotY)
  startCameraGlideWorld(worldPos, worldTarget, durationMs)
}

controls.addEventListener('start', () => {
  state.cameraTween = null
})

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// Bouncy strictly non-negative easing curves (never dip below 0 into engine/hub)
function easeOutBounce(t) {
  const n1 = 7.5625
  const d1 = 2.75
  if (t < 1 / d1) {
    return n1 * t * t
  } else if (t < 2 / d1) {
    const u = t - 1.5 / d1
    return n1 * u * u + 0.75
  } else if (t < 2.5 / d1) {
    const u = t - 2.25 / d1
    return n1 * u * u + 0.9375
  } else {
    const u = t - 2.625 / d1
    return n1 * u * u + 0.984375
  }
}

function easeOutBack(t, overshoot = 1.7) {
  const u = t - 1
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u
}

function applyMeshOpacity(meshes, opacity) {
  const needsBlend = opacity < 0.995
  for (const mesh of meshes) {
    mesh.castShadow = opacity > 0.25
    for (const mat of getMeshMaterials(mesh)) {
      if (mat.transparent !== needsBlend) {
        mat.transparent = needsBlend
        mat.depthWrite = !needsBlend
        mat.needsUpdate = true
      }
      mat.opacity = opacity
    }
  }
}

function applyCoverPose(liftT, opacity, scaleVal, tiltFactor) {
  coverPivot.position.set(
    RIG_SPEC.coverCenter.x,
    RIG_SPEC.coverCenter.y + 0.36 * liftT,
    RIG_SPEC.coverCenter.z - 0.04 * liftT
  )
  coverPivot.rotation.set(-0.18 * tiltFactor, 0.05 * tiltFactor, 0.11 * tiltFactor)
  coverPivot.scale.setScalar(scaleVal)
  coverPivot.visible = opacity > 0.01
  applyMeshOpacity(state.coverMeshes, opacity)
}

function setCoverRemoved(removed) {
  state.coverRemoved = Boolean(removed)
  if (state.coverRemoved && !state.hoodOpen) {
    setHoodOpen(true, true)
  }

  if (prefersReducedMotion) {
    state.coverAnim = null
    if (state.coverRemoved) {
      applyCoverPose(1, 0, 0.85, 1)
    } else {
      applyCoverPose(0, 1, 1, 0)
    }
  } else {
    state.coverAnim = {
      startTime: performance.now(),
      duration: state.coverRemoved ? 480 : 520,
      removing: state.coverRemoved
    }
  }

  updateHotspotStates()
  if (state.selectedPartId === 'valve_cover') {
    refreshValveCoverInspectorText()
  }
}

function toggleCover() {
  setCoverRemoved(!state.coverRemoved)
}

function setTrunkItemLifted(id, lifted) {
  const item = trunkItems[id]
  if (!item) return
  const target = Boolean(lifted)
  if (target && !state.trunkOpen) {
    setTrunkOpen(true, true)
  }
  if (item.lifted === target) return
  item.lifted = target

  const targetP = target ? 1 : 0
  if (prefersReducedMotion) {
    item.anim = null
    item.progress = targetP
    item.applyPose(targetP)
  } else {
    item.anim = {
      startTime: performance.now(),
      duration: item.duration,
      fromP: item.progress,
      toP: targetP
    }
  }

  updateHotspotStates()
  refreshTrunkActionButton()
}

function toggleTrunkItem(id) {
  const item = trunkItems[id]
  if (!item) return
  setTrunkItemLifted(id, !item.lifted)
}

function refreshTrunkActionButton() {
  const part = TRUNK_PARTS.find(p => p.id === state.selectedPartId)
  if (!part || !part.trunkAction) return
  const lifted = trunkItems[part.trunkAction].lifted
  const actionBtn = inspectorCard.querySelector('.car-inspector-action')
  if (actionBtn) {
    actionBtn.textContent = part.trunkAction === 'tireKit'
      ? (lifted ? 'Stow Tire Service Kit' : 'Lift Tire Service Kit Out')
      : (lifted ? 'Stow Scissor Jack' : 'Lift Scissor Jack Out')
  }
}

function triggerSingleAssembly(id, removed, delayMs = 0) {
  const asm = removableAssemblies[id]
  if (!asm) return
  if (asm.removed === Boolean(removed)) return
  asm.removed = Boolean(removed)

  const targetP = asm.removed ? 1 : 0
  if (prefersReducedMotion) {
    asm.anim = null
    asm.progress = targetP
    asm.applyPose(targetP)
  } else {
    asm.anim = {
      startTime: performance.now() + delayMs,
      duration: asm.removed ? asm.removeDuration : asm.installDuration,
      fromP: asm.progress,
      toP: targetP
    }
  }
}

// Public-ready sequential controller:
//   Removing an inner part auto-removes outer blockers in real mechanical order
//   (wheels -> calipers -> rotors -> upperArms -> coilovers) with collision-free stagger.
//   Replacing an outer part auto-replaces inner removed parts in exact reverse order.
//   Future custom-part swaps can replace meshes in slot.pivot and call setAssemblyRemoved(id, false).
function setAssemblyRemoved(id, removed) {
  const idx = REMOVABLE_ORDER.indexOf(id)
  if (idx === -1) return
  const targetRemoved = Boolean(removed)

  if (targetRemoved) {
    let delay = 0
    for (let i = 0; i <= idx; i++) {
      const key = REMOVABLE_ORDER[i]
      if (!removableAssemblies[key].removed) {
        triggerSingleAssembly(key, true, delay)
        delay += removableAssemblies[key].cascadeGapMs
      }
    }
  } else {
    let delay = 0
    for (let i = REMOVABLE_ORDER.length - 1; i >= idx; i--) {
      const key = REMOVABLE_ORDER[i]
      if (removableAssemblies[key].removed) {
        triggerSingleAssembly(key, false, delay)
        delay += removableAssemblies[key].cascadeGapMs
      }
    }
  }

  state.wheelsRemoved = removableAssemblies.wheels.removed
  if (prefersReducedMotion) {
    state.wheelLightLevel = state.wheelsRemoved ? 1 : 0
  }

  updateHotspotStates()
  refreshWheelActionButton()
}

function toggleAssembly(id) {
  const asm = removableAssemblies[id]
  if (!asm) return
  setAssemblyRemoved(id, !asm.removed)
}

function setWheelsRemoved(removed) {
  setAssemblyRemoved('wheels', removed)
}

function toggleWheels() {
  if (state.wheelSwapTimer) {
    clearTimeout(state.wheelSwapTimer)
    state.wheelSwapTimer = null
  }
  toggleAssembly('wheels')
}

function applyWheelStyleImmediate(style) {
  // Stock silver rims disabled — always keep OEM 17" Abarth alloys mounted
  const useAbarth = state.abarthWheelLoaded
  state.wheelStyle = 'abarth'

  for (const key of ['fl', 'fr', 'rl', 'rr']) {
    const c = state.wheelCorners[key]
    for (const m of c.stockRims) m.visible = false // !useAbarth (stock silver rims disabled)
    for (const m of c.abarthRims) m.visible = useAbarth
  }

  // Keep removable left-wheel slots tracking the active Abarth alloy rim + tire meshes
  removableAssemblies.wheels.slots[0].meshes = [
    ...state.wheelCorners.fl.tires,
    ...state.wheelCorners.fl.abarthRims
    // ...(useAbarth ? state.wheelCorners.fl.abarthRims : state.wheelCorners.fl.stockRims)
  ]
  removableAssemblies.wheels.slots[1].meshes = [
    ...state.wheelCorners.rl.tires,
    ...state.wheelCorners.rl.abarthRims
    // ...(useAbarth ? state.wheelCorners.rl.abarthRims : state.wheelCorners.rl.stockRims)
  ]
  // Sync current wheel opacity/pose onto newly active rim meshes
  removableAssemblies.wheels.applyPose(removableAssemblies.wheels.progress)
  updateHotspotStates()
}

/* Stock silver wheel swap disabled — car runs OEM 17" Abarth alloys
function toggleWheelStyle() {
  if (!state.abarthWheelLoaded) return
  if (state.wheelSwapTimer) {
    clearTimeout(state.wheelSwapTimer)
    state.wheelSwapTimer = null
  }
  const nextStyle = state.wheelStyle === 'abarth' ? 'stock' : 'abarth'

  if (!removableAssemblies.wheels.removed && !prefersReducedMotion) {
    setAssemblyRemoved('wheels', true)
    state.wheelSwapTimer = setTimeout(() => {
      state.wheelSwapTimer = null
      applyWheelStyleImmediate(nextStyle)
      setAssemblyRemoved('wheels', false)
    }, removableAssemblies.wheels.removeDuration + 60)
  } else {
    applyWheelStyleImmediate(nextStyle)
  }
}
*/

// Expose a clean hook for future custom-part replacement & automated checks
window.fiatShowcaseRig = {
  setAssemblyRemoved,
  setWheelStyle: applyWheelStyleImmediate,
  // toggleWheelStyle,
  getAssemblyState: () => Object.fromEntries(REMOVABLE_ORDER.map(k => [k, removableAssemblies[k].removed])),
  getSlotPivot: (id, side = 0) => (removableAssemblies[id] ? removableAssemblies[id].slots[side]?.pivot : null),
  setTrunkOpen: (open, glide = false) => setTrunkOpen(open, glide),
  setTrunkItemLifted,
  getTrunkState: () => ({
    open: state.trunkOpen,
    progress: state.trunkProgress,
    tireKitLifted: trunkItems.tireKit.lifted,
    jackLifted: trunkItems.jack.lifted
  })
}

// ============================================================================
// Floating Hotspot Buttons
// ============================================================================
const hotspotEntries = []

function createHotspotButton({ id, label, title, variant, worldPos, wheelsOffPos = null, facing = null, onClick, scope }) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = `car-hotspot car-hotspot--${variant}`
  btn.dataset.hotspotId = id
  btn.setAttribute('aria-label', title)
  btn.setAttribute('aria-pressed', 'false')

  const textNode = document.createTextNode(label)
  btn.appendChild(textNode)

  const tooltip = document.createElement('span')
  tooltip.className = 'car-hotspot-tooltip'
  tooltip.textContent = title
  btn.appendChild(tooltip)

  btn.addEventListener('click', evt => {
    evt.stopPropagation()
    onClick()
  })

  hotspotLayer.appendChild(btn)

  const entry = {
    id,
    scope, // 'hood' | 'engine' | 'chassis'
    facing, // null | 'left' | 'rear'
    btn,
    tooltip,
    baseWorldPos: new THREE.Vector3(...worldPos),
    wheelsOffPos: wheelsOffPos ? new THREE.Vector3(...wheelsOffPos) : null,
    worldPos: new THREE.Vector3(...worldPos)
  }
  hotspotEntries.push(entry)
  return entry
}

const hoodHotspotEntry = createHotspotButton({
  id: 'hood',
  label: '+',
  title: 'Open Hood — Inspect 1.4L MultiAir Turbo',
  variant: 'hood',
  worldPos: [0.0, 0.84, 1.24],
  scope: 'hood',
  onClick: () => toggleHood()
})

const trunkHotspotEntry = createHotspotButton({
  id: 'trunk',
  label: '+',
  title: 'Open Trunk — Inspect Cargo Bay, Jack & Tire Service Kit',
  variant: 'trunk',
  worldPos: [0.0, 0.90, -1.78],
  scope: 'trunk_toggle',
  onClick: () => toggleTrunk()
})

for (const part of ENGINE_PARTS) {
  createHotspotButton({
    id: part.id,
    label: part.label,
    title: part.name,
    variant: part.variant,
    worldPos: part.pos,
    scope: 'engine',
    onClick: () => selectPart(part.id)
  })
}

for (const part of CHASSIS_PARTS) {
  createHotspotButton({
    id: part.id,
    label: part.label,
    title: part.name,
    variant: part.variant,
    worldPos: part.pos,
    wheelsOffPos: part.wheelsOffPos || null,
    facing: part.facing || null,
    scope: 'chassis',
    onClick: () => selectPart(part.id)
  })
}

for (const part of TRUNK_PARTS) {
  createHotspotButton({
    id: part.id,
    label: part.label,
    title: part.name,
    variant: part.variant,
    worldPos: part.pos,
    wheelsOffPos: part.liftedPos || null,
    scope: 'trunk',
    onClick: () => selectPart(part.id)
  })
}

// ============================================================================
// Part Highlighting & Inspector Panel
// ============================================================================
// Subtle linear emissive lift so dark matte-black diffuser/springs stay dark charcoal when selected
const HIGHLIGHT_COLOR = new THREE.Color(0xfff4d6)

function getMeshMaterials(mesh) {
  if (!mesh.material) return []
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

function clearMeshHighlights() {
  for (const meshSet of state.partMeshes.values()) {
    for (const mesh of meshSet) {
      const mats = getMeshMaterials(mesh)
      const saved = mesh.userData.baseEmissives
      if (!saved) continue
      mats.forEach((mat, idx) => {
        if (mat && mat.emissive && saved[idx]) {
          mat.emissive.copy(saved[idx].color)
          mat.emissiveIntensity = saved[idx].intensity
        }
      })
    }
  }
}

function highlightPartMeshes(partId) {
  clearMeshHighlights()
  const meshSet = state.partMeshes.get(partId)
  if (!meshSet) return
  for (const mesh of meshSet) {
    for (const mat of getMeshMaterials(mesh)) {
      if (mat && mat.emissive) {
        mat.emissive.copy(HIGHLIGHT_COLOR)
        mat.emissiveIntensity = 0.032
      }
    }
  }
}

function updateHotspotStates() {
  const showEnginePins = state.hoodOpen && state.hoodProgress > 0.35
  const showTrunkPins = state.trunkOpen && state.trunkProgress > 0.35
  const showChassisPins = !state.hoodOpen && !state.trunkOpen

  hoodHotspotEntry.btn.setAttribute('aria-pressed', String(state.hoodOpen))
  hoodHotspotEntry.btn.firstChild.nodeValue = state.hoodOpen ? '−' : '+'
  hoodHotspotEntry.tooltip.textContent = state.hoodOpen
    ? 'Close Hood'
    : 'Open Hood — Inspect 1.4L MultiAir Turbo'
  hoodHotspotEntry.btn.setAttribute('aria-label', hoodHotspotEntry.tooltip.textContent)

  trunkHotspotEntry.btn.setAttribute('aria-pressed', String(state.trunkOpen))
  trunkHotspotEntry.btn.firstChild.nodeValue = state.trunkOpen ? '−' : '+'
  trunkHotspotEntry.tooltip.textContent = state.trunkOpen
    ? 'Close Trunk'
    : 'Open Trunk — Inspect Cargo Bay, Jack & Tire Service Kit'
  trunkHotspotEntry.btn.setAttribute('aria-label', trunkHotspotEntry.tooltip.textContent)

  for (const entry of hotspotEntries) {
    if (entry.scope === 'hood' || entry.scope === 'trunk_toggle') continue
    const isActive = entry.id === state.selectedPartId
    entry.btn.classList.toggle('is-active', isActive)
    entry.btn.setAttribute('aria-pressed', String(isActive))
    if (entry.scope === 'engine') {
      entry.btn.hidden = !showEnginePins
    } else if (entry.scope === 'trunk') {
      entry.btn.hidden = !showTrunkPins
      if (entry.id === 'tire_kit' && entry.wheelsOffPos) {
        entry.worldPos.copy(trunkItems.tireKit.lifted ? entry.wheelsOffPos : entry.baseWorldPos)
      } else if (entry.id === 'jack_kit' && entry.wheelsOffPos) {
        entry.worldPos.copy(trunkItems.jack.lifted ? entry.wheelsOffPos : entry.baseWorldPos)
      }
    } else {
      entry.btn.hidden = !showChassisPins
      if (entry.wheelsOffPos) {
        entry.worldPos.copy(state.wheelsRemoved ? entry.wheelsOffPos : entry.baseWorldPos)
      }
    }
  }

  btnToggleHood.setAttribute('aria-pressed', String(state.hoodOpen))
  btnToggleHoodLabel.textContent = state.hoodOpen ? 'Close Hood' : 'Open Hood'

  if (btnToggleTrunk) {
    btnToggleTrunk.setAttribute('aria-pressed', String(state.trunkOpen))
    btnToggleTrunkLabel.textContent = state.trunkOpen ? 'Close Trunk' : 'Open Trunk'
  }

  if (trunkActionsBar) {
    trunkActionsBar.hidden = !state.trunkOpen
  }
  if (btnToggleTireKit) {
    const lifted = trunkItems.tireKit.lifted
    btnToggleTireKit.setAttribute('aria-pressed', String(lifted))
    btnToggleTireKitLabel.textContent = lifted ? 'Stow Tire Kit' : 'Lift Tire Kit'
  }
  if (btnToggleJack) {
    const lifted = trunkItems.jack.lifted
    btnToggleJack.setAttribute('aria-pressed', String(lifted))
    btnToggleJackLabel.textContent = lifted ? 'Stow Jack' : 'Lift Jack Out'
  }

  if (btnToggleCover) {
    btnToggleCover.hidden = !state.hoodOpen
    btnToggleCover.setAttribute('aria-pressed', String(state.coverRemoved))
    btnToggleCoverLabel.textContent = state.coverRemoved ? 'Replace Engine Cover' : 'Remove Engine Cover'
  }

  if (btnToggleWheels) {
    btnToggleWheels.setAttribute('aria-pressed', String(state.wheelsRemoved))
    btnToggleWheelsLabel.textContent = state.wheelsRemoved ? 'Replace Wheels' : 'Remove Wheels'
  }

  /* Stock silver wheel button disabled
  if (btnSwapWheels) {
    const isAbarth = state.wheelStyle === 'abarth'
    btnSwapWheels.setAttribute('aria-pressed', String(isAbarth))
    btnSwapWheelsLabel.textContent = isAbarth ? 'Stock Silver Rims' : 'Abarth Alloys'
  }
  */

  if (cornerTeardownBar) {
    cornerTeardownBar.hidden = !state.wheelsRemoved || state.hoodOpen || state.trunkOpen
  }
  if (btnToggleCalipers) {
    const off = removableAssemblies.calipers.removed
    btnToggleCalipers.setAttribute('aria-pressed', String(off))
    btnToggleCalipersLabel.textContent = off ? 'Replace Calipers' : 'Remove Calipers'
  }
  if (btnToggleRotors) {
    const off = removableAssemblies.rotors.removed
    btnToggleRotors.setAttribute('aria-pressed', String(off))
    btnToggleRotorsLabel.textContent = off ? 'Replace Discs' : 'Remove Discs'
  }
  if (btnToggleUpperArm) {
    const off = removableAssemblies.upperArms.removed
    btnToggleUpperArm.setAttribute('aria-pressed', String(off))
    btnToggleUpperArmLabel.textContent = off ? 'Replace Upper Arm' : 'Remove Upper Arm'
  }
  if (btnToggleCoilovers) {
    const off = removableAssemblies.coilovers.removed
    btnToggleCoilovers.setAttribute('aria-pressed', String(off))
    btnToggleCoiloversLabel.textContent = off ? 'Replace Coilovers' : 'Remove Coilovers'
  }
}

function refreshValveCoverInspectorText() {
  const part = ENGINE_PARTS.find(p => p.id === 'valve_cover')
  if (!part) return
  inspectorTitle.textContent = state.coverRemoved
    ? '1.4L MultiAir Actuator & Coil Packs'
    : part.name
  inspectorDesc.textContent = state.coverRemoved ? part.removedDescription : part.description
  const actionBtn = inspectorCard.querySelector('.car-inspector-action')
  if (actionBtn) {
    actionBtn.textContent = state.coverRemoved ? 'Snap Engine Cover Back On' : 'Remove Engine Cover'
  }
}

function refreshWheelActionButton() {
  const actionBtn = inspectorCard.querySelector('.car-inspector-action')
  if (actionBtn) {
    actionBtn.textContent = state.wheelsRemoved ? 'Snap Left Wheels Back On' : 'Remove Left Wheels'
  }
}

function closeInspector() {
  state.selectedPartId = null
  inspectorCard.hidden = true
  clearMeshHighlights()
  updateHotspotStates()
}

function selectPart(partId) {
  const enginePart = ENGINE_PARTS.find(p => p.id === partId)
  const chassisPart = CHASSIS_PARTS.find(p => p.id === partId)
  const trunkPart = TRUNK_PARTS.find(p => p.id === partId)
  const part = enginePart || chassisPart || trunkPart
  if (!part) return

  if (state.spinEnabled) {
    setSpinEnabled(false)
    state.spinSpeed = 0
  }

  if (enginePart && !state.hoodOpen) {
    setHoodOpen(true, false)
  } else if (trunkPart && !state.trunkOpen) {
    setTrunkOpen(true, false)
  } else if (chassisPart) {
    if (state.hoodOpen) setHoodOpen(false, false)
    if (state.trunkOpen) setTrunkOpen(false, false)
  }

  state.selectedPartId = part.id
  inspectorBadge.textContent = part.badge
  inspectorTitle.textContent = part.name
  inspectorDesc.textContent = part.description

  inspectorSpecs.textContent = ''
  for (const [key, value] of part.specs) {
    const dt = document.createElement('dt')
    dt.textContent = key
    const dd = document.createElement('dd')
    dd.textContent = value
    inspectorSpecs.appendChild(dt)
    inspectorSpecs.appendChild(dd)
  }

  inspectorManual.textContent = part.manualRef
  const existingAction = inspectorCard.querySelector('.car-inspector-action')
  if (existingAction) existingAction.remove()

  if (part.id === 'valve_cover') {
    refreshValveCoverInspectorText()
    const actionBtn = document.createElement('button')
    actionBtn.type = 'button'
    actionBtn.className = 'car-inspector-action'
    actionBtn.textContent = state.coverRemoved ? 'Snap Engine Cover Back On' : 'Remove Engine Cover'
    actionBtn.addEventListener('click', toggleCover)
    inspectorManual.insertAdjacentElement('beforebegin', actionBtn)
  } else if (part.hasWheelToggle) {
    const actionBtn = document.createElement('button')
    actionBtn.type = 'button'
    actionBtn.className = 'car-inspector-action'
    actionBtn.textContent = state.wheelsRemoved ? 'Snap Left Wheels Back On' : 'Remove Left Wheels'
    actionBtn.addEventListener('click', toggleWheels)
    inspectorManual.insertAdjacentElement('beforebegin', actionBtn)
  } else if (part.trunkAction) {
    const lifted = trunkItems[part.trunkAction].lifted
    const actionBtn = document.createElement('button')
    actionBtn.type = 'button'
    actionBtn.className = 'car-inspector-action'
    actionBtn.textContent = part.trunkAction === 'tireKit'
      ? (lifted ? 'Stow Tire Service Kit' : 'Lift Tire Service Kit Out')
      : (lifted ? 'Stow Scissor Jack' : 'Lift Scissor Jack Out')
    actionBtn.addEventListener('click', () => toggleTrunkItem(part.trunkAction))
    inspectorManual.insertAdjacentElement('beforebegin', actionBtn)
  }
  inspectorCard.hidden = false

  highlightPartMeshes(part.id)
  updateHotspotStates()

  const useLiftedTarget = part.trunkAction && trunkItems[part.trunkAction].lifted && part.liftedLookAt
  const lookTarget = useLiftedTarget
    ? part.liftedLookAt
    : (part.lookAtPos || (part.wheelsOffPos && state.wheelsRemoved ? part.wheelsOffPos : part.pos))
  startCameraGlide(new THREE.Vector3(...part.cameraPos), new THREE.Vector3(...lookTarget), 680)
}

function setHoodOpen(open, glideCamera = true) {
  state.hoodOpen = Boolean(open)
  if (!state.hoodOpen && ENGINE_PARTS.some(p => p.id === state.selectedPartId)) {
    closeInspector()
  } else if (state.hoodOpen && CHASSIS_PARTS.some(p => p.id === state.selectedPartId)) {
    closeInspector()
  }
  updateHotspotStates()

  if (glideCamera) {
    if (state.spinEnabled) {
      // Keep the lazy-susan centered when opening/closing the hood mid-spin
      focusTurntableForSpin()
    } else if (state.hoodOpen) {
      startCameraGlide(VIEWS.engineBay.pos, VIEWS.engineBay.target, 820)
    } else {
      startCameraGlide(VIEWS.exterior.pos, VIEWS.exterior.target, 780)
    }
  }
}

function toggleHood() {
  setHoodOpen(!state.hoodOpen, true)
}

function setTrunkOpen(open, glideCamera = true) {
  const nextOpen = Boolean(open)
  if (state.trunkCloseTimer) {
    clearTimeout(state.trunkCloseTimer)
    state.trunkCloseTimer = null
  }

  if (nextOpen) {
    if (CHASSIS_PARTS.some(p => p.id === state.selectedPartId)) {
      closeInspector()
    }
    state.trunkOpen = true
    updateHotspotStates()
    if (glideCamera) {
      if (state.spinEnabled) {
        focusTurntableForSpin()
      } else {
        startCameraGlide(VIEWS.trunkBay.pos, VIEWS.trunkBay.target, 840)
      }
    }
    return
  }

  // Closing the trunk immediately clears all trunk interior hotspots & any open trunk inspector card
  if (TRUNK_PARTS.some(p => p.id === state.selectedPartId)) {
    closeInspector()
  }
  const anyLifted = trunkItems.tireKit.lifted || trunkItems.jack.lifted
  if (anyLifted && !prefersReducedMotion) {
    // Stow lifted items smoothly inside BEFORE dropping the lid so zero clipping occurs
    if (trunkItems.tireKit.lifted) setTrunkItemLifted('tireKit', false)
    if (trunkItems.jack.lifted) setTrunkItemLifted('jack', false)
    state.trunkOpen = false
    updateHotspotStates()
    state.trunkCloseTimer = setTimeout(() => {
      state.trunkCloseTimer = null
    }, 360)
    if (glideCamera) {
      if (state.spinEnabled) {
        focusTurntableForSpin()
      } else {
        startCameraGlide(VIEWS.rear.pos, VIEWS.rear.target, 780)
      }
    }
    return
  }
  if (anyLifted) {
    setTrunkItemLifted('tireKit', false)
    setTrunkItemLifted('jack', false)
  }

  state.trunkOpen = false
  updateHotspotStates()
  if (glideCamera) {
    if (state.spinEnabled) {
      focusTurntableForSpin()
    } else {
      startCameraGlide(VIEWS.rear.pos, VIEWS.rear.target, 760)
    }
  }
}

function toggleTrunk() {
  setTrunkOpen(!state.trunkOpen, true)
}

btnToggleHood.addEventListener('click', toggleHood)
if (btnToggleCover) {
  btnToggleCover.addEventListener('click', toggleCover)
}
if (btnToggleTrunk) {
  btnToggleTrunk.addEventListener('click', toggleTrunk)
}
if (btnToggleTireKit) {
  btnToggleTireKit.addEventListener('click', () => toggleTrunkItem('tireKit'))
}
if (btnToggleJack) {
  btnToggleJack.addEventListener('click', () => toggleTrunkItem('jack'))
}
if (btnToggleWheels) {
  btnToggleWheels.addEventListener('click', toggleWheels)
}
/* Stock silver wheel swap button listener disabled
if (btnSwapWheels) {
  btnSwapWheels.addEventListener('click', toggleWheelStyle)
}
*/
if (btnToggleCalipers) {
  btnToggleCalipers.addEventListener('click', () => toggleAssembly('calipers'))
}
if (btnToggleRotors) {
  btnToggleRotors.addEventListener('click', () => toggleAssembly('rotors'))
}
if (btnToggleUpperArm) {
  btnToggleUpperArm.addEventListener('click', () => toggleAssembly('upperArms'))
}
if (btnToggleCoilovers) {
  btnToggleCoilovers.addEventListener('click', () => toggleAssembly('coilovers'))
}
if (btnRearView) {
  btnRearView.addEventListener('click', () => {
    closeInspector()
    if (state.hoodOpen) {
      setHoodOpen(false, false)
    }
    if (state.trunkOpen) {
      setTrunkOpen(false, false)
    }
    startCameraGlide(VIEWS.rear.pos, VIEWS.rear.target, 760)
  })
}
if (btnToggleSpin) {
  btnToggleSpin.addEventListener('click', () => {
    const next = !state.spinEnabled
    setSpinEnabled(next)
    if (next) {
      closeInspector()
      focusTurntableForSpin()
    }
  })
}
btnResetView.addEventListener('click', () => {
  closeInspector()
  if (state.hoodOpen && !state.trunkOpen) {
    startCameraGlide(VIEWS.engineBay.pos, VIEWS.engineBay.target, 700)
  } else if (state.trunkOpen && !state.hoodOpen) {
    startCameraGlide(VIEWS.trunkBay.pos, VIEWS.trunkBay.target, 700)
  } else {
    startCameraGlide(VIEWS.exterior.pos, VIEWS.exterior.target, 700)
  }
})
if (btnFullscreen) {
  const syncFullscreenBtn = () => {
    const isFs = document.fullscreenElement === container
    btnFullscreen.setAttribute('aria-pressed', String(isFs))
    btnFullscreen.title = isFs ? 'Exit fullscreen' : 'Fullscreen'
    btnFullscreen.setAttribute('aria-label', btnFullscreen.title)
  }
  btnFullscreen.addEventListener('click', () => {
    if (document.fullscreenElement === container) {
      document.exitFullscreen?.().catch(() => {})
    } else {
      container.requestFullscreen?.().catch(() => {})
    }
  })
  document.addEventListener('fullscreenchange', () => {
    syncFullscreenBtn()
    handleResize()
  })
}
inspectorClose.addEventListener('click', closeInspector)

window.addEventListener('keydown', evt => {
  if (evt.key === 'Escape' && !inspectorCard.hidden) {
    closeInspector()
  }
})

// ============================================================================
// Direct 3D Mesh Click Raycasting (hood, engine bay, suspension, brakes, exhaust)
// ============================================================================
const raycaster = new THREE.Raycaster()
const pointerNdc = new THREE.Vector2()
let pointerDownPos = { x: 0, y: 0 }

renderer.domElement.addEventListener('pointerdown', evt => {
  pointerDownPos = { x: evt.clientX, y: evt.clientY }
})

renderer.domElement.addEventListener('pointerup', evt => {
  if (evt.defaultPrevented) return // the cabin (carinterior.js) already used this click
  const dx = evt.clientX - pointerDownPos.x
  const dy = evt.clientY - pointerDownPos.y
  if (Math.hypot(dx, dy) > 6) return // ignore orbit drags

  const rect = renderer.domElement.getBoundingClientRect()
  pointerNdc.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1
  pointerNdc.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(pointerNdc, camera)

  // Engine bay & trunk can both be open: the part nearest the camera wins
  const firstPartHit = targets => raycaster.intersectObjects(targets, true)
    .find(hit => hit.object.userData.showcasePartId)
  const bayHits = []
  if (state.hoodOpen && state.engineBayRoot) {
    const rayTargets = [state.engineBayRoot, propRodPivot]
    if (!state.coverRemoved && coverPivot.visible) {
      rayTargets.unshift(coverPivot)
    }
    bayHits.push(firstPartHit(rayTargets))
  }

  if (state.trunkOpen && state.trunkBayRoot) {
    const trunkTargets = [state.trunkBayRoot, tireKitPivot, jackPivot]
    if (state.trunkLinerRoot) trunkTargets.push(state.trunkLinerRoot)
    bayHits.push(firstPartHit(trunkTargets))
  }
  const nearestBayHit = bayHits.filter(Boolean).sort((a, b) => a.distance - b.distance)[0]
  if (nearestBayHit) {
    selectPart(nearestBayHit.object.userData.showcasePartId)
    return
  }

  if (state.suspensionRoot) {
    const suspHits = raycaster.intersectObject(state.suspensionRoot, true)
    for (const hit of suspHits) {
      const matchedPartId = hit.object.userData.showcasePartId
      if (matchedPartId) {
        selectPart(matchedPartId)
        return
      }
    }
  }

  const hoodHits = raycaster.intersectObject(hoodPivot, true)
  if (hoodHits.length > 0 && !state.hoodOpen) {
    setHoodOpen(true, true)
    return
  }

  const trunkLidHits = raycaster.intersectObject(trunkPivot, true)
  if (trunkLidHits.length > 0 && !state.trunkOpen) {
    setTrunkOpen(true, true)
  }
})

// ============================================================================
// Match Sculta GLB Meshes -> ENGINE_PARTS / CHASSIS_PARTS
// ============================================================================
function resolvePartId(object, root, list) {
  const lineage = []
  let curr = object
  while (curr && curr !== root) {
    if (curr.name) lineage.push(curr.name.toLowerCase())
    curr = curr.parent
  }

  for (const part of list) {
    for (const key of part.groupKeys) {
      if (lineage.some(n => n === key || n.endsWith(`/${key}`))) {
        return part.id
      }
    }
  }

  for (const part of list) {
    for (const prefix of part.namePrefixes) {
      if (lineage.some(n => n.startsWith(prefix))) {
        return part.id
      }
    }
  }

  return null
}

function registerHighlightableMesh(mesh, partId) {
  if (mesh.material) {
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(m => (m && m.clone ? m.clone() : m))
    } else if (mesh.material.clone) {
      mesh.material = mesh.material.clone()
    }
    mesh.userData.baseEmissives = getMeshMaterials(mesh).map(m =>
      m && m.emissive ? { color: m.emissive.clone(), intensity: m.emissiveIntensity ?? 0 } : null
    )
  }
  mesh.userData.showcasePartId = partId
  state.partMeshes.get(partId).add(mesh)
}

function indexEngineBayMeshes(root) {
  for (const part of ENGINE_PARTS) {
    state.partMeshes.set(part.id, new Set())
  }

  state.coverMeshes = []
  const coverAttachList = []
  const propRodAttachList = []
  root.updateMatrixWorld(true)

  root.traverse(child => {
    if (!child.isMesh) return
    child.castShadow = true
    child.receiveShadow = true

    const lineage = []
    let curr = child
    while (curr && curr !== root) {
      if (curr.name) lineage.push(curr.name.toLowerCase())
      curr = curr.parent
    }

    if (lineage.some(n => n === 'engine_cover' || n === 'engine/engine_cover' || n.startsWith('cover_'))) {
      coverAttachList.push(child)
    }
    if (lineage.some(n => n === 'hood_prop_rod' || n === 'hood_rod_pad')) {
      propRodAttachList.push(child)
    }

    const partId = resolvePartId(child, root, ENGINE_PARTS)
    if (partId) {
      registerHighlightableMesh(child, partId)
    }
  })

  coverPivot.position.copy(RIG_SPEC.coverCenter)
  coverPivot.rotation.set(0, 0, 0)
  coverPivot.scale.set(1, 1, 1)
  coverPivot.updateMatrixWorld(true)
  for (const mesh of coverAttachList) {
    coverPivot.attach(mesh)
    state.coverMeshes.push(mesh)
  }

  propRodPivot.position.copy(RIG_SPEC.propRodPivot)
  propRodPivot.rotation.set(0, 0, 0)
  propRodPivot.updateMatrixWorld(true)
  for (const mesh of propRodAttachList) {
    propRodPivot.attach(mesh)
  }
}

function indexSuspensionMeshes(root) {
  for (const part of CHASSIS_PARTS) {
    state.partMeshes.set(part.id, new Set())
  }

  const calFLList = []
  const calRLList = []
  const upperFLList = []
  const upperRLList = []
  const droopFLList = []
  const droopRLList = []
  const axleRLList = []
  const coilFLList = []
  const coilRLList = []

  root.traverse(child => {
    if (!child.isMesh) return
    child.castShadow = true
    child.receiveShadow = true

    const nm = (child.name || '').toLowerCase()
    if (nm.startsWith(RIG_SPEC.leftFrontCaliperPrefix)) {
      calFLList.push(child)
    } else if (nm.startsWith(RIG_SPEC.leftRearCaliperPrefix)) {
      calRLList.push(child)
    } else if (RIG_SPEC.leftFrontUpperArmNames.includes(nm)) {
      upperFLList.push(child)
    } else if (RIG_SPEC.leftRearUpperArmNames.includes(nm)) {
      upperRLList.push(child)
    } else if (RIG_SPEC.leftFrontDroopNames.includes(nm)) {
      droopFLList.push(child)
    } else if (RIG_SPEC.leftRearDroopNames.includes(nm)) {
      droopRLList.push(child)
    } else if (RIG_SPEC.leftRearAxleNames.includes(nm)) {
      axleRLList.push(child)
    } else if (RIG_SPEC.leftFrontCoiloverNames.includes(nm)) {
      coilFLList.push(child)
    } else if (RIG_SPEC.leftRearCoiloverNames.includes(nm)) {
      coilRLList.push(child)
    }

    const partId = resolvePartId(child, root, CHASSIS_PARTS)
    if (partId) {
      registerHighlightableMesh(child, partId)
    }
  })

  const attachToSlot = (slot, list) => {
    slot.pivot.position.copy(slot.basePos)
    slot.pivot.rotation.set(0, 0, 0)
    slot.pivot.scale.set(1, 1, 1)
    slot.pivot.updateMatrixWorld(true)
    slot.meshes = []
    for (const mesh of list) {
      slot.pivot.attach(mesh)
      slot.meshes.push(mesh)
    }
  }

  const attachPivot = (pivot, basePos, list) => {
    pivot.position.copy(basePos)
    pivot.rotation.set(0, 0, 0)
    pivot.updateMatrixWorld(true)
    for (const mesh of list) {
      pivot.attach(mesh)
    }
  }

  root.updateMatrixWorld(true)
  attachToSlot(removableAssemblies.calipers.slots[0], calFLList)
  attachToSlot(removableAssemblies.calipers.slots[1], calRLList)
  attachToSlot(removableAssemblies.upperArms.slots[0], upperFLList)
  attachToSlot(removableAssemblies.upperArms.slots[1], upperRLList)
  attachPivot(droopFLPivot, RIG_SPEC.lowerHingeFL, droopFLList)
  attachPivot(droopRLPivot, RIG_SPEC.lowerHingeRL, droopRLList)
  attachPivot(axleRLPivot, RIG_SPEC.axleInnerCVRL, axleRLList)

  // Mount authentic 4x100 threaded M12x1.5 steel wheel studs on left hubs (droop with knuckles)
  const flStuds = buildHubWheelStuds(RIG_SPEC.wheelHubFL, 'fl')
  const rlStuds = buildHubWheelStuds(RIG_SPEC.wheelHubRL, 'rl')
  carRoot.add(flStuds)
  carRoot.add(rlStuds)
  carRoot.updateMatrixWorld(true)
  droopFLPivot.attach(flStuds)
  droopRLPivot.attach(rlStuds)
  attachToSlot(removableAssemblies.coilovers.slots[0], coilFLList)
  attachToSlot(removableAssemblies.coilovers.slots[1], coilRLList)

  // Hide overlapping stock black calipers & single-tip silencer now that Abarth CAD is loaded
  if (state.exteriorRoot) {
    state.exteriorRoot.traverse(child => {
      if (RIG_SPEC.hiddenStockMeshes.includes(child.name)) {
        child.visible = false
      }
    })
  }
}

// ============================================================================
// Load Exterior GLTF, Step 2 Engine Bay GLB & Step 3 Suspension GLB
// ============================================================================
const loader = new GLTFLoader().setPath('assets/models/car/').setMeshoptDecoder(MeshoptDecoder)

// Imports a module & counts it as loading until use(module) is done with it
function bring(file, use) {
  loader.manager.itemStart(file)
  return import(file).then(use).finally(() => loader.manager.itemEnd(file))
}

// The car is first drawn once every part is in & its shaders are ready (carshaders.js says why).
// A part that is slow to arrive holds it up for so long at most.
const LONGEST_WAIT = 20000 // ms
const allPartsIn = new Promise(resolve => { loader.manager.onLoad = resolve })
const warmUp = createShaderWarmup({ renderer, scene, camera })
let drawing = false
const redraw = createRedraw({ scene, camera, renderer, controls, container, scenery })

async function showCar() {
  await Promise.race([allPartsIn, new Promise(resolve => setTimeout(resolve, LONGEST_WAIT))])
  await warmUp.everything(share => { progressText.textContent = `Warming up... ${Math.round(share * 100)}%` })
  drawing = true
  progressOverlay.classList.add('is-hidden')
  // What applyMeshOpacity fades
  warmUp.fading([
    state.coverMeshes,
    trunkItems.tireKit.meshes,
    trunkItems.jack.coverMeshes,
    Object.values(removableAssemblies).map(assembly => assembly.slots.map(slot => slot.meshes))
  ].flat(3))
}

// What can be seen of the engine & trunk with the lids shut, through the grille, the wheel arches & in the
// floor. Everything else in there is left out until its lid opens. Found by drawing the closed car from 240
// places all round it: a new part that shows from outside belongs in this list.
const SEEN_WITH_LIDS_SHUT = new Set([
  'bay_walls', 'bay_wall_foot', 'bay_floor', 'bay_floor_rear', 'bay_shell', 'bay_firewall', 'bay_firewall_foot',
  'bay_radiator_baffles', 'fmic_core', 'fmic_tanks', 'rad_lower_support', 'rad_lower_mounts', 'rad_shroud',
  'rad_tanks', 'rad_hose_lower', 'charge_pipe_hot', 'charge_pipe_cold', 'eng_sump', 'eng_crankcase', 'eng_block',
  'eng_mount', 'eng_mount_arm', 'eng_starter', 'eng_compressor', 'eng_pulleys', 'eng_timing_cover',
  'eng_timing_lower', 'turbo_downpipe', 'fuse_box_tub', 'fuse_box_lid', 'fuse_box_base', 'washer_bottle',
  'coolant_bottle', 'batt_sleeve', 'batt_tray', 'ecu_bracket', 'brake_lines',
  'cb_deck', 'cb_tub', 'cb_jack_walls', 'cb_jack_cap', 'cb_weatherstrip'
])
const behindLids = { hood: { meshes: [], shown: true }, trunk: { meshes: [], shown: true } }

function putBehindLid(lid, ...roots) {
  for (const root of roots) {
    root.traverse(child => {
      if (!child.isMesh || !child.visible || SEEN_WITH_LIDS_SHUT.has(child.name)) return
      child.visible = behindLids[lid].shown
      behindLids[lid].meshes.push(child)
    })
  }
}

function hideBehindLids() {
  // With wheels off or the car in the air you can look in from the side or below
  const open = state.wheelsRemoved || removableAssemblies.wheels.progress > 0 || carRoot.position.y > 0.01
  const shown = { hood: open || state.hoodProgress > 0, trunk: open || state.trunkProgress > 0 }
  for (const [name, lid] of Object.entries(behindLids)) {
    if (lid.shown === shown[name]) continue
    lid.shown = shown[name]
    for (const mesh of lid.meshes) mesh.visible = lid.shown
  }
}

function showStatusNotice(message) {
  statusBanner.textContent = message
  statusBanner.hidden = false
}

function loadHoodLiner() {
  bring('./enginebay.js', m => {
    const liner = m.buildHoodLiner({ envMap: rubyEnvMap })
    liner.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })

    // Attach at neutral hood angle so it moves in lockstep with hoodPivot even if hood is already open
    const savedHoodRotX = hoodPivot.rotation.x
    hoodPivot.rotation.x = 0
    carRoot.add(liner)
    carRoot.updateMatrixWorld(true)
    hoodPivot.attach(liner)
    hoodPivot.rotation.x = savedHoodRotX
    hoodPivot.updateMatrixWorld(true)
    putBehindLid('hood', liner)
  })
  .catch(err => console.warn('Hood liner could not be built:', err))
}

function indexTrunkBayMeshes(root) {
  for (const part of TRUNK_PARTS) {
    if (!state.partMeshes.has(part.id)) {
      state.partMeshes.set(part.id, new Set())
    }
  }

  const tkAttachList = []
  const jkAttachList = []
  trunkItems.jack.coverMeshes = []
  root.updateMatrixWorld(true)

  root.traverse(child => {
    if (!child.isMesh) return
    child.castShadow = true
    child.receiveShadow = true

    const nm = (child.name || '').toLowerCase()
    if (nm.startsWith('tk_')) {
      tkAttachList.push(child)
    } else if (nm.startsWith('jk_')) {
      jkAttachList.push(child)
    } else if (nm.startsWith('cb_jack_cover')) {
      child.material = child.material.clone() // fades separately from the rest of the tub
      trunkItems.jack.coverMeshes.push(child)
    }

    const partId = resolvePartId(child, root, TRUNK_PARTS)
    if (partId) {
      registerHighlightableMesh(child, partId)
    }

    if (nm === 'tlight_lens') {
      for (const m of getMeshMaterials(child)) {
        if (m && m.emissive) state.trunkLightLensMats.push(m)
      }
    } else if (nm === 'er_wall_latch') {
      for (const m of getMeshMaterials(child)) {
        if (m && m.emissive) state.trunkGlowMats.push(m)
      }
    }
  })

  tireKitPivot.position.copy(RIG_SPEC.tireKitCenter)
  tireKitPivot.rotation.set(0, 0, 0)
  tireKitPivot.updateMatrixWorld(true)
  trunkItems.tireKit.meshes = []
  for (const mesh of tkAttachList) {
    tireKitPivot.attach(mesh)
    trunkItems.tireKit.meshes.push(mesh)
  }
  // Keep compressor & sealant bottle tucked cleanly inside red-zippered pouch until lifted
  trunkItems.tireKit.applyPose(trunkItems.tireKit.progress)

  jackPivot.position.copy(RIG_SPEC.jackCenter)
  jackPivot.rotation.set(0, 0, 0)
  jackPivot.updateMatrixWorld(true)
  trunkItems.jack.meshes = []
  for (const mesh of jkAttachList) {
    jackPivot.attach(mesh)
    trunkItems.jack.meshes.push(mesh)
  }
  trunkItems.jack.applyPose(trunkItems.jack.progress)
}

function loadTrunkLiner() {
  loader.load(
    'glb/trunk_liner.glb?v=step4b',
    gltf => {
      const liner = gltf.scene
      liner.name = 'sculta_trunk_liner'
      applyTrunkFinishes(liner)
      liner.position.set(0, 0, 0)
      liner.traverse(child => {
        if (child.isMesh) {
          child.castShadow = true
          child.receiveShadow = true
          const nm = (child.name || '').toLowerCase()
          if (nm.startsWith('er_')) {
            registerHighlightableMesh(child, 'emergency_release')
            if (nm === 'er_handle') {
              for (const m of getMeshMaterials(child)) {
                if (m && m.emissive) state.trunkGlowMats.push(m)
              }
            }
          }
        }
      })

      // Attach at neutral trunk angle so liner & glow emergency handle follow trunkPivot cleanly
      const savedTrunkRotX = trunkPivot.rotation.x
      const savedTrunkPos = trunkPivot.position.clone() // trunkhinge.js shifts it as the lid opens
      trunkPivot.rotation.x = 0
      trunkPivot.position.copy(RIG_SPEC.trunkPivot)
      carRoot.add(liner)
      carRoot.updateMatrixWorld(true)
      trunkPivot.attach(liner)
      trunkPivot.rotation.x = savedTrunkRotX
      trunkPivot.position.copy(savedTrunkPos)
      trunkPivot.updateMatrixWorld(true)
      state.trunkLinerRoot = liner
      putBehindLid('trunk', liner)
    },
    undefined,
    err => {
      console.warn('Trunk lid liner GLB could not be loaded:', err)
    }
  )
}

function loadTrunkBay() {
  loader.load(
    'glb/trunk_bay.glb?v=step6e',
    gltf => {
      const bay = gltf.scene
      bay.name = 'sculta_trunk_bay'
      bay.position.set(0, 0, 0)
      carRoot.add(bay)
      state.trunkBayRoot = bay
      state.trunkBayLoaded = true
      applyTrunkFinishes(bay)
      indexTrunkBayMeshes(bay)
      putBehindLid('trunk', bay, tireKitPivot, jackPivot)
    },
    undefined,
    err => {
      console.warn('Step 4 trunk_bay.glb not yet available:', err)
      showStatusNotice('Trunk bay CAD mesh (assets/models/car/glb/trunk_bay.glb) could not be loaded.')
    }
  )
}

function loadEngineBay() {
  bring('./enginebay.js', m => {
    const bay = m.buildEngineBay({ carExterior: state.exteriorRoot, envMap: rubyEnvMap })
    carRoot.add(bay)
    state.engineBayRoot = bay
    state.engineBayLoaded = true
    indexEngineBayMeshes(bay)
    putBehindLid('hood', bay, coverPivot)
  })
  .catch(err => {
    console.warn('Engine bay could not be built:', err)
    showStatusNotice('Engine bay could not be loaded.')
  })
}

function loadSuspensionAbarth() {
  loader.load(
    'glb/suspension_abarth.glb?v=step6a',
    gltf => {
      const susp = gltf.scene
      // Gloss-red paint on all four caliper bodies (pads, pins, lines & lettering keep their finish)
      const glossRedMat = new THREE.MeshPhysicalMaterial({
        name: 'brembo_red',
        color: 0x9c0407,
        metalness: 0,
        roughness: 0.3,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMap: lensEnvMap,
        envMapIntensity: 1.5
      })
      susp.traverse(child => {
        if (child.isMesh && child.material.name === 'brembo_red') child.material = glossRedMat
      })
      susp.name = 'sculta_suspension_abarth'
      susp.position.set(0, 0, 0)
      carRoot.add(susp)
      state.suspensionRoot = susp
      state.suspensionLoaded = true
      indexSuspensionMeshes(susp)
    },
    undefined,
    err => {
      console.warn('Step 3 suspension_abarth.glb not yet available:', err)
      showStatusNotice('Suspension CAD mesh (assets/models/car/glb/suspension_abarth.glb) could not be loaded.')
    }
  )
}

function loadAbarthWheels() {
  loader.load(
    'glb/abarth_wheel.glb?v=step3g',
    gltf => {
      const template = gltf.scene
      // Gloss-black paint for the spoke faces & barrels (caps, lug nuts & valves keep their finish)
      const glossBlackMat = new THREE.MeshPhysicalMaterial({
        color: 0x050506,
        metalness: 0,
        roughness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMap: rubyEnvMap,
        envMapIntensity: 1.0
      })
      template.traverse(child => {
        if (child.isMesh && /^(wheel_face|rim_inner_barrel)/.test(child.name)) {
          child.material = glossBlackMat
        }
      })
      const mountCorner = (cornerKey, mirrorRight) => {
        const corner = state.wheelCorners[cornerKey]
        const wheelClone = template.clone(true)
        wheelClone.name = `abarth_alloy_${cornerKey}`
        wheelClone.position.set(0, 0, 0)
        wheelClone.rotation.set(0, mirrorRight ? Math.PI : 0, 0)

        const meshes = []
        wheelClone.traverse(child => {
          if (!child.isMesh) return
          // Hide old crude tube-based scorpion so our crisp uploaded vector scorpion medallion replaces it cleanly
          if (child.name.toLowerCase().includes('cap_scorpion')) {
            child.visible = false
            return
          }
          child.castShadow = true
          child.receiveShadow = true
          if (Array.isArray(child.material)) {
            child.material = child.material.map(m => (m && m.clone ? m.clone() : m))
          } else if (child.material && child.material.clone) {
            child.material = child.material.clone()
          }
          child.visible = false
          meshes.push(child)
        })

        // Crisp embossed wheel center cap medallion using uploaded Abarth scorpion graphic
        const capGeo = new THREE.CircleGeometry(0.0244, 40)
        capGeo.rotateY(Math.PI / 2)
        const capMat = new THREE.MeshPhysicalMaterial({
          map: _abarthWheelCapTextures.map,
          bumpMap: _abarthWheelCapTextures.bumpMap,
          bumpScale: 0.0022,
          metalness: 0.22,
          roughness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMap: rubyEnvMap,
          envMapIntensity: 1.6
        })
        const capDisc = new THREE.Mesh(capGeo, capMat)
        capDisc.name = `abarth_scorpion_cap_${cornerKey}`
        capDisc.position.set(0.0818, 0, 0)
        capDisc.visible = false
        wheelClone.add(capDisc)
        meshes.push(capDisc)

        corner.pivot.add(wheelClone)
        corner.abarthRims = meshes
      }

      mountCorner('fl', false)
      mountCorner('rl', false)
      mountCorner('fr', true)
      mountCorner('rr', true)
      state.abarthWheelLoaded = true
      applyWheelStyleImmediate(state.wheelStyle)
    },
    undefined,
    err => {
      console.warn('Abarth alloy wheel GLB not yet available:', err)
    }
  )
}

// Red tow eye cap, driver-side corner of the upper grille (Owner's Manual p. 227, PDF p. 229)
// scene.gltf has the regular 124 Spider bumper. This is the part of it the Abarth's black lower
// section replaces, seen from the front: [|x|, y] in metres, mirrored left to right.
const ABARTH_BUMPER_CUT = [
  [0, 0.3], [0.4, 0.3], [0.417, 0.335], [0.426, 0.345], [0.483, 0.371], [0.543, 0.396],
  [0.57, 0.389], [0.647, 0.403], [0.723, 0.416], [0.762, 0.414], [0.784, 0.396],
  [0.79, 0.355], [0.788, 0.308], [0.776, 0.262], [0.754, 0.215], [0.745, 0.1], [0, 0.1]
]

function isInAbarthBumperCut(x, y) {
  const ax = Math.abs(x)
  let inside = false
  for (let i = 0, j = ABARTH_BUMPER_CUT.length - 1; i < ABARTH_BUMPER_CUT.length; j = i++) {
    const [xi, yi] = ABARTH_BUMPER_CUT[i]
    const [xj, yj] = ABARTH_BUMPER_CUT[j]
    if (yi > y !== yj > y && ax < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

// Cuts that part out of the painted bumper & brings the painted strip between the grilles down 22 mm
function trimBumperForAbarth(mesh) {
  carRoot.updateMatrixWorld(true)
  const toRoot = new THREE.Matrix4().copy(carRoot.matrixWorld).invert().multiply(mesh.matrixWorld)
  const toLocal = toRoot.clone().invert()
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const pos = src.attributes.position
  const nor = src.attributes.normal
  const outPos = []
  const outNor = []
  const maxEdge = 0.008
  const inZone = v => v.y < 0.44 && v.z > 1.5 && Math.abs(v.x) < 0.82

  const emit = tri => {
    const cx = (tri[0].p.x + tri[1].p.x + tri[2].p.x) / 3
    const cy = (tri[0].p.y + tri[1].p.y + tri[2].p.y) / 3
    const cz = (tri[0].p.z + tri[1].p.z + tri[2].p.z) / 3
    if (cz > 1.5 && isInAbarthBumperCut(cx, cy)) return
    for (const { p, n } of tri) {
      const q = p.clone()
      if (q.z > 1.5 && q.y > 0.335) {
        const fade = 1 - THREE.MathUtils.smoothstep(Math.abs(q.x), 0.41, 0.46)
        q.y -= 0.022 * fade * (1 - THREE.MathUtils.smoothstep(q.y, 0.385, 0.43))
      }
      q.applyMatrix4(toLocal)
      outPos.push(q.x, q.y, q.z)
      outNor.push(n.x, n.y, n.z)
    }
  }
  // Split long edges near the cut so it follows the outline. The choice depends only on the
  // edge, so neighbouring triangles split alike and no cracks open.
  const stack = []
  for (let i = 0; i < pos.count; i += 3) {
    stack.push([0, 1, 2].map(k => ({
      p: new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(toRoot),
      n: new THREE.Vector3().fromBufferAttribute(nor, i + k)
    })))
    while (stack.length) {
      const tri = stack.pop()
      let longest = -1
      let length = maxEdge
      for (let k = 0; k < 3; k++) {
        const a = tri[k].p
        const b = tri[(k + 1) % 3].p
        const d = a.distanceTo(b)
        if (d > length && (inZone(a) || inZone(b))) {
          longest = k
          length = d
        }
      }
      if (longest < 0) {
        emit(tri)
        continue
      }
      const a = tri[longest]
      const b = tri[(longest + 1) % 3]
      const c = tri[(longest + 2) % 3]
      const m = {
        p: a.p.clone().add(b.p).multiplyScalar(0.5),
        n: a.n.clone().add(b.n).normalize()
      }
      stack.push([a, m, c], [m, b, c])
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNor, 3))
  mesh.geometry = geo
}

// Crystal-cut turn signal & fog light optics: every facet is flat, so each one catches its own
// piece of the surroundings
function loadCornerLights(carExterior) {
  loader.load(
    'glb/corner_lights.glb?v=2',
    gltf => {
      const mirror = new THREE.MeshPhysicalMaterial({
        color: 0xf2f5fa,
        vertexColors: true,
        metalness: 1,
        roughness: 0.04,
        envMap: crystalEnvMap,
        envMapIntensity: 0.9,
        flatShading: true
      })
      const cutGlass = createClearGlassMaterial({ tint: 0, reflection: 1.6, roughness: 0.02 })
      cutGlass.envMap = crystalEnvMap
      cutGlass.flatShading = true
      cutGlass.iridescence = 0.35 // faint colour split, as in cut crystal
      cutGlass.iridescenceIOR = 1.6
      const finishes = {
        light_mirror: mirror,
        light_amber: mirror,
        light_glass: cutGlass,
        light_bulb: new THREE.MeshPhysicalMaterial({
          color: 0xff7a14,
          emissive: 0xff5a00,
          emissiveIntensity: 0.12,
          roughness: 0.12,
          clearcoat: 1,
          envMap: rubyEnvMap
        })
      }
      // The amber turn signal bulb colours the mirror near it & fades out with distance
      const clear = new THREE.Color(1, 1, 1)
      const amber = new THREE.Color(1, 0.5, 0.16)
      const tintAroundBulb = mesh => {
        const pos = mesh.geometry.attributes.position
        const colors = new Float32Array(pos.count * 3)
        const isSignal = mesh.name.startsWith('cl_signal')
        const c = new THREE.Color()
        for (let i = 0; i < pos.count; i++) {
          const d = Math.hypot(Math.abs(pos.getX(i)) - 0.656, pos.getY(i) - 0.44)
          c.copy(clear).lerp(amber, isSignal ? 0.75 * Math.exp(-((d / 0.026) ** 2)) : 0)
          c.toArray(colors, i * 3)
        }
        mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      }
      const lights = gltf.scene
      lights.name = 'sculta_corner_lights'
      lights.traverse(child => {
        if (!child.isMesh) return
        child.material = finishes[child.material.name] || child.material
        child.castShadow = false
        if (child.material === mirror) tintAroundBulb(child)
      })
      signals.dressFront(lights)
      // Plain grey inner shells & bulbs of scene.gltf
      for (const name of [
        'driving_light01_front_part03_clearglass_0',
        'driving_light01_front_lamp_clearglass_0',
        'driving_light01_front_part05_chrome_0',
        'driving_light02_front_part02_chrome_0',
        'driving_light02_front_part03_chrome_0',
        'driving_light02_front_part04_chrome_0',
        'driving_light02_front_lamp_clearglass_0'
      ]) {
        const part = carExterior.getObjectByName(name)
        if (part) part.visible = false
      }
      carRoot.add(lights)
    },
    undefined,
    err => {
      console.warn('corner_lights.glb could not be loaded:', err)
    }
  )
}

function loadFrontBumper(carExterior) {
  loader.load(
    'glb/front_bumper.glb?v=5',
    gltf => {
      const bumper = gltf.scene
      bumper.name = 'sculta_front_bumper'
      bumper.traverse(child => {
        if (child.isMesh) {
          child.castShadow = true
          child.receiveShadow = true
        }
      })
      const painted = carExterior.getObjectByName('body_bumper_front_carpaint_0')
      if (painted) trimBumperForAbarth(painted)
      // Regular lower grille & fog light housings, replaced by the Abarth parts
      for (const name of [
        'radiator_front_part04_black_0',
        'radiator_front_part05_black_0',
        'driving_light02_front_part01_black_0'
      ]) {
        const part = carExterior.getObjectByName(name)
        if (part) part.visible = false
      }
      carRoot.add(bumper)
    },
    undefined,
    err => {
      console.warn('front_bumper.glb could not be loaded:', err)
    }
  )
}

function loadGrilleDetail(file, name) {
  loader.load(
    `glb/${file}`,
    gltf => {
      const detail = gltf.scene
      detail.name = name
      detail.traverse(child => {
        if (child.isMesh) {
          child.castShadow = true
          child.receiveShadow = true
        }
      })
      carRoot.add(detail)
      // The hexagon mesh replaces the stock rounded-slot bars
      const stockBars = carRoot.getObjectByName('radiator_front_part02_black_0')
      if (stockBars && detail.getObjectByName('grille_hex_bars')) stockBars.visible = false
    },
    undefined,
    err => {
      console.warn(`${file} could not be loaded:`, err)
    }
  )
}

function rigLeftWheelPopOff(carExterior) {
  const flRotorList = []
  const rlRotorList = []

  const cornerDefs = [
    { key: 'fl', tirePrefix: 'tire_left_front_', rimPrefix: 'wheel_left_front_', basePos: RIG_SPEC.wheelHubFL },
    { key: 'fr', tirePrefix: 'tire_right_front_', rimPrefix: 'wheel_right_front_', basePos: RIG_SPEC.wheelHubFR },
    { key: 'rl', tirePrefix: 'tire_left_rear_', rimPrefix: 'wheel_left_rear_', basePos: RIG_SPEC.wheelHubRL },
    { key: 'rr', tirePrefix: 'tire_right_rear_', rimPrefix: 'wheel_right_rear_', basePos: RIG_SPEC.wheelHubRR }
  ]

  const collected = {
    fl: { tires: [], rims: [] },
    fr: { tires: [], rims: [] },
    rl: { tires: [], rims: [] },
    rr: { tires: [], rims: [] }
  }

  carExterior.traverse(child => {
    if (!child.isMesh) return
    for (const def of cornerDefs) {
      if (child.name.startsWith(def.tirePrefix)) {
        collected[def.key].tires.push(child)
        return
      }
      if (child.name.startsWith(def.rimPrefix)) {
        collected[def.key].rims.push(child)
        return
      }
    }
    if (child.name === RIG_SPEC.leftFrontRotorName) {
      flRotorList.push(child)
    } else if (child.name === RIG_SPEC.leftRearRotorName) {
      rlRotorList.push(child)
    }
  })

  // Clone materials on removable left meshes so fading them never turns right-side meshes transparent
  const cloneMats = meshes => {
    for (const mesh of meshes) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(m => (m && m.clone ? m.clone() : m))
      } else if (mesh.material && mesh.material.clone) {
        mesh.material = mesh.material.clone()
      }
    }
  }
  cloneMats(collected.fl.tires)
  cloneMats(collected.fl.rims)
  cloneMats(collected.rl.tires)
  cloneMats(collected.rl.rims)
  cloneMats(flRotorList)
  cloneMats(rlRotorList)

  for (const def of cornerDefs) {
    const corner = state.wheelCorners[def.key]
    corner.pivot.position.copy(def.basePos)
    corner.pivot.rotation.set(0, 0, 0)
    corner.pivot.scale.set(1, 1, 1)
    corner.pivot.updateMatrixWorld(true)
    corner.tires = []
    corner.stockRims = []
    for (const mesh of collected[def.key].tires) {
      corner.pivot.attach(mesh)
      corner.tires.push(mesh)
    }
    for (const mesh of collected[def.key].rims) {
      corner.pivot.attach(mesh)
      mesh.visible = false // Stock silver rims hidden — OEM 17" Abarth alloys are active
      corner.stockRims.push(mesh)
    }
  }

  const attachToSlot = (slot, list) => {
    slot.pivot.position.copy(slot.basePos)
    slot.pivot.rotation.set(0, 0, 0)
    slot.pivot.scale.set(1, 1, 1)
    slot.pivot.updateMatrixWorld(true)
    slot.meshes = []
    for (const mesh of list) {
      slot.pivot.attach(mesh)
      slot.meshes.push(mesh)
    }
  }

  // Stock silver rims commented out — left wheel slots populate with Abarth alloys on load
  removableAssemblies.wheels.slots[0].meshes = [...state.wheelCorners.fl.tires]
  removableAssemblies.wheels.slots[1].meshes = [...state.wheelCorners.rl.tires]
  attachToSlot(removableAssemblies.rotors.slots[0], flRotorList)
  attachToSlot(removableAssemblies.rotors.slots[1], rlRotorList)
}

loader.load(
  'scene_packed.glb', // scene.gltf, made smaller by tools/pack_car.mjs
  gltf => {
    const carExterior = gltf.scene
    carExterior.name = 'exterior_scene_gltf'
    carExterior.position.copy(RIG_SPEC.sceneOffset)

    carExterior.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })

    carRoot.add(carExterior)
    state.exteriorRoot = carExterior
    applyRubyTaillightMaterials(carExterior)
    applyGlossBodyPaint(carExterior)
    applyCarbonTrim(carExterior)
    // Cabin detail lives in its own module
    bring('./carinterior.js', m => m.setupInterior({ carRoot, carExterior, loader, renderer, rubyEnvMap, lensEnvMap }))
      .catch(err => console.warn('Interior module could not be loaded:', err))
    // Soft top (geometry, raise/lower button & animation) lives in its own module
    bring('./softtop.js', m => m.setupSoftTop({ carRoot, carExterior, loader, renderer, rubyEnvMap, lensEnvMap }))
      .catch(err => console.warn('Soft top module could not be loaded:', err))
    // Trunk lid hinges live in their own module
    bring('./trunkhinge.js', m => m.setupTrunkHinges({ carRoot, carExterior, trunkPivot, loader, renderer, rubyEnvMap, lensEnvMap }))
      .catch(err => console.warn('Trunk hinge module could not be loaded:', err))
    // Underbody (floor, braces, driveline, exhaust) & the view from below live in their own module
    bring('./underbody.js', m => m.setupUnderbody({
        scene, camera, controls, renderer, loader, carRoot, carExterior,
        groundMesh, floorRing, startCameraGlide, rubyEnvMap, lensEnvMap
      }))
      .catch(err => console.warn('Underbody module could not be loaded:', err))
    // Optional aftermarket parts (lip, wings, racks, hard top, exhaust, flares) live in their own module
    bring('./aftermarket.js', m => m.setupAftermarket({
        scene, camera, controls, renderer, loader, carRoot, carExterior, trunkPivot, startCameraGlide,
        createBodyPaintMaterial, createCarbonTrimMaterial, assignBoxUVs, rubyEnvMap, lensEnvMap
      }))
      .catch(err => console.warn('Aftermarket module could not be loaded:', err))
    applyFrontGlass(carExterior)
    applyTireRubber(carExterior)
    upgradeBrakeDiscMaterials(carExterior)
    buildCarbonLicensePlate()
    buildAbarthCarbonBadges(carExterior)

    const savedHoodRotX = hoodPivot.rotation.x
    hoodPivot.rotation.x = 0
    carRoot.updateMatrixWorld(true)

    const hoodMeshes = []
    carExterior.traverse(child => {
      if (RIG_SPEC.hoodMeshNames.includes(child.name)) {
        hoodMeshes.push(child)
      }
    })

    for (const hoodMesh of hoodMeshes) {
      if (hoodMesh.material) {
        hoodMesh.material.side = THREE.DoubleSide
      }
      hoodPivot.attach(hoodMesh)
    }
    hoodPivot.rotation.x = savedHoodRotX
    hoodPivot.updateMatrixWorld(true)

    const savedTrunkRotX = trunkPivot.rotation.x
    const savedTrunkPos = trunkPivot.position.clone() // trunkhinge.js shifts it as the lid opens
    trunkPivot.rotation.x = 0
    trunkPivot.position.copy(RIG_SPEC.trunkPivot)
    carRoot.updateMatrixWorld(true)

    const trunkMeshes = []
    carExterior.traverse(child => {
      if (RIG_SPEC.trunkMeshNames.includes(child.name)) {
        trunkMeshes.push(child)
      }
    })
    for (const tm of trunkMeshes) {
      if (tm.material && tm.name.startsWith('body_bonnet_rear_')) {
        tm.material.side = THREE.DoubleSide
      }
      trunkPivot.attach(tm)
    }
    trunkPivot.rotation.x = savedTrunkRotX
    trunkPivot.position.copy(savedTrunkPos)
    trunkPivot.updateMatrixWorld(true)

    rigLeftWheelPopOff(carExterior)

    updateHotspotStates()
    loadHoodLiner()
    loadEngineBay()
    loadSuspensionAbarth()
    loadAbarthWheels()
    loadTrunkLiner()
    loadTrunkBay()
    loadFrontBumper(carExterior)
    loadCornerLights(carExterior)
    loadGrilleDetail('front_tow_cap.glb', 'sculta_front_tow_cap')
    loadGrilleDetail('grille_blanks.glb?v=2', 'sculta_grille_blanks')
    showCar()
  },
  xhr => {
    if (xhr.total > 0) {
      const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100))
      progressText.textContent = `Spooling turbo... ${pct}%`
    }
  },
  error => {
    console.error('Failed to load Fiat 124 Spider exterior model:', error)
    progressText.textContent = 'Could not load 3D model. Check browser console.'
  }
)

// ============================================================================
// Resize Handling
// ============================================================================
function handleResize() {
  const width = Math.max(container.clientWidth, 1)
  const height = Math.max(container.clientHeight, 1)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height) // empties the canvas
  redraw.wake()
}

window.addEventListener('resize', handleResize)

// The view as a PNG, up to 3840 px on its long side. The canvas is only readable right after drawing,
// so draw it large, copy it, & draw it at the normal size again before the browser shows anything.
function takePhoto() {
  const ratio = renderer.getPixelRatio()
  const longSide = Math.max(container.clientWidth, container.clientHeight)
  renderer.setPixelRatio(THREE.MathUtils.clamp(3840 / longSide, ratio, 4))
  renderer.render(scene, camera)
  const photo = new Promise((resolve, reject) => {
    renderer.domElement.toBlob(blob => blob ? resolve(blob) : reject(new Error('empty picture')), 'image/png')
  })
  renderer.setPixelRatio(ratio)
  renderer.render(scene, camera)
  return photo
}
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(handleResize).observe(container)
}

// ============================================================================
// Hotspot 3D -> 2D Screen Projection
// ============================================================================
const _projVec = new THREE.Vector3()
const _hoodPinLocal = new THREE.Vector3(0.0, -0.06, 0.84)
const _trunkPinLocal = new THREE.Vector3(0.0, 0.03, -0.58)

function updateHotspotPositions() {
  const width = container.clientWidth
  const height = container.clientHeight
  if (width <= 0 || height <= 0) return

  hoodPivot.updateWorldMatrix(true, false)
  _projVec.copy(_hoodPinLocal).applyMatrix4(hoodPivot.matrixWorld)
  hoodHotspotEntry.worldPos.copy(_projVec)

  trunkPivot.updateWorldMatrix(true, false)
  _projVec.copy(_trunkPinLocal).applyMatrix4(trunkPivot.matrixWorld)
  trunkHotspotEntry.worldPos.copy(_projVec)

  for (const entry of hotspotEntries) {
    if (entry.btn.hidden) continue

    if (entry.scope === 'hood' || entry.scope === 'trunk_toggle') {
      _projVec.copy(entry.worldPos).project(camera)
    } else {
      _projVec.copy(entry.worldPos).applyMatrix4(carRoot.matrixWorld).project(camera)
    }
    const inFront = _projVec.z >= -1 && _projVec.z <= 1
    const x = (_projVec.x * 0.5 + 0.5) * width
    const y = (-_projVec.y * 0.5 + 0.5) * height
    const onScreen = inFront && x >= -24 && x <= width + 24 && y >= -24 && y <= height + 24

    entry.btn.style.opacity = onScreen ? '1' : '0'
    entry.btn.style.pointerEvents = onScreen ? 'auto' : 'none'
    if (onScreen) {
      entry.btn.style.setProperty('--hx', `${x.toFixed(1)}px`)
      entry.btn.style.setProperty('--hy', `${y.toFixed(1)}px`)
    }
  }
}

// ============================================================================
// Animation Loop
// ============================================================================
let lastTime = performance.now()

function animate(now) {
  requestAnimationFrame(animate)

  const dt = Math.min((now - lastTime) / 1000, 0.05)
  lastTime = now

  // Smooth hood hinge animation
  const targetHood = state.hoodOpen ? 1 : 0
  if (prefersReducedMotion) {
    state.hoodProgress = targetHood
  } else {
    const speed = 3.2
    state.hoodProgress += (targetHood - state.hoodProgress) * Math.min(1, dt * speed * 2.2)
    if (Math.abs(targetHood - state.hoodProgress) < 0.001) {
      state.hoodProgress = targetHood
    }
  }

  const hoodEase = easeInOutCubic(state.hoodProgress)
  hoodPivot.rotation.x = RIG_SPEC.hoodOpenRad * hoodEase
  const rodEase = hoodEase * hoodEase // stays behind the hood, so its tip never passes through
  propRodPivot.rotation.set(-0.448 * rodEase, 0, 1.4485 * rodEase)
  bayLight.intensity = 2.6 * state.hoodProgress

  // Smooth trunk hinge animation (hold briefly while lifted trunk items stow safely inside)
  const targetTrunk = state.trunkOpen ? 1 : (state.trunkCloseTimer ? state.trunkProgress : 0)
  if (prefersReducedMotion) {
    state.trunkProgress = targetTrunk
  } else {
    const tSpeed = 3.2
    state.trunkProgress += (targetTrunk - state.trunkProgress) * Math.min(1, dt * tSpeed * 2.2)
    if (Math.abs(targetTrunk - state.trunkProgress) < 0.001) {
      state.trunkProgress = targetTrunk
    }
  }
  const trunkEase = easeInOutCubic(state.trunkProgress)
  trunkPivot.rotation.x = RIG_SPEC.trunkOpenRad * trunkEase
  trunkLight.intensity = 2.6 * state.trunkProgress
  trunkOverheadFill.intensity = 2.4 * state.trunkProgress
  for (const m of state.trunkLightLensMats) {
    m.emissive.setHex(0xfff1c9)
    m.emissiveIntensity = 1.4 * state.trunkProgress
  }
  for (const m of state.trunkGlowMats) {
    if (state.selectedPartId !== 'emergency_release') {
      m.emissive.setHex(0xa3e635)
      m.emissiveIntensity = 0.28 * state.trunkProgress
    }
  }

  // Animated lift-out trajectories for Tire Service Kit & Scissor Jack
  for (const key of ['tireKit', 'jack']) {
    const item = trunkItems[key]
    if (!item.anim) continue
    const { startTime, duration, fromP, toP } = item.anim
    const t = Math.min(1, (now - startTime) / duration)
    item.progress = fromP + (toP - fromP) * t
    item.applyPose(item.progress)
    if (t >= 1) {
      item.progress = toP
      item.applyPose(toP)
      item.anim = null
    }
  }

  // Side inspection fill ramps gently when left wheels pop off
  const targetWheelLight = state.wheelsRemoved ? 1 : 0
  state.wheelLightLevel += (targetWheelLight - state.wheelLightLevel) * Math.min(1, dt * 6.0)
  if (Math.abs(targetWheelLight - state.wheelLightLevel) < 0.001) state.wheelLightLevel = targetWheelLight
  wheelWellLight.intensity = 1.45 * state.wheelLightLevel

  // Bouncy engine cover animation (strictly lift >= 0)
  if (state.coverAnim) {
    const { startTime, duration, removing } = state.coverAnim
    const t = Math.min(1, (now - startTime) / duration)
    if (removing) {
      const lift = Math.max(0, easeOutBack(t, 1.35))
      const scaleVal = t < 0.3 ? 1 + 0.05 * Math.sin((t / 0.3) * Math.PI) : 1 - 0.16 * ((t - 0.3) / 0.7)
      const opacity = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.65)
      applyCoverPose(lift, opacity, scaleVal, Math.min(1.15, lift))
      if (t >= 1) {
        applyCoverPose(1, 0, 0.84, 1)
        state.coverAnim = null
      }
    } else {
      const landed = easeOutBounce(t)
      const lift = Math.max(0, 1 - landed)
      const scaleVal = 0.88 + 0.12 * Math.min(1, t / 0.6)
      const opacity = Math.min(1, t / 0.38)
      applyCoverPose(lift, opacity, scaleVal, lift)
      if (t >= 1) {
        applyCoverPose(0, 1, 1, 0)
        state.coverAnim = null
      }
    }
  }

  // Physically-verified sequential left-corner disassembly / reassembly animations
  // (wheels -> calipers -> rotors -> upperArms + lower droop -> 3-phase coilover extraction)
  for (const key of REMOVABLE_ORDER) {
    const asm = removableAssemblies[key]
    if (!asm.anim) continue
    const { startTime, duration, fromP, toP } = asm.anim
    if (now < startTime) continue
    const t = Math.min(1, (now - startTime) / duration)
    asm.progress = fromP + (toP - fromP) * t
    asm.applyPose(asm.progress)
    if (t >= 1) {
      asm.progress = toP
      asm.applyPose(toP)
      asm.anim = null
    }
  }

  // Lazy-susan turntable spin mode (smooth ease-in start and gentle coast-down stop)
  const targetSpin = state.spinEnabled ? SPIN_TARGET_RAD_PER_SEC : 0
  if (prefersReducedMotion) {
    state.spinSpeed = targetSpin
  } else {
    state.spinSpeed += (targetSpin - state.spinSpeed) * Math.min(1, dt * 3.8)
    if (!state.spinEnabled && Math.abs(state.spinSpeed) < 0.0005) {
      state.spinSpeed = 0
    }
  }
  if (state.spinSpeed !== 0) {
    carRoot.rotation.y = (carRoot.rotation.y + state.spinSpeed * dt) % (Math.PI * 2)
  }

  // Reveal engine/trunk pins when lids lift past 35%; backface-occlude exterior pins in car-local space
  _localCamPos.copy(camera.position).applyAxisAngle(_yAxis, -carRoot.rotation.y)
  // With both lids open, show only the pins of the end the camera is at
  const bothOpen = state.hoodOpen && state.trunkOpen
  const atFront = !bothOpen || _localCamPos.z >= -0.3
  const atRear = !bothOpen || _localCamPos.z < -0.3
  const shouldShowEngine = state.hoodOpen && state.hoodProgress > 0.35 && atFront
  const shouldShowTrunk = state.trunkOpen && state.trunkProgress > 0.35 && atRear
  const showHoodPin = (state.hoodOpen && atFront) || (!state.hoodOpen && _localCamPos.z > -0.75 && _localCamPos.y > 0.52)
  const showTrunkPin = (state.trunkOpen && atRear) || (!state.trunkOpen && _localCamPos.z < 0.75 && _localCamPos.y > 0.45)
  if (hoodHotspotEntry.btn.hidden === showHoodPin) {
    hoodHotspotEntry.btn.hidden = !showHoodPin
  }
  if (trunkHotspotEntry.btn.hidden === showTrunkPin) {
    trunkHotspotEntry.btn.hidden = !showTrunkPin
  }
  for (const entry of hotspotEntries) {
    if (entry.scope === 'hood' || entry.scope === 'trunk_toggle') continue
    if (entry.scope === 'engine') {
      if (entry.btn.hidden === shouldShowEngine) {
        entry.btn.hidden = !shouldShowEngine
      }
    } else if (entry.scope === 'trunk') {
      if (entry.btn.hidden === shouldShowTrunk) {
        entry.btn.hidden = !shouldShowTrunk
      }
    } else if (entry.scope === 'chassis') {
      let visible = !state.hoodOpen && !state.trunkOpen
      if (visible && entry.id !== state.selectedPartId) {
        if (entry.facing === 'rear') {
          visible = _localCamPos.z < -0.35
        } else if (entry.facing === 'below') {
          visible = carRoot.position.y > 1 && camera.position.y < carRoot.position.y
        } else if (entry.facing === 'left') {
          visible = _localCamPos.x > 0.35 && _localCamPos.z > -2.35
        }
      }
      if (entry.btn.hidden === visible) {
        entry.btn.hidden = !visible
      }
    }
  }

  // Smooth camera tween
  if (state.cameraTween) {
    const { startTime, duration, fromPos, toPos, fromTarget, toTarget } = state.cameraTween
    const t = Math.min(1, (now - startTime) / duration)
    const eased = easeInOutCubic(t)
    camera.position.lerpVectors(fromPos, toPos, eased)
    controls.target.lerpVectors(fromTarget, toTarget, eased)
    if (t >= 1) {
      state.cameraTween = null
    }
  }

  controls.update()
  updateHotspotPositions()
  hideBehindLids()
  signals.update(now)
  if (drawing) redraw.draw(now)
}

updateHotspotStates()
requestAnimationFrame(animate)
