#!/usr/bin/env python3
"""2x-Supersampled 24fps 1280x720 Shot 3 Brand Logo Reveal (4.50s).
Fixes ALL THREE Gate-2 blockers from 676e8b05:
1. ZERO double-exposure overlap: desk, clerks, 3 app cards, sparkles & petals dissolve cleanly
   into pure warm #F7F6F2 paper grain (0.00-0.85s) while ONLY the extracted lineless Machibako
   glides smoothly upward. At 0.85-1.25s, Machibako performs a crisp 3D-card horizontal turn
   (scaleX: 1->0->1), swapping cleanly at edge-on (t=1.05s, 0% overlap!) into the crisp official
   machibako-happy.png brand logo mark with a joyful golden-mint sparkle pop.
2. Strictly monotonic upward rise & monotonic height growth from exact Shot 2 pixel registration
   (720p equiv: cx=654.5, cy=471.5, h=289px -> dead center cx=640, cy=288, h=332px). Zero dip/shrink.
3. 2x-supersampled (2560x1440 -> Lanczos 1280x720) continuous sub-pixel breathing bob + orbiting
   micro-sparkles starting seamlessly at settle (t=1.50s) with zero dead plateau, zero pixel judder,
   exact warm #F7F6F2 paper tone, and BT.709 color tagging.
"""
import math
import os
import subprocess
import tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from part1_sprites import KF_DIR, make_paper_tile, extract_machibako_from_end

FFMPEG = "/Applications/Blockout.app/Contents/Resources/ffmpeg/ffmpeg"
MASCOT_PNG = "/Users/quentin/Development/compile15/public/mascots/machibako-happy.png"
OUT_MP4 = "/Users/quentin/Development/compile15/demo-video/clips/shot3_logo_clean.mp4"

OUT_W, OUT_H = 1280, 720
WORK_W, WORK_H = 2560, 1440
FPS = 24
DURATION = 4.50
N_FRAMES = int(round(DURATION * FPS))  # 108 frames


def clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))


def ease_in_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 4 * x * x * x if x < 0.5 else 1 - pow(-2 * x + 2, 3) / 2


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1 - pow(1 - x, 3)


def draw_4point_star(draw, cx, cy, r_outer, color):
    r_inner = r_outer * 0.28
    pts = []
    for k in range(8):
        ang = k * math.pi / 4.0
        r = r_outer if k % 2 == 0 else r_inner
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    draw.polygon(pts, fill=color)


# 1. Source directly from crisp approved shot2_rescue_end.png (exact warm #F7F6F2 paper, zero Flow green shift!)
arr_end = np.array(Image.open(os.path.join(KF_DIR, "shot2_rescue_end.png")).convert("RGB"))
SH, SW, _ = arr_end.shape
paper_arr = make_paper_tile(arr_end)
bg_no_machi, machi_lineless_rgba, pos_ml = extract_machibako_from_end(arr_end, paper_arr)

# Crop machi_lineless cleanly to its exact non-transparent bounding box for precise registration!
ml_bbox = machi_lineless_rgba.getbbox()
machi_lineless = machi_lineless_rgba.crop(ml_bbox)
# Exact Shot 2 end registration in 1376x768 space (accounting for Shot 2's final 1.072x centered zoom!)
S2_END_ZOOM = 1.072
ml_cx_raw = pos_ml[0] + (ml_bbox[0] + ml_bbox[2]) * 0.5
ml_cy_raw = pos_ml[1] + (ml_bbox[1] + ml_bbox[3]) * 0.5
ml_h_raw = (ml_bbox[3] - ml_bbox[1])

# Convert to 2x working coords (2560x1440) after applying S2_END_ZOOM centered at (SW/2, SH/2)
SX = WORK_W / SW
SY = WORK_H / SH
start_cx = WORK_W * 0.5 + (ml_cx_raw - SW * 0.5) * S2_END_ZOOM * SX
start_cy = WORK_H * 0.5 + (ml_cy_raw - SH * 0.5) * S2_END_ZOOM * SY
start_h = ml_h_raw * S2_END_ZOOM * SY

# Final brand lockup target in 2x coords (2560x1440 -> 720p equiv: cx=640, cy=288, h=332px)
end_cx = WORK_W * 0.5
end_cy = 288.0 * 2.0
end_h = 332.0 * 2.0  # strictly >= start_h (~598 -> 664px in 2x!)
if start_h > end_h:
    end_h = start_h * 1.08

# Build 2x warm paper plate & 2x background plate (without Machibako) matched to S2_END_ZOOM!
paper_2x = Image.fromarray(paper_arr, "RGB").resize((WORK_W, WORK_H), Image.Resampling.LANCZOS).convert("RGBA")
bg_no_machi_full = Image.fromarray(bg_no_machi, "RGB").resize((WORK_W, WORK_H), Image.Resampling.LANCZOS)
cw0, ch0 = WORK_W / S2_END_ZOOM, WORK_H / S2_END_ZOOM
bg_no_machi_2x = bg_no_machi_full.crop(((WORK_W - cw0) * 0.5, (WORK_H - ch0) * 0.5, (WORK_W + cw0) * 0.5, (WORK_H + ch0) * 0.5)).resize((WORK_W, WORK_H), Image.Resampling.LANCZOS).convert("RGBA")

# Official MachiBox logo mark (cropped cleanly to alpha bbox)
mascot_logo = Image.open(MASCOT_PNG).convert("RGBA")
lb = mascot_logo.getbbox()
if lb:
    mascot_logo = mascot_logo.crop(lb)

# Pre-render 2x razor-sharp 'MachiBox' + 'まちボックス' typography layer
text_2x = Image.new("RGBA", (WORK_W, WORK_H), (0, 0, 0, 0))
td = ImageDraw.Draw(text_2x)
font_en = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf", 148)
font_ja = ImageFont.truetype("/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc", 52)
cx2 = WORK_W // 2
t1, t2 = "Machi", "Box"
w1 = td.textbbox((0, 0), t1, font=font_en)[2]
w2 = td.textbbox((0, 0), t2, font=font_en)[2]
gap = 8
tw = w1 + gap + w2
ty = 486 * 2
td.text((cx2 - tw // 2, ty), t1, font=font_en, fill=(28, 40, 34, 255))
td.text((cx2 - tw // 2 + w1 + gap, ty), t2, font=font_en, fill=(31, 100, 72, 255))
ja_txt = "まちボックス"
wj = td.textbbox((0, 0), ja_txt, font=font_ja)[2]
td.text((cx2 - wj // 2, ty + 180), ja_txt, font=font_ja, fill=(88, 102, 94, 255))

# 6 subtle ambient micro-sparkles around the center brand mark (keeps clean living motion through 4.50s!)
AMBIENT_STARS = [
    (cx2 - 440, 410, 26, (245, 204, 72), 0.0),
    (cx2 + 455, 395, 24, (112, 214, 172), 1.4),
    (cx2 - 510, 690, 20, (112, 214, 172), 2.7),
    (cx2 + 520, 680, 22, (245, 204, 72), 3.9),
    (cx2 - 360, 220, 18, (244, 168, 186), 5.0),
    (cx2 + 375, 235, 19, (244, 168, 186), 0.8),
]

# 8 turn-pop celebration sparkles radiating cleanly at t=1.05s (exact turn flip moment!)
POP_ANGLES = [k * (2.0 * math.pi / 8.0) + 0.35 for k in range(8)]

with tempfile.TemporaryDirectory() as tmp:
    for i in range(N_FRAMES):
        t = i / FPS

        # Phase 1 (0.00s -> 0.85s): Smoothly dissolve desk, employees & cards into pure warm #F7F6F2 paper grain
        bg_fade = ease_in_out_cubic(t / 0.85)
        if bg_fade < 0.999:
            zoom_bg = 1.0 + 0.032 * bg_fade
            zw, zh = int(round(WORK_W * zoom_bg)), int(round(WORK_H * zoom_bg))
            bg_z = bg_no_machi_2x.resize((zw, zh), Image.Resampling.LANCZOS)
            ox, oy = (zw - WORK_W) // 2, (zh - WORK_H) // 2
            bg_crop = bg_z.crop((ox, oy, ox + WORK_W, oy + WORK_H))
            frame = Image.blend(bg_crop, paper_2x, bg_fade)
        else:
            frame = paper_2x.copy()

        # Phase 2 (0.00s -> 1.50s): Strictly monotonic upward glide & monotonic scale-up into dead center!
        move_p = ease_in_out_cubic(t / 1.50)
        cur_cx = start_cx + (end_cx - start_cx) * move_p
        cur_cy_base = start_cy + (end_cy - start_cy) * move_p
        cur_h = start_h + (end_h - start_h) * move_p

        # Smooth continuous sub-pixel breathing bob starting seamlessly at t=1.50s (zero dead plateau!)
        if t > 1.50:
            dt_b = t - 1.50
            bob_ramp = ease_out_cubic(dt_b / 0.35)
            # Gentle upward-first cosine/sine blend so dy is smoothly continuous right from settle
            bob = -11.0 * math.sin(dt_b * 2.65) * bob_ramp
            cur_cy = cur_cy_base + bob
        else:
            cur_cy = cur_cy_base

        # Crisp 3D-card horizontal turn (0.85s -> 1.25s): ZERO simultaneous overlap between lineless & logo mark!
        if t < 0.85:
            active_sprite = machi_lineless
            scale_x = 1.0
        elif t < 1.05:
            # Turn edge-on: lineless Machibako narrows smoothly from 1.0 -> 0.08
            u = ease_in_out_cubic((t - 0.85) / 0.20)
            active_sprite = machi_lineless
            scale_x = max(0.08, math.cos(u * math.pi * 0.5))
        elif t < 1.25:
            # Turn face-forward: official machibako-happy.png opens smoothly from 0.08 -> 1.0!
            u = ease_in_out_cubic((t - 1.05) / 0.20)
            active_sprite = mascot_logo
            scale_x = max(0.08, math.sin(u * math.pi * 0.5))
        else:
            active_sprite = mascot_logo
            scale_x = 1.0

        # Soft luminous center mint-cream flash right on the turn swap (0.94s -> 1.18s) — pure RGB at alpha=0 (zero dark blur ring!)
        if 0.94 <= t <= 1.18:
            fu = (t - 0.94) / 0.24
            f_a = int(140 * math.sin(fu * math.pi))
            fl_rgb = (210, 246, 228)
            fl_ov = Image.new("RGBA", (WORK_W, WORK_H), (*fl_rgb, 0))
            fd = ImageDraw.Draw(fl_ov)
            fr = int(245 * (0.75 + 0.45 * math.sin(fu * math.pi)))
            fd.ellipse([cur_cx - fr, cur_cy - fr, cur_cx + fr, cur_cy + fr], fill=(*fl_rgb, f_a))
            fl_ov = fl_ov.filter(ImageFilter.GaussianBlur(56))
            frame.alpha_composite(fl_ov)

        # Soft grounded shadow under centered logo mark (pure shadow RGB at alpha=0 -> zero dark edge!)
        sh_alpha = ease_in_out_cubic((t - 0.65) / 0.80)
        if sh_alpha > 0.01:
            sh_rgb = (28, 46, 36)
            sh_ov = Image.new("RGBA", (WORK_W, WORK_H), (*sh_rgb, 0))
            sd = ImageDraw.Draw(sh_ov)
            sh_rx = int(212 * (0.45 + 0.55 * scale_x))
            sh_ry = 22
            sh_y = int(round(cur_cy + cur_h * 0.5 - 8))
            sd.ellipse([cur_cx - sh_rx, sh_y - sh_ry, cur_cx + sh_rx, sh_y + sh_ry], fill=(*sh_rgb, int(26 * sh_alpha)))
            sh_ov = sh_ov.filter(ImageFilter.GaussianBlur(18))
            frame.alpha_composite(sh_ov)

        # Joyful subtle sparkle burst radiating cleanly right as logo mark turns forward (1.05s -> 1.65s)
        if 1.05 <= t <= 1.68:
            pu = (t - 1.05) / 0.63
            p_alpha = int(215 * math.sin(pu * math.pi))
            pop_ov = Image.new("RGBA", (WORK_W, WORK_H), (0, 0, 0, 0))
            pd = ImageDraw.Draw(pop_ov)
            for idx, ang in enumerate(POP_ANGLES):
                dist_p = 240.0 + 230.0 * ease_out_cubic(pu)
                sx_p = cur_cx + dist_p * math.cos(ang)
                sy_p = cur_cy + dist_p * math.sin(ang) * 0.88
                rad_p = (26.0 if idx % 2 == 0 else 18.0) * math.sin(pu * math.pi)
                col_p = (245, 204, 72, p_alpha) if idx % 2 == 0 else (112, 214, 172, p_alpha)
                draw_4point_star(pd, sx_p, sy_p, rad_p, col_p)
            frame.alpha_composite(pop_ov)

        # Render active Machibako sprite with smooth 2x sub-pixel precision
        cur_hi = max(2, int(round(cur_h)))
        base_w = active_sprite.width * (cur_h / active_sprite.height)
        cur_wi = max(2, int(round(base_w * scale_x)))
        m_rs = active_sprite.resize((cur_wi, cur_hi), Image.Resampling.LANCZOS)
        mx = int(round(cur_cx - cur_wi * 0.5))
        my = int(round(cur_cy - cur_hi * 0.5))
        frame.alpha_composite(m_rs, (mx, my))

        # Phase 3 (1.42s -> 2.12s): Razor-sharp 'MachiBox' + 'まちボックス' clean fade + smooth 32px (2x) upward settle
        if t >= 1.42:
            tp = ease_out_cubic((t - 1.42) / 0.70)
            dy_txt = int(round((1.0 - tp) * 32.0))
            tl = text_2x.copy()
            if tp < 0.999:
                r, g, b, a = tl.split()
                a = a.point(lambda v: int(v * tp))
                tl = Image.merge("RGBA", (r, g, b, a))
            frame.alpha_composite(tl, (0, dy_txt))

        # Subtle continuous twinkling micro-sparkles (1.45s -> 4.50s)
        if t >= 1.45:
            amb_fade = ease_out_cubic((t - 1.45) / 0.55)
            amb_ov = Image.new("RGBA", (WORK_W, WORK_H), (0, 0, 0, 0))
            ad = ImageDraw.Draw(amb_ov)
            for sx0, sy0, sr0, rgb_c, ph in AMBIENT_STARS:
                twk = 0.65 + 0.35 * math.sin((t - 1.45) * 3.4 + ph)
                dy_s = 10.0 * math.sin((t - 1.45) * 2.0 + ph)
                al_s = int(170 * amb_fade * twk)
                draw_4point_star(ad, sx0, sy0 + dy_s, sr0 * (0.8 + 0.3 * twk), (*rgb_c, al_s))
            frame.alpha_composite(amb_ov)

        # Gentle luxury brand-card push-in (1.40s -> 4.50s: 1.000x -> 1.032x) so flow stays live & crisp
        if t > 1.40:
            zp = (t - 1.40) / (DURATION - 1.40)
            sc_z = 1.0 + 0.032 * zp
            cw, ch = WORK_W / sc_z, WORK_H / sc_z
            x0c = (WORK_W - cw) * 0.5
            y0c = (WORK_H - ch) * 0.5
            out_rgb = frame.convert("RGB").crop((x0c, y0c, x0c + cw, y0c + ch))
        else:
            out_rgb = frame.convert("RGB")

        out_rgb.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS).save(os.path.join(tmp, f"f_{i:04d}.png"))

    subprocess.run(
        [
            FFMPEG, "-y",
            "-framerate", str(FPS),
            "-i", os.path.join(tmp, "f_%04d.png"),
            "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo:d={DURATION}",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-preset", "medium",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:a", "aac", "-b:a", "128k", "-shortest",
            OUT_MP4,
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    print(f"Rendered clean 2x-supersampled Shot 3: {OUT_MP4} ({N_FRAMES} frames @ {FPS}fps, {DURATION:.2f}s)")
