'use strict'
// Renders the tray + app icons from the real geep art (src/renderer/shared/geep-art.js)
// in an offscreen Electron window, so the icons always match the drawings.
//
//   npm run icons        (runs under electron, not plain node)
const fs = require('fs')
const path = require('path')
const { app, BrowserWindow } = require('electron')

const root = path.join(__dirname, '..')
const shared = path.join(root, 'src', 'renderer', 'shared')
const read = (f) => fs.readFileSync(path.join(shared, f), 'utf8')

// a bare geep, tight to the art -- no ground shadow or mood props
function geepSvg (mood, colours, size) {
  return `(() => {
    const c = ${JSON.stringify(colours)}
    const art = GEEP_ART.${mood}.replace(/\\{\\{(\\w+)\\}\\}/g, (_, k) => c[k] || c.uid)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.5 -1.5 53 53" width="${size}" height="${size}">' + art + '</svg>'
  })()`
}

// macOS template image: black + alpha only, the OS tints it for light/dark menu bars.
// the silhouette is solid; eyes and mouth are punched out, pupils stay.
const HOLE = '#000'
const SOLID = '#fff'
const templateColours = {
  uid: 'tpl',
  body: SOLID, belly: SOLID, crest: SOLID, lid: SOLID, ink: SOLID, cheek: SOLID,
  eye: HOLE, ember: HOLE, fire: SOLID, mouth: HOLE, tongue: HOLE
}

function trayPage (size) {
  return `<body style="margin:0;background:transparent">
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${size}" height="${size}">
        <g id="slot"></g></mask></defs>
      <rect width="${size}" height="${size}" fill="#000" mask="url(#m)"/>
    </svg>
    <script>${read('geep-art.js')}</script>
    <script>document.getElementById('slot').outerHTML = ${geepSvg('sweet', templateColours, size)}</script>
  </body>`
}

function appIconPage (size, withBackground) {
  const vars = `<script>${read('geep-art.js')}</script><script>${read('characters.js')}</script>`
  const stars = [[22, 20, 1.6], [78, 16, 1.2], [84, 34, 0.9], [15, 38, 0.8], [68, 8, 0.9]]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffcf3" opacity=".8"/>`).join('')
  return `<body style="margin:0;background:transparent;width:${size}px;height:${size}px;overflow:hidden">
    ${withBackground
      ? `<div style="position:absolute;inset:${size * 0.098}px;border-radius:${size * 0.18}px;overflow:hidden;
          background:radial-gradient(120% 95% at 50% 18%, #4b3278 0%, #2a1a4d 55%, #170e2c 100%);
          box-shadow:0 ${size * 0.012}px ${size * 0.03}px rgba(0,0,0,.35)">
          <svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%">${stars}
            <ellipse cx="50" cy="86" rx="31" ry="4.5" fill="#000" opacity=".28"/></svg>
          <div id="g" style="position:absolute;left:14%;right:14%;top:17%;bottom:11%"></div></div>`
      : '<div id="g" style="position:absolute;inset:0"></div>'}
    ${vars}
    <script>
      const mochi = GEEP_CAST.CAST.find(c => c.id === 'mochi')
      document.getElementById('g').innerHTML = ${geepSvg('sweet', '__MOCHI__', '100%')}
    </script>
  </body>`.replace('"__MOCHI__"', "Object.assign({ uid: 'icon', eye: '#fffcf3' }, mochi)")
}

async function shoot (win, html, size, out) {
  win.setContentSize(size, size)
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  await new Promise(r => setTimeout(r, 150))
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size })
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, img.toPNG())
  console.log(`  ${path.relative(root, out)} ${img.getSize().width}px`)
}

app.dock?.hide()
app.whenReady().then(async () => {
  // one window reused for every shot: recreating per shot makes loadFile/URL flaky
  const win = new BrowserWindow({
    show: false, frame: false, transparent: true, useContentSize: true,
    width: 64, height: 64, enableLargerThanScreen: true,
    webPreferences: { offscreen: true }
  })
  win.webContents.setFrameRate(10)
  await shoot(win, trayPage(22), 22, path.join(root, 'assets', 'trayTemplate.png'))
  await shoot(win, trayPage(44), 44, path.join(root, 'assets', 'trayTemplate@2x.png'))
  await shoot(win, appIconPage(256, false), 256, path.join(root, 'assets', 'geep.png'))
  await shoot(win, appIconPage(1024, true), 1024, path.join(root, 'build', 'icon.png'))
  console.log('icons written')
  app.quit()
}).catch((err) => { console.error(err); app.exit(1) })
