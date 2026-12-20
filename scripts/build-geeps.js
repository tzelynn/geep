'use strict'
// Turns the hand-drawn Inkscape line art in assets/geeps/<mood>.svg into
// src/renderer/shared/geep-art.js -- one colourable SVG fragment per mood.
//
// The drawings are strokes only. This script keeps every stroke exactly as drawn
// (recoloured to the palette's ink) and builds fill layers underneath from the same
// geometry: crest lobes, body silhouette, eye whites, mouth, and mood details.
// Colours are left as {{tokens}} that characters.js fills from each geep's palette.
//
//   npm run geeps
//
// If you redraw a mood in Inkscape, keep the element ids below (Inkscape keeps them
// when you edit a path) or update ROLES to point at the new ones.
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const SRC = path.join(root, 'assets', 'geeps')
const OUT = path.join(root, 'src', 'renderer', 'shared', 'geep-art.js')

// which drawn element plays which part, per mood
const ROLES = {
  sweet: {
    dome: 'path7-7', eyes: ['path3-1', 'path3-1-7'], jaw: 'path6-97',
    crest: ['path9-2-1', 'path9-3', 'path10-0'], mouth: 'path35', tongue: true
  },
  shock: {
    dome: 'path7-7-9', eyes: ['path3-1-1', 'path3-1-7-5'], jaw: 'path6-97-5',
    crest: ['path9-2-1-2', 'path9-3-8', 'path10-0-9'], mouth: 'path8', tongue: true
  },
  sleepy: {
    dome: 'path7-5', eyes: ['path3-4', 'path3-8-2'], jaw: 'path6-9',
    crest: ['path9-2-5', 'path9-24', 'path10-8'], lids: ['path32', 'path32-7']
  },
  stern: {
    dome: 'path7-2', eyes: ['path3-48', 'path3-8-3'], jaw: 'path6-0',
    crest: ['path9-2-2', 'path9-5', 'path10-2'], flames: ['path1', 'path2']
  },
  feral: {
    dome: 'path7', eyes: ['path3', 'path3-8'], jaw: 'path6',
    crest: ['path9-2', 'path9', 'path10'], mouth: 'path4'
  }
}

// ---------- tiny svg reading ----------

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`))
  return m ? m[1] : null
}

function readSvg (file) {
  const text = fs.readFileSync(file, 'utf8')
  const layer = text.match(/<g[^>]*id="layer1"[^>]*>/)
  if (!layer) throw new Error(`${file}: no layer1 group`)
  const inner = text.slice(layer.index + layer[0].length).match(/<g[^>]*>/)
  const els = []
  for (const m of text.matchAll(/<(path|ellipse)\b([^>]*?)\/>/g)) {
    const tag = m[2]
    els.push({
      kind: m[1],
      id: attr(tag, 'id'),
      style: attr(tag, 'style') || '',
      d: attr(tag, 'd'),
      cx: +attr(tag, 'cx'), cy: +attr(tag, 'cy'), rx: +attr(tag, 'rx'), ry: +attr(tag, 'ry')
    })
  }
  return {
    outer: attr(layer[0], 'transform'),
    inner: attr(inner[0], 'transform'),
    els,
    byId: Object.fromEntries(els.map(e => [e.id, e]))
  }
}

// parse path data into absolute cubic segments, grouped by subpath.
// lines become degenerate cubics so everything downstream is one shape.
function parsePath (d) {
  const toks = d.match(/[a-df-zA-DF-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g)
  const subs = []
  let i = 0; let cmd = null; let cur = [0, 0]; let start = [0, 0]; let sub = null
  const num = () => +toks[i++]
  const line = (p) => { sub.segs.push({ p0: cur, c1: cur, c2: p, p1: p }); cur = p }
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++]
    const rel = cmd === cmd.toLowerCase()
    const o = rel ? cur : [0, 0]
    switch (cmd.toLowerCase()) {
      case 'm': {
        cur = [o[0] + num(), o[1] + num()]; start = cur
        sub = { start: cur, segs: [], closed: false }; subs.push(sub)
        cmd = rel ? 'l' : 'L' // implicit lineto after moveto
        break
      }
      case 'l': line([o[0] + num(), o[1] + num()]); break
      case 'h': line([(rel ? cur[0] : 0) + num(), cur[1]]); break
      case 'v': line([cur[0], (rel ? cur[1] : 0) + num()]); break
      case 'c': {
        const c1 = [o[0] + num(), o[1] + num()]
        const c2 = [o[0] + num(), o[1] + num()]
        const p1 = [o[0] + num(), o[1] + num()]
        sub.segs.push({ p0: cur, c1, c2, p1 }); cur = p1
        break
      }
      case 'z': sub.closed = true; cur = start; break
      default: throw new Error(`unsupported path command ${cmd} in ${d.slice(0, 40)}…`)
    }
  }
  return subs
}

const f = (n) => +n.toFixed(3)
const pt = (p) => `${f(p[0])} ${f(p[1])}`
const segsToD = (segs, close = true) =>
  `M${pt(segs[0].p0)}` + segs.map(s => `C${pt(s.c1)} ${pt(s.c2)} ${pt(s.p1)}`).join('') + (close ? 'Z' : '')
const reverse = (segs) => segs.slice().reverse().map(s => ({ p0: s.p1, c1: s.c2, c2: s.c1, p1: s.p0 }))
const lineSeg = (a, b) => ({ p0: a, c1: a, c2: b, p1: b })
const endOf = (sub) => sub.segs[sub.segs.length - 1].p1
const xs = (sub) => [sub.start[0], ...sub.segs.map(s => s.p1[0])]
const span = (sub) => Math.max(...xs(sub)) - Math.min(...xs(sub))
const meanX = (sub) => xs(sub).reduce((a, b) => a + b, 0) / xs(sub).length

// the jaw is drawn as three open strokes: a bottom curve and two cheek hooks.
// stitch them into one closed outline (right hook down, bottom across, left hook up).
function jawOutline (d) {
  const subs = parsePath(d)
  if (subs.length !== 3) throw new Error('jaw should have three subpaths')
  const bottom = subs.reduce((a, b) => span(a) > span(b) ? a : b)
  const [left, right] = subs.filter(s => s !== bottom).sort((a, b) => meanX(a) - meanX(b))
  // orient each piece so the outline runs clockwise from the right eye
  const down = (s) => s.start[1] < endOf(s)[1] ? s.segs : reverse(s.segs)
  const rightSegs = down(right)
  const bottomSegs = bottom.start[0] > endOf(bottom)[0] ? bottom.segs : reverse(bottom.segs)
  const leftSegs = reverse(down(left))
  const segs = [...rightSegs, lineSeg(endOf({ segs: rightSegs }), bottomSegs[0].p0), ...bottomSegs,
    lineSeg(endOf({ segs: bottomSegs }), leftSegs[0].p0), ...leftSegs]
  return { d: segsToD(segs), top: [leftSegs[leftSegs.length - 1].p1, rightSegs[0].p0] }
}

const ellipse = (e, extra = '') =>
  `<ellipse cx="${f(e.cx)}" cy="${f(e.cy)}" rx="${f(e.rx)}" ry="${f(e.ry)}"${extra}/>`
const shapeD = (e) => e.kind === 'ellipse'
  ? `M${f(e.cx - e.rx)} ${f(e.cy)}a${f(e.rx)} ${f(e.ry)} 0 1 0 ${f(2 * e.rx)} 0a${f(e.rx)} ${f(e.ry)} 0 1 0 ${f(-2 * e.rx)} 0Z`
  : e.d

// recolour the original strokes; drop inkscape-only noise
function strokeEl (e) {
  const style = e.style
    .replace(/stroke:#[0-9a-f]{6}/gi, 'stroke:{{ink}}')
    .replace(/fill:#[0-9a-f]{6}/gi, 'fill:{{ink}}')
    .replace(/;?opacity:1(?=;|$)/, '')
    .replace(/;?stroke-(opacity:1|dasharray:none)/g, '')
    .replace(/^;/, '')
  return e.kind === 'ellipse'
    ? ellipse(e, ` style="${style}"`)
    : `<path style="${style}" d="${e.d}"/>`
}

function build (mood) {
  const svg = readSvg(path.join(SRC, `${mood}.svg`))
  const role = ROLES[mood]
  const get = (id) => {
    const e = svg.byId[id]
    if (!e) throw new Error(`${mood}.svg: no element #${id} -- update ROLES in scripts/build-geeps.js`)
    return e
  }
  const used = new Set()
  const take = (id) => { used.add(id); return get(id) }

  const dome = parsePath(take(role.dome).d)[0]
  const domeEnds = [dome.start, endOf(dome)]
  const [eyeL, eyeR] = role.eyes.map(take).sort((a, b) => a.cx - b.cx)
  const jaw = jawOutline(take(role.jaw).d)
  const crest = role.crest.map(take)

  const sw = (e) => +(e.style.match(/stroke-width:([\d.]+)/) || [0, 2.6])[1]
  const lw = sw(get(role.dome))
  const out = []

  // crest lobes, closed along their base -- the body paints over the overlap
  out.push(`<g style="fill:{{crest}}">${crest.map(c => `<path d="${c.d} z"/>`).join('')}</g>`)

  // body silhouette = dome + face block between the eyes + jaw + both eyes
  const face = [domeEnds[0], domeEnds[1], jaw.top[1], jaw.top[0]].map(pt).join('L')
  const body = `<g id="{{uid}}-body">
<path d="${segsToD(dome.segs)}"/><path d="M${face}Z"/><path d="${jaw.d}"/>${ellipse(eyeL)}${ellipse(eyeR)}</g>`
  out.push(`<defs><clipPath id="{{uid}}-clip">${body.replace(/<\/?g[^>]*>/g, '')}</clipPath></defs>`)
  // a thin same-colour stroke hides the anti-aliasing seams where the pieces meet
  out.push(`<g style="fill:{{body}};stroke:{{body}};stroke-width:.6;stroke-linejoin:round">${body.replace(/ id="[^"]*"/, '')}</g>`)

  // a paler muzzle across the jaw, and a soft shine on the dome -- both clipped to the body
  const jawMid = (jaw.top[0][0] + jaw.top[1][0]) / 2
  const jawW = jaw.top[1][0] - jaw.top[0][0]
  const domeTop = Math.min(...dome.segs.map(s => s.p1[1]), ...dome.segs.map(s => s.c1[1]))
  const jawBottom = Math.max(...parsePath(jaw.d)[0].segs.map(s => s.p1[1]))
  out.push(`<g clip-path="url(#{{uid}}-clip)">
<ellipse cx="${f(jawMid)}" cy="${f(jawBottom + 1.5)}" rx="${f(jawW * 0.72)}" ry="${f((jawBottom - jaw.top[0][1]) * 0.95)}" style="fill:{{belly}}"/>
<ellipse cx="${f(jawMid - jawW * 0.17)}" cy="${f(domeTop + (eyeL.cy - domeTop) * 0.32)}" rx="${f(jawW * 0.13)}" ry="${f((eyeL.cy - domeTop) * 0.13)}" transform="rotate(-24 ${f(jawMid - jawW * 0.17)} ${f(domeTop + (eyeL.cy - domeTop) * 0.32)})" style="fill:#fff;opacity:.45"/>
</g>`)

  // cheeks sit just inside the jaw hooks
  if (mood !== 'stern' && mood !== 'feral') {
    const cy = (eyeL.cy + eyeL.ry + jawBottom) / 2 - 0.6
    out.push(`<g style="fill:{{cheek}};opacity:.75">${[eyeL, eyeR].map((e, k) =>
      `<ellipse cx="${f(e.cx + (k ? -1 : 1) * e.rx * 0.15)}" cy="${f(cy)}" rx="${f(e.rx * 0.42)}" ry="${f(e.ry * 0.3)}"/>`).join('')}</g>`)
  }

  // eye whites
  const eyeFill = role.flames ? '{{ember}}' : '{{eye}}'
  out.push(`<g style="fill:${eyeFill}">${ellipse(eyeL)}${ellipse(eyeR)}</g>`)

  // heavy lids: paint the body colour above the drawn lid line
  if (role.lids) {
    role.lids.map(take).forEach((lid, k) => {
      const e = [eyeL, eyeR][k]
      const s = parsePath(lid.d)[0]
      const ys = [s.start[1], ...s.segs.map(g => g.p1[1])]
      const lidY = Math.max(...ys)
      out.push(`<clipPath id="{{uid}}-eye${k}">${ellipse(e)}</clipPath>` +
        `<rect clip-path="url(#{{uid}}-eye${k})" x="${f(e.cx - e.rx - 1)}" y="${f(e.cy - e.ry - 1)}" width="${f(2 * e.rx + 2)}" height="${f(lidY - (e.cy - e.ry - 1))}" style="fill:{{lid}}"/>`)
    })
  }

  // flames in the eyes
  if (role.flames) {
    out.push(`<g style="fill:{{fire}}">${role.flames.map(take).map(e => `<path d="${e.d}"/>`).join('')}</g>`)
  }

  // open mouths get a dark inside and, when there's room, a tongue
  if (role.mouth) {
    const m = take(role.mouth)
    out.push(`<path d="${shapeD(m)}" style="fill:{{mouth}}"/>`)
    if (role.tongue) {
      const subs = m.kind === 'path' ? parsePath(m.d) : null
      const pts = subs[0].segs.flatMap(s => [s.p0, s.p1])
      const minX = Math.min(...pts.map(p => p[0])); const maxX = Math.max(...pts.map(p => p[0]))
      const maxY = Math.max(...pts.map(p => p[1]))
      out.push(`<clipPath id="{{uid}}-mouth"><path d="${m.d}"/></clipPath>` +
        `<ellipse clip-path="url(#{{uid}}-mouth)" cx="${f((minX + maxX) / 2 + 1)}" cy="${f(maxY + 0.5)}" rx="${f((maxX - minX) * 0.42)}" ry="${f((maxX - minX) * 0.3)}" style="fill:{{tongue}}"/>`)
    }
  }

  // every original stroke, in drawing order, on top
  out.push(svg.els.map(strokeEl).join('\n'))

  for (const e of svg.els) if (!used.has(e.id) && !/stroke:/.test(e.style)) console.warn(`${mood}: #${e.id} has no stroke and no role`)

  return `<g transform="${svg.outer}"><g transform="${svg.inner}">\n${out.join('\n')}\n</g></g>`
}

const moods = Object.keys(ROLES)
const art = Object.fromEntries(moods.map(m => [m, build(m)]))
const body = moods.map(m => `    ${m}: ${JSON.stringify(art[m])}`).join(',\n')
fs.writeFileSync(OUT, `/* generated by scripts/build-geeps.js from assets/geeps/*.svg -- do not edit by hand.
   each mood is an svg fragment in a 0 0 50 50 box with {{tokens}} for palette colours. */
(function (root) {
  root.GEEP_ART = {
${body}
  }
})(window)
`)
console.log(`wrote ${path.relative(root, OUT)} (${moods.join(', ')})`)
