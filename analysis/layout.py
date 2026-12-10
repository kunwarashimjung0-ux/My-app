import json, os, subprocess
import numpy as np
import imageio_ffmpeg

FF = imageio_ffmpeg.get_ffmpeg_exe()
VID_DIR = "google_drive"
W, H = 360, 640

def pipe(args):
    return subprocess.run([FF, "-hide_banner", "-loglevel", "error"] + args, capture_output=True)

# TikTok / Reels / Shorts UI danger zones (fraction of height)
TOP_UI = 0.10      # status/notch/back arrow
BOTTOM_UI = 0.18   # caption, music ticker, nav bar
RIGHT_UI_W = 0.18  # right-hand action rail (mid-lower)

tech = {t["file"]: t for t in json.load(open("analysis/tech.json"))}
rows = []
for i, v in enumerate(sorted(f for f in os.listdir(VID_DIR) if f.endswith(".mp4")), 1):
    path = os.path.join(VID_DIR, v)
    dur = tech[v]["duration_s"]
    fps_analyse = 4
    raw = pipe(["-i", path, "-vf", f"fps={fps_analyse},format=gray", "-an", "-f", "rawvideo", "-"]).stdout
    fr = np.frombuffer(raw, dtype=np.uint8)
    n = len(fr) // (W * H)
    fr = fr[: n * W * H].reshape(n, H, W)

    row_ink = (fr > 190).mean(axis=(0, 2))          # ink per row (0..1)
    col_ink = (fr > 190).mean(axis=(0, 1))

    # content extent = rows with >0.4% ink in at least 20% of frames
    presence = (fr > 190).mean(axis=2) > 0.004       # per frame row presence
    row_presence = presence.mean(axis=0)
    ink_rows = np.where(row_presence > 0.2)[0]
    top_pct = float(ink_rows.min()) / H if len(ink_rows) else None
    bot_pct = float(ink_rows.max()) / H if len(ink_rows) else None

    # persistent element zones
    def zone_ink(y0, y1):
        return float(row_ink[int(y0 * H):int(y1 * H)].mean())

    top_zone = zone_ink(0, TOP_UI)
    bottom_zone = zone_ink(1 - BOTTOM_UI, 1)
    right_zone = float(col_ink[int(W * (1 - RIGHT_UI_W)):].mean())

    # text size: median run-length of ink rows in the title band (top 30%)
    band = (fr[:, :int(0.32 * H), :] > 190).mean(axis=2)
    band_rows = band.mean(axis=1)
    runs, run = [], 0
    for val in list((band_rows > 0.01)) + [False]:
        if val: run += 1
        elif run: runs.append(run); run = 0
    med_run = float(np.median(runs)) if runs else 0

    # per-second activity (mean abs diff at 4fps)
    d = np.abs(np.diff(fr.astype(np.float32), axis=0)).mean(axis=(1, 2))
    per_sec = [round(float(d[j * fps_analyse:(j + 1) * fps_analyse].mean()), 2)
               for j in range(int(dur))]

    rows.append({
        "v": f"v{i:02d}", "file": v, "duration_s": dur,
        "content_top_pct": round(top_pct * 100, 1) if top_pct is not None else None,
        "content_bottom_pct": round(bot_pct * 100, 1) if bot_pct is not None else None,
        "content_height_pct": round((bot_pct - top_pct) * 100, 1) if top_pct is not None else None,
        "ink_in_top_ui_pct": round(top_zone * 100, 2),
        "ink_in_bottom_ui_pct": round(bottom_zone * 100, 2),
        "ink_in_right_ui_pct": round(right_zone * 100, 2),
        "title_band_text_row_px": round(med_run, 1),
        "activity_per_sec": per_sec,
    })
    print(f"v{i:02d} dur={dur:5.1f}s content {rows[-1]['content_top_pct']}%..{rows[-1]['content_bottom_pct']}% "
          f"(h={rows[-1]['content_height_pct']}%) topUI={rows[-1]['ink_in_top_ui_pct']} "
          f"botUI={rows[-1]['ink_in_bottom_ui_pct']} rightUI={rows[-1]['ink_in_right_ui_pct']} "
          f"titleRowPx={rows[-1]['title_band_text_row_px']}")

json.dump(rows, open("analysis/layout.json", "w"), indent=2)
print("\nwrote analysis/layout.json")
