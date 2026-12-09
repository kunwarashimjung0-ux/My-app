# Video Breakdown & Analysis — Drive folder "My app "

**Source:** `https://drive.google.com/drive/folders/1LXnkuaR9yz4o06J952zCXOG5Geu-8j_T`
**Analysed:** 2026-12-09 · 8 files · 7 min 39.7 s total · 16.4 MB · 13,789 frames

---

## 1. Executive summary

All 8 files are **short-form vertical football/soccer data-animation videos** (9:16, 360×640, 30 fps) made from a small set of reusable motion templates: a big animated counter, a ranked list or bar race, and a reveal/CTA end card. There is **no live footage, no presenter, and no camera work** — every frame is generated graphics over a music/effects bed.

Two things stand out:

1. **They are one production line, not eight separate edits.** Same encoder (`Lavf62.3.103` / `Lavc62.11.103 h264_fbv`), same resolution/fps/audio codec, numeric-only file titles, and every file was last modified within a **3.8-second window** on Dec 9. This is an automated batch render/export.
2. **The biggest wins are format consistency; the biggest risks are audio loudness spread (−12.1 to −26.1 LUFS), sub-legible micro-text (8–13 px), and content colliding with platform UI** (titles at y≈3 %, content down to y≈99.5 %).

| | |
|---|---|
| Format | 360×640 (9:16), H.264 Main, yuv420p, 30 fps |
| Audio | AAC-HE, stereo, 44.1/48 kHz, **48 kb/s** |
| Bitrate | 131–440 kb/s |
| Runtime | 18.3 s – 92.8 s (median 52 s) |
| Cuts | **0–1 per video** (continuous timeline, nothing is a "shot") |
| Language / captions | On-screen English only; no burned subtitles on 8/8 |
| Branding | 7/8 have no logo or handle; only v07 is watermarked |

---

## 2. What each video actually is

| # | Drive file ID | Len | Video |
|---|---|---|---|
| v01 | `1hjvR9XXX85bonAtCGbKf047uDQyz3yvA` | 63.7 s | **Every Arsenal vs Man City game** — head-to-head scoreboard, 1893→2024 |
| v02 | `1CKAWkAwPwjRNy78pvgV9yKlgv8VFW_22` | 34.5 s | **"The last to stay wins the Premier League"** — 20 clubs eliminated to 1 (Man Utd) |
| v03 | `1Aos9bMxPqdtKYbjPPxe7yzaC8QLZGS4s` | 66.9 s | **Every Liverpool vs Chelsea game** — same H2H template, 1906→2024 |
| v04 | `1tN1YpQbF_WzwacmJ-3-zvfKiNGJfNRD0` | 68.3 s | **Who has beaten the Big Six the most?** — 6-bar race, 1891→2026 |
| v05 | `1d1rCRDqYs6KKWu0uTe9olXvZmsfoT4BT` | 18.3 s | **Arsenal's most beaten teams** — ranking ladder + withheld #1 |
| v06 | `1mpVsN7IITctVwqyrjYuO-Zk1brqA6J37` | 35.0 s | **"The last to stay wins La Liga"** — 20 clubs to 1 (Real Madrid) |
| v07 | `12zhsIyD3ig2YEGUnY0zqDsPozAJdanA4` | 80.0 s | **"Which country will survive?"** — maze simulation, 194 nations (Philippines) |
| v08 | `1bQNP2jHXd8R5TsivBpLjiM2Mg8gmaYnK` | 92.8 s | **El Clásico goals: who has scored more?** — RM 446 vs Barça 442 |

### Beat sheets (sampled ≈ every 5 s)

**v01 — Arsenal vs Man City (63.7 s)**
`0 s` empty scoreboard, 0 / 0 / 0 · `2.7 s` 3 wins · `8.0 s` 11 / 3 / 11 · `13.3 s` 18 / 7 / 20 · `23.9 s` 37 / 18 / 29 · `34.5 s` 57 / 28 / 38 · `45.1 s` 84 / 37 / 41 · `55.7 s` 98 / 45 / 59 · `61.0 s` **101 / 50 / 67** + biggest wins 5-0 (2000), 5-0 (2021) → end card "Who has more wins? Every game since 1893".
Match chips (year + score + crests) stream in and stack chronologically in **three columns = win / draw / win**, so the scoreboard numbers are literally the column counts.

**v02 — Premier League "last to stay" (34.5 s)**
`0 s` 20 crests in a ring · `1.4 s` 17 left, "OUT: Arsenal" · `7.2 s` 14, "OUT: Leeds" · `10.1 s` 9, "OUT: Coventry" · `12.9 s` 8 · `15.8 s` 5 · `18.7 s` 3 (names appear: Man Utd, Tottenham, Chelsea) · `24–27 s` 2 left · `30.2 s` trophy + **Manchester United win the Premier League** · `33.1 s` "DID YOU GUESS IT?"
Eliminated crests fly out of the ring into a ribbon along the bottom that fills up as a progress bar.

**v03 — Liverpool vs Chelsea (66.9 s)**
Identical skeleton to v01. `2.8 s` 2 / 0 / 3 · `13.9 s` 16 / 8 / 17 · `25.1 s` 36 / 13 / 28 · `41.8 s` 62 / 26 / 43 · `53.0 s` 75 / 35 / 57 · `64.1 s` **84 / 51 / 68** · biggest wins 6-0 and 6-1 → end card "Since 1906". 1907's 6-0 is highlighted in gold as the record.

**v04 — Big Six (68.3 s)**
Counter 1891 → 2026 with a six-row bar race. Each bar carries a total **plus five tiny per-opponent win counts** (e.g. Arsenal 2026: 83 · 82 · 90 · 101 · 91). Final: Arsenal 447, Man Utd 444, Liverpool 441, Chelsea 344, Man City 322, Tottenham 294 · **3,086 games played · "Arsenal lead by 3"**.
This is by far the most information-dense piece — ~30 numbers update every frame.

**v05 — Arsenal's most beaten teams (18.3 s)**
Rows unlock bottom-up from a numbered 1–9 ladder: Leicester 56→67, Liverpool 38→68, Chelsea 19→70, West Ham 73, Man Utd 78, Tottenham 79, Newcastle 79, Aston Villa 82, Man City 89. Then a **pinned-comment placeholder bar** grows and rewrites itself ("Check pinned comment 68" → "105") to end on "WHO IS #1? CHECK THE PINNED COMMENT". Footer credit: *"League games only · data: Wikipedia, to 9 Dec 2026"*.

**v06 — La Liga "last to stay" (35.0 s)**
Spanish-league reskin of v02 (deep-red theme, LaLiga mark): 20 → 17 (Athletic out) → 13 (Espanyol) → 12 (Atlético) → 9 (Deportivo) → 7 → 5 (Osasuna) → 3 (Real Sociedad, Real Madrid, Barcelona) → **Real Madrid** wins → "DID YOU GUESS IT?".

**v07 — Country maze (80.0 s)**
194 flag-balls released into a blue grid maze, crushed/culled continuously: 191 (Cuba out) → 166 (Tajikistan) → 145 (Vietnam) → 126 (Nigeria) → 102 (Kuwait) → 80 (Paraguay) → 57 (Malaysia) → 44 (Belarus) → 26 (Belize) → 13 (Mauritius) → 4 (Namibia) → **WINNER: PHILIPPINES** → "Did your country win? Comment!"
The only file with a channel mark: burned-in **"1M views 🔥" + "Overflow Lab"** bottom-left.

**v08 — El Clásico goals (92.8 s)**
Twin goal totals 0→**446 (Real Madrid) vs 442 (Barcelona)** with a W/D/L ladder underneath (107 / 52 / 106) and a scrolling chip list of every Clásico scoreline. Final card: "Real Madrid +4 goals". Longest piece in the set and the only one that also reports results (not just goals).

---

## 3. Technical breakdown

### 3.1 Encoding & delivery

| Metric | Range | Read |
|---|---|---|
| Resolution | 360×640 (all) | Below platform recommendation (1080×1920); 9:16 is correct |
| Bitrate | 131–440 kb/s | Very low; flat neon gradients at this rate will **band** on OLED phones |
| Codec | H.264 Main, yuv420p | Universally compatible, no HDR/HLG |
| Frame rate | 30 fps constant (all) | Consistent; 60 fps would suit the counters more |
| Audio codec | AAC-HE, 48 kb/s stereo | Bottom of usable; fine for beds, thin for anything with transients |
| Encoder tag | `Lavf62.3.103`, `h264_fbv`, numeric `title` | One automated pipeline produced all 8 |
| Mtime spread | **3.8 s across all 8 files** | Bulk export, not hand-uploaded one by one |

### 3.2 Motion & pacing

Measured per-frame pixel change at 90×160, 4–30 fps sampling.

| # | Mean pixel Δ | Pixels changing/frame | Cuts | Long holds | Median activity/s | Character |
|---|---|---|---|---|---|---|
| v01 | 6.04 | 13.5 % | 1 | 2 | 11.4 | Continuous churn, high |
| v03 | 4.82 | 11.8 % | 0 | 1 | 11.2 | Continuous churn, high |
| v08 | 6.67 | 15.1 % | 0 | 3 | 12.9 | Continuous churn, highest |
| v07 | 2.41 | 7.7 % | 0 | 3 | 9.1 | Continuous (simulation) |
| v06 | 2.25 | 5.0 % | 1 | 0 | 5.0 | Event-driven |
| v04 | 1.09 | 2.2 % | 1 | 3 | 3.7 | Event-driven (33 bursts) |
| v02 | — | — | 1 | 0 | 4.4 | Event-driven |
| **v05** | **0.10** | **0.21 %** | 0 | **9** | **0.55** | **Near-static** |

Take-aways:

- **Retention is carried by motion inside a single unbroken timeline** — there are essentially no cuts. Nothing resets attention by cutting; the counters and list entries *are* the edit.
- **v05 is the outlier and the weakest edit**: 0.21 % of pixels change per frame, nine half-second-plus holds, one 2.0 spike at 15 s. It reads as a static list with occasional fades, and it's also the shortest (18 s) — short *and* slow.
- **v04 is the smartest pacing in the set**: low mean motion (1.09) but 33 discrete motion bursts, i.e. frequent small events rather than constant drift. That's the pattern that holds attention at 68 s.
- v02/v06 both spike hard at the reveal (42.9 and 27.4 mean Δ per second at 29 s) — the payoff lands, but everything before it is quieter than it should be.

### 3.3 Audio

| # | Integrated LUFS | True peak | LRA | Silence | Low/Mid/High energy | Beat est. |
|---|---|---|---|---|---|---|
| v01 | **−12.1** | **+1.5 dBTP** | 2.8 | 0.7 s | 38 / 22 / 40 | 90 BPM |
| v02 | −24.3 | −5.7 | 15.5 | 0.7 s | 10 / 63 / 27 | 117 |
| v03 | −20.8 | −5.0 | 5.6 | 0.0 s | 41 / 16 / 43 | 116 |
| v04 | −17.7 | −0.5 | 5.9 | 0.0 s | 34 / 36 / 30 | 93 |
| v05 | −24.9 | −6.8 | 1.1 | 0.0 s | 17 / 32 / 51 | 174 |
| v06 | **−26.1** | −5.7 | 13.5 | 0.0 s | 15 / 53 / 32 | 62 |
| v07 | −13.1 | +0.1 | 3.1 | 1.7 s | 11 / 50 / 39 | 150 |
| v08 | −17.4 | −3.3 | 3.1 | 1.1 s | 39 / 21 / 40 | 65 |

- **14 LU of spread across one set.** v01 at −12.1 LUFS is roughly *14 dB* louder than v06 at −26.1. On autoplay feeds this reads as inconsistent quality — the quiet ones get swiped, the loud one gets reported as "too loud".
- **v01 clips**: +1.5 dBTP true peak (and 0.0 dB max sample). Platforms will normalise it down and may attenuate the whole upload.
- **No two videos share the same bed** — cross-correlation of 10 s audio envelopes peaks at only **0.40** (v05↔v06, at a 3.76 s offset); every other pair is 0.13–0.39. So these are 8 *different* tracks, not one reused theme.
- Spectral balance splits along a content line: the H2H trio (v01/v03/v08) is bass-heavy (38–41 % of energy < 250 Hz = impact/whoosh design), while the quiz-format ones (v02/v06) are mid-forward (53–63 % = music-led).
- **Dynamic range tells the story beat:** v02 (LRA 15.5) and v06 (13.5) swell into their reveals; v01 and v08 are slammed flat (LRA ~2.8–3.1) — maximally compressed, which is why they sound fatiguing over 90 s.
- The energy is beat-locked (clear 62–174 BPM peaks) rather than speech-shaped, so the tracks read as **music/SFX beds, not narration**. (Not transcribed — no ASR run on this set.)

### 3.4 Layout & safe areas

Content extent and burned-in ink inside the UI danger zones (top 10 % status bar / back arrow, bottom 18 % caption + music rail, right 18 % action rail):

| # | Content band | Top-UI ink | Bottom-UI ink | Right-UI ink | Verdict |
|---|---|---|---|---|---|
| v01 | 3.0 % → 90.9 % | 12.7 % | 0.9 % | 2.9 % | title under the notch |
| v02 | 1.7 % → 70.9 % | 7.3 % | 0.0 % | 1.6 % | logo at the very top edge |
| v03 | 3.0 % → 91.4 % | 13.1 % | 0.6 % | 2.4 % | title under the notch |
| v04 | 4.4 % → 88.1 % | 14.8 % | 1.8 % | 1.8 % | title under the notch |
| v05 | 2.8 % → **92.8 %** | 0.7 % | 4.3 % | 0.3 % | cleanest (only the credit line sits low) |
| v06 | 8.6 % → 71.2 % | 4.8 % | 0.0 % | 1.4 % | **best safe-area discipline** |
| v07 | 3.0 % → **99.5 %** | 8.4 % | 5.1 % | 1.4 % | **worst** — its own overlay collides |
| v08 | 2.2 % → 91.6 % | 14.0 % | 1.1 % | 1.4 % | title under the notch |

- In **6 of 8**, the headline starts at 1.7–4.4 % of height, i.e. **inside the top 10 %** where the status bar, notch and back chevron live. On a notched phone the first line of the title is partly obscured in a normal feed.
- **v07 has two overlap problems**: content runs to 99.5 % of height *and* it carries a burned-in "1M views / Overflow Lab" sticker at bottom-left — which lands directly on the caption and the Like/comments rail of TikTok and Reels.
- The right-hand action rail is largely avoided everywhere (1.4–2.9 %), which is good — only v01 leans into it (2.9 %, right-hand match chips).

### 3.5 Legibility

Measured on full-resolution frames (not the contact sheets):

- Match chips in v01 are **~12 px tall** for the year and **~13 px** for the scoreline at 360 px wide.
- v08's year/score chips are **2–6 px** for the year text and ~6 px for the score — effectively a grey smudge on a phone.
- v04's per-opponent stat strip is **8 px** digits.

At 360p displayed full-screen, 12 px ≈ 2.5 mm of cap height. The **micro-data is the reason to rewatch and pause these videos**, and it's the part that is unreadable. Several chips are also drawn at 40–60 % opacity over a dark gradient, which costs another stop of contrast.

### 3.6 Branding & metadata

- Only **1 of 8** has a channel mark (v07). There is no consistent logo, handle, colour of ident, or end-card brand.
- **No file names** — every file is an opaque token (`AQM-uZb_U1i…mp4`), with `title` metadata set to a bare numeric ID. Nothing is searchable, sortable or archive-safe.
- 6 of 8 close with a written CTA ("DID YOU GUESS IT?", "COMMENT YOUR PICK BEFORE THE END", "Did your country win? Comment!"). v01, v03 and v08 close on a stat card with only "WATCH TO THE END" — no ask.

---

## 4. Cross-set patterns (what the channel is doing)

1. **One hook grammar, four skins.** *"Who has more?"* (H2H), *"Who has beaten whom most?"* (ranking), *"The last to stay"* (elimination), *"Which survives?"* (simulation). All four are answered by a single escalating counter and a reveal.
2. **Question in the first frame, answer in the last.** Every title is phrased as a question within ~0.5 s, and 6/8 end with a guess/comment prompt. That's a deliberate loop-and-comment structure.
3. **Withholding is used twice as a mechanism**: v05 hides #1 behind "check the pinned comment", v02/v06 hide the winner behind an elimination ring. Both push comments, not watch time.
4. **Data provenance is stated once** (v05: Wikipedia, league games only, to 9 Dec 2026). The other seven give no source at all — a credibility gap for a stats channel.
5. **Density is inconsistent by design**: v04 and v08 are reference-grade (3,086 games, 107 W/52 D/106 L), v05 is nine rows. Nothing signals to a viewer which is which.
6. **Runtime drifts**: 18 s → 93 s with no pattern. Shorts-format sweet spot is ~25–60 s; v07 and v08 (80 s, 93 s) run past it without chaptering or mid-point re-hooks.

---

## 5. Issues, ranked

| Sev | Issue | Where | Fix |
|---|---|---|---|
| **High** | 14 LU loudness spread; v01 clips at +1.5 dBTP | all | Normalise to **−14 LUFS integrated, −1 dBTP** (or −16 for YouTube); limiter on v01/v07 |
| **High** | Micro-text 2–13 px — the reason-to-rewatch is unreadable | v01, v04, v08 | ≥ 24 px at 360p (≈ 72 px at 1080p); ≥ 70 % opacity; drop shadow |
| **High** | Titles inside top 10 %; v07 content to 99.5 % + own sticker in the bottom-left | v01–v04, v07, v08 | Rebuild template with a safe box: content 12 %–80 % of height, keep right 18 % clear |
| **Med** | 360p / 131–440 kb/s → gradient banding, soft text | all | Master at 1080×1920, 8–12 Mb/s, 2-pass; keep fps 30 |
| **Med** | v05 is near-static (0.21 % px change) and also the shortest | v05 | Add continuous rank-shuffle/ladder motion; or extend to ~35 s with a second reveal |
| **Med** | No branding on 7/8, no end card ident | all but v07 | One watermark (top-right, in safe box) + 1.5 s end card with handle |
| **Med** | Opaque filenames, numeric `title` metadata | all | Rename `YYYYMMDD_series_subject_vNN.mp4`, set title/description |
| **Low** | No captions; accessibility depends on baked-in text | all | Burn captions on key numbers, or add SRT |
| **Low** | 7/8 give no data source | v01–v04, v06–v08 | Single-line credit in the safe box, as v05 does |
| **Low** | Three videos end with no CTA | v01, v03, v08 | Reuse the "did you guess it?" pattern or add a question card |

---

## 6. If these are the start of a channel

- **Standardise the stack** rather than the content: one safe-area grid, one lower-third credit slot, one watermark position, one loudness target, one end card. All four formats can keep their own art direction.
- **v04 is the template to clone.** Its event-burst pacing (33 short moves) is the only one engineered for a 68-second hold, and its per-opponent micro-data is what makes it screenshot-able. Fix only its text size.
- **v05 shows the mechanism's ceiling.** Withholding #1 in the comments buys engagement once; as a format it can't hold 18 seconds of static list. Either add motion or make the reveal internal.
- **v07 is the odd one out in every respect** — different sub-genre, the only watermark, the only overlay, the worst safe area. It looks like a repost from another channel. Keep it out of the same batch as the football set.

---

## 7. Files produced

| File | What |
|---|---|
| `analysis/REPORT.md` | This report |
| `analysis/v01_sheet.jpg` … `v08_sheet.jpg` | 12-frame contact sheet per video, timecoded |
| `analysis/overlays_sheet.jpg` | Top/bottom corner crops — watermark check |
| `analysis/ends_sheet.jpg` | First + last frame of all 8 |
| `analysis/microtext_sheet.jpg` | 3× magnified chips showing text height |
| `analysis/tech.json` | Duration, loudness, LUFS, true peak, silence, luma, saturation |
| `analysis/motion_audio.json` | Pixel-delta motion, bursts, holds, spectral split, beat estimate |
| `analysis/layout.json` | Content extent, safe-area ink, per-second activity |
| `analysis/pacing.json`, `audio_matches.json` | Per-second activity series; audio-envelope correlations |
| `analysis/*.py` | The scripts that generated all of the above |
| `google_drive/*.mp4` | The 8 source files (git-ignored — 16.4 MB) |
