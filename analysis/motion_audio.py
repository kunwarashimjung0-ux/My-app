import json, os, re, subprocess, math
import numpy as np
import imageio_ffmpeg

FF = imageio_ffmpeg.get_ffmpeg_exe()
VID_DIR = "google_drive"
W, H = 90, 160   # analysis resolution (keeps aspect)

def pipe(args):
    return subprocess.run([FF, "-hide_banner", "-loglevel", "error"] + args,
                          capture_output=True)

def motion_profile(path, dur):
    raw = pipe(["-i", path, "-vf", f"scale={W}:{H},format=gray", "-an",
                "-f", "rawvideo", "-"]).stdout
    fr = np.frombuffer(raw, dtype=np.uint8)
    n = len(fr) // (W * H)
    fr = fr[: n * W * H].reshape(n, H, W).astype(np.float32)
    if n < 2:
        return {}
    diff = np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))   # mean abs pixel delta per frame
    # percent of pixels changed meaningfully
    ch = (np.abs(np.diff(fr, axis=0)) > 8).mean(axis=(1, 2)) * 100

    # motion events = runs where diff > threshold
    thr = max(diff.mean() * 1.5, 0.6)
    active = diff > thr
    events, run = [], 0
    for a in list(active) + [False]:
        if a:
            run += 1
        elif run:
            events.append(run)
            run = 0
    # "bursts" longer than 0.2 s count as animation bursts
    bursts = [e for e in events if e >= 6]
    # periods of stillness (content hold)
    still = diff < 0.15
    still_runs, run = [], 0
    for a in list(still) + [False]:
        if a:
            run += 1
        elif run:
            still_runs.append(run); run = 0
    long_holds = [r for r in still_runs if r >= 15]  # >=0.5s

    return {
        "mean_pixel_delta": round(float(diff.mean()), 3),
        "p95_pixel_delta": round(float(np.percentile(diff, 95)), 3),
        "max_pixel_delta": round(float(diff.max()), 3),
        "mean_changed_px_pct": round(float(ch.mean()), 2),
        "p95_changed_px_pct": round(float(np.percentile(ch, 95)), 2),
        "motion_bursts": len(bursts),
        "long_holds": len(long_holds),
        "hold_time_s": round(sum(long_holds) / 30, 1),
        "frames_analysed": int(n),
    }

def audio_profile(path, dur):
    sr = 22050
    raw = pipe(["-i", path, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]).stdout
    a = np.frombuffer(raw, dtype=np.float32)
    if len(a) < sr:
        return {}
    # frame RMS in 50ms windows
    win = int(sr * 0.05)
    nf = len(a) // win
    frag = a[: nf * win].reshape(nf, win)
    rms = np.sqrt((frag ** 2).mean(axis=1) + 1e-12)
    db = 20 * np.log10(rms + 1e-12)
    # spectral centroid via FFT on a sample of frames
    seg = a[: min(len(a), sr * 20)]
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    freqs = np.fft.rfftfreq(len(seg), 1 / sr)
    cent = float((freqs * spec).sum() / (spec.sum() + 1e-9))
    # low/mid/high energy split
    lo = spec[(freqs >= 20) & (freqs < 250)].sum()
    mid = spec[(freqs >= 250) & (freqs < 2000)].sum()
    hi = spec[(freqs >= 2000)].sum()
    tot = lo + mid + hi + 1e-9

    # rhythmicity: energy in 60-180 BPM band of the onset envelope
    onset = np.maximum(np.diff(db), 0)
    onset = onset - onset.mean()
    if len(onset) > 64:
        f = np.abs(np.fft.rfft(onset * np.hanning(len(onset))))
        bpm_axis = np.fft.rfftfreq(len(onset), 0.05) * 60
        band = (bpm_axis > 60) & (bpm_axis < 180)
        beat = float(f[band].max() / (f.mean() + 1e-9)) if band.any() else 0
        beat_bpm = float(bpm_axis[band][np.argmax(f[band])]) if band.any() else 0
    else:
        beat, beat_bpm = 0, 0

    return {
        "rms_db_mean": round(float(db.mean()), 1),
        "rms_db_p95": round(float(np.percentile(db, 95)), 1),
        "dynamic_range_db": round(float(np.percentile(db, 95) - np.percentile(db, 10)), 1),
        "spectral_centroid_hz": round(cent, 0),
        "low_pct": round(float(lo / tot * 100), 1),
        "mid_pct": round(float(mid / tot * 100), 1),
        "high_pct": round(float(hi / tot * 100), 1),
        "beat_strength": round(beat, 2),
        "beat_bpm": round(beat_bpm, 0),
    }

tech = {t["file"]: t for t in json.load(open("analysis/tech.json"))}
out = []
for v in sorted(f for f in os.listdir(VID_DIR) if f.endswith(".mp4")):
    path = os.path.join(VID_DIR, v)
    dur = tech[v]["duration_s"]
    m = motion_profile(path, dur)
    a = audio_profile(path, dur)
    rec = {"file": v, "duration_s": dur, **m, **a}
    out.append(rec)
    print(f"{v[:10]}.. meanDelta={m.get('mean_pixel_delta')} chg%={m.get('mean_changed_px_pct')} "
          f"bursts={m.get('motion_bursts')} holds={m.get('long_holds')} "
          f"cent={a.get('spectral_centroid_hz')}Hz beat={a.get('beat_strength')}@{a.get('beat_bpm')}bpm")

json.dump(out, open("analysis/motion_audio.json", "w"), indent=2)
print("wrote analysis/motion_audio.json")
