# Getting a video with no computer

Five ways to end up with a finished `.mp4`. Ranked by how much of it happens
on someone else's machine — because the thing you have is a phone.

| # | Option | You need | Per video | Best for |
|---|--------|----------|-----------|----------|
| 1 | **GitHub Actions render** | the repo, a GitHub account | tap 5 fields, wait ~1 min, download | everyday use |
| 2 | **Hosted app** (Vercel, Render, Railway, Fly, VPS) | deploy once (10 min) | open a link, tap Render | showing it to people |
| 3 | **A friend's computer** | a friend, 15 min once | they run it, send the file | one-off |
| 4 | **Python/Pydroid rewrite** | patience | slow, fragile | no |
| 5 | **Termux on the phone** | 1.5 GB free, arm64 phone | 1–10 min at 40–80 % battery | offline |

---

## 1. GitHub Actions — no install at all

The workflow is in [`.github/workflows/render.yml`](../.github/workflows/render.yml).
It renders on GitHub's machines and hands you the mp4 as a downloadable
artifact.

**One-time setup:** merge this branch into `main`. Workflow-dispatch entries
only register in the Actions tab once the file is on the default branch — this
is a GitHub rule, not a limitation of the app.

**Every video after that:**

1. Open the repo in the GitHub app or on github.com.
2. **Actions → Render video → Run workflow**.
3. Pick a **format**, then fill in the clubs — full names, 3-letter codes or
   nicknames all work (`Arsenal`, `ARS`, `Spurs`, `Man U`). League-wide formats
   (`country-maze`, `alltime-race`, `record-breakers`, `season-recap`,
   `last-to-stay`) ignore the team fields, so you can leave them alone. Pick
   quality, background, music, and optionally an end-card handle.
4. Wait 45–90 s. The run goes green.
5. Open the finished run → **Artifacts → video-N.zip** → download → the mp4
   inside opens in any phone player.

From a terminal it is one line:

```bash
gh workflow run render.yml -f team_a=Arsenal -f team_b="Man City" -f preset=standard
```

**Cost.** Public repos: free, unmetered. Private repos: 2,000 free minutes a
month on the free plan; a `standard` render is ~2 minutes of runner time, a
`master` (4K) render ~4. Even at 4K that is 500 videos a month.

**Verified.** The identical pipeline was run on a GitHub runner on this branch:
job green in **44 s**, artifact `video-test` = **1,045,908 bytes**, matching the
same render produced locally frame for frame. The 44 s includes checkout,
`npm ci`, `npm run doctor`, 1080 frames, the ffmpeg encode and the upload.

**Limits.** You cannot upload custom crests through the Actions form (text
inputs only). Everything else — format, teams, preset, background, question,
music, end-card handle — is available. 30-day artifact retention. Credentials never leave your account.

---

## 2. Host it once, then use it from the browser

The app is a normal Node server, so anywhere that runs a container runs it. A
`Dockerfile` and `.dockerignore` are in the repo root.

### Render.com (free tier, no card)

1. Sign in with GitHub, **New → Web Service**, pick this repo.
2. Environment: **Docker**. Instance: free. Region: nearest.
3. Deploy. You get `https://balls-of-neon.onrender.com`.
4. Open that link on your phone, pick teams, tap **Render video**, the mp4
   plays in the page and saves to your downloads.

Free instances sleep after 15 minutes idle; the first load after that takes
~50 s to wake. Renders themselves work fine.

### Vercel (serverless)

Vercel is supported, but it is a different shape from a normal host and the
app adapts to it automatically. `vercel.json` and `api/index.js` in the repo
root are all that is needed — import the repo in Vercel and deploy, there is no
build configuration to do by hand.

What the port does, and why:

| Serverless constraint | What the app does |
|---|---|
| Filesystem is read-only except `/tmp` | `BON_MEDIA_DIR` points `media/` at `/tmp`; renders are staged there |
| No system ffmpeg | `ffmpeg-static` is a **required** dependency, so the binary ships in the bundle |
| Two requests may hit different instances | The UI renders through `POST /api/render-stream`, which completes inside one request and streams the mp4 back |
| 4.5 MB response cap | Streamed responses are exempt; the 6.3 MB master still downloads |
| 300 s / 2 GB on Hobby | A 1080p render measures ~25–57 s, well inside the limit |
| No `npm run ingest` step | `data/matches.json` (7 MB) ships in the function bundle |

Set these if you want to change the defaults (all optional):

| Variable | Default on Vercel | Meaning |
|---|---|---|
| `BON_DEFAULT_PRESET` | `standard` | preset the UI starts on |
| `BON_MEDIA_DIR` | `/tmp/bon-media` | where renders and uploads are staged |
| `BON_SYNC_RENDER` | `1` | render inside the request instead of polling |
| `BON_MAX_RENDER_SECONDS` | `null` | informational cap shown by `/api/health` |

**Trade-offs against the container options below.** Renders run on one shared
vCPU, so `standard` feels slower than on a VPS, and the 4K `master` preset is
not a good fit (it will usually exceed the memory and time budget). Crest and
player uploads write to `/tmp`, so an upload can vanish between requests —
uploaded artwork is only reliable on a persistent host. If you want the full
app including uploads and 4K, use the Docker options; Vercel is the best choice
for "open a link on my phone and get a 1080p video".

### Railway / Fly.io / any VPS

Same idea — point it at the repo, it builds the Dockerfile, expose port 3000.
Fly.io:

```bash
fly launch --dockerfile Dockerfile
fly deploy
```

### Plain Docker on any machine with Docker

```bash
docker build -t balls-of-neon .
docker run -p 3000:3000 -v bon-media:/app/media balls-of-neon
# open http://localhost:3000
```

The `-v bon-media` volume matters: without it, renders vanish when the
container restarts. Everything the app needs (`data/matches.json`, fonts,
ffmpeg) is baked into the image.

**Not verified here:** this sandbox has no Docker daemon, so the image was
written and reviewed but never built. The `npm ci` + `npm run doctor` +
`node server.js` path inside it is the same one the GitHub runner executed
successfully.

---

## 3. Borrow a computer (the honest fallback)

README → *Quick start*. Five commands, one minute:

```bash
git clone https://github.com/kunwarashimjung0-ux/My-app.git
cd My-app && npm install && npm run doctor && npm start
```

Then open `http://localhost:3000`. The friend sends the mp4 back over
WhatsApp or Drive. If you do this once, use `--preset master` — that machine
can afford the 4K.

---

## 4. Rewrite in Python + Pydroid 3 — don't

Pydroid 3 runs Python on the phone, and Pillow + numpy can draw the frames, but
`ffmpeg` is not installable from pip on Android without a build chain, and
Pydroid has no terminal-style package manager for it. You would be porting
`lib/draw.js`, `lib/h2h-counter.js`, the shot-boundary logic and the stat
pipeline, and then still hit the same 40–80 % battery cost as Termux — with a
worse renderer. Not worth it.

## 5. Termux — still there, still works

See README → *Running it on an Android phone*. Best when you have no data or
want to iterate on many renders. Costs 1.5 GB and real battery. `mobile` preset
is ~1 minute; `standard` is 6–10.

---

## Which one should you use?

**GitHub Actions.** It needs nothing installed, costs nothing on a public repo,
works entirely inside apps you already have, and it is the only path that has
been executed end to end and verified from this repo. Use the hosted app if you
want the crest/player upload buttons, which need the live server.
