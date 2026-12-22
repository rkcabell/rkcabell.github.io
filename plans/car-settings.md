# Settings for the car viewer

Status, 2026-12-22: Light Rig (default) & Sunrise Lake are on the page (`assets/js/carsettings.js`, called from `carmodel.js`). Nothing is committed.

## Settings

| Setting | State | Owner's notes |
|---|---|---|
| Light Rig | Built, **default** | Must keep the thin red circle round the car |
| Sunrise Lake | Built | Early morning, blue & yellow. 1 mm of water running to the horizon. The light must show on the car |
| Officina 124 (garage) | Sketch only | Likes it; hated the checkered floor. Sketch has plain concrete with yellow bay lines |
| Blue Ridge overlook | Sketch only | Likes it; hated the trees. Sketch has none |
| Under Scorpius | Sketch only | Likes it as sketched |

Dropped, do not bring back unless asked: Italian coast road, Lingotto roof track, possessed appliances, 1:43 toy on a workbench.

Sketch code for the three not built is in the session notes folder, `settings/settings.js`.

## How it works

- The Scenery tab of the menu (`carmenu.js`) offers the settings. The visitor's choice is remembered; new visitors get Light Rig.
- Only settings that have been opened are built. Everything is generated in Three.js, with no downloaded assets.
- `createSettings()` returns `rubyEnvMap` & `lensEnvMap`. Changing the setting repaints those same two maps, so parts added later need no extra code. `crystalEnvMap` (headlight glass) is separate.
- `underbody.js` reads the key light's height & the hemisphere light's ground colour once at start-up, so every setting shares those two values (`KEY_HEIGHT`, `BOUNCE_COLOUR`).
- The floor mirror draws only the larger parts, with their own copies of the materials. In a timing test it added about 10 ms a frame; mirroring everything added about 33 ms.
- Slow computers: under 20 frames a second for 5 seconds, the mirror drops to half resolution with fewer parts, then switches off. Choosing a setting gives it another chance. Time spent loading, or in a tab without focus that the browser has slowed down, does not count.
- Touch devices: Light Rig has the same dark floor without the mirror. Sunrise Lake keeps a mirror with fewer parts. Not tested on a real phone.

## Hook in carmodel.js (done)

1. Replace the `RoomEnvironment` import with `import { createSettings } from './carsettings.js'`.
2. Replace the two lines that make `rubyEnvMap` & `lensEnvMap` with:

```js
const { rubyEnvMap, lensEnvMap } = createSettings({
  scene, camera, renderer, groundMesh, floorRing, hemiLight, keyLight, rimLight, frontFill
})
```

3. Delete `buildLensStudioScene()`, which nothing uses after that.

It must stay where those lines are now: after the lights & floor, before any car material.

## To add a setting

Add an entry to `settings` in `createSettings()` & a build function that returns a group. If the camera can get behind something, fade or hide it, as Light Rig does with its tubes.
