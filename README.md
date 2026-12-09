# 🎥 Balls of Neon

Make the neon football data-videos from the reference set — **for any two clubs** — and export them at full quality.

Pick two teams → the app pulls every real meeting from open data → renders a 1080×1920 animated video → download the mp4.

---

## Quick start

```bash
npm install
npm run ingest     # build the match index from openfootball (~2 s)
npm start          # http://localhost:3000
```

The music bed generates itself on first boot. That's it.

**Requirements:** Node 18+ and `ffmpeg`. The resolver looks for `FFMPEG_PATH`, then `bin/ffmpeg`, then the
`ffmpeg-static` package, then imageio-ffmpeg, then `ffmpeg` on `PATH`.

Don't want the UI? Render from the shell:

```bash
npm run render -- "Arsenal" "Man City" --preset standard --bg midnight \
  --question "DID YOU GUESS IT?" --out arsenal-city.mp4
```

---

## What it makes

**Head-to-head counter** — the first format shipped (reference videos v01 / v03).

| Beat | What happens |
|---|---|
| 0.0–1.3 s | crests slide in, "EVERY ARSENAL vs MAN CITY GAME" stamps down |
| 1.3–27 s | counters climb while match chips stream into **win / draw / win** columns |
| 27–29 s | biggest-win cards fly in, counters settle |
| 29–37 s | result card: record, verdict, goal split, longest run, comment prompt |

Length adapts to the fixture count (16 s minimum, 50 s maximum).

---

## Quality

Exports are rendered frame-by-frame at final resolution and encoded with libx264 —
not screen-recorded, not upscaled.

| Preset | Resolution | Encoder | Typical 37 s render |
|---|---|---|---|
| `draft` | 540×960 | CRF 28, veryfast | ~18 s |
| `standard` | **1080×1920** | CRF 16, medium | ~59 s |
| `platform` | 1080×1920 | CRF 18 + faststart | ~55 s |
| `master` | **2160×3840 (4K)** | CRF 15, medium | ~4 min |

Audio is looped and normalised to **−14 LUFS / −1 dBTP**, the streaming platform target.

Three things are deliberately enforced by the design system, because the reference
set failed at all three:

- **Safe box.** All content sits between 12 % and 80 % of height — never under the
  notch, the caption, or the like rail.
- **Legible type.** Minimum 24 px at 1080×1920 (the reference chips were 2–13 px).
- **Consistent loudness.** One target for every video (the reference set varied by 14 LU).

---

## Data

[openfootball/england](https://github.com/openfootball/england) — **public domain (CC0)**.

- 27 seasons, 2000-01 → 2026-27
- 20,553 matches, 65 clubs (Premier League + Championship)
- 380 matches per completed PL season, parsed into a flat index at `data/matches.json`

Every scoreline in every video is a real result. Nothing is invented.

**Crests are never fetched or bundled** — they are trademarked. Each club renders as a
colour-coded neon monogram from `lib/clubs.js`, keyed to the club's real colours.

---

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | ffmpeg version, data summary, presets |
| `GET` | `/api/teams?q=` | search clubs (name, short name, code, nickname) |
| `GET` | `/api/h2h?a=&b=` | computed head-to-head record |
| `GET` | `/api/frame?a=&b=&t=&bg=` | one PNG frame (the live preview) |
| `POST` | `/api/render` | start a render → `{ id }` |
| `GET` | `/api/render/:id` | poll progress → `{ state, progress, result }` |
| `POST` | `/api/render-sync` | blocking render (scripts/tests) |

Team names are forgiving: `"Arsenal"`, `"ARS"`, `"Spurs"`, `"Man U"` and `"Wolves"` all resolve.

---

## Project layout

```
server.js              express app + API
lib/
  ingest.js            openfootball → data/matches.json
  stats.js             head-to-head engine (records, streaks, series)
  clubs.js             colours, codes, display names, nicknames
  theme.js             design system (grid, type scale, palettes, easing)
  draw.js              canvas primitives (cards, neon glow, crests, counters)
  render.js            canvas → ffmpeg pipeline + quality presets + audio mux
  ffmpeg.js            portable ffmpeg resolution
templates/
  h2h-counter.js       the head-to-head video
scripts/
  make_audio.js        procedural music bed (no third-party track)
  render-cli.js        command-line renderer
  stills.js            frame samples for visual QA
public/index.html      the app
docs/APP_PLAN.md       architecture, roadmap, and the analysis behind it
analysis/REPORT.md     breakdown of the 8 reference videos
```

---

## Adding a format

A template is one file exporting `META`, `duration(stats)` and `draw(ctx, t, stats, opts)`.
Register it in `server.js`'s `TEMPLATES` map and it appears in the API automatically.

The data layer already produces what the other reference formats need — `stats.chips`,
`stats.series`, `stats.seasons`, per-club goals and streaks — so a bar race or a ranking
reveal is a new drawing file, not a new engine.

---

## Licence

App code: yours. Data: public domain (CC0), credit openfootball.
Fonts: Montserrat, SIL Open Font License (`fonts/OFL-Montserrat.txt`).
Music: generated procedurally in `scripts/make_audio.js` — no third-party rights.
