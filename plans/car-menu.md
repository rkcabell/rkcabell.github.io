# Tabbed menu for the car page (built)

Built in `assets/js/carmenu.js`, with markup in `pages/Car.md` & styles in `car-showcase.css`. `btn-setting` is gone: `createSettings` now returns `settings`, `current()`, `use(name)` & `onChange()`, and new settings appear in the Scenery tab by themselves. `aftermarket.js` still makes `#btn-parts`; the menu hides it & moves `#car-parts-panel` into the Parts tab. The Car tab is a control panel: `CONTROLS` in `carmenu.js` has one line per part, each pressing the real button by id. The hood, trunk, soft top, doors & wheels buttons sit unseen in `#car-menu-sources`; keep their ids, text & `aria-pressed`. Angles & lift height come from `readouts()` in `carmodel.js`. Photo mode (`setupPhotoMode`) hides all controls & saves a PNG; click handlers on the canvas must skip events with `defaultPrevented`. The notes below are the original design.

Request: "Design a menu, main tab to control doors and hinges, with a tab for scenery".
Replaces the crowded `.car-hud-bar` in `pages/Car.md`.

## Layout
One glass card at the top left: a row of tabs, then the open tab's buttons in wrapping rows.
Pressing the open tab again folds the card. Reset View & Fullscreen are icon buttons at the end of the tab row, always visible.

- **Car** (main): Hood, Trunk, Soft Top, Doors | Wheels, Engine Cover. Below, when they apply: `#trunk-actions-bar`, `#corner-teardown-bar`.
- **View**: Driver's Seat, Rear View, Underside, Spin.
- **Parts**: the aftermarket panel (`#car-parts-panel`) as a grid.
- **Scenery**: one card per setting with a small colour preview.

## How to build it
- New `assets/js/carmenu.js`, called from `carmodel.js`; markup in `pages/Car.md`; styles in `car-showcase.css`.
- Move the existing buttons, do not recreate them. Other scripts find them by id, copy their text & listen for clicks.
- Modules add buttons late: `btn-toggle-top` goes after `btn-toggle-trunk`; `btn-toggle-doors`, `btn-driver-seat` & `btn-parts` before `btn-rear-view`; `btn-underside` after it; `btn-setting` before `btn-fullscreen`. A MutationObserver should send doors to Car, and hide `btn-parts` & `btn-setting` once their tabs work.
- Keep an element with class `car-hud-bar` (aftermarket.js looks for it) & `car-hud-stack` (underbody.js measures its height to frame the car).
- `carmodel.js` overwrites the Fullscreen button's text: change that to its label & title if it becomes an icon.
- When a sub-bar or the engine cover button appears, switch to the Car tab, unless the card is folded.
- Scenery needs `settings`, `current()`, `use(name)` & `onChange()` from `createSettings`: asked for, not confirmed.
- Arrow keys move between tabs; phone width 375 px must fit.

## CSS fixes to make at the same time
- `.car-hud-btn--sm` rules must come after `.car-hud-btn[aria-pressed="true"]`, or pressed small buttons are dark on red.
- The rule that narrows the buttons beside an open info card looks for `.car-inspector`; the class is `.car-inspector-card`, so buttons hide behind it.
