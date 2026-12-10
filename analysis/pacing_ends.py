import json, os, subprocess
import numpy as np
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

FF = imageio_ffmpeg.get_ffmpeg_exe()
VID_DIR = "google_drive"
W, H = 360, 640

def pipe(args):
    return subprocess.run([FF, "-hide_banner", "-loglevel", "error"] + args, capture_output=True)

lay = {r["v"]: r for r in json.load(open("analysis/layout.json"))}
vids = sorted(f for f in os.listdir(VID_DIR) if f.endswith(".mp4"))

# ---------- pacing sparkline data + first/last frames ----------
os.makedirs("analysis/ends", exist_ok=True)
spark = []
ends = []
for i, v in enumerate(vids, 1):
    p = os.path.join(VID_DIR, v)
    dur = lay[f"v{i:02d}"]["duration_s"]
    act = lay[f"v{i:02d}"]["activity_per_sec"]
    spark.append({"v": f"v{i:02d}", "act": act, "dur": dur})
    for tag, t in [("first", 0.15), ("last", max(dur - 0.6, 0))]:
        o = f"analysis/ends/v{i:02d}_{tag}.png"
        pipe(["-y", "-ss", f"{t:.2f}", "-i", p, "-frames:v", "1", "-vf", "scale=270:480", o])
        ends.append((o, f"v{i:02d} {tag}"))

json.dump(spark, open("analysis/pacing.json", "w"), indent=2)

# ends sheet (2 cols x 8 rows)
imgs = [(Image.open(p).convert("RGB"), c) for p, c in ends]
w, h = imgs[0][0].size
cols, pad, caph = 8, 4, 16
rows = (len(imgs) + cols - 1) // cols
canvas = Image.new("RGB", (cols * w + pad * (cols + 1), rows * (h + caph) + pad * (rows + 1)), (14, 14, 18))
d = ImageDraw.Draw(canvas)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12)
except Exception:
    font = ImageFont.load_default()
for k, (im, cap) in enumerate(imgs):
    r, c = divmod(k, cols)
    x = pad + c * (w + pad); y = pad + r * (h + caph + pad)
    canvas.paste(im, (x, y))
    d.text((x + 2, y + h + 1), cap, fill=(235, 235, 235), font=font)
canvas.save("analysis/ends_sheet.jpg", quality=88)

# ---------- micro-text size check: crop a year chip from v01 & v08 ----------
crops = []
specs = [("v01", vids[0], 30.0, (10, 196, 130, 34), "v01 year+score chip"),
         ("v08", vids[7], 40.0, (40, 350, 130, 30), "v08 year+score chip"),
         ("v04", vids[3], 30.0, (20, 250, 320, 42), "v04 stat row")]
for tag, v, t, box, label in specs:
    tmp = f"analysis/crops/_{tag}_raw.png"
    pipe(["-y", "-ss", str(t), "-i", os.path.join(VID_DIR, v), "-frames:v", "1", tmp])
    im = Image.open(tmp).crop((box[0], box[1], box[0] + box[2], box[1] + box[3]))
    im = im.resize((im.width * 3, im.height * 3), Image.LANCZOS)
    crops.append((im, label, box))

# measure text height via row ink profile inside first crop
for tag, v, t, box, label in specs:
    tmp = f"analysis/crops/_{tag}_raw2.png"
    pipe(["-y", "-ss", str(t), "-i", os.path.join(VID_DIR, v), "-frames:v", "1", tmp])
    a = np.array(Image.open(tmp).convert("L")).astype(np.float32)
    sub = a[box[1]:box[1] + box[3], box[0]:box[0] + box[2]]
    ink = (sub > 200).mean(axis=1)
    runs = []
    run = 0
    for val in list(ink > 0.02) + [False]:
        if val: run += 1
        elif run: runs.append(run); run = 0
    print(f"{label}: text row-runs (px height) = {runs}")

tot_w = max(c.width for c, _, _ in crops) + 8
tot_h = sum(c.height + 18 for c, _, _ in crops) + 8
sh = Image.new("RGB", (tot_w, tot_h), (14, 14, 18))
dd = ImageDraw.Draw(sh)
y = 4
for im, lab, _ in crops:
    sh.paste(im, (4, y)); y += im.height
    dd.text((5, y + 1), lab, fill=(240, 240, 240), font=font); y += 18
sh.save("analysis/microtext_sheet.jpg", quality=92)
print("wrote analysis/ends_sheet.jpg, analysis/microtext_sheet.jpg")
