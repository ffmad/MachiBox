#!/usr/bin/env python3
"""Assemble Part 1 Commercial Intro Master MP4 (15.30s, 1280x720, 24fps, BT.709)
NO VOICEOVER (per user direction — user will record VO starting in Part 2):
- Clean synthesized Japanese commercial acoustic marimba/chime score + frame-synced SFX
  (office ticks, playful hop boops, sparkling magic-sweep glissando, 3 ascending card chimes,
  warm celebration chord, crisp MachiBox brand-logo chime) mastered to -14 LUFS stereo AAC.
- Crisp bilingual Japanese-first + English subtitle/legend pills cleanly positioned at bottom.
"""
import math
import os
import subprocess
import tempfile
import wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FFMPEG = "/Applications/Blockout.app/Contents/Resources/ffmpeg/ffmpeg"
ROOT = "/Users/quentin/Development/compile15/demo-video"
CLIP1 = os.path.join(ROOT, "clips/shot1_pains_clean.mp4")
CLIP2 = os.path.join(ROOT, "clips/shot2_rescue_clean.mp4")
CLIP3 = os.path.join(ROOT, "clips/shot3_logo_clean.mp4")
OUT_MP4 = os.path.join(ROOT, "MachiBox-Intro-Part1.mp4")
OUT_MP4_NOSUB = os.path.join(ROOT, "clips/part1_intro_clean_audio.mp4")

SR = 48000
D1, D2, D3 = 4.80, 6.00, 4.50
TOTAL_D = D1 + D2 + D3  # 15.30s
W, H = 1280, 720


def write_wav_stereo(path: str, stereo: np.ndarray):
    clipped = np.clip(stereo, -0.99, 0.99)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def add_note(buf_l, buf_r, start_s, dur_s, freq, amp=0.14, pan=0.0, timbre="marimba"):
    """Synthesize clean warm acoustic marimba / plucked guitar / sparkle chime / hop boop / soft pad."""
    i0 = int(round(start_s * SR))
    n = int(round(dur_s * SR))
    if i0 >= len(buf_l) or n <= 0:
        return
    n = min(n, len(buf_l) - i0)
    t = np.arange(n, dtype=np.float32) / SR
    att = min(0.008, dur_s * 0.12)
    env_a = np.clip(t / max(1e-4, att), 0.0, 1.0)

    if timbre == "marimba":
        env_d = np.exp(-t * (5.4 / max(0.22, dur_s)))
        wave_s = (
            1.00 * np.sin(2 * np.pi * freq * t)
            + 0.24 * np.sin(2 * np.pi * (freq * 4.0) * t) * np.exp(-t * 20.0)
            + 0.09 * np.sin(2 * np.pi * (freq * 2.0) * t) * np.exp(-t * 9.0)
        )
    elif timbre == "woodtick":
        # Crisp warm Japanese wooden percussive tick for overwhelmed office beat
        env_a = np.clip(t / 0.002, 0.0, 1.0)
        env_d = np.exp(-t * 36.0)
        wave_s = (
            0.90 * np.sin(2 * np.pi * freq * t)
            + 0.35 * np.sin(2 * np.pi * (freq * 2.75) * t) * np.exp(-t * 50.0)
        )
    elif timbre == "bass":
        env_a = np.clip(t / 0.015, 0.0, 1.0)
        env_d = np.exp(-t * (2.6 / max(0.35, dur_s)))
        wave_s = (
            0.85 * np.sin(2 * np.pi * freq * t)
            + 0.22 * np.sin(2 * np.pi * (freq * 2.0) * t) * np.exp(-t * 5.0)
            + 0.06 * np.sin(2 * np.pi * (freq * 3.0) * t) * np.exp(-t * 8.0)
        )
    elif timbre == "chime":
        env_d = np.exp(-t * (2.9 / max(0.35, dur_s)))
        wave_s = (
            1.00 * np.sin(2 * np.pi * freq * t)
            + 0.36 * np.sin(2 * np.pi * (freq * 2.0) * t) * np.exp(-t * 4.2)
            + 0.16 * np.sin(2 * np.pi * (freq * 3.0) * t) * np.exp(-t * 6.8)
            + 0.06 * np.sin(2 * np.pi * (freq * 4.0) * t) * np.exp(-t * 10.0)
        )
    elif timbre == "boop":
        # Playful cartoon bouncy hop pitch-glide!
        f_inst = freq * (1.0 + 0.42 * (1.0 - np.exp(-t * 22.0)))
        phase = 2.0 * np.pi * np.cumsum(f_inst) / SR
        env_a = np.clip(t / 0.004, 0.0, 1.0)
        env_d = np.exp(-t * 16.0)
        wave_s = np.sin(phase) + 0.20 * np.sin(2.0 * phase)
    elif timbre == "whoosh":
        # Clean soft airy sparkle-sweep swell (band-limited filtered pink-ish shimmer, zero harsh noise)
        rng = np.random.default_rng(42)
        noise = rng.standard_normal(n).astype(np.float32)
        # Smooth lowpass via moving average twice -> silky soft air whoosh
        k = np.ones(18, dtype=np.float32) / 18.0
        soft = np.convolve(np.convolve(noise, k, mode="same"), k, mode="same")
        # Modulate gently with bright bell swell envelope
        env_a = np.sin(np.pi * np.clip(t / max(1e-4, dur_s), 0.0, 1.0)) ** 1.4
        env_d = np.ones_like(t)
        wave_s = soft * 1.8
    else:  # warm pad
        env_a = np.clip(t / 0.20, 0.0, 1.0)
        env_d = np.clip((dur_s - t) / 0.38, 0.0, 1.0)
        wave_s = (
            0.78 * np.sin(2 * np.pi * freq * t)
            + 0.18 * np.sin(2 * np.pi * (freq * 2.0) * t)
            + 0.06 * np.sin(2 * np.pi * (freq * 3.0) * t)
        )

    sig = (wave_s * env_a * env_d * amp).astype(np.float32)
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    buf_l[i0:i0 + n] += sig * gl
    buf_r[i0:i0 + n] += sig * gr


def build_clean_commercial_score(total_s: float) -> np.ndarray:
    """Build clean, bright Japanese TV commercial music + frame-synced SFX (zero VO)."""
    n_tot = int(round(total_s * SR))
    bl = np.zeros(n_tot, dtype=np.float32)
    br = np.zeros(n_tot, dtype=np.float32)

    N = {
        "C3": 130.81, "D3": 146.83, "E3": 164.81, "F3": 174.61, "G3": 196.00, "A3": 220.00, "B3": 246.94,
        "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00, "A4": 440.00, "B4": 493.88,
        "C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99, "A5": 880.00, "B5": 987.77,
        "C6": 1046.50, "D6": 1174.66, "E6": 1318.51, "G6": 1567.98,
    }

    # =========================================================================
    # SHOT 1 (0.00 - 4.80s): Quirky "overwhelmed office" comic marimba & woodticks
    # =========================================================================
    # Playful Dm -> G7 -> Dm -> A7 hesitant motif (friendly Japanese CM "oh no, busy!" vibe)
    s1_mel = [
        (0.15, "A4", 0.36), (0.50, "F4", 0.36), (0.85, "D4", 0.42), (1.20, "F4", 0.32),
        (1.55, "G4", 0.36), (1.90, "E4", 0.36), (2.25, "D4", 0.42), (2.60, "E4", 0.32),
        (2.95, "A4", 0.36), (3.30, "F4", 0.36), (3.65, "E4", 0.38), (4.00, "D4", 0.45), (4.42, "G4", 0.34),
    ]
    for idx, (ts, nt, dur) in enumerate(s1_mel):
        add_note(bl, br, ts, dur, N[nt], amp=0.145, pan=-0.16 if idx % 2 == 0 else 0.16, timbre="marimba")
    # Warm pizzicato-like bass notes on beats
    for ts, nt in [(0.15, "D3"), (0.85, "A3"), (1.55, "G3"), (2.25, "D3"), (2.95, "D3"), (3.65, "A3"), (4.42, "G3")]:
        add_note(bl, br, ts, 0.55, N[nt], amp=0.12, pan=0.0, timbre="bass")
    # Crisp light office woodticks (clock/paper-stress rhythm)
    for k in range(13):
        ts = 0.15 + k * 0.35
        if ts < 4.65:
            add_note(bl, br, ts, 0.08, 920.0 if k % 2 == 0 else 740.0, amp=0.048, pan=-0.22 if k % 2 == 0 else 0.22, timbre="woodtick")

    # =========================================================================
    # SHOT 2 (4.80 - 10.80s): Machibako Rescue! Hops -> Magic Sparkle -> 3 Apps!
    # =========================================================================
    # 2 playful ascending cartoon hop boops synced to exact V5 Machibako hops (0.18s, 0.92s) + bright center landing chime (1.65s)
    add_note(bl, br, D1 + 0.18, 0.26, 415.0, amp=0.22, pan=0.34, timbre="boop")
    add_note(bl, br, D1 + 0.92, 0.26, 510.0, amp=0.24, pan=0.14, timbre="boop")
    add_note(bl, br, D1 + 1.65, 0.24, 587.3, amp=0.24, pan=0.00, timbre="boop")

    # Light upbeat marimba walking under Machibako's hops (4.80 - 6.45s)
    for idx, (dt, nt) in enumerate([(0.04, "C4"), (0.32, "E4"), (0.60, "G4"), (0.88, "A4"), (1.16, "G4"), (1.44, "B4")]):
        add_note(bl, br, D1 + dt, 0.34, N[nt], amp=0.11, pan=-0.12 if idx % 2 else 0.12, timbre="marimba")

    # Magic Sparkle Sweep right at t = 4.80 + 1.66 = 6.46s! (Soft airy whoosh + shimmering harp glissando)
    add_note(bl, br, D1 + 1.64, 0.74, 0.0, amp=0.095, pan=0.0, timbre="whoosh")
    gliss = ["C5", "D5", "E5", "G5", "A5", "B5", "C6", "D6", "E6", "G6"]
    for idx, nt in enumerate(gliss):
        add_note(bl, br, D1 + 1.66 + idx * 0.052, 0.85, N[nt], amp=0.115, pan=-0.40 + idx * 0.09, timbre="chime")
    # Bright landing tonic bass bloom right on sparkle arrival
    add_note(bl, br, D1 + 1.68, 1.40, N["C3"], amp=0.17, pan=0.0, timbre="bass")

    # 3 crisp joyful ascending app-card pop chimes synced to exact card springs (2.42s, 2.82s, 3.22s inside Shot 2)
    add_note(bl, br, D1 + 2.42, 0.55, N["C5"], amp=0.19, pan=-0.28, timbre="chime")
    add_note(bl, br, D1 + 2.42, 0.20, 523.25, amp=0.13, pan=-0.28, timbre="boop")
    add_note(bl, br, D1 + 2.82, 0.55, N["E5"], amp=0.19, pan=0.14, timbre="chime")
    add_note(bl, br, D1 + 2.82, 0.20, 659.25, amp=0.13, pan=0.14, timbre="boop")
    add_note(bl, br, D1 + 3.22, 0.72, N["G5"], amp=0.22, pan=0.26, timbre="chime")
    add_note(bl, br, D1 + 3.22, 0.22, 783.99, amp=0.14, pan=0.26, timbre="boop")
    add_note(bl, br, D1 + 3.30, 0.85, N["C6"], amp=0.13, pan=0.0, timbre="chime")

    # Cheerful celebratory Cmaj7 -> Fmaj7 -> G6 -> Cmaj9 marimba & warm pad (7.05 - 10.75s)
    s2_happy = [
        (2.35, "E5"), (2.65, "G5"), (2.95, "C5"), (3.25, "E5"),
        (3.55, "F5"), (3.85, "A5"), (4.15, "G5"), (4.45, "E5"),
        (4.75, "D5"), (5.05, "G5"), (5.35, "E5"), (5.65, "C5"),
    ]
    for idx, (dt, nt) in enumerate(s2_happy):
        add_note(bl, br, D1 + dt, 0.42, N[nt], amp=0.11, pan=-0.18 if idx % 2 == 0 else 0.18, timbre="marimba")
    for dt, nt in [(2.35, "C3"), (3.55, "F3"), (4.75, "G3"), (5.35, "C3")]:
        add_note(bl, br, D1 + dt, 1.15, N[nt], amp=0.13, pan=0.0, timbre="bass")
    for nt, pan in [("C4", -0.22), ("E4", 0.22), ("G4", -0.10), ("B4", 0.10)]:
        add_note(bl, br, D1 + 2.25, 3.65, N[nt], amp=0.048, pan=pan, timbre="pad")

    # =========================================================================
    # SHOT 3 (10.80 - 15.30s): Smooth Glide -> Logo Turn Sparkle -> Signature Brand Jingle!
    # =========================================================================
    # Soft airy rise as desk clears & Machibako floats upward (0.15 -> 0.95s inside Shot 3)
    add_note(bl, br, D1 + D2 + 0.20, 0.78, 0.0, amp=0.060, pan=0.0, timbre="whoosh")
    # 2-note anticipation lead-in into the 3D turn (0.72s, 0.90s inside Shot 3)
    add_note(bl, br, D1 + D2 + 0.72, 0.42, N["G5"], amp=0.14, pan=-0.18, timbre="chime")
    add_note(bl, br, D1 + D2 + 0.88, 0.42, N["A5"], amp=0.14, pan=0.18, timbre="chime")

    # Crisp MachiBox Signature Brand Logo Chord right on turn-forward (t = 10.80 + 1.05 = 11.85s)
    # and wordmark reveal (12.22s)!
    add_note(bl, br, D1 + D2 + 1.05, 2.30, N["C5"], amp=0.17, pan=-0.22, timbre="chime")
    add_note(bl, br, D1 + D2 + 1.11, 2.30, N["E5"], amp=0.16, pan=-0.05, timbre="chime")
    add_note(bl, br, D1 + D2 + 1.17, 2.40, N["G5"], amp=0.16, pan=0.15, timbre="chime")
    add_note(bl, br, D1 + D2 + 1.24, 2.60, N["C6"], amp=0.18, pan=0.05, timbre="chime")
    add_note(bl, br, D1 + D2 + 1.05, 2.20, N["C3"], amp=0.16, pan=0.0, timbre="bass")

    # Gentle warm "Machi-Box!" sparkle double-chime as typography settles (1.52s, 1.72s inside Shot 3)
    add_note(bl, br, D1 + D2 + 1.52, 0.90, N["E6"], amp=0.095, pan=-0.20, timbre="chime")
    add_note(bl, br, D1 + D2 + 1.70, 1.40, N["G6"], amp=0.105, pan=0.20, timbre="chime")

    # Warm resolving pad sustaining cleanly until graceful tail fade
    for nt, pan in [("C4", -0.25), ("G4", 0.25), ("E5", 0.0)]:
        add_note(bl, br, D1 + D2 + 1.05, 3.30, N[nt], amp=0.048, pan=pan, timbre="pad")

    # Clean 20ms head fade-in and 220ms tail fade-out for zero clicks
    head = int(0.02 * SR)
    tail = int(0.22 * SR)
    bl[:head] *= np.linspace(0.0, 1.0, head, dtype=np.float32)
    br[:head] *= np.linspace(0.0, 1.0, head, dtype=np.float32)
    bl[-tail:] *= np.linspace(1.0, 0.0, tail, dtype=np.float32)
    br[-tail:] *= np.linspace(1.0, 0.0, tail, dtype=np.float32)
    return np.stack([bl, br], axis=1)


def render_legend_png(ja_text: str, en_text: str, out_path: str):
    """Render crisp bilingual Japanese-first + English legend pill (1280x720 RGBA) cleanly at bottom."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font_ja = ImageFont.truetype("/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc", 22)
    font_en = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf", 20)

    b_ja = draw.textbbox((0, 0), ja_text, font=font_ja)
    b_en = draw.textbbox((0, 0), en_text, font=font_en)
    w_ja, h_ja = b_ja[2] - b_ja[0], b_ja[3] - b_ja[1]
    w_en, h_en = b_en[2] - b_en[0], b_en[3] - b_en[1]

    pad_x, pad_y, line_gap = 30, 11, 7
    pw = max(w_ja, w_en) + pad_x * 2
    ph = h_ja + line_gap + h_en + pad_y * 2
    x0 = (W - pw) // 2
    y0 = H - ph - 16  # sits cleanly at y≈628..704 (30px+ clear below 'まちボックス' in Shot 3!)

    # Sleek translucent dark cedar-ink rounded pill
    draw.rounded_rectangle(
        [x0, y0, x0 + pw, y0 + ph],
        radius=18,
        fill=(22, 34, 28, 224),
        outline=(255, 255, 255, 48),
        width=1,
    )
    # Japanese top line (crisp pure warm white)
    jx = (W - w_ja) // 2 - b_ja[0]
    jy = y0 + pad_y - b_ja[1]
    draw.text((jx, jy + 1), ja_text, font=font_ja, fill=(0, 0, 0, 120))
    draw.text((jx, jy), ja_text, font=font_ja, fill=(252, 253, 250, 255))

    # English bottom line (soft crisp mint-cream tint for instant bilingual readability)
    ex = (W - w_en) // 2 - b_en[0]
    ey = y0 + pad_y + h_ja + line_gap - b_en[1]
    draw.text((ex, ey + 1), en_text, font=font_en, fill=(0, 0, 0, 120))
    draw.text((ex, ey), en_text, font=font_en, fill=(198, 238, 218, 255))
    img.save(out_path)


with tempfile.TemporaryDirectory() as tmp:
    # 1. Synthesize & broadcast-master pure SFX + music commercial audio (NO VO!)
    stereo = build_clean_commercial_score(TOTAL_D)
    raw_wav = os.path.join(tmp, "score_raw.wav")
    master_m4a = os.path.join(tmp, "score_master.m4a")
    write_wav_stereo(raw_wav, stereo)

    subprocess.run(
        [
            FFMPEG, "-y", "-i", raw_wav,
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
            "-ar", str(SR), "-ac", "2", "-c:a", "aac", "-b:a", "192k",
            master_m4a,
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )

    # 2. Stitch Shots 1 + 2 + 3 with clean SFX/music track (no-subtitle clean track too)
    concat_txt = os.path.join(tmp, "concat.txt")
    with open(concat_txt, "w") as f:
        f.write(f"file '{CLIP1}'\n")
        f.write(f"file '{CLIP2}'\n")
        f.write(f"file '{CLIP3}'\n")

    subprocess.run(
        [
            FFMPEG, "-y",
            "-f", "concat", "-safe", "0", "-i", concat_txt,
            "-i", master_m4a,
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-preset", "medium",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "copy", "-movflags", "+faststart", "-shortest",
            OUT_MP4_NOSUB,
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )

    # 3. Render bilingual Japanese-first + English subtitle/legend pills & composite cleanly
    LEGENDS = [
        (0.15, 4.68, "紙の書類、複雑なエクセル、高すぎる専用ソフト…", "Overloaded with paper, messy Excels & expensive software?"),
        (4.92, 7.12, "そんな時は「まちばこ」におまかせ！", "Get help from Machibako!"),
        (7.20, 10.68, "どれもぜんぶ、あなただけのアプリに早変わり。", "Turns every single one into your own app."),
        (12.15, 15.10, "さあ、動かしてみましょう。", "Let's see it in action."),
    ]
    sub_paths = []
    for idx, (ts, te, ja_t, en_t) in enumerate(LEGENDS):
        sp = os.path.join(tmp, f"legend_{idx}.png")
        render_legend_png(ja_t, en_t, sp)
        sub_paths.append((ts, te, sp))

    cmd = [FFMPEG, "-y", "-i", OUT_MP4_NOSUB]
    for _, _, sp in sub_paths:
        cmd.extend(["-i", sp])

    fc_parts = []
    prev = "[0:v]"
    for idx, (ts, te, _) in enumerate(sub_paths):
        nxt = f"[v{idx + 1}]"
        fc_parts.append(f"{prev}[{idx + 1}:v]overlay=0:0:enable='between(t,{ts:.3f},{te:.3f})'{nxt}")
        prev = nxt

    cmd.extend([
        "-filter_complex", ";".join(fc_parts),
        "-map", prev, "-map", "0:a:0",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-preset", "medium",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-c:a", "copy", "-movflags", "+faststart",
        OUT_MP4,
    ])
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"Built clean SFX/music + bilingual legend Part 1 MP4: {OUT_MP4}")
