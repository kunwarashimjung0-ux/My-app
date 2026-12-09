import json, os, subprocess
import numpy as np
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

FF = imageio_ffmpeg.get_ffmpeg_exe()
VID_DIR = "google_drive"
OS = "analysis/crops"
os.makedirs(OS, exist_ok=True)

def run(args):
    return subprocess.run([FF, "-hide_banner", "-loglevel", "error"] + args, capture_output=True)

def audio_env(path, secs=10, sr=8000):
    raw = run(["-i", path, "-t", str(secs), "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]).stdout
    a = np.frombuffer(raw, dtype=np.float32)
    if len(a) < sr:
        return None
    win = int(sr * 0.02)
    nf = len(a) // win
    f = a[: nf * win].reshape(nf, win)
    rms = np.sqrt((f ** 2).mean(axis=1) + 1e-12)
    return rms / (rms.max() + 1e-12)

def xcorr_best(a, b, max_lag_frames=200):
    a = (a - a.mean()); b = (b - b.mean())
    n = min(len(a), len(b))
    a, b = a[:n], b[:n]
    a /= (np.linalg.norm(a) + 1e-9); b /= (np.linalg.norm(b) + 1e-9)
    best, bestlag = -2, 0
    for lag in range(-max_lag_frames, max_lag_frames + 1, 2):
        if lag < 0:
            x, y = a[-lag:], b[:n + lag]
        else:
            x, y = a[:n - lag], b[lag:]
        if len(x) < 100:
            continue
        c = float(np.dot(x, y) / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-9))
        if c > best:
            best, bestlag = c, lag
    return round(best, 3), round(bestlag * 0.02, 2)

vids = sorted(f for f in os.listdir(VID_DIR) if f.endswith(".mp4"))
envs = {}
for v in vids:
    e = audio_env(os.path.join(VID_DIR, v))
    if e is not None:
        envs[v] = e

print("=== audio envelope correlation (first 10s) ===")
rows = []
for i, a in enumerate(vids):
    line = f"v{i+1:02d}: "
    for j, b in enumerate(vids):
        if a not in envs or b not in envs:
            line += "  --  "; continue
        if a == b:
            line += " 1.00 "; continue
        c, lag = xcorr_best(envs[a], envs[b])
        line += f"{c:5.2f} "
        if i < j:
            rows.append({"a": f"v{i+1:02d}", "b": f"v{j+1:02d}", "corr": c, "lag_s": lag})
    print(line)

print("\nTop matched pairs:", sorted(rows, key=lambda r: -r["corr"])[:6])
json.dump(rows, open("analysis/audio_matches.json", "w"), indent=2)

# ---- corner crops to inspect overlays/watermarks
crops = []
for i, v in enumerate(vids, 1):
    p = os.path.join(VID_DIR, v)
    t = 5
    for name, x, y, w, h in [("TL", 0, 0, 360, 60), ("BL", 0, 580, 360, 60), ("BR", 0, 600, 360, 40)]:
        outp = f"{OS}/v{i:02d}_{name}.png"
        run(["-y", "-ss", str(t), "-i", p, "-frames:v", "1",
             "-vf", f"crop=360:{h}:0:{y},scale=720:{int(h*2)}", outp])
        crops.append((outp, f"v{i:02d} {name}  t={t}s"))

# stack into one sheet
imgs = [(Image.open(p).convert("RGB"), c) for p, c in crops]
W = 720; pad = 4; caph = 18
H = sum(im.height + caph + pad for im, _ in imgs) + pad
canvas = Image.new("RGB", (W + 2 * pad, H), (15, 15, 18))
d = ImageDraw.Draw(canvas)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 14)
except Exception:
    font = ImageFont.load_default()
y = pad
for im, cap in imgs:
    canvas.paste(im, (pad, y)); y += im.height
    d.text((pad + 3, y + 1), cap, fill=(230, 230, 230), font=font); y += caph + pad
canvas.save("analysis/overlays_sheet.jpg", quality=90)
print("\nwrote analysis/overlays_sheet.jpg")
