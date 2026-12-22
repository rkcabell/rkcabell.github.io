// Tabbed menu at the top left of the car viewer: Car, View, Parts & Scenery.
// The markup is in pages/Car.md. Other modules still make their own buttons, some of them late, and put
// them beside a button they know; the ones that land in the wrong tab are moved here.

const PHONE = window.matchMedia('(max-width: 640px)')
const LIFT_HEIGHT = 1.7 // metres; LIFT in underbody.js

// One line each in the Car tab. `button` is the real control: it does the work & holds the state.
const CONTROLS = [
  { zone: 'hood', button: 'btn-toggle-hood', name: 'Hood', value: r => `${Math.round(r.hood)}°` },
  { zone: 'trunk', button: 'btn-toggle-trunk', name: 'Trunk', value: r => `${Math.round(r.trunk)}°` },
  { zone: 'top', button: 'btn-toggle-top', name: 'Soft top', value: (r, on) => on ? 'Up' : 'Down' },
  { zone: 'doors', button: 'btn-toggle-doors', name: 'Doors', value: (r, on) => on ? 'Open' : 'Shut' },
  { zone: 'wheels', button: 'btn-toggle-wheels', name: 'Left wheels', value: (r, on) => on ? 'Off' : 'On' },
  { zone: 'lift', button: 'btn-underside', name: 'Magnet lift', value: r => `${(r.lift * 3.281).toFixed(1)} ft` }
]
const MAGNET = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke-width="5" aria-hidden="true">
  <path stroke="#ef4444" d="M6 17v-6a6 6 0 0 1 12 0v6"/><path stroke="#e5e7eb" d="M6 17v4M18 17v4"/></svg>`

export function setupMenu(scenery, { takePhoto, readouts, signals }) {
  const byId = id => document.getElementById(id)
  const menu = byId('car-menu')
  if (!menu) return
  const tabs = [...menu.querySelectorAll('[role="tab"]')]
  const panelOf = tab => document.getElementById(tab.getAttribute('aria-controls'))
  let active = tabs[0]
  // The open panel would hide too much of the car on a small stage
  let folded = byId('three-container').clientWidth < 900
  let foldedForLift = false

  function show() {
    for (const tab of tabs) {
      const open = tab === active && !folded
      tab.setAttribute('aria-selected', String(tab === active))
      tab.setAttribute('aria-expanded', String(open))
      tab.tabIndex = tab === active ? 0 : -1
      panelOf(tab).hidden = !open
    }
    const fold = byId('btn-menu-fold')
    fold.title = folded ? 'Open menu' : 'Minimize menu'
    fold.setAttribute('aria-label', fold.title)
    fold.classList.toggle('is-folded', folded)
  }

  function select(tab) {
    active = tab
    folded = foldedForLift = false
    show()
    // On a phone the open list & an info card would cover the car between them
    if (PHONE.matches && tab.id === 'menu-tab-parts') byId('inspector-close')?.click()
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      if (tab !== active || folded) return select(tab)
      folded = true
      show()
    })
  }
  byId('btn-menu-fold').addEventListener('click', () => {
    folded = !folded
    foldedForLift = false
    show()
  })
  menu.querySelector('[role="tablist"]').addEventListener('keydown', evt => {
    const usable = tabs.filter(tab => !tab.hidden)
    const at = usable.indexOf(active)
    const next = {
      ArrowRight: usable[(at + 1) % usable.length],
      ArrowLeft: usable[(at - 1 + usable.length) % usable.length],
      Home: usable[0],
      End: usable[usable.length - 1]
    }[evt.key]
    if (!next) return
    evt.preventDefault()
    select(next)
    next.focus()
  })
  show()

  // Buttons & lists that arrive from other modules
  function adopt() {
    const doors = byId('btn-toggle-doors')
    const sources = byId('car-menu-sources')
    if (doors && doors.parentElement !== sources) sources.append(doors)
    const parts = byId('car-parts-panel')
    const partsTab = byId('menu-tab-parts')
    if (parts && parts.parentElement !== panelOf(partsTab)) {
      panelOf(partsTab).append(parts)
      partsTab.hidden = false
    }
  }
  new MutationObserver(adopt).observe(byId('three-container'), { childList: true, subtree: true })
  adopt()

  // Opening the trunk or hood, or taking the wheels off, brings up more buttons in the Car tab: go there
  const extras = new MutationObserver(changes => {
    if (folded || !changes.some(c => c.oldValue !== null && !c.target.hidden)) return
    active = tabs[0]
    show()
  })
  for (const id of ['btn-toggle-cover', 'trunk-actions-bar', 'corner-teardown-bar']) {
    extras.observe(byId(id), { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true })
  }

  setupPhotoMode(takePhoto)
  setupControls()

  function setupControls() {
    const plan = menu.querySelector('.car-plan')
    const items = CONTROLS.map(control => {
      const row = document.createElement('button')
      row.type = 'button'
      row.className = `car-row car-row--${control.zone}`
      row.innerHTML = `${control.zone === 'lift' ? MAGNET : ''}<span class="car-row-name">${control.name}</span>
        <span class="car-row-value" aria-hidden="true"></span><span class="car-row-switch" aria-hidden="true"></span>`
      const zone = plan.querySelector(`[data-zone="${control.zone}"]`)
      const press = () => byId(control.button)?.click()
      row.addEventListener('click', press)
      zone?.addEventListener('click', press)
      // Pointing at a line lights its part of the drawing, & the other way round
      for (const el of [row, zone]) {
        el?.addEventListener('pointerenter', () => { row.classList.add('is-near'); zone?.classList.add('is-near') })
        el?.addEventListener('pointerleave', () => { row.classList.remove('is-near'); zone?.classList.remove('is-near') })
      }
      byId('car-rows').append(row)
      return { ...control, row, zone, readout: row.querySelector('.car-row-value') }
    })

    const showSignals = setupSignals()

    let wasUp = false
    function update() {
      requestAnimationFrame(update)
      // Going up, get out of the way of the view from below; come back when the car is down
      const up = byId('btn-underside')?.getAttribute('aria-pressed') === 'true'
      if (up !== wasUp) {
        wasUp = up
        if (up && !folded && active !== byId('menu-tab-view')) folded = foldedForLift = true
        else if (!up && foldedForLift) folded = foldedForLift = false
        show()
      }
      if (byId('menu-panel-car').hidden) return
      showSignals()
      const now = readouts()
      for (const { button, value, row, zone, readout } of items) {
        const source = byId(button)
        const on = source?.getAttribute('aria-pressed') === 'true'
        const text = source ? value(now, on) : '–'
        if (readout.textContent !== text) readout.textContent = text
        row.disabled = !source || source.disabled
        row.title = source?.title ?? ''
        if (row.getAttribute('aria-pressed') === String(on)) continue
        row.setAttribute('aria-pressed', String(on))
        zone?.classList.toggle('is-on', on)
        if (button === 'btn-underside') plan.classList.toggle('is-lifted', on)
      }
      menu.style.setProperty('--lift', Math.min(1, Math.max(0, now.lift / LIFT_HEIGHT)).toFixed(3))
    }
    requestAnimationFrame(update)
  }

  // Left, hazard & right, on a line of their own above the lift. Each lights up with its lamps.
  function setupSignals() {
    const row = document.createElement('div')
    row.className = 'car-row car-row--signals'
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', 'Turn signals')
    row.innerHTML = '<span class="car-row-name">Signals</span>'
    const buttons = [
      ['left', 'Left turn signal', 'M10 5 3 12l7 7v-4h11V9H10z'],
      ['hazard', 'Hazard lights', 'M12 4 22 20H2zM12 10 7 17h10z'],
      ['right', 'Right turn signal', 'M14 5l7 7-7 7v-4H3V9h11z']
    ].map(([mode, label, shape]) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.id = `btn-signal-${mode}`
      button.className = 'car-signal'
      button.title = label
      button.setAttribute('aria-label', label)
      button.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${shape}"/></svg>`
      button.addEventListener('click', () => signals.press(mode))
      row.append(button)
      return { mode, button }
    })
    byId('car-rows').querySelector('.car-row--lift').before(row)
    return () => {
      for (const { mode, button } of buttons) {
        const on = String(signals.mode() === mode)
        if (button.getAttribute('aria-pressed') !== on) button.setAttribute('aria-pressed', on)
        button.classList.toggle('is-lit', signals.lit(mode === 'right' ? 'right' : 'left') && (mode !== 'hazard' || on === 'true'))
      }
    }
  }

  const list = byId('car-scenes')
  const scenes = scenery.settings.map(({ name, label }) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'car-scene'
    button.dataset.scene = name
    const picture = document.createElement('span')
    picture.className = 'car-scene-picture'
    picture.setAttribute('aria-hidden', 'true')
    button.append(picture, label)
    button.addEventListener('click', () => scenery.use(name))
    list.append(button)
    return button
  })
  const mark = () => scenes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scene === scenery.current())))
  scenery.onChange(mark)
  mark()
}

// Phones offer their share sheet, which can save to the photo library; elsewhere the picture downloads
async function deliver(blob) {
  const now = new Date()
  const stamp = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[T:]/g, '-')
  const file = new File([blob], `124-spider-abarth-${stamp}.png`, { type: 'image/png' })
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    return navigator.share({ files: [file] })
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

// Hides every button, marker & card. The way out fades too, & comes back when the visitor moves.
function setupPhotoMode(takePhoto) {
  const stage = document.getElementById('three-container')
  const enter = document.getElementById('btn-photo')
  const exit = document.getElementById('btn-photo-exit')
  const save = document.getElementById('btn-photo-save')
  let on = false
  let timer = 0

  function wake() {
    if (!on) return
    stage.classList.remove('is-still')
    clearTimeout(timer)
    timer = setTimeout(() => stage.classList.add('is-still'), 2000)
  }

  function set(value) {
    on = value
    clearTimeout(timer)
    stage.classList.toggle('is-photo', on)
    stage.classList.remove('is-still')
    wake()
    ;(on ? exit : enter).focus({ preventScroll: true })
  }

  enter.addEventListener('click', () => set(true))
  exit.addEventListener('click', () => set(false))
  save.addEventListener('click', async () => {
    save.disabled = true
    save.textContent = 'Saving…'
    let result = 'Saved'
    try {
      await deliver(await takePhoto())
    } catch (err) {
      result = err.name === 'AbortError' ? 'Save photo' : 'Could not save' // AbortError: share sheet closed
      if (err.name !== 'AbortError') console.warn('Photo could not be saved:', err)
    }
    save.textContent = result
    save.disabled = false
    wake()
    setTimeout(() => { save.textContent = 'Save photo' }, 1600)
  })
  for (const type of ['pointermove', 'pointerdown']) stage.addEventListener(type, wake, { capture: true, passive: true })
  window.addEventListener('keydown', evt => {
    if (!on) return
    if (evt.key !== 'Escape') return wake()
    evt.stopImmediatePropagation() // Escape also leaves the driver's seat
    set(false)
  }, true)
  // Dragging still turns the car, but a click opens nothing: the click handlers skip a used event
  window.addEventListener('pointerup', evt => {
    if (on) evt.preventDefault()
  }, true)
}
