import json, os, re, subprocess, math
import imageio_ffmpeg

FF = imageio_ffmpeg.get_ffmpeg_exe()
VID_DIR = "google_drive"

def run(args):
    return subprocess.run([FF, "-hide_banner"] + args, capture_output=True, text=True).stderr

def probe(path):
    t = run(["-i", path])
    dur = 0.0
    m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", t)
    if m: dur = int(m.group(1))*3600 + int(m.group(2))*60 + float(m.group(3))
    return dur, t

out = []
for v in sorted(f for f in os.listdir(VID_DIR) if f.endswith(".mp4")):
    path = os.path.join(VID_DIR, v)
    dur, info = probe(path)

    # --- scene cut detection
    sc = run(["-i", path, "-vf", "select='gt(scene,0.25)',showinfo", "-an", "-f", "null", "-"])
    cuts = re.findall(r"pts_time:([\d.]+)", sc)
    nframes_proc = re.findall(r"n:\s*(\d+)", sc)
    total_frames = int(nframes_proc[-1]) + 1 if nframes_proc else 0
    cuts = [float(c) for c in cuts if float(c) > 0.2]

    # --- motion (mean abs frame diff) via mpdecimate-ish: use freezedetect + signalstats
    stats = run(["-i", path, "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-an", "-f", "null", "-"])
    yavg = [float(x) for x in re.findall(r"YAVG=([\d.]+)", stats)]

    # --- per-frame difference (scene score) to estimate animation density
    sc_all = run(["-i", path, "-vf", "select='gte(scene,0)',metadata=print:key=lavfi.scene_score", "-an", "-f", "null", "-"])
    ss = [float(x) for x in re.findall(r"scene_score=([\d.]+)", sc_all)]
    if ss:
        mean_ss = sum(ss)/len(ss)
        p95 = sorted(ss)[int(len(ss)*0.95)]
        # "active" = frames where something visibly changed
        active = sum(1 for s in ss if s > 0.02)/len(ss)*100
    else:
        mean_ss = p95 = active = 0

    # --- audio
    vol = run(["-i", path, "-af", "volumedetect", "-vn", "-f", "null", "-"])
    meanv = re.search(r"mean_volume: (-?[\d.]+) dB", vol)
    maxv  = re.search(r"max_volume: (-?[\d.]+) dB", vol)
    loud = run(["-i", path, "-af", "loudnorm=print_format=json", "-vn", "-f", "null", "-"])
    li = re.search(r'"input_i"\s*:\s*"?(-?[\d.]+)', loud)
    lra = re.search(r'"input_lra"\s*:\s*"?(-?[\d.]+)', loud)
    tp = re.search(r'"input_tp"\s*:\s*"?(-?[\d.]+)', loud)

    # silence segments (speech gaps)
    sil = run(["-i", path, "-af", "silencedetect=n=-35dB:d=0.4", "-vn", "-f", "null", "-"])
    sil_tot = sum(float(x) for x in re.findall(r"silence_duration: ([\d.]+)", sil))
    sil_n = len(re.findall(r"silence_start:", sil))

    # brightness / colorfulness
    hsv = run(["-i", path, "-vf", "signalstats,metadata=print:key=lavfi.signalstats.SATAVG", "-an", "-f", "null", "-"])
    sat = [float(x) for x in re.findall(r"SATAVG=([\d.]+)", hsv)]

    out.append({
        "file": v,
        "duration_s": round(dur, 2),
        "fps": 30,
        "frames": int(round(dur*30)),
        "scene_cuts": len(cuts),
        "cuts_per_min": round(len(cuts)/(dur/60), 1) if dur else 0,
        "cut_times": [round(c,2) for c in cuts],
        "mean_scene_score": round(mean_ss, 4),
        "p95_scene_score": round(p95, 4),
        "active_frames_pct": round(active, 1),
        "mean_volume_db": float(meanv.group(1)) if meanv else None,
        "max_volume_db": float(maxv.group(1)) if maxv else None,
        "lufs_integrated": float(li.group(1)) if li else None,
        "lra_lu": float(lra.group(1)) if lra else None,
        "true_peak_db": float(tp.group(1)) if tp else None,
        "silence_total_s": round(sil_tot,2),
        "silence_events": sil_n,
        "mean_luma": round(sum(yavg)/len(yavg),1) if yavg else None,
        "mean_saturation": round(sum(sat)/len(sat),1) if sat else None,
    })
    print(f"{v[:12]}.. dur={dur:.1f}s cuts={len(cuts)} act={active:.0f}% lufs={out[-1]['lufs_integrated']} sil={sil_tot:.1f}s luma={out[-1]['mean_luma']} sat={out[-1]['mean_saturation']}")

json.dump(out, open("analysis/tech.json","w"), indent=2)
print("\nwrote analysis/tech.json")
