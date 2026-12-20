<p align="center"><img src="build/icon.png" width="160" alt="geep app icon"></p>

# geep

a cute desktop gremlin that nags you into bed, and gets less cute the longer you ignore it.

macOS menu-bar app (Electron). This is the **MVP** — the shape of the thing, meant to be
installed and lived with for a few nights before we refine it.

## install

```bash
npm install          # pulls electron
npm run dist         # builds release/mac-arm64/geep.app
open release/mac-arm64  # then drag geep.app into /Applications
```

The build is unsigned, so the first launch needs a right-click → **Open** (or
System Settings → Privacy & Security → *Open Anyway*).

Or just run it from source while you're poking at it:

```bash
npm start            # normal run, follows your real schedule
npm run demo         # starts a fast-forwarded evening immediately
```

## how the evening goes

| when | what geep does |
| --- | --- |
| T‑45m | a small card visits the corner every few minutes: brush teeth, fill water bottle, etc. **done ✓** or **5 more mins** |
| T‑30m | if prep isn't marked done, the card becomes sticky — no snooze, it grows, wobbles and starts wandering around the screen |
| T‑20m | screen disruption: a glow in tonight's geep colour creeps in from the edges, geep stickers drift across, a nag card hops around, audio gets muted, and clicks get swallowed in bursts that grow longer and more frequent |
| T‑10m | full takeover on **every** display, above fullscreen apps and the menu bar. Clicks are gone, audio stays muted, a countdown runs past zero. The only ways out are *okay, goodnight* or quitting geep |

<table>
  <tr>
    <td align="center" width="40%"><img src="docs/screenshots/prep.png" alt="T-45m: a small card in the corner asks you to brush your teeth"><br><sub><b>T‑45m</b> · a polite visit</sub></td>
    <td align="center" width="60%"><img src="docs/screenshots/persist.png" alt="T-30m: a bigger, angrier sticky card that only offers a done button"><br><sub><b>T‑30m</b> · sticky, growing, no snooze</sub></td>
  </tr>
</table>

![T-20m: a nag card hops around the desktop while geep stickers drift across](docs/screenshots/disrupt.png)
<p align="center"><sub><b>T‑20m</b> · the glow creeps in, stickers drift, the nag card won't sit still</sub></p>

![T-10m: the full-screen takeover with a countdown](docs/screenshots/peak.png)
<p align="center"><sub><b>T‑10m</b> · takeover on every display</sub></p>

![after pressing goodnight: a calm sleepy screen](docs/screenshots/goodnight.png)
<p align="center"><sub><b>okay, goodnight</b> · calm screen, offers to turn the display off</sub></p>

Marking prep done skips the T‑30m sticky stage. It does **not** skip the log-off
stages — those are unconditional.

## escape hatches

- **⌘G** — calls off tonight entirely (global, works during the takeover)
- **hold to quit geep** — 1.5s hold button on the takeover screen
- tray menu → *Call it off for tonight* / *Quit geep*
- ⌘Q also still works

## testing it without waiting for midnight

Tray icon → **Test drive**, or the same buttons in settings:

- *full run* — the whole 45 minutes compressed into ~90 seconds
- *sticky panel* / *disruption* / *peak takeover* — drop straight into one stage
- *stop test* — back to the real schedule

`npm run demo` does the full run at launch. `GEEP_DEMO_FROM=20 GEEP_DEMO_SPEED=8 npm run demo`
starts wherever you like.

## schedule

<img src="docs/screenshots/settings.png" width="560" alt="settings window with a bedtime per weekday">

Set a bedtime per weekday in settings (tray → *Settings & schedule…*). Times before
04:00 belong to the night before — 00:30 on friday means friday night, not friday morning.

Exceptions are one-off overrides for a specific date: give it a different time, or
switch it off to skip that night. The weekly schedule underneath stays untouched.

Config lives at `~/Library/Application Support/geep/config.json`.

## characters

One hand-drawn geep, five moods (`sweet`, `sleepy`, `stern`, `feral`, `shock`) that
track how annoyed it is, in six colourways: Mochi, Matcha, Mango, Cloudy, Custard and
Plum. One is picked per night from the date, and the whole UI (buttons, glow, takeover
backdrop) dresses in that night's colours.

The palette is three complementary pairs spaced evenly round the colour wheel
(pink/green, peach/blue, butter/violet) at matching lightness, and each geep wears its
opposite's body colour as its crest.

The art lives in `assets/geeps/<mood>.svg` as plain Inkscape line drawings. Edit them
there, then:

```bash
npm run geeps   # rebuild src/renderer/shared/geep-art.js (fills are generated under your strokes)
npm run icons   # re-render the tray + app icons from the art
npm run screenshots  # re-render the README screenshots (offscreen, nothing takes over your screen)
```

Palettes are in `src/renderer/shared/characters.js`.

## layout

```
src/main/       config · schedule maths · phase engine · window choreography · macOS bits
src/preload/    the small bridge the renderers see as window.geep
src/renderer/   nudge card · fullscreen overlay · settings
  shared/       characters, copy bank, theme
assets/geeps/   source line art, one svg per mood
scripts/        geep art builder · icon + screenshot renderers (offscreen electron)
docs/           README screenshots
```

The phase engine (`src/main/engine.js`) is the heart: it turns "minutes until bedtime"
into a phase, and everything else just reacts to that.

## known rough edges (MVP)

- placeholder copy
- muting uses the system volume; it unmutes when geep stops or you quit
- *turn the screen off* uses `pmset displaysleepnow`
- no stats/streaks yet, no sounds yet
