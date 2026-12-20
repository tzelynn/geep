/* the geep cast: one hand-drawn species (see assets/geeps/*.svg, built into
   geep-art.js), six colourways. keep the shape: id, name, palette, and
   render(char, mood) -> svg string.

   colour system -- three complementary pairs spaced 60deg apart on the wheel
   (a hexadic scheme), all at roughly the same lightness and chroma so the set reads
   as one family. every geep wears its complement's body colour as its crest:

     mochi  pink   <-> matcha green
     mango  peach  <-> cloudy blue
     custard butter <-> plum violet

   per geep: belly is a pale tint of the body, lid a deeper shade, ink a near-black
   of the same hue (so the outlines feel warm, not printer black). */
(function (root) {
  const ART = root.GEEP_ART

  const SHARED = {
    eye: '#fffcf3',
    ember: '#ffe7a6', // stern: eyes glowing like coals
    fire: '#ff6a3d'
  }

  const CAST = [
    { id: 'mochi', name: 'Mochi', body: '#ff9ebb', belly: '#ffe2ec', crest: '#8edb9a', lid: '#f07aa0', ink: '#3e1626', cheek: '#ff6b98', tongue: '#e0456f' },
    { id: 'matcha', name: 'Matcha', body: '#8edb9a', belly: '#e1f7e2', crest: '#ff9ebb', lid: '#6bc27c', ink: '#133524', cheek: '#ff8fa8', tongue: '#ff7088' },
    { id: 'mango', name: 'Mango', body: '#ffb36b', belly: '#ffebd2', crest: '#7cc4f2', lid: '#f0944a', ink: '#42210a', cheek: '#ff7d6b', tongue: '#ff6f7d' },
    { id: 'cloudy', name: 'Cloudy', body: '#7cc4f2', belly: '#def0fc', crest: '#ffb36b', lid: '#56a6dd', ink: '#0f2c44', cheek: '#ff9aae', tongue: '#ff7388' },
    { id: 'custard', name: 'Custard', body: '#f7d660', belly: '#fff5cd', crest: '#b9a0ff', lid: '#e2b934', ink: '#3a2c06', cheek: '#ff9b78', tongue: '#ff7186' },
    { id: 'plum', name: 'Plum', body: '#b9a0ff', belly: '#eee7ff', crest: '#f7d660', lid: '#987bf0', ink: '#24154a', cheek: '#ff8fc4', tongue: '#ff6f95' }
  ].map((c) => ({ ...c, mouth: c.ink }))

  // a few mood props drawn in the same 50x50 space as the art
  function extras (mood, c) {
    if (mood === 'sleepy') {
      return `<g fill="${c.ink}" font-family="ui-rounded, 'SF Pro Rounded', system-ui" font-weight="900" opacity=".7">
        <text x="40" y="5" font-size="7">z</text><text x="46" y="-1" font-size="5">z</text></g>`
    }
    if (mood === 'feral') {
      // a little anger mark, top right
      return `<g transform="translate(44 3)" stroke="${SHARED.fire}" stroke-width="1.6" stroke-linecap="round" fill="none">
        <path d="M-3 -1 q2 0 2 -2"/><path d="M1 -3 q0 2 2 2"/><path d="M3 1 q-2 0 -2 2"/><path d="M-1 3 q0 -2 -2 -2"/></g>`
    }
    if (mood === 'shock') {
      return `<g stroke="${c.ink}" stroke-width="1.3" stroke-linecap="round" opacity=".75">
        <path d="M3 4 l2.5 3"/><path d="M0.5 9 l3.2 1.2"/><path d="M47 4 l-2.5 3"/><path d="M49.5 9 l-3.2 1.2"/></g>`
    }
    return ''
  }

  let uid = 0
  function render (char, mood = 'sweet') {
    const id = `geep${++uid}` // clip-path ids must be unique per inline svg
    const colours = { ...SHARED, ...char, uid: id }
    const art = (ART[mood] || ART.sweet).replace(/\{\{(\w+)\}\}/g, (_, k) => colours[k])
    return `<svg viewBox="-3 -6 56 60" xmlns="http://www.w3.org/2000/svg" class="geep-char" aria-hidden="true">
      <ellipse class="geep-ground" cx="25" cy="50.5" rx="18" ry="2.2" fill="#000" opacity=".14"/>
      ${art}
      ${extras(mood, char)}
    </svg>`
  }

  // one character per night, rotating -- so no two evenings feel the same
  function pick (stamp) {
    const key = String(stamp || new Date().toDateString())
    let h = 0
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
    return CAST[h % CAST.length]
  }

  // dress the page in tonight's colours: theme.css reads these --geep-* vars
  function dress (char, node = document.documentElement) {
    if (node.dataset.geep === char.id) return
    node.dataset.geep = char.id
    for (const k of ['body', 'belly', 'crest', 'lid', 'ink']) node.style.setProperty(`--geep-${k}`, char[k])
  }

  root.GEEP_CAST = { CAST, render, pick, dress }
})(window)
