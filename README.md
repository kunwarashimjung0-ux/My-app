# 🎥 Balls of Neon

Make the neon football data-videos from the reference set — **for any two clubs** — and export them at full quality.

Pick two teams → the app pulls every real meeting from open data → renders a 1080×1920 animated video → download the mp4.

---

## Quick start

```bash
git clone <your-repo-url> balls-of-neon
cd balls-of-neon
npm install
npm start
```

Open **http://localhost:3000**.

That's the whole setup. `npm install` pulls two packages (`@napi-rs/canvas` and `express`);
the match data and fonts are already committed; the music bed generates itself on first boot.

### The one external requirement: ffmpeg

Rendering needs **ffmpeg**. It's found automatically, in this order:

1. `FFMPEG_PATH` environment variable
2. a binary at `bin/ffmpeg` inside the project
3. `node_modules/ffmpeg-static` (installed as an optional dependency)
4. the `imageio-ffmpeg` Python package
5. `ffmpeg` on your `PATH`

Install it whichever way suits you:

| Platform | Command |
|---|---|
| macOS | `brew install ffmpeg` |
| Debian / Ubuntu | `sudo apt install ffmpeg` |
| Windows | `winget install Gyan.FFmpeg`, or download from ffmpeg.org |
| No package manager | drop a static build at `bin/ffmpeg` and `chmod +x` it |

Then confirm everything is in place:

```bash
npm run doctor
```

It checks node, dependencies, ffmpeg, fonts, match data and write access, and prints the exact
fix for anything missing. If that comes back clean, `npm start` will work.

### If you cloned without the data

`data/matches.json` is committed, so you normally don't need this. To rebuild it from source
(public-domain openfootball fixtures on GitHub):

```bash
npm run ingest
```

### Common snags

| Symptom | Cause / fix |
|---|---|
| Page loads but rendering fails instantly | ffmpeg missing — run `npm run doctor` |
| `EADDRINUSE :3000` | something else is on that port — `PORT=4000 npm start` |
| Blurry text in the exported video | you exported `draft`; pick **1080×1920** or **Master 4K** |
| Render is slow | 4K masters take ~4 min for a 40 s video; `draft` takes ~18 s |
| Uploads rejected | images must be PNG/JPG/WebP/SVG and under 12 MB |
| Want it on your phone | `PORT=3000 npm start`, then visit your machine's LAN IP — it binds `0.0.0.0` |

### Render from the terminal instead

```bash
npm run render -- "Arsenal" "Man City" --preset standard --out arsenal-city.mp4
```

---

## Uploads — crests and player photos

Real crests and faces are what make the video look like a broadcast package rather than a
generated board. Both are uploaded in the app, handled once at upload time, and cached as
decoded images for the render.

**Crests** (per club). PNG, JPG, WebP or SVG, up to 12 MB. The upload is handled so a
downloaded logo behaves like a designed one:

| Step | Why |
|---|---|
| flood-fill the plain background | logos off the web arrive on a white box; left alone it becomes a white blob inside the ring |
| trim the empty margin | crest files are usually padded across a wide canvas, which would shrink the art to the middle third |
| fit, don't crop | crests are taller than wide — a square centre-crop slices the bottom off a shield or the crown off a badge |
| supersample to 320×320, light sharpen | keeps the edges crisp at ring size and on 4K |

The result is drawn inside the club badge so both light and dark crests read against the
neon background. Drop them on the two crest slots, or drag and drop onto the box. If the
background fill isn't confident, the original is kept rather than mangled.

Each upload also records **which club it belongs to**, so a video with more than two clubs
can badge the right ones — that is what makes logos work in *last to stay*, which has 46.
The app sends the club with the upload; the CLI takes `--crest-a-club "Arsenal"`. A crest
bound to a club by name always wins over a generic slot, so uploading Arsenal's logo can
never end up on whoever happens to be in slot A.

Every club is drawn as a **badge**: a football inside a neon arc ring with a gap and two
bright end caps, in the club's own colour. That is what shows before a logo is uploaded —
no coloured initials, no empty circles. Upload a crest and the logo takes the ball's place
inside the same ring, at the same size, so a video never changes shape between a badged and
an unbadged club.

![Club badge: a drawn football in the neon ring, replaced by an uploaded crest](media/badge-proof.png)

This applies everywhere a club appears: the head-to-head header, club journey, match deep
dive, the all-time race champion card, the season recap and all 46 rings in *last to stay*.
Because each upload records its club, a logo lands on that club's badge and nowhere else —
the other 45 balls stay balls. Without a club, the two slots fall back to the winner and
runner-up in *last to stay* (the preview labels both).

**Player photos** (per club, optional). Upload a face and the app produces three files:

| Variant | Used for |
|---|---|
| `cut` | background removed — the player stands on the neon background in the spotlight beat |
| `raw` | original framing — the fallback when no clean background was found |
| `head` | circular crop, used for the small credit avatar |

Background removal is a conservative flood fill from the frame edges, keyed on the
*dominant* border colour rather than the average (an average smears a white wall and a dark
shirt into a colour that matches neither). If the border isn't mostly one colour — a pitch,
a crowd, a busy portrait — it skips the cutout and uses `raw`, so a bad photo can't turn
into a mangled one.

Adding a player also adds a **2.6 s spotlight beat** after the intro, where the cutout stands
under a coloured light pool with the player's name and number, and a credit chip with their
avatar appears in the live scene. Uploads are local to the app; nothing is sent anywhere.

CLI equivalents:

```bash
npm run render -- "Arsenal" "Man City" \
  --crest-a arsenal.png --crest-a-club "Arsenal" \
  --crest-b city.png --crest-b-club "Man City" \
  --player-a haaland.jpg --name-a "Erling Haaland" --num-a 9 \
  --preset master --out arsenal-city.mp4
```

---

## What it makes

Eight formats, all reusable from the app:

**Head-to-head counter** — the first format shipped (reference videos v01 / v03).

| Beat | What happens |
|---|---|
| 0.0–1.3 s | crests slide in, "EVERY ARSENAL vs MAN CITY GAME" stamps down |
| 1.3–3.9 s | *(only with a player uploaded)* spotlight beat — cutout, name, number |
| 1.3–27 s | counters climb while match chips stream into **win / draw / win** columns |
| 27–29 s | biggest-win cards fly in, counters settle |
| 29–37 s | result card: record, verdict, goal split, longest run, comment prompt |

Length adapts to the fixture count (16 s minimum, 50 s maximum).

**Club journey** — one club across every season, as a line through the league ladder.

**All-time race** — every club in the chosen competition racing up the all-time table, twelve bars on
screen (46 in the Premier League, 127 in the Champions League).

**Record breakers** — the biggest thrashings, the nine-goal games, the wildest scores.

**One match** — any meeting, told through the context that is actually knowable: where each
club finished, the reverse fixture, the record either side, how rare the score was.

**Goal race** — two clubs' goal totals climbing together, with the win-draw-loss ladder and every
scoreline streaming past. This is the v08 format, but honest about its window: the reference claims
446 v 442 over roughly a century, and openfootball has **no Spanish football before 2012-13**, so an
El Clásico goal race is 2012–2026 (28 meetings, 43 v 56) and says so on screen.

**Country maze** *(reference v07)* — every nation that has played, as a field of 187 flags, filling
worst-first while the leaders stay withheld. The reference was "194 nations as flags/particles"; the
archive has **38,005 internationals from 1872 to 2026**, and 187 nations have played at least a
century of matches, so the grid is exactly 17 x 11 and every tile is a real country. Flags are drawn
as flat geometry: there is no colour emoji font in the render environment, so a flag emoji comes out
as a tofu box (verified by rendering one). It ends on an honest tie — **Brazil and Germany, 583 wins
each** — rather than picking a winner the record does not support.

```bash
npm run render -- --template country-maze
# 34 s · 187 nations · 38,005 matches · 1872-2026
```

**Season recap** — one whole season in four beats, at 34 s.

**Last to stay** — the whole field eliminated to one, by seasons or by points.

**Most beaten** *(reference v05)* — one club's most-beaten opponents as a ladder that
unlocks from the bottom up, nine rows at a time. Each row carries its full W/D/L record.
The leader is deliberately withheld: its number counts to the last digit, then a
"who is #1? check the pinned comment" bar takes its place — the one format that ends on a
question rather than an answer. Everything below the top nine is grouped by win band
(20+, 10–20, once or twice) so forty-five opponents stay readable.

```bash
npm run render -- "Arsenal" --template most-beaten
# 21 s · 550 wins over 45 opponents · leader withheld
```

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

Six [openfootball](https://github.com/openfootball) repositories — **public domain (CC0)** — parsed
into one flat index at `data/matches.json`:

| Competition | id | Source | From | Matches |
|---|---|---|---|---|
| Premier League | `pl` | `openfootball/england` | 2000-01 | 9,500 |
| Championship | `champ` | `openfootball/england` | 2000-01 | 11,053 |
| La Liga | `liga` | `openfootball/espana` | 2012-13 | 3,489 |
| La Liga 2 | `liga2` | `openfootball/espana` | 2012-13 | 4,280 |
| Serie A | `seriea` | `openfootball/italy` | 2013-14 | 3,090 |
| Bundesliga | `bundesliga` | `openfootball/deutschland` | 2010-11 | 3,402 |
| Ligue 1 | `ligue1` | `openfootball/europe` (`france/`) | 2014-15 | 3,976 |
| Champions League | `ucl` | `openfootball/champions-league` | 2011-12 | 1,997 |

**40,787 matches, 331 clubs, 27 seasons (2000-01 → 2026-27).** Every scoreline in every video is a
real result. Nothing is invented.

### What each competition means for the video types

- **Coverage is uneven, and the app says so.** Upstream starts each league at a different year, so a
  La Liga "all-time" race covers 10 seasons while the Premier League covers 25. The competition
  picker shows each league's real season and match count before you render.
- **Cups are not leagues.** The Champions League is a group stage plus knockout rounds, so there is
  no round-robin completeness rule and no league table to win — a club's European Cup count is the
  number of **finals won**. Shootout wins are recorded (`pens: 1`) so a penalty win is a trophy but
  never a match win.
- **A club's journey follows its pyramid.** Asking for Leicester City's Premier League journey
  includes its Championship seasons, because that is how a promotion becomes visible. The same holds
  for La Liga / La Liga 2.
- **Everything defaults to the Premier League.** `comp` is an explicit parameter on every endpoint;
  omit it and nothing about the existing English behaviour changes.

Regenerate with `npm run ingest` (fetching the six repos is cached under `data/cache/`).

****Crests are never fetched or bundled** — they are trademarked. By default each club renders as a
colour-coded neon monogram from `lib/clubs.js`, keyed to the club's real colours. If you want a
real crest in a video, upload it: the app only ever uses images *you* provide.

---

## Running it with no computer at all

The fastest path for a phone is **not** to run the app on the phone — it is to
let GitHub run it. `.github/workflows/render.yml` renders the video on GitHub's
machines and hands you the mp4:

1. Merge this branch into `main` (workflow buttons only appear on the default
   branch), then open the repo → **Actions → Render video → Run workflow**.
2. Type the two clubs, pick quality, tap **Run workflow**. About a minute later
   the run's **Artifacts** section has your mp4.

Verified on a real GitHub runner: green in **44 s**, 1,045,908-byte mp4. Free
and unmetered on a public repo. Also available: `Dockerfile` for Render/Railway/
Fly/VPS hosting, so you get a normal web link on your phone.

Full comparison of the five options, with costs and caveats:
**[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Running it on an Android phone

The whole app — renderer included — runs on Android in Termux. `@napi-rs/canvas` ships a
**prebuilt android-arm64 binary** that links against Android's own Bionic libc, so nothing has
to be compiled. It needs **arm64** (any phone from the last several years).

**Setup, from the Termux app:**

```bash
pkg install git
git clone -b arena/4157edb0-my-app <your-repo-url> balls-of-neon
cd balls-of-neon
bash scripts/termux-setup.sh
```

That script installs `nodejs-lts`, `ffmpeg` and `git`, installs the dependencies, verifies the
native canvas binary loads, and runs the doctor. Then:

```bash
npm start
```

Open **http://localhost:3000** in your phone's browser.

When the phone sees a mobile browser it preselects the **Mobile** preset automatically. That
matters: a 1080p RGBA frame is 8.3 MB, and encoding 1080 on a phone takes several minutes and a
lot of battery.

| Preset | On this sandbox CPU | Expect on a mid-range phone |
|---|---|---|
| Mobile 360×640 | 8.6 s | ~1 min |
| Draft 540×960 | 16 s | ~2 min |
| Standard 1080×1920 | 55 s | ~6–10 min |

**Three Android-specific things that will bite you:**

1. **Install Termux from F-Droid**, not Google Play — the Play Store build is discontinued and
   its package mirrors are broken.
2. **Android kills background processes.** If you switch away from Termux mid-render, Android 12+
   may stop it (you'll see `[Process completed (signal 9)]`). Keep Termux in the foreground, or
   run `pkg install termux-api` and `termux-wake-lock` first.
3. **Saving the video.** Renders land in `media/`. To get them into your gallery:

   ```bash
   termux-setup-storage
   cp media/*.mp4 ~/storage/shared/Movies/
   ```

**If your phone is 32-bit**, or you'd rather not install a terminal, the alternative is to run
the app on any computer once and use it from your phone's browser over the same Wi-Fi
(`npm start` binds `0.0.0.0`, so `http://<computer-ip>:3000` works).

---

## Testing

```bash
npm start &            # the app must be running
npm run test:api       # 15 checks, ~1s — routes, stats, uploads, errors
npm test               # 31 checks, ~20s — drives the real UI end to end
```

`npm test` is a **browser test**: it loads the real `index.html` from the server, executes the
real inline script, lets every request hit the real API, and fires real DOM events — typing,
arrow keys, Enter, clicks, drag-and-drop, scrubbing, and a full render through the button.
It asserts on the resulting DOM state (which club got picked, whether the progress bar
appeared, whether the download link points at a real file).

**Why jsdom and not Chromium.** A real headless browser was the first choice, but this
sandbox can't install one: Playwright and Remotion fetch their binaries from CDNs that aren't
reachable, and `apt` mirrors are blocked too, so Chromium's shared libraries (`libnss3`,
`libgbm`, …) can't be installed either. jsdom runs the page's JavaScript in Node instead.

**What that means for coverage** — and this is the honest limit:

| Verified by `npm test` | Not verifiable with jsdom |
|---|---|
| every click/keyboard/drag handler | actual pixel rendering (covered by still-frame tests) |
| every fetch the UI makes, and its payload | CSS layout, overlap, safe areas |
| state transitions and class toggles | `<img>` / `<video>` decoding |
| the render request → poll → download flow | animation smoothness |

So layout and visual regressions are still caught the other way: by rendering frames to PNG
at full resolution and looking at them. The two together cover what a browser would tell you.

---

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | ffmpeg version, data summary, competitions, presets |
| `GET` | `/api/teams?q=&comp=` | search clubs (name, short name, code, nickname) |
| `GET` | `/api/h2h?a=&b=` | computed head-to-head record |
| `GET` | `/api/frame?a=&b=&t=&bg=` | one PNG frame (the live preview) |
| `POST` | `/api/upload/crest` | raw image body → normalised crest |
| `POST` | `/api/upload/player` | raw image body → `{url, cutUrl, headUrl}` |
| `DELETE` | `/api/upload/:id` | remove an upload |
| `POST` | `/api/render` | start a render → `{ id }` |
| `GET` | `/api/render/:id` | poll progress → `{ state, progress, result }` |

Every data endpoint takes an optional **`comp`** — one of `pl`, `champ`, `liga`, `liga2`, `seriea`,
`bundesliga`, `ligue1`, `ucl`. It defaults to `pl`, so existing calls behave exactly as before.
`GET /api/preview?template=alltime-race&comp=ucl` is a Champions League video; the reply echoes the
`comp` it was built for. `/api/teams?comp=liga` narrows the club list to La Liga. Unknown ids fall
back to `pl` rather than guessing.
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
  images.js            crest/player upload pipeline (crop, cutout, head crop)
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
