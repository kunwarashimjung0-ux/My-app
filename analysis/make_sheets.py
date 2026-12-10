import json, os, re, subprocess, sys, math
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

FF = imageio_ffmpeg.get_ffmpeg_exe()
VID_DIR = "google_drive"
OUT = "analysis/frames"
os.makedirs(OUT, exist_ok=True)

def probe(path):
    p = subprocess.run([FF, "-hide_banner", "-i", path], capture_output=True, text=True)
    txt = p.stderr
    dur = 0.0
    m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", txt)
    if m:
        dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    return dur

def grab(path, t, outp, w=360, h=640):
    subprocess.run([FF, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{t:.2f}",
                    "-i", path, "-frames:v", "1", "-vf", f"scale={w}:{h}", outp],
                   check=True)

def sheet(frames, cols, out, label):
    # frames: list of (img_path, caption)
    imgs = [(Image.open(p).convert("RGB"), c) for p, c in frames]
    w, h = imgs[0][0].size
    pad, caph = 6, 22
    rows = math.ceil(len(imgs) / cols)
    W = cols * w + pad * (cols + 1)
    H = rows * (h + caph) + pad * (rows + 1)
    canvas = Image.new("RGB", (W, H), (18, 18, 22))
    d = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
    except Exception:
        font = ImageFont.load_default()
    for i, (im, cap) in enumerate(imgs):
        r, c = divmod(i, cols)
        x = pad + c * (w + pad)
        y = pad + r * (h + caph + pad)
        canvas.paste(im, (x, y))
        d.text((x + 4, y + h + 2), cap, fill=(240, 240, 240), font=font)
    canvas.save(out, quality=88)
    return out

vids = sorted(f for f in os.listdir(VID_DIR) if f.lower().endswith(".mp4"))
meta = []
for vi, v in enumerate(vids, 1):
    path = os.path.join(VID_DIR, v)
    dur = probe(path)
    meta.append({"idx": vi, "file": v, "duration_s": round(dur, 2)})
    n = 12
    frames = []
    for i in range(n):
        t = min(dur * (i + 0.5) / n, max(dur - 0.3, 0))
        fp = os.path.join(OUT, f"v{vi:02d}_{i:02d}.jpg")
        grab(path, t, fp)
        frames.append((fp, f"{t:5.1f}s"))
    out = sheet(frames, 4, f"analysis/v{vi:02d}_sheet.jpg", f"v{vi}")
    thumb = f"analysis/v{vi:02d}_thumb.jpg"
    subprocess.run([FF, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{dur*0.25:.2f}",
                    "-i", path, "-frames:v", "1", "-vf", "scale=360:640", thumb], check=True)
    print(f"v{vi:02d} dur={dur:.2f}s sheet={out}")

json.dump(meta, open("analysis/meta.json", "w"), indent=2)
print("done")
