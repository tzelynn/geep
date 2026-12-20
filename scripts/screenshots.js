'use strict'
// Renders README screenshots of every stage by loading the real renderers in an
// offscreen window (with the real preload) and pushing fake engine states at them.
// Nothing seizes the screen and nothing touches audio.
//
//   npm run screenshots      (runs under electron, writes docs/screenshots/*.png)
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { app, BrowserWindow, ipcMain } = require('electron')

const root = path.join(__dirname, '..')
const R = (...p) => path.join(root, 'src', 'renderer', ...p)
const OUT = path.join(root, 'docs', 'screenshots')
const PRELOAD = path.join(root, 'src', 'preload', 'api.js')

// a stand-in desktop behind the transparent windows
const WALLPAPER = `html {
  background:
    radial-gradient(60% 70% at 20% 15%, #f3d9c9 0%, transparent 70%),
    radial-gradient(70% 80% at 85% 90%, #b9c8ee 0%, transparent 70%),
    linear-gradient(135deg, #e9dfd3, #c9d3e8) !important;
  min-height: 100%;
}`

// find a night (date string) whose geep is `id`, using the renderer's own pick()
const sandbox = { window: { GEEP_ART: {} } }
vm.runInNewContext(fs.readFileSync(R('shared', 'characters.js'), 'utf8'), sandbox)
function nightFor (id) {
  const d = new Date(2026, 11, 1)
  for (let i = 0; i < 60; i++, d.setDate(d.getDate() + 1)) {
    if (sandbox.window.GEEP_CAST.pick(d.toDateString()).id === id) return d
  }
  throw new Error(`no night for ${id}`)
}

function state (phase, minutesLeft, progress, char, extra = {}) {
  const night = nightFor(char)
  return {
    phase,
    calledOff: false,
    minutesLeft,
    secondsLeft: Math.round(minutesLeft * 60),
    ramp: Math.min(1, Math.max(0, (45 - minutesLeft) / 35)),
    progress,
    prepDone: phase === 'prepdone',
    snoozeUntil: 0,
    targetLabel: '23:00',
    source: 'weekly',
    demo: false,
    dayIndex: night.getDay(),
    dayStamp: night.toDateString(),
    blocking: false,
    ...extra
  }
}

const config = {
  weekly: {
    sun: { enabled: true, time: '23:00' },
    mon: { enabled: true, time: '23:00' },
    tue: { enabled: true, time: '23:00' },
    wed: { enabled: true, time: '23:00' },
    thu: { enabled: true, time: '23:00' },
    fri: { enabled: true, time: '00:30' },
    sat: { enabled: false, time: '00:30' }
  },
  exceptions: [{ date: '2026-12-31', enabled: true, time: '01:30', note: 'new year' }],
  options: {
    prepLead: 45, persistLead: 30, disruptLead: 20, peakLead: 10,
    snoozeMinutes: 5, giveUpAfter: 120, muteAudio: true, launchAtLogin: false
  }
}

let current = null
ipcMain.on('geep:ready', (e) => { if (current) e.sender.send('geep:state', current) })
ipcMain.handle('geep:get-config', () => config)
ipcMain.handle('geep:get-state', () => current)
ipcMain.handle('geep:save-config', () => config)
ipcMain.handle('geep:set-exceptions', () => config)
ipcMain.on('geep:action', () => {})

// [name, page, width, height, state, settle ms, extra css]
const SHOTS = [
  ['prep', 'nudge', 400, 340, state('prep', 41, 0.3, 'mochi'), 600, WALLPAPER],
  // the jitter tilts the card into its own window edges; hold it still for the photo
  ['persist', 'nudge', 600, 520, state('persist', 24, 0.6, 'mango'), 900, WALLPAPER + '.card.persist { animation: none !important }'],
  ['disrupt', 'overlay', 1280, 800, state('disrupt', 13, 0.7, 'cloudy'), 4500, WALLPAPER],
  ['peak', 'overlay', 1280, 800, state('peak', 4.2, 0.5, 'plum', { blocking: true }), 1500, ''],
  ['goodnight', 'overlay', 1280, 800, state('goodnight', 2, 0.8, 'custard', { blocking: true }), 1200, ''],
  ['settings', 'settings', 940, 760, state('idle', 187, 0, 'matcha'), 800, '::-webkit-scrollbar { display: none }']
]

app.dock?.hide()
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  // one window reused for every shot: recreating per shot makes loadFile flaky
  const win = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    useContentSize: true,
    width: 400,
    height: 340,
    enableLargerThanScreen: true,
    webPreferences: { offscreen: true, preload: PRELOAD }
  })
  win.webContents.setFrameRate(30)
  for (const [name, page, w, h, s, settle, css] of SHOTS) {
    win.setContentSize(w, h)
    current = s
    await win.loadFile(R(page, 'index.html'))
    if (css) await win.webContents.insertCSS(css)
    // keep the state ticking so time-driven bits (roamer, drifters, clock) run
    const start = Date.now()
    const timer = setInterval(() => {
      const t = (Date.now() - start) / 1000
      win.webContents.send('geep:state', { ...s, secondsLeft: s.secondsLeft - Math.floor(t) })
    }, 250)
    await new Promise((r) => setTimeout(r, settle))
    clearInterval(timer)
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h })
    fs.writeFileSync(path.join(OUT, `${name}.png`), img.toPNG())
    console.log(`  docs/screenshots/${name}.png ${img.getSize().width}x${img.getSize().height}`)
  }
  app.quit()
}).catch((err) => { console.error(err); app.exit(1) })
