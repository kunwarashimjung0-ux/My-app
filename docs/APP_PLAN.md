# Balls of Neon — App Plan

> Make the football data-videos from the reference set for **any two teams**, in a few taps, exported at full quality.

---

## 1. The core insight (from the analysis)

The 8 reference videos are not 8 hand-made edits. They are **4 reusable formats** rendered over different data:

| Format | Reference | Where the content comes from |
|---|---|---|
| **Head-to-head counter** | v01 Arsenal vs Man City, v03 Liverpool vs Chelsea | **100 % computed** from match results |
| **Bar race / ranking** | v04 Big Six, v05 Most beaten, v08 El Clásico | **100 % computed** from match results |
| **"Last to stay" elimination** | v02 PL, v06 La Liga | **Authored** — a scripted, made-up narrative |
| **Maze simulation** | v07 Countries | **Procedural** — a seeded simulation, no data |

So **5 of 8 are pure data-driven**, 2 are storyboards you'd type in, and 1 is a simulation. That split is the whole product strategy: build a data engine for the 5, a simple script editor for the 2, and treat the maze as a bonus format later.

---

## 2. Rendering: verified, not assumed

I built a working spike in this repo (`analysis/spike_1080p.mp4`, `analysis/spike_frame.jpg`) — the neon cards, glow, gradient background and streaming match chips, rendered straight to video.

**Pipeline:** `Canvas2D (Node) → raw RGBA → ffmpeg/libx264 → mp4`

| Measured | Result |
|---|---|
| Resolution | **1080 × 1920** (9:16), H.264 High, yuv420p |
| Speed | **44 ms/frame → 22.9 fps** render |
| A 60 s video | **~80 seconds** to export |
| A 90 s video | **~2 minutes** |
| Toolchain | `@napi-rs/canvas` (prebuilt, no compiler) + ffmpeg |

**Why not the obvious choice (Remotion / React→video):** it needs headless Chrome. This environment can't download a browser (`remotion.media` is unreachable), and it adds ~300 MB and a slower per-frame cost. Canvas2D needs none of that — it is a 2-package install that renders 4× faster than realtime. If a browser is ever available, the same scene code can be ported, because the template layer is plain data.

**Why this matters for "best quality":** we control the encoder fully, so we ship a real quality ladder instead of whatever a screen recorder gives you:

| Preset | Resolution | Bitrate | Use |
|---|---|---|---|
| Draft | 540×960 | CRF 28 | instant preview / scrub |
| **Standard** | 1080×1920 | **CRF 16** | the default export |
| Master | 2160×3840 | CRF 14, 2-pass | archive / YouTube |
| Platform | 1080×1920 | CRF 18 + faststart | TikTok/Reels/Shorts upload |

Plus, from the analysis: **normalise audio to −14 LUFS / −1 dBTP** and keep all text inside the safe box (12 %–80 % of height). The reference set fails both; we shouldn't.

---

## 3. Data layer — the part that decides the UX

**Default source: `openfootball/*` — free, public domain, on GitHub.** Verified here:

- `openfootball/england` → **27 seasons of the Premier League, 380 matches each** (2000-01 → 2025-26 complete, 2026-27 in progress), plus Championship / League 1 / League 2.
- Sister repos for the other competitions: `espana` (La Liga), `deutschland` (Bundesliga), `champions-league`, `worldcup.json`, `south-america`.
- Format is a plain-text fixture list, trivially parseable:
  ```
  ▪ Matchday 1
  Sat Aug 14
    16:00  Manchester City          0-3 (0-1)  Arsenal FC
  ```

That means for the head-to-head format the user's whole job is: **pick two clubs**. Everything else — the scorelines, the W/D/L columns, the counters, the "biggest win" card — is derived.

**What this does not cover:** claims like "every game since 1893". openfootball starts at 2000-01. Two options: (a) label honestly ("since 2000"), or (b) import a deeper historical source per league. I'd launch with (a) and add depth later — an accurate 27-season video beats a wrong 130-season one, and the arithmetic still looks great (700+ matches for most pairings).

**Crests are trademarked.** Do not ship them. Instead: each club = **colour pair + 3-letter code + optional user-uploaded image**, with a generated neon monogram as the default. That keeps the app legal, keeps asset handling to zero, and honestly suits the brand. (For your own videos you can always drop the real crest in as an upload.)

---

## 4. Architecture

```
┌──────────────────────────────────────────────────────────┐
│  UI  (web app, runs in the sandbox preview)              │
│  pick format → pick Team A / Team B → pick competition   │
│  → live preview (draft-rendered) → Export                │
└───────────────┬──────────────────────────────────────────┘
                │  POST /api/render  { template, data, preset }
┌───────────────▼──────────────────────────────────────────┐
│  RENDER WORKER  (Node)                                    │
│  1. query the match index → derive stats                  │
│  2. run the template's scene function per frame           │
│  3. Canvas2D → RGBA → ffmpeg → mp4                        │
│  4. return a relative URL + progress events               │
└───────────────┬──────────────────────────────────────────┘
                │
┌───────────────▼──────────────────────────────────────────┐
│  DATA  (prebuilt SQLite/JSON index, shipped with the app) │
│  seasons → matches → {date, home, away, score, comp}       │
└──────────────────────────────────────────────────────────┘
```

Two properties that matter:

1. **The renderer is a pure function of (template, data, preset).** Same inputs → byte-identical video. That makes exports reproducible and cacheable, and means a failed render can simply be re-run.
2. **Everything the browser needs is a relative URL.** No `localhost` calls from the client, so it works unchanged behind the preview proxy — you'll be able to use the app right here.

---

## 5. The template system (the thing that makes it extensible)

A template is **data, not code**:

```js
{
  id: 'h2h-counter',
  duration: (stats) => clamp(stats.totalMatches * 0.35, 18, 75),
  scenes: [
    { type: 'title',     text: ['EVERY {A} vs', '{B} GAME'], t: [0, 90] },
    { type: 'statCards', values: ['{aWins}','{draws}','{bWins}'], t: [0, 1] },
    { type: 'chipStream', items: '{matches}', layout: 'threeColumn', t: [0, 1] },
    { type: 'biggestWin', query: 'maxGoalDiff', t: 'end' },
    { type: 'endCard',    text: '{question}', t: 'end' },
  ]
}
```

Adding a new video format = writing one scene list, not a new renderer. That is what lets "any teams" scale to "any stat" without the codebase growing.

---

## 6. Build order

| Phase | Deliverable | Why first |
|---|---|---|
| **0. Spike** | ✅ done — 1080p pipeline proven | de-risked |
| **1. Engine** | data index + `h2h-counter` template + render worker + "download mp4" | produces a *real* finished video end to end |
| **2. UI** | 3-step flow (format → teams → export), live scrub preview | makes it "simple" |
| **3. Formats** | bar race (v04/v08), ranking (v05) — all data-driven | covers 5 of 8 references |
| **4. Polish** | audio bed + ducking, safe-area + font pass, brand watermark | matches the reference quality |
| **5. Extras** | script editor for "last to stay", maze format, batch export | long tail |

**Target MVP:** *"pick Arsenal + Man City → get a 1080×1920 mp4 of every game between them, scored, animated."* Nothing else.

---

## 7. Decisions I need from you

1. **Where does it live** — a web app you open in the browser (and I can show you a live preview here), or a tool that runs on your own machine?
2. **Data first or manual first** — auto-generate from the match data, or let you type scorelines directly? (I'd do auto, with a manual override for anything not covered.)
3. **Which format ships first** — the head-to-head counter (v01/v03) is the cleanest and most iconic.
4. **Do you actually need the "last to stay" and maze formats**, or is the data-driven set enough for now? Those two thirds of the reference set are authored/procedural, not computed, and they cost the most to build.
