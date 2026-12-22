---
layout: default
title: Car
description: Car display case
moniker: Car
slug: car
permalink: /Car.html
categories: [root, protected, personal]
audience: personal
heading: Car
gallery: Car-gallery
order: 9
tags: car
background: bgCar
incremental: true
protected: true
---

<link rel="stylesheet" href="{{ '/assets/css/car-showcase.css' | relative_url }}">
<script async src="https://unpkg.com/es-module-shims@1.6.3/dist/es-module-shims.js"></script>

<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@v0.163.0/build/three.module.js",
    "three/addons/": "https://unpkg.com/three@v0.163.0/examples/jsm/"
  }
}
</script>

<div id="heading" class="car-showcase-header">
  <h1>2019 Fiat 124 Spider Abarth</h1>
  <p class="car-showcase-subtitle">1.4L MultiAir Turbo &middot; Bilstein Coilovers &middot; Brembo 4-Piston Brakes &middot; Quad Exhaust</p>
  <div class="border"></div>
</div>

<div id="progress-container" class="car-stage-shell">
  <div id="three-container" class="car-viewport" aria-label="Interactive 3D 2019 Fiat 124 Spider Abarth viewer">
    <div id="progress" class="car-loading-overlay" role="status" aria-live="polite">
      <span id="progress-text">Spooling turbo...</span>
    </div>

    <div class="car-hud-stack">
      <div id="car-menu" class="car-menu">
        <div class="car-menu-head">
          <div class="car-menu-tabs" role="tablist" aria-label="Car controls">
            <button type="button" role="tab" id="menu-tab-car" class="car-menu-tab" aria-controls="menu-panel-car" aria-selected="true">Car</button>
            <button type="button" role="tab" id="menu-tab-view" class="car-menu-tab" aria-controls="menu-panel-view" aria-selected="false">View</button>
            <button type="button" role="tab" id="menu-tab-parts" class="car-menu-tab" aria-controls="menu-panel-parts" aria-selected="false" hidden>Parts</button>
            <button type="button" role="tab" id="menu-tab-scenery" class="car-menu-tab" aria-controls="menu-panel-scenery" aria-selected="false">Scenery</button>
          </div>
          <button type="button" id="btn-reset-view" class="car-menu-icon" aria-label="Reset view" title="Reset view"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/></svg></button>
          <button type="button" id="btn-photo" class="car-menu-icon" aria-label="Photo mode" title="Photo mode: hide the buttons"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/></svg></button>
          <button type="button" id="btn-fullscreen" class="car-menu-icon" aria-pressed="false" aria-label="Fullscreen" title="Fullscreen"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
          <button type="button" id="btn-menu-fold" class="car-menu-icon" aria-label="Minimize menu" title="Minimize menu"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg></button>
        </div>
        <div id="menu-panel-car" class="car-menu-panel" role="tabpanel" aria-labelledby="menu-tab-car">
          <div class="car-panel">
            <svg class="car-plan" viewBox="-18 14 176 238" aria-hidden="true">
              <g data-zone="wheels">
                <rect class="car-plan-part" x="18" y="49" width="13" height="34" rx="4"/>
                <rect class="car-plan-part" x="18" y="177" width="13" height="34" rx="4"/>
              </g>
              <rect class="car-plan-body" x="109" y="49" width="13" height="34" rx="4"/>
              <rect class="car-plan-body" x="109" y="177" width="13" height="34" rx="4"/>
              <path class="car-plan-shell" d="M70 22C94 22 108 28 113 44C117 58 117 80 115 100C114 130 115 160 118 186C118 214 112 238 98 243C84 246 56 246 42 243C28 238 22 214 22 186C25 160 26 130 25 100C23 80 23 58 27 44C32 28 46 22 70 22Z"/>
              <path class="car-plan-body" d="M31 44C36 36 42 33 47 33L41 47C38 50 34 50 31 44ZM109 44C104 36 98 33 93 33L99 47C102 50 106 50 109 44Z"/>
              <path class="car-plan-body" d="M36 99C52 91 88 91 104 99L99 114C85 108 55 108 41 114Z"/>
              <path class="car-plan-body" d="M24 100L14 104L16 110L25 108ZM116 100L126 104L124 110L115 108Z"/>
              <rect class="car-plan-body" x="45" y="126" width="21" height="36" rx="6"/>
              <rect class="car-plan-body" x="74" y="126" width="21" height="36" rx="6"/>
              <circle class="car-plan-body" cx="55.5" cy="120" r="6"/>
              <path class="car-plan-body" d="M41 170C56 175 84 175 99 170L97 182C84 186 56 186 43 182Z"/>
              <g data-zone="hood"><path class="car-plan-part" d="M44 38C58 33 82 33 96 38L104 92C88 84 52 84 36 92Z"/><path class="car-plan-crease" d="M56 42L52 82M84 42L88 82"/></g>
              <g data-zone="trunk"><path class="car-plan-part" d="M36 192C52 187 88 187 104 192L101 230C88 235 52 235 39 230Z"/></g>
              <g data-zone="top"><path class="car-plan-part" d="M41 114C55 109 85 109 99 114L101 164C100 175 94 181 88 183L52 183C46 181 40 175 39 164Z"/><path class="car-plan-crease" d="M52 170C62 173 78 173 88 170"/></g>
              <g data-zone="doors">
                <path class="car-plan-part car-plan-door-l" d="M25 104L36 106L37 162L26 164Z"/>
                <path class="car-plan-part car-plan-door-r" d="M115 104L104 106L103 162L114 164Z"/>
              </g>
            </svg>
            <div id="car-rows" class="car-rows"></div>
          </div>
          <!-- Pressed by the panel above, & by the round markers on the car. The soft top & doors add theirs here. -->
          <div id="car-menu-sources" hidden>
            <button type="button" id="btn-toggle-hood" aria-pressed="false"><span id="btn-toggle-hood-label">Open Hood</span></button>
            <button type="button" id="btn-toggle-trunk" aria-pressed="false"><span id="btn-toggle-trunk-label">Open Trunk</span></button>
            <button type="button" id="btn-toggle-wheels" aria-pressed="false"><span id="btn-toggle-wheels-label">Remove Wheels</span></button>
          </div>
          <button type="button" id="btn-toggle-cover" class="car-hud-btn car-hud-btn--sm" aria-pressed="false" hidden>
            <span id="btn-toggle-cover-label">Remove Engine Cover</span>
          </button>
          <div id="trunk-actions-bar" class="car-hud-subbar" role="group" aria-label="Trunk equipment inspection controls" hidden>
            <button type="button" id="btn-toggle-tire-kit" class="car-hud-btn car-hud-btn--sm" aria-pressed="false">
              <span id="btn-toggle-tire-kit-label">Lift Tire Kit</span>
            </button>
            <button type="button" id="btn-toggle-jack" class="car-hud-btn car-hud-btn--sm" aria-pressed="false">
              <span id="btn-toggle-jack-label">Lift Jack Out</span>
            </button>
          </div>
          <div id="corner-teardown-bar" class="car-hud-subbar" role="group" aria-label="Left corner disassembly controls" hidden>
            <button type="button" id="btn-toggle-calipers" class="car-hud-btn car-hud-btn--sm" aria-pressed="false">
              <span id="btn-toggle-calipers-label">Remove Calipers</span>
            </button>
            <button type="button" id="btn-toggle-rotors" class="car-hud-btn car-hud-btn--sm" aria-pressed="false">
              <span id="btn-toggle-rotors-label">Remove Discs</span>
            </button>
            <button type="button" id="btn-toggle-upper-arm" class="car-hud-btn car-hud-btn--sm" aria-pressed="false">
              <span id="btn-toggle-upper-arm-label">Remove Upper Arm</span>
            </button>
            <button type="button" id="btn-toggle-coilovers" class="car-hud-btn car-hud-btn--sm" aria-pressed="false">
              <span id="btn-toggle-coilovers-label">Remove Coilovers</span>
            </button>
          </div>
        </div>
        <div id="menu-panel-view" class="car-menu-panel" role="tabpanel" aria-labelledby="menu-tab-view" hidden>
          <div class="car-hud-bar">
            <button type="button" id="btn-rear-view" class="car-hud-btn">Rear View</button>
            <button type="button" id="btn-toggle-spin" class="car-hud-btn" aria-pressed="false">
              <span id="btn-toggle-spin-label">Spin</span>
            </button>
          </div>
        </div>
        <div id="menu-panel-parts" class="car-menu-panel" role="tabpanel" aria-labelledby="menu-tab-parts" hidden></div>
        <div id="menu-panel-scenery" class="car-menu-panel" role="tabpanel" aria-labelledby="menu-tab-scenery" hidden>
          <div id="car-scenes" class="car-scenes"></div>
        </div>
      </div>
    </div>

    <div id="hotspot-layer" class="car-hotspot-layer" aria-label="Interactive vehicle hotspots"></div>

    <aside id="part-inspector" class="car-inspector-card" role="region" aria-label="Selected component specifications" hidden>
      <div class="car-inspector-head">
        <div>
          <span id="inspector-badge" class="car-inspector-badge"></span>
          <h2 id="inspector-title" class="car-inspector-title"></h2>
        </div>
        <button type="button" id="inspector-close" class="car-inspector-close" aria-label="Close component details">&times;</button>
      </div>
      <p id="inspector-desc" class="car-inspector-desc"></p>
      <dl id="inspector-specs" class="car-inspector-specs"></dl>
      <div id="inspector-manual" class="car-inspector-manual"></div>
    </aside>

    <div class="car-photo-bar">
      <button type="button" id="btn-photo-save" class="car-photo-btn">Save photo</button>
      <button type="button" id="btn-photo-exit" class="car-photo-btn" title="Esc">Exit photo mode</button>
    </div>

    <div id="bay-status-banner" class="car-status-banner" role="status" hidden></div>
  </div>

  <div class="car-controls-hint">
    <span>Drag to orbit &middot; Scroll to zoom &middot; Click any circle or component to inspect</span>
    <span class="car-attribution">
      Exterior base: <a href="https://sketchfab.com/3d-models/fiat-124-spider-2017-88251efee6cd476d95bb87449e0f8c37" target="_blank" rel="noopener noreferrer">Fiat 124 Spider 2017</a> by BadKarma&trade; (CC-BY-4.0)
    </span>
  </div>
</div>

<script type="module" src="{{ '/assets/js/carmodel.js' | relative_url }}"></script>
