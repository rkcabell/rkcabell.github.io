# Engine bay: audit and rebuild plan

2017 Fiat 124 Spider Abarth, US market, left-hand drive, automatic, red. **Built on 22 December 2026.** The audit below describes the old model.

## Summary

The owner's doubts are right. The rough layout is correct (washer front passenger, battery and fuse box front driver, brake fluid rear driver, turbo on the driver side), but most parts are the wrong shape and several are simply not on this car.

What is most wrong, in order of how much it shows:

1. **The bay is a narrow box inside a wide car.** It is 1.0 m wide, but the hood opening is about 1.45 m. Both wheel wells and the back of the fenders show, crossed by two red bars that do not exist on the real car. There is no cowl panel under the windshield.
2. **The strut towers do not line up with the car's own suspension.** The bay draws them at X ±0.432. The coilovers in `suspension_abarth.glb` end at X ±0.543, which is 11 cm further out.
3. **Almost everything is a box or cylinder.** The turbo heat shield is a plain drum. The coolant bottle is two stacked boxes. The airbox is a small box with no sloping lid.
4. **Colours are swapped or invented.** The oil cap is yellow, not black. The dipstick has a pink loop, not a yellow T-bar. The ignition coils are black with yellow clips, not red blocks.
5. **Parts that are wrong or missing.** There is one radiator fan, not two. The engine computer sits under the airbox, not on the passenger side. The ABS unit, oil separator and most of the hoses are missing.

**The "real photo" the old source was matched to is a right-hand-drive car.** Its brake reservoir is on the passenger side of a US car. It is still useful for shapes, but not for left/right placement near the firewall.

**First step:** Step 1, the red bay shell with cowl, towers and front panel. It fixes the most visible fault and sets the positions everything else attaches to.

---

## What was built

The whole bay is one file, `assets/js/enginebay.js`, instead of the seven Sculta files proposed in section 3. Curved, moulded shapes came out better this way, and it matches `softtop.js` and `carinterior.js`. It also builds the hood liner.

- **Done:** steps 1 to 6 of section 3, including the hood liner and the card corrections in section 4.
- **Cover:** the striped `ABARTH` one. **Parts:** factory, not the modified ones in photo K.
- **Positions:** traced from photo K, with the strut towers pinned to the car's coilovers.
- **No longer used:** `sculta/engine_bay.sculta`, `glb/engine_bay.glb`, `glb/hood_liner.glb`. They are still in the repo.
- **Estimated, not traced:** everything below the visible layer, the exact runs of the hoses, the ABS unit's shape, the firewall pressings, and the label wording. No warning label was made for the front panel.
- **Lower half:** the finned sump follows an underside photo. The parts around it (starter, alternator, compressor, mounts, oil filter, belt, intercooler and its pipes, radiator support) are estimates.
- **Still open:** the questions and photos in section 5.

---

## Evidence

| ID | Source | Use | Limits |
|---|---|---|---|
| **M237** etc. | Owner's manual, printed page (PDF page = printed + 2). p. 237 is an overhead photo of a left-hand-drive bay | Layout, part names, tank shapes | Tinted. Non-Abarth engine cover |
| **K** | Photo supplied by the owner on 22 Dec ("looks best"): black car, left-hand drive, 2000×1500. **Main visual reference** | Shapes, positions, surface texture | Not the owner's car, and modified (list below) |
| **R** | Photo already in the project: red car, `ABARTH` cover | Red bay finish, stock hoses, stock brace, airbox | **Right-hand drive** |
| **MAD** | [Madness intake guide](https://500madness.com/500madness/pdf/MAXFlowIntakeInstructions124.pdf) (US company, May 2017), 25 pages of close-ups | Cover off, turbo, coils, battery, under the airbox | Its cover photos show aftermarket parts. The close-ups before removal are stock |
| **AT** | [Genuine Abarth strut bar listing](https://www.abarthtuning.com/products/genuine-abarth-suspension-strut-bar-brace-124-spider) | Clear left-hand-drive overhead view | The brace is an accessory, not the factory one |
| **RL** | [Used factory brace, all pieces laid out](https://www.redlineautoparts.com/fiat/124-spider/2017-2020-fiat-124-spider-abarth-strut-tower-bar-brace-oem-fd033/) | Exact brace construction | Seller's description |
| **EU** | [European cover close-up](https://21stcenturyfiat124spider.wordpress.com/wp-content/uploads/2017/03/abarth-engine-cover.jpg) | Turbo, dipstick, oil cap | European cover badge |
| **BLOG** | [North American vs European differences](https://21stcenturyfiat124spider.wordpress.com/2017/03/11/abarth-124-startup-screens/) | What US cars did not get | One enthusiast's list |
| **MP-…** | Mopar's official 2017 diagrams: [cover](https://store.mopar.com/v/2017/fiat/124-spider/1-4l-turbo-engine--engine-identification-service-engines-and-engine-service-kits), [turbo](https://store.mopar.com/v/2017/fiat/124-spider/1-4l-turbo-engine--turbo-and-super-chargers), [airbox](https://store.mopar.com/v/2017/fiat/124-spider/fuel--air-cleaner), [cooling](https://store.mopar.com/v/2017/fiat/124-spider/cooling--radiator-and-related-parts-charge-air-cooler), [coolant bottle](https://store.mopar.com/v/2017/fiat/124-spider/cooling--engine-coolant-reservoir-bottle), [hood](https://store.mopar.com/v/2017/fiat/124-spider/body-sheet-metal-except-doors--hood-and-hood-release), [battery](https://store.mopar.com/v/2017/fiat/124-spider/electrical--battery-battery-tray-and-cables), [fuses](https://store.mopar.com/v/2017/fiat/124-spider/electrical--power-distribution-center-fuse-block-junction-block-relays-and-fuses), [intake manifold](https://store.mopar.com/v/2017/fiat/124-spider/1-4l-turbo-engine--manifolds-and-vacuum-fittings), [oil separator](https://store.mopar.com/v/2017/fiat/124-spider/1-4l-turbo-engine--crankcase-ventilation), [dipstick](https://store.mopar.com/v/2017/fiat/124-spider/1-4l-turbo-engine--engine-oiling-oil-pan-and-indicator-dipstick), [brake booster](https://store.mopar.com/v/2017/fiat/124-spider/brakes--power-brake-booster), [controllers](https://store.mopar.com/v/2017/fiat/124-spider/electrical--keys-modules-and-engine-controllers), [cowl](https://store.mopar.com/v/2017/fiat/124-spider/electrical--wiper-and-washer-system), [belt](https://store.mopar.com/v/2017/fiat/124-spider/cooling--drive-belts), [ignition](https://store.mopar.com/v/2017/fiat/124-spider/electrical--ignition-spark-plugs-cables-coils-and-glow-plugs) | Shapes, counts, names for this exact car | Line drawings, no sizes |
| **UB** | Four underside photos supplied by the owner (`underside-3` to `underside-6` in the notes folder). Photos 4 and 5 look forward from behind, so image right is the passenger side | Where the exhaust runs below the engine | None shows the turbo itself. The pipes behind the flange in 4 and 5 look aftermarket |
| **MF** | [MagnaFlow fitting sheet for the 2017 Abarth](https://www.hottexhaust.com/content/pdf/19349.pdf) | Where the exhaust separates from the catalytic converter | Aftermarket maker |

No Mazda MX-5 evidence was used.

### Is the bay mirrored? No

The turbo belongs on the driver side, as modelled, and the card text saying so is right. The exhaust pipe under the car is on the **passenger** side, and both are right, because the pipe crosses over.

- **Turbo:** on the same side as the brake reservoir in the three left-hand-drive photos (M237, K, AT). In K the lettering reads normally, so the photo is not flipped. The Madness guide also puts the turbo inlet on the "drivers side pipe" (p. 22).
- **Same side in the right-hand-drive photo R.** Only the brake reservoir changes sides there, so the engine is not mirrored between markets.
- **Crossing:** UB photos 4 and 5 show a pipe starting on the driver side, passing under the front of the gearbox and ending at the two-bolt flange on the passenger side.
- **Other parts:** the washer bottle is on the passenger side, and the coolant bottle and brake reservoir on the driver side, in M237, K and AT. The battery and fuse box are on the driver side in M237 and K (too dark to see in AT). The airbox is just passenger side of centre. None is mirrored.

**Aftermarket parts in photo K. Do not copy these unless the owner asks:** red silicone intake pipe, red oil cap, red dipstick handle, red coolant cap, red battery bar, silver and blue strut brace, two gas struts holding the hood, two thick braided hoses with a black bracket (rear passenger side; probably an oil catch can, judging by their look), woven gold wrap on the turbo, red MULTIAIR badge.

The photos, diagrams and position data are saved in the shared notes folder under `engine-bay/`.

### How positions were measured, and how sure they are

The cameras for K, R, M237 and AT were recovered together from 38 shared points and the car's hood outline. Typical error is about 1 px in 547. The current model was then viewed from the same camera as K.

- **Good to about ±3 cm:** left/right positions, and distances measured backward from the two oval pads on the front panel.
- **Not settled:** where the whole set sits front to back (±8 cm) and its height (±5 cm). The photos fit almost equally well with the set moved. The targets below keep the pads where they are now and line the towers up with the existing coilovers, because that agrees with the rest of the model.
- **Less certain near the firewall** (cover rear edge, brace bolts, brake reservoir): about ±7 cm front to back.

Coordinates are Sculta (x, y, z): +x is the driver side, −y is the front, z is up. For Three.js use (x, z, −y).

---

## 1. Audit

R = right, W = wrong, U = unverified, in the order position / size / shape / material.

### Parts in the current source

| # | Part | The model shows | The real car | P / Sz / Sh / M | Source |
|---|---|---|---|---|---|
| 1a | Side structure | Two straight red bars at x ±0.486 with open wheel wells outside them | Red pressed metal running from the bay out to the fender on both sides, with a black trim strip along each fender edge | W / W / W / R (red) | R, MAD p. 1, M237 |
| 1b | Firewall | Flat black panel with five grey ribs | Body-colour metal, mostly hidden behind pipes and hoses. No ribs | U / U / W / W | R, K, MAD p. 1 |
| 1c | Cowl | 6 cm black strip. Bare dashboard shell visible behind it | Wide moulded black panel up to the glass, in two halves, with vent grilles, screw caps, washer nozzles and a rubber seal along the front | W / W / W / R (black) | K, R, MP-cowl |
| 1d | Strut towers | Red cones at x ±0.432 | Broad pressed towers. The model's own coilovers end at x ±0.543 | W / W / W / R | K, AT, `suspension_abarth.glb` |
| 1e | Front panel | Flat red arc, 2.8 cm thick | One deep pressed panel with stepped edges, pad recesses, round holes and a rear lip | R / U / W / R | R, K, MP-cooling (diagram 7) |
| 1f | Oval pads | Smooth ovals at x ±0.285 | Ribbed black ovals, two screws each, centre slot, at x about ±0.33 | W / U / W / R | R, K, M237 |
| 1g | Front corner trim | Two thin bars | Two large black panels filling the front corners, fixed with clips | W / W / W / R | R, K, M237 |
| 1h | Warning labels | Two plain yellow blocks on the bars | Printed labels on the black trim beside the latch: a black-and-orange one on the passenger side, an orange one on the driver side | W / W / W / W | R. US wording U |
| 1i | Hood latch | Silver box | Dark latch in a deep opening, with a release lever that slides | R / U / W / W | R, M69, MP-hood |
| 1j | Undertray, rails, crossmember | Boxes | Hidden from normal views | U / U / U / U | none |
| 2 | Strut brace | Round tube bent into one arch, plus two short tubes to the centre | Satin black. Two curved side bars with pressed channel ends, one flat cross bar, two tower plates, two studs on a cowl bracket | W / W / W / R | RL, R |
| 3a | Block, head, pan | Stacked grey boxes. Block is iron | Cast-iron block confirmed. Shapes mostly hidden | U / U / W / R (block) | [Stellantis release](https://media.stellantisnorthamerica.com/pdf.do?id=17111), MP-turbo |
| 3b | Ignition coils | Four red blocks | Four black coils, yellow connector locks, one silver bolt each | U / W / W / W | MAD pp. 6 and 8, MP-ignition |
| 3c | Top of engine, cover off | Flat silver slab with four discs | Dark, busy casting with sensors, wiring and hoses. Oil neck at the front | U / U / W / W | MAD p. 8 |
| 3d | Cover mounts | Four posts with silver balls | Ball-and-socket mounts confirmed. Count and places not | U / U / R / U | MAD p. 4, MP-cover |
| 3e | Timing cover, pulleys, belt | Large plain block at the front, in clear view | Black timing cover, one belt. Mostly hidden behind hoses | U / U / W / U | MP-cooling (diagram 2), MP-belt |
| 3f | Alternator, A/C compressor, bellhousing | Cylinders | Not visible in any photo found | U / U / U / U | none |
| 4 | Engine cover | 0.23 m wide, hard-edged, large bite out of the side, raised grooves, pixel-like lettering | About 0.30 m wide at the rear, tapering to a rounded nose. Round hole for the oil cap, small notch for the dipstick, fine grain. **Two designs exist, see question 1** | R / W / W / W | K, R, M237, MP-cover |
| 5 | Oil cap | Black, taller than the cover | **Yellow**, with a grip bar, sunk inside the round hole | W (8 cm too far forward) / U / W / W | MAD pp. 4 and 8, EU, R |
| 6 | Dipstick | Yellow T-bar inside the cover pocket | **Pink loop** at the passenger edge of the cover, in its own notch | W (8 cm too far forward) / U / W / W | MAD pp. 4 and 8, EU, MP-dipstick |
| 7a | Turbo | Two doughnuts and a cylinder | Cast silver compressor with GARRETT on it, at the front. Rough grey turbine housing behind | R (driver side) / U / W / W | EU, MAD pp. 6 and 8 |
| 7b | Heat shield | 18 cm ribbed bronze drum, the largest thing beside the engine | A three-cornered pressed steel bracket, bronze-tinted by heat, plus a separate small shield | W / W / W / R (tint) | MP-turbo items 5 and 10, MAD p. 8 |
| 7c | Wastegate actuator | Brass cylinder on the outer side | Silver-gold round can, about 5 cm, between cover and compressor | W / U / W / W | EU, K, MAD p. 6 |
| 7d | Bypass valve | Missing | Black electric valve bolted to the compressor | missing | MAD pp. 6 and 19 |
| 7e | Exhaust manifold, downpipe | Four bronze tubes. A silver pipe that curves toward the centre and stops at (0.140, −0.730, 0.255) | Barely visible from above. The pipe drops on the driver side, then crosses under the front of the gearbox to the passenger side | W (lower end stops short of the crossing) / U / U / U | UB 4 and 5, MP-turbo |
| 8a | Airbox | Small box, lid 0.22 m × 0.13 m, separate upright fins in front | Wide black box. The lid is a sloping wedge with one long diagonal edge toward the driver side. The ribs are a skirt around the bottom of the lid, not a separate block in front | R (within 5 cm) / W / W / R | K, MAD pp. 8–9, MP-airbox item 7 |
| 8b | Airbox hose clips | One green block | Two hoses on the passenger side: white clip behind, green clip in front | R / U / W / R | K, R, MAD p. 5 |
| 8c | Fresh air duct | Box pointing at the grille | Curved duct from the front passenger corner | W / U / W / U | MP-airbox item 20, MAD p. 10 |
| 8d | Hose to turbo | Smooth tube with rings threaded on | Outlet pipe, ribbed rubber bellows, then a moulded elbow with sensor. Three clamps | R / U / W / R | MAD pp. 6–8, R |
| 8e | Intercooler | Silver block low at the front | Front-mounted confirmed | U / U / U / R | Stellantis release, MP-cooling (diagram 1) |
| 8f | Charge pipes | Two curved tubes | Several moulded hoses and pipes, mostly hidden | U / U / W / U | MP-cooling (diagrams 2–3) |
| 8g | Intake manifold, throttle, fuel rail | Bright silver tube with four runners and a chrome rail, in clear view | Passenger side confirmed. A single ribbed housing, largely hidden by the oil separator and hoses | R (side) / U / W / U | MP-intake manifold, K |
| 9a | Radiator core and tanks | Tanks at top and bottom | Tanks at the two sides | U / U / W / U | MP-cooling (diagram 8) |
| 9b | Radiator fans | **Two** fans | **One** large fan in a square shroud, off centre, with slots to one side | W / W / W / R | MP-cooling (diagram 5) |
| 9c | Top of the radiator | Plain bar | Ribbed black panel behind the front panel | U / U / W / R | MAD p. 9, K |
| 9d | Coolant hoses | Two thin hoses | Large hoses in woven sleeves crossing the front passenger side | W / W / W / W | K, R, MAD |
| 9e | A/C line | One silver pipe | Silver pipe with two fittings and a grey service cap beside the washer bottle. More pipes at the firewall | W / U / W / R | K, R, M237 |
| 10 | Washer bottle | Faceted block, blue disc cap at (−0.402, −1.468) | One smooth moulded bottle with a raised inner shoulder, two mounting ears. Blue cap at the **rear outer** corner | W (cap about 16 cm too far forward, 14 cm too far in) / W / W / R | M237, M240, K, R |
| 11 | Coolant bottle | Two stacked boxes with a pink band | One tall moulded bottle: narrow neck at the rear, wide shoulder at the front, clear lower leg with F and L marks, side ear. Black hose plug on top. No pink band | R (within 9 cm) / W / W / W | M239, K, AT |
| 11b | Coolant cap | Dark knob with a silver bar | Metal pressure cap with two ears and a printed label | R / U / W / W | M239, AT, MAD p. 8 |
| 12a | Brake reservoir | Cream cube with a small cap, at x 0.335 | White tapered tank, wide ribbed black cap at the rear, silver master cylinder with two lines below, at x about 0.48 | W (about 14 cm too far in) / U / W / R | M237, M239, K |
| 12b | Brake booster | Black disc 0.19 m across | Large black round booster behind the reservoir | U / U (looks too small) / R / R | K, M239, MP-brake booster |
| 13a | Battery | Dark box with a red terminal block and red cable | Black battery in a ribbed tray and open sleeve. Positive terminal at the **rear** under a **black** cover with fuses, negative at the **front** | R / U / W / W | M223–224, M237, MAD pp. 3 and 8, MP-battery |
| 13b | Battery clamp | Flat grey bar | Black pressed bracket shaped like an X, held by two rods | R / U / W / W | M237, MAD pp. 14–15, MP-battery |
| 13c | Jump-start ground | Copper stud on the front panel | A stud by the driver-side strut tower, beside the coolant bottle | W / U / W / W | M223 (inset photo) |
| 14a | Fuse box | Tilted box at x 0.415 | Larger black box with a domed, pebbled lid, long side front to back, slanted inner side, lock tabs, at x about 0.48 | W (6 cm too far in) / W / W / R | M201, K, R |
| 14b | Engine computer | Finned silver box on the passenger side | In a metal bracket **under the airbox** | W / U / W / U | MAD pp. 10–11 |
| 14c | Main wiring | Thin smooth tubes | Thick ribbed conduit along the driver side from firewall to fuse box, and one along the passenger side | W / W / W / W | K, R, M237 |
| 15 | Hood prop rod | Hinged front passenger corner, yellow clip at x 0.18 | Hinge corner right. Bent steel rod with two kinks, padded sleeve near the free end, lies across the front to the battery side | R (hinge) / W (short) / W / R. Yellow clip U | M69, MP-hood |
| L1 | Hood liner | Curved pad covering most of the hood, with raised panels | A factory "hood silencer" exists. Butterfly shape: two rounded lobes, a stepped centre, front edge curved in | R / U / W / U | MP-hood item 5 |
| L2 | Liner clips | Ten | The drawing shows about six fixing holes around the outer edge and more in the centre panel. Exact count unverified | U / U / R / R | MP-hood |
| L3 | Hood striker | Loop at the front centre | Loop on a small bracket | R / U / R / R | MP-hood item 2 |

### Real parts that are missing

| Part | What and where | Source |
|---|---|---|
| Oil separator | Black two-level plastic box on the passenger side of the engine cover, with a white label. Very visible | MP-oil separator item 7, K, R, AT |
| ABS unit | Metal block with several thin pipes, rear passenger corner | MP-controllers (diagram 10), M237, K |
| Hoses and sleeves | Woven-sleeved heater and breather hoses, vacuum lines. They cover most of the front passenger half | K, R, MAD |
| Firewall pipes | Silver brake-vacuum pipe across the firewall, A/C pipes with a gold bracket | K, M237, MP-brake booster |
| Coolant bottle hoses | Two thin hoses to a black plug on top | K, M239 |
| Oxygen sensor and wiring | Beside the turbo, with orange clips | EU, MAD p. 8 |
| Hood hinges, hood bumpers | Hinges at the rear corners, two rubber bumpers near the hood's front edge | MP-hood items 4 and 7 |
| Hood seals | Front and rear rubber strips | MP-hood |
| Fender edge trim | Black strips along both fenders | K, R, M237 |

---

## 2. Decision for each part

Nothing is good enough to keep as it is. "Fix" means reuse the idea with corrected data. "Rebuild" means start again from the photos. Targets come from the fit described above.

**Finish rule:** Sculta makes the shape and names the material. JavaScript adds textures and gloss, chosen by material name.

| Part | Decision | Target position and size | How to make it |
|---|---|---|---|
| 1a Side structure | **Rebuild** | From x ±0.45 out to the fender edge at ±0.72, y −1.50 to −0.60, z 0.62 to 0.80. Must stay above the wheel-well liner (starts at x ±0.589, top z 0.661) | One surface per side, joined to the tower. Use the car's own paint material so the reds match |
| 1b Firewall | **Rebuild** | y about −0.66, full width. Delete the five ribs | Red surface with a shallow step. Detail is hidden |
| 1c Cowl | **Rebuild** | From the glass base (z 0.85) forward to y about −0.70, x ±0.70 | One curved black sheet. Vent grilles as a texture, screw caps and seal as geometry |
| 1d Towers | **Rebuild** | Centre (±0.543, −1.182), top z about 0.665. Must clear the coilover top (z 0.632) | Part of the side surface, not a separate cone |
| 1e Front panel | **Rebuild** | Rear lip near y −1.58, front edge near −1.75. Pads stay at y −1.62 | One moulded surface traced from K, with pressed holes. Paint with clearcoat |
| 1f Pads | **Rebuild** | (±0.33, −1.62), about 0.07 m under the hood skin | Ribbed oval traced from K, two screws |
| 1g Corner trim | **Rebuild** | From the pads out to x ±0.68 | One curved sheet per side, satin black with fine grain |
| 1h Labels | **Rebuild** | On the trim either side of the latch | Flat picture texture. Wording needs the owner's photo |
| 1i Latch | **Rebuild** | Centre, y about −1.70, in an opening | Dark steel parts, sliding lever |
| 1j Undertray, rails, crossmember | **Fix** | Nothing below z 0.25 except the oil pan | Remove `bay_undertray` and `bay_subframe_cross` once the underbody covers the gap. Keep the rails only where they show from above, painted dark |
| 2 Brace | **Rebuild** | Cowl studs (±0.23, −0.76, 0.75). Ends on the towers | Copy the pieces in RL: two bent bars, pressed channel ends, flat cross bar, tower plates. Satin black |
| 3a–c Engine | **Rebuild** the top, **fix** the rest | Oil neck at (−0.055, −1.07). Coils in a row along the engine | Dark cast surface, four proper coils, wiring, sensors. Simplify everything below z 0.55 |
| 3d Mounts | **Fix** | Under the cover's corners | Move with the new cover |
| 3e–f Front drive, accessories | **Fix** | Behind the hoses, top below z 0.66 | Lower and darken. Little detail needed |
| 4 Cover | **Rebuild** | Rear corners (±0.15, −0.83), front corners (±0.10, −1.225), nose y −1.265. Top about 0.10 m under the hood at the nose and 0.07 to 0.15 m at the rear | One smooth shell with an even edge radius. Flatten K to a straight-on view, then trace the outline, hole, notch, stripes and letters. Grain as a texture |
| 5 Oil cap | **Rebuild** | (−0.055, −1.07), top just below the cover's surface | Yellow plastic, grip bar with moulded text |
| 6 Dipstick | **Rebuild** | (−0.11, −1.14), loop about 3 cm | Pink ring on a stem, steel tube below |
| 7a Turbo | **Rebuild** | Wastegate can at (0.145, −1.11). Compressor just outside it, turbine behind | True spiral housings. Bright cast metal in front, dull heat-stained metal behind. GARRETT as raised letters |
| 7b Heat shield | **Rebuild** | Over the turbine | Bent sheet from the Mopar drawing. Bronze to straw heat tint in JavaScript. Delete the drum |
| 7c Wastegate | **Rebuild** | (0.145, −1.11) | Round can with a rolled edge, pale gold zinc |
| 7d Bypass valve | **Add** | Outer side of the compressor | Black cylinder with connector |
| 7e Manifold, downpipe | **Fix** | From the turbine down to (0.178, −0.815, 0.250), radius 0.0265, where the underbody's pipe starts | Dull steel, simplified. No crossing here: the underbody already has it |
| 8a Airbox | **Rebuild** | Lid front edge x −0.18 to 0.045 at y −1.475. Rear edge x −0.17 to −0.055 at y −1.35. Top z about 0.70. Base about 6 cm wider toward each side | One lid: smooth wedge on top, ribbed skirt below, then a plain lower box |
| 8b Clips | **Rebuild** | Green (−0.225, −1.445), white (−0.215, −1.41) | Small open collars on real hose ends |
| 8c Duct | **Rebuild** | From the base to the front passenger corner | Curved duct |
| 8d Hose to turbo | **Rebuild** | Airbox outlet to compressor | One ribbed profile bent along a curve, moulded elbow, metal band clamps |
| 8e–f Intercooler, pipes | **Fix** | Keep low, clear of the new grille view | Add end tanks and fins. Simple pipes |
| 8g Intake manifold | **Rebuild**, small | Passenger side, under the oil separator | Ribbed dark housing. Remove the bright tube and chrome rail |
| 9a–c Radiator | **Rebuild** | Keep y about −1.59, below the front panel | Side tanks, one fan and shroud, ribbed top. Check it through the grille |
| 9d Hoses | **Rebuild** | Traced from K, minus its two aftermarket hoses | One shared hose maker in JavaScript with woven and ribbed textures |
| 9e A/C line | **Rebuild** | Service cap at (−0.33, −1.51) | Bright aluminium, grey plastic cap |
| 10 Washer bottle | **Rebuild** | Cap (−0.545, −1.305, 0.71). Front edge x −0.505 to −0.37 at y about −1.52. Rear inner shoulder (−0.38, −1.26, 0.74). Front ear (−0.57, −1.465) | One moulded surface traced from K. Slightly see-through white, fluid tint low down |
| 11 Coolant bottle | **Rebuild** | Cap (0.40, −1.06, 0.74). Hose plug (0.34, −1.215). Mounting ear (0.455, −1.25, 0.66) | One moulded surface traced from K, AT and M239. Cream plastic, moulded F and L marks, no band |
| 12 Brake reservoir, booster | **Rebuild** | Cap (0.48, −0.885, 0.74) | Tapered tank, ribbed cap, metal cylinder, larger round booster behind |
| 13 Battery | **Rebuild** | Clamp rods at x 0.17 and 0.375, y about −1.375, z about 0.59 | Tray, sleeve, X-shaped clamp, black fused terminal cover at the rear, bare clamp at the front. Generic label |
| 13c Ground stud | **Rebuild** | Beside the driver tower, near (0.50, −1.22) | Plated stud with nut |
| 14a Fuse box | **Rebuild** | Front edge x 0.40 to 0.53 at y −1.49. Rear edge x 0.40 to 0.58 at y −1.31. Top z 0.65 front, 0.69 rear | Domed lid with rounded edges and a pebble texture, lock tabs |
| 14b Engine computer | **Rebuild** | Under the airbox, near (−0.07, −1.40) | Metal bracket and flat unit. Only seen from low angles |
| 14c Wiring | **Rebuild** | Along each side, x about ±0.60 | Ribbed conduit from the shared hose maker |
| 15 Prop rod | **Rebuild** | Hinge near the current one, free end near x 0.45 when stowed | Bent rod with sleeve. Check the tip reaches the hood when open |
| L1–L3 Liner | **Rebuild** the pad, **fix** clips and striker | Same place under the hood | Butterfly outline from the Mopar drawing. Black felt texture |
| Oil separator | **Add** | Passenger side of the cover, x −0.36 to −0.16, y −1.15 to −0.90 | Two-level box with rounded edges, white label |
| ABS unit | **Add** | Rear passenger corner, near (−0.48, −0.90) | Metal block on a bracket with thin pipes |
| Firewall pipes, small hoses, sensor | **Add** | Traced from K and M237 | Shared hose maker |
| Hinges, bumpers, seals, trim strips | **Add** | Rear corners, hood edges, fender edges | Simple shapes |

Clearance: keep every part at least 3 cm under the painted hood, to leave room for the liner. The hood skin on the centre line is at z 0.87 (y −0.75), 0.85 (−1.05), 0.83 (−1.20), 0.80 (−1.50) and 0.76 (−1.70). At x ±0.5 it is 1 to 3 cm lower.

---

## 3. Order of work

### Split the source file first

Seven smaller files instead of one 391-line file, each with its own `.glb`:

| File | Holds | Groups it must keep |
|---|---|---|
| `bay_shell.sculta` | 1, 2, 15, pads, trim, latch, cowl, ABS unit | `engine/bay_structure`, `engine/strut_brace`, `engine/hood_rod` |
| `bay_cover.sculta` | 4, 5, 6 | `engine/engine_cover`, `engine/oil_cap`, `engine/dipstick` |
| `bay_engine.sculta` | 3, 7, oil separator | `engine/block_and_head`, `engine/turbocharger` |
| `bay_intake.sculta` | 8, engine computer | `engine/intake_airbox`, `engine/fuse_box` (computer) |
| `bay_fluids.sculta` | 10, 11, 12 | `engine/washer_tank`, `engine/coolant_tank`, `engine/brake_reservoir` |
| `bay_electrical.sculta` | 13, 14a | `engine/battery`, `engine/fuse_box` |
| `bay_cooling.sculta` | 9 | `engine/radiator` |

Hoses, wiring and finishes go in a new `assets/js/enginebay.js`, like `softtop.js` and `carinterior.js`.

**Traps in the current code**
- `indexEngineBayMeshes()` empties the part lists each time it runs. Load all seven files into one parent first, then call it once.
- Any mesh named `cover_…` lifts off with the engine cover. The oil cap and dipstick must not use that prefix.
- Only `hood_prop_rod` and `hood_rod_pad` move with the prop rod. Keep those exact names.
- A mesh is clickable only if its group or prefix is in `ENGINE_PARTS`. Give the oil separator and ABS unit their own entries, or put them in an existing group on purpose.
- `RIG_SPEC.coverCenter`, `RIG_SPEC.propRodPivot`, the prop rod angle, and every `pos` and `cameraPos` in `ENGINE_PARTS` must change along with the parts.
- `rig_spec.json` gives the bay as x ±0.54. That is only true low down, between the wheel wells. Above z 0.67 the bay runs to about ±0.72.

### Where the bay meets the underbody

Another session owns `assets/js/underbody.js` and `suspension_abarth.sculta`. Two rules keep the areas apart:

- **Height:** the underbody owns the subframe, undertrays, plate under the engine, gearbox underside and crossing pipe, all below about z 0.25. The bay owns everything above. The engine's oil pan stays with the bay: it reaches down to z 0.236, hidden above the underbody's `engine_plate` (z 0.15). The bay's flat undertray (z 0.224), crossmember (centre z 0.252) and rails (centre z 0.278) repeat parts the underbody now has.
- **Exhaust:** the bay's pipe ends exactly where `downpipe` in `buildExhaust()` starts: Three.js (0.178, 0.250, 0.815), which is Sculta (0.178, −0.815, 0.250), radius 0.0265. That position is the underbody session's estimate, not a measurement. If either side moves it, both must change.

The real parts separate further along, at the two-bolt flange on the passenger side (MF: "unbolt the exhaust inlet from the catalytic converter"). The model joins earlier so that each session keeps its own half.

### Steps

Steps marked with the same letter can run at the same time, because they touch different files.

| Step | Work | Files | Done when |
|---|---|---|---|
| **0** | Split the file with no visible change, and load all pieces. Agree the final front-to-back position using the owner's photo 1, or accept the targets above | all bay files, `carmodel.js` | The page looks the same. All 13 parts still open their cards |
| **1** | **Bay shell:** sides, towers, front panel, cowl, trim, pads | `bay_shell` | No wheel well visible from above. Towers sit on the coilovers. Matches K from the same camera |
| **2 A** | Engine cover, oil cap, dipstick | `bay_cover` | Outline within 1 cm of K. Remove and replace still works |
| **2 B** | Washer, coolant and brake bottles | `bay_fluids` | Caps land within 2 cm of the targets |
| **2 C** | Airbox, hose to turbo, duct, computer | `bay_intake` | Lid shape matches K and MAD p. 9 |
| **2 D** | Battery and fuse box | `bay_electrical` | Matches M237, M201 and K |
| **2 E** | Turbo, engine top, coils, oil separator | `bay_engine` | Matches MAD p. 8 with the cover off. The exhaust meets the underbody's pipe with no gap or double pipe |
| **3** | Finishes: paint, grain, cast metal, heat tint, see-through plastic | `enginebay.js` | No part looks like flat plastic up close |
| **4** | Hoses, pipes and wiring | `enginebay.js` | The front passenger half looks as busy as K |
| **5 F** | Strut brace, prop rod, latch, labels, ABS unit | `bay_shell` | The rod reaches the hood when open and lies flat when closed |
| **5 G** | Radiator, single fan, A/C line | `bay_cooling` | Correct through the front grille too |
| **5 H** | Hood liner, bumpers, seals | `hood_liner` | Moves with the hood. No clash when closed |
| **6** | Card text, hotspot positions, camera views | `carmodel.js` | Section 4 applied. Every hotspot sits on its part |

Step 0 comes first and step 1 second. Steps 3, 4 and 6 are one at a time. The `carmodel.js` parts of steps 0 and 6 must wait until no other session is editing that file.

**Check for every step:** view it from the camera of photo K (saved in the notes), from both sides, close up, and with the hood closed.

---

## 4. Errors in the part cards

The text to use is in quotes. Items not listed were checked and can stay.

**A. Engine** (`valve_cover`)
- Aluminium head and "four intake solenoids" are unverified. The cast-iron block, SOHC and 16 valves are confirmed ([spec sheet](https://www.fiat500usa.com/2016/06/2017-fiat-124-spider-and-abarth-specs.html), Stellantis release).
- "1.4L MultiAir Turbo four-cylinder: single overhead cam, 16 valves, cast-iron block, with electro-hydraulic control of the intake valves."
- Cover removed: "Cover off: four black ignition coils with yellow connector locks, the yellow oil cap, the pink dipstick loop, and the ball mounts the cover snaps onto."

**S. Strut brace** (`strut_brace`)
- Wrong: "3-point V-brace". Unverified: that it ties into "Bilstein strut towers".
- Name: "Front Strut Tower Brace"
- "Factory Abarth brace in satin black. Two curved bars run from the strut towers to two mounts on the cowl, and a flat cross bar joins them."
- Specs: "Layout: two side bars + cross bar", "Finish: satin black", "Mounts: two towers, two cowl studs"

**T. Turbocharger** (`turbocharger`)
- Garrett is confirmed by the casting. "GT1446" is unverified: parts sellers list MGT1446 for related engines, but no official source found names it for this car. The boost figure has no source. "4-into-1 cast manifold" is unverified. "Corrugated stainless thermal heat shield" is wrong.
- Name: "Garrett Turbocharger"
- "Garrett turbocharger on the driver side of the engine. The silver compressor faces forward, with its round wastegate actuator beside it and the hot turbine behind."
- Specs: "Maker: Garrett", "Location: driver side", "Intercooler: front-mounted". Remove the boost line.

**I. Airbox** (`intake_airbox`)
- Unverified: "aluminum intake manifold" and "4-runner". The airbox does have ribs, on the skirt of its lid.
- "Air is drawn through a duct at the front passenger corner into the airbox, then through a ribbed hose to the turbo. From there it passes through the front-mounted intercooler to the electronic throttle."
- The 30,000 mile / 3 year filter interval matches the manual (p. 236).

**1. Washer bottle** (`washer_tank`)
- "White washer fluid bottle with a blue cap, in the front passenger corner of the engine bay."

**2. Dipstick** (`dipstick`)
- Wrong: yellow, T-bar, "in front of the oil cap" inside the cover.
- "Engine oil dipstick with a pink loop handle, in a notch on the passenger side of the engine cover, just ahead of the oil cap."

**3. Oil cap** (`oil_cap`)
- Wrong: "left-side pocket", "directly behind the yellow dipstick".
- "Yellow oil filler cap, set in the round opening in the engine cover."
- The oil grade, standard and capacity match the manual (pp. 283–284).

**4. Coolant bottle** (`coolant_tank`)
- "Pink" is unverified. The manual gives the coolant type, not its colour.
- "Pressurized coolant bottle between the turbo and the driver-side strut tower. The level should sit between F and L when the engine is cold. Never open it hot."
- Specs: "Coolant: Mopar Long Life for FIAT Spider, OAT (MS.90032), 50/50 mix", "Capacity: 7.5 US qt (7.1 L) with automatic"

**5. Brake fluid** (`brake_reservoir`)
- Wrong for this car: "6-speed manual clutch". The owner's car is an automatic.
- Name: "Brake Fluid Reservoir"
- "Brake fluid reservoir on the driver side of the firewall, on top of the master cylinder and in front of the brake booster. On manual cars it also supplies the clutch."

**6. Battery** (`battery`)
- Wrong: red positive cover, copper stud, stud position.
- "12-volt battery between the airbox and the fuse box. The positive terminal is at the rear under a black cover, and the negative terminal is at the front."
- Specs: "Positive terminal: rear, under black cover", "Jump-start ground: metal stud by the driver-side strut tower (p. 223)"

**F. Fuse box** (`fuse_box`)
- Wrong: the computer's location. "Magneti Marelli" and "finned aluminum" are unverified.
- "Main fuse and relay box in the front driver corner, holding fuses F01 to F52. The engine computer is separate, in a metal bracket under the airbox."

**R. Radiator** (`radiator`)
- Wrong: dual fans. Blade count and "aluminum" are unverified.
- Name: "Radiator & Cooling Fan"
- "Radiator with a single electric cooling fan behind it. The fan can start at any time while the ignition is on."
- Specs: "Fan: one, electric", "Flow: side to side"
- Manual reference: p. 238

**P. Prop rod** (`hood_rod`)
- Wrong: "automatically deploys" (the animation does, the car does not). The yellow clip is unverified.
- "Steel rod that holds the hood open. It hinges at the front passenger corner, lies in a clip across the front when stowed, and is lifted by hand into a hole under the hood."
- Specs: "Handle: padded sleeve on the rod"

---

## 5. Questions for the owner

1. **Which engine cover does your car have?** This decides step 2 A.
   - Mopar lists one cover for Abarths built up to 1 June 2017 and another after that. The early one is the FIAT "multiair turbo" design with a bracket pattern. Forum posts say it was printed in red on 2017 US Abarths.
   - The `ABARTH` cover in your two photos looks like the later design. Mopar's page does not picture that part, so this is a reading of the evidence, not a certainty.
   - The build month is on the driver's door sticker. **If you have no preference, the plan uses the `ABARTH` cover from your photo.**
2. **Factory parts or the modified look?** Your photo has red caps, a red intake pipe and a silver and blue brace. **The plan assumes factory parts** unless your car has any of these.
3. **Is anything on your engine bay not original?** For example battery, caps, intake or brace.

### Photos that would settle the rest

Phone held level, normal 1× lens, hood fully open, good light.

| # | Shot | Settles |
|---|---|---|
| 1 | Straight down from the front centre, **with both front fender edges and the whole front panel in frame** | The front-to-back position, the cover, all caps |
| 2 | From the passenger side, looking across at the firewall | ABS unit, oil separator, firewall pipes |
| 3 | From the driver side, looking across | Turbo, heat shield, coolant bottle, jump-start stud |
| 4 | Front panel and latch, close, from above | Labels, latch, pads, prop rod clip |
| 5 | Underside of the hood, whole | Liner shape and clips, rod hole |
| 6 | One strut tower with the end of the brace, close | Tower shape, brace ends |
| 7 | Engine with the cover lifted off (it pulls straight up, engine cold) | Coils and engine top. Optional |

Photos 1, 3 and 5 matter most.

### Still unverified after this research

US label wording. Turbo model number and boost. Intake manifold material. Position of the alternator and A/C compressor. Fan blade count. Number of cover mounts. Coolant colour. Battery size. Everything below the visible layer.
