#!/usr/bin/env python3
"""2x-Supersampled 24fps 1280x720 Shot 2 Clean Commercial Rescue (6.00s) — V5.
Addresses every Gate-2 finding cleanly:
- Clean-painted Plate A: neutralizes cyan/mint halo stain on female clerk's white blouse sleeve,
  removes stray right-wall gray dash, and matches desk wood color temperature seamlessly to Plate B.
- Stress clouds & both yen bills smoothly drift/tumble all the way off the upper frame edges (0.20-1.45s)
  instead of dissolving in-place.
- Machibako starts cleanly uncropped on the right desk edge (0.00s), executes two continuous parabolic
  hops along the foreground desk ledge with squash-and-stretch and grounded inverse-height desk shadow
  (zero stalls, zero mid-air clipping), landing cleanly at center by t=1.65s.
- True 0.68s radial sparkle wavefront sweep (t=1.66s -> 2.34s, linear-eased r=170px -> 1620px) with
  bright cream-mint & golden sparkle wavefront ring clearing center Excel first (1.75-1.92s), mid-desk
  software box next (1.92-2.10s), and outer left paper stack last (2.10-2.32s).
- Both cheering employees segmented onto live layers above the spotless wooden desk with joyful rhythmic
  Irasutoya celebratory bounce & gentle sway (t=2.05-6.00s), plus staggered spring pop-in of all 3 app
  cards (2.42s, 2.82s, 3.22s), twinkling sparkles/petals, and smooth continuous dolly-in (1.000x -> 1.072x).
"""
import math
import os
import subprocess
import tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from part1_sprites import (
    KF_DIR,
    make_paper_tile,
    extract_on_paper,
    extract_machibako_from_start,
    extract_machibako_from_end,
    extract_cards_and_decor_from_end,
)

FFMPEG = "/Applications/Blockout.app/Contents/Resources/ffmpeg/ffmpeg"
OUT_MP4 = "/Users/quentin/Development/compile15/demo-video/clips/shot2_rescue_clean.mp4"

OUT_W, OUT_H = 1280, 720
WORK_W, WORK_H = 2560, 1440
FPS = 24
DURATION = 6.00
N_FRAMES = int(round(DURATION * FPS))  # 144 frames


def clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))


def ease_in_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 4 * x * x * x if x < 0.5 else 1 - pow(-2 * x + 2, 3) / 2


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1 - pow(1 - x, 3)


def ease_out_back(x: float) -> float:
    x = clamp01(x)
    c1 = 1.65
    c3 = c1 + 1.0
    return 1 + c3 * pow(x - 1, 3) + c1 * pow(x - 1, 2)


def draw_4point_star(draw, cx, cy, r_outer, color):
    r_inner = r_outer * 0.28
    pts = []
    for k in range(8):
        ang = k * math.pi / 4.0
        r = r_outer if k % 2 == 0 else r_inner
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    draw.polygon(pts, fill=color)


# 1. Load approved crest-free keyframes and extract all clean RGBA sprites
arr_end = np.array(Image.open(os.path.join(KF_DIR, "shot2_rescue_end.png")).convert("RGB"))
SH, SW, _ = arr_end.shape
paper_end = make_paper_tile(arr_end)
bg_no_machi_end, machi_end_rgba, pos_machi_end = extract_machibako_from_end(arr_end, paper_end)
bg_bare_end, cards_end, decors_end = extract_cards_and_decor_from_end(bg_no_machi_end, paper_end)

# Segment both cheering employees cleanly above desk top (y < 599) so they bounce & celebrate live!
bg_end_desk_only = bg_bare_end.copy()
bg_end_desk_only[:599, :] = paper_end[:599, :]  # pure spotless paper above desk + spotless desk below y=599!


def extract_employee_above_desk(src_arr, paper_arr, x0, x1, y0=165, y1=599):
    sub = src_arr[y0:y1, x0:x1]
    sub_bg = paper_arr[y0:y1, x0:x1]
    diff = np.sqrt(((sub.astype(np.float32) - sub_bg.astype(np.float32)) ** 2).sum(axis=-1))
    mask = diff > 14.0
    mask = ndimage.binary_opening(mask, iterations=1)
    mask = ndimage.binary_closing(mask, iterations=3)
    mask = ndimage.binary_fill_holes(mask)
    lbl, _ = ndimage.label(mask)
    counts = np.bincount(lbl.ravel())
    counts[0] = 0
    mask = lbl == counts.argmax()
    # Keep bottom edge crisp flush against desk top (no soft upward fade at y=598)
    alpha = np.clip(ndimage.gaussian_filter(mask.astype(np.float32), sigma=0.7) * 1.22, 0.0, 1.0)
    alpha[-3:, :] = np.where(mask[-3:, :], 1.0, alpha[-3:, :])
    rgba = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    rgba[:, :, :3] = sub
    rgba[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA"), (x0, y0)


man_cheer_rgba, pos_man_cheer = extract_employee_above_desk(bg_bare_end, paper_end, 118, 565, 165, 599)
woman_cheer_rgba, pos_woman_cheer = extract_employee_above_desk(bg_bare_end, paper_end, 940, 1180, 165, 599)

# 2. Load Plate A (shot2_rescue_start.png) and clean-paint every surface defect!
arr_start = np.array(Image.open(os.path.join(KF_DIR, "shot2_rescue_start.png")).convert("RGB"))
paper_start = make_paper_tile(arr_start)
bg_s, machi_start_rgba, pos_machi_start = extract_machibako_from_start(arr_start, paper_start, bg_bare_end)

# Extract clouds & yen bills from Plate A
bg_s, cl_s, pos_cl_s = extract_on_paper(bg_s, paper_start, 180, 290, 210, 325, dist_thresh=22.0, keep_largest=True, erode_open=1, dilate=1)
bg_s, cr_s, pos_cr_s = extract_on_paper(bg_s, paper_start, 125, 205, 435, 520, dist_thresh=22.0, keep_largest=True, erode_open=1, dilate=1)
bg_s, yen1_s, pos_yen1_s = extract_on_paper(bg_s, paper_start, 210, 322, 1135, 1300, dist_thresh=20.0, keep_largest=True, erode_open=0, dilate=1)
# Cleanly wipe entire right wall behind lower yen bill & stray horizontal gray dash (x:1165..1376, y:270..598) with pure paper!
# Wait: woman's sleeve ends at x≈1090; x >= 1110 above desk (y < 598) is 100% pure paper in Plate A once Machibako & yen bills are extracted!
bg_s[:598, 1105:] = paper_start[:598, 1105:]
pos_yen2_s = (1192, 286)

# Neutralize pale cyan/mint stain baked onto female clerk's white blouse sleeve (x:1020..1105, y:395..590)
sleeve_sub = bg_s[395:590, 1020:1105].astype(np.float32)
g_excess = sleeve_sub[:, :, 1] - sleeve_sub[:, :, 0]
b_excess = sleeve_sub[:, :, 2] - sleeve_sub[:, :, 0]
# Any bright sleeve/paper pixel tinted green/cyan (G > R + 3 and bright R > 155) -> clean warm neutral white matching her collar/sleeve!
is_mint_stain = (g_excess > 3.0) & (sleeve_sub[:, :, 0] > 150.0) & (sleeve_sub[:, :, 1] > 175.0)
if np.any(is_mint_stain):
    # Replace greenish channels gently toward clean warm blouse luminance (R=lum, G=lum, B=lum-2)
    lum = np.clip(0.35 * sleeve_sub[:, :, 0] + 0.55 * sleeve_sub[:, :, 1] + 0.10 * sleeve_sub[:, :, 2], 185.0, 246.0)
    clean_sl = sleeve_sub.copy()
    clean_sl[:, :, 0] = np.where(is_mint_stain, lum, sleeve_sub[:, :, 0])
    clean_sl[:, :, 1] = np.where(is_mint_stain, lum, sleeve_sub[:, :, 1])
    clean_sl[:, :, 2] = np.where(is_mint_stain, np.clip(lum - 2.0, 0, 255), sleeve_sub[:, :, 2])
    # Smooth 2px feather around stain transition
    stain_w = np.clip(ndimage.gaussian_filter(is_mint_stain.astype(np.float32), sigma=1.5) * 1.4, 0.0, 1.0)[:, :, None]
    bg_s[395:590, 1020:1105] = np.clip(sleeve_sub * (1.0 - stain_w) + clean_sl * stain_w, 0, 255).astype(np.uint8)

# Color-match Plate A wooden desk pixels (y >= 600) cleanly to Plate B's warm desk wood RGB mean (eliminates wood jump!)
desk_a = bg_s[600:, :].astype(np.float32)
desk_b = bg_end_desk_only[600:, :].astype(np.float32)
is_wood_a = (desk_a[:, :, 0] > 150) & (desk_a[:, :, 1] > 110) & (desk_a[:, :, 2] < 145) & ((desk_a[:, :, 0] - desk_a[:, :, 2]) > 40)
is_wood_b = (desk_b[:, :, 0] > 150) & (desk_b[:, :, 1] > 110) & (desk_b[:, :, 2] < 145) & ((desk_b[:, :, 0] - desk_b[:, :, 2]) > 40)
if is_wood_a.sum() > 500 and is_wood_b.sum() > 500:
    shift = desk_b[is_wood_b].mean(axis=0) - desk_a[is_wood_a].mean(axis=0)
    wood_w = ndimage.gaussian_filter(is_wood_a.astype(np.float32), sigma=1.2)[:, :, None]
    bg_s[600:, :] = np.clip(desk_a + shift * wood_w, 0, 255).astype(np.uint8)

SX = WORK_W / SW
SY = WORK_H / SH


def up_rgba(img_rgba):
    return img_rgba.resize((int(round(img_rgba.width * SX)), int(round(img_rgba.height * SY))), Image.Resampling.LANCZOS)


def set_alpha_scale(img_rgba, alpha_mult: float):
    if alpha_mult >= 0.999:
        return img_rgba
    r, g, b, a = img_rgba.split()
    a = a.point(lambda v: int(v * alpha_mult))
    return Image.merge("RGBA", (r, g, b, a))


bg_start_2x = Image.fromarray(bg_s, "RGB").resize((WORK_W, WORK_H), Image.Resampling.LANCZOS)
bg_end_desk_2x = Image.fromarray(bg_end_desk_only, "RGB").resize((WORK_W, WORK_H), Image.Resampling.LANCZOS)
bg_start_np = np.array(bg_start_2x, dtype=np.float32)

# Precompute crisp wooden desk foreground mask (y >= 599 in 1376x768 -> y >= 1123 in 2x) for grounding bouncing clerks cleanly behind desk!
DESK_Y_2X = int(round(599 * SY))
desk_front_strip_2x = bg_end_desk_2x.crop((0, DESK_Y_2X, WORK_W, WORK_H))

# Precompute distance map centered on Machibako's LED for smooth 0.68s radial wavefront sweep!
yy2, xx2 = np.mgrid[0:WORK_H, 0:WORK_W].astype(np.float32)
WIPE_CX = 704.0 * SX
WIPE_CY = 472.0 * SY
DIST_MAP = np.sqrt((xx2 - WIPE_CX) ** 2 + (yy2 - WIPE_CY) ** 2)
MAX_RAD = float(DIST_MAP.max()) + 160.0

machi_start_2x = up_rgba(machi_start_rgba)
machi_end_2x = up_rgba(machi_end_rgba)
man_cheer_2x = up_rgba(man_cheer_rgba)
woman_cheer_2x = up_rgba(woman_cheer_rgba)
cl_2x = up_rgba(cl_s)
cr_2x = up_rgba(cr_s)
yen_2x = up_rgba(yen1_s)
cards_2x = [(up_rgba(sp), pos) for sp, pos in cards_end]
decors_2x = [(up_rgba(sp), pos) for sp, pos in decors_end]


def paste_centered(canvas, sprite_2x, cx_src, cy_src, sx=1.0, sy=1.0, angle=0.0, alpha=1.0):
    if alpha <= 0.005 or sx <= 0.01 or sy <= 0.01:
        return
    sp = sprite_2x
    nw = max(1, int(round(sp.width * sx)))
    nh = max(1, int(round(sp.height * sy)))
    if nw != sp.width or nh != sp.height:
        sp = sp.resize((nw, nh), Image.Resampling.LANCZOS)
    if abs(angle) > 0.05:
        sp = sp.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    if alpha < 0.999:
        sp = set_alpha_scale(sp, alpha)
    px = int(round(cx_src * SX - sp.width * 0.5))
    py = int(round(cy_src * SY - sp.height * 0.5))
    canvas.alpha_composite(sp, (px, py))


# Exact centers in 1376x768 coords
MS_CX0 = pos_machi_start[0] + machi_start_rgba.width * 0.5   # ~1219 (cleanly inside right frame!)
MS_CY0 = pos_machi_start[1] + machi_start_rgba.height * 0.5  # ~505
ME_CX0 = pos_machi_end[0] + machi_end_rgba.width * 0.5       # ~704
ME_CY0 = pos_machi_end[1] + machi_end_rgba.height * 0.5      # ~505
MAN_CX0 = pos_man_cheer[0] + man_cheer_rgba.width * 0.5
MAN_CY0 = pos_man_cheer[1] + man_cheer_rgba.height * 0.5
WOM_CX0 = pos_woman_cheer[0] + woman_cheer_rgba.width * 0.5
WOM_CY0 = pos_woman_cheer[1] + woman_cheer_rgba.height * 0.5

SPARKLE_ANGLES = [k * (2.0 * math.pi / 18.0) + 0.12 * math.sin(k * 2.3) for k in range(18)]

with tempfile.TemporaryDirectory() as tmp:
    for i in range(N_FRAMES):
        t = i / FPS

        # Build live animated Plate B (spotless paper + bouncing cheering employees + crisp wooden desk front!)
        if t >= 1.66:
            plate_b = bg_end_desk_2x.copy().convert("RGBA")
            # Celebratory bounce & subtle rhythmic sway on both cheering employees (grounded cleanly behind desk edge!)
            dt_c = max(0.0, t - 1.90)
            cheer_ramp = ease_out_cubic(dt_c / 0.40)
            # Man: enthusiastic fist-pump bounce (2.1 Hz) + gentle 2.2° tilt
            man_bounce = -abs(math.sin(dt_c * 4.4)) * 10.5 * cheer_ramp
            man_ang = 2.2 * math.sin(dt_c * 4.4) * cheer_ramp
            man_sy = 1.0 + 0.024 * math.sin(dt_c * 8.8) * cheer_ramp
            paste_centered(plate_b, man_cheer_2x, MAN_CX0, MAN_CY0 + man_bounce + 3.0, sx=1.0, sy=man_sy, angle=man_ang)

            # Woman: joyful clapping bounce (slightly phase-offset) + gentle 2.0° happy sway
            wom_bounce = -abs(math.sin(dt_c * 4.4 + 0.75)) * 9.5 * cheer_ramp
            wom_ang = -2.0 * math.sin(dt_c * 4.4 + 0.75) * cheer_ramp
            wom_sy = 1.0 + 0.022 * math.sin(dt_c * 8.8 + 1.5) * cheer_ramp
            paste_centered(plate_b, woman_cheer_2x, WOM_CX0, WOM_CY0 + wom_bounce + 3.0, sx=1.0, sy=wom_sy, angle=wom_ang)

            # Re-paste crisp wooden desk foreground edge on top so employees stay cleanly tucked behind desk!
            plate_b.paste(desk_front_strip_2x, (0, DESK_Y_2X))
            plate_b_rgb = plate_b.convert("RGB")
        else:
            plate_b_rgb = None

        # 1. Background transition: Plate A -> smooth 0.68s linear-eased radial wavefront sweep (1.66s -> 2.34s) -> Live Plate B!
        if t < 1.66:
            frame_rgb = bg_start_2x.copy()
            wipe_r = 0.0
            wipe_active = False
        elif t < 2.34:
            # Smooth linear + subtle ease-out so wavefront sweeps visibly across Excel (1.80s), Box (2.00s), Left Papers (2.20s)!
            u_w = (t - 1.66) / 0.68
            wp = 0.78 * u_w + 0.22 * ease_out_cubic(u_w)
            wipe_r = 165.0 + wp * (MAX_RAD - 165.0)
            feather = 88.0
            mask = np.clip((wipe_r - DIST_MAP) / feather, 0.0, 1.0)[:, :, None]
            # Luminous warm cream-mint magic wavefront ring right along the expanding boundary!
            ring_env = math.sin(clamp01(u_w) * math.pi) ** 0.75
            ring = np.exp(-((DIST_MAP - wipe_r) / 86.0) ** 2)[:, :, None] * ring_env
            plate_b_np = np.array(plate_b_rgb, dtype=np.float32)
            blended = bg_start_np * (1.0 - mask) + plate_b_np * mask
            glow_col = np.array([232.0, 252.0, 238.0], dtype=np.float32)
            blended = np.clip(blended * (1.0 - 0.86 * ring) + glow_col * (0.86 * ring), 0, 255).astype(np.uint8)
            frame_rgb = Image.fromarray(blended, "RGB")
            wipe_active = True
        else:
            frame_rgb = plate_b_rgb
            wipe_r = MAX_RAD
            wipe_active = False

        canvas = frame_rgb.convert("RGBA")

        # 2. Plate A stress clouds & floating yen bills smoothly drift/fly OFF the upper frame edges (0.15s -> 1.48s)!
        if t < 1.55:
            # Clouds drift smoothly upward and off the top edge (0.15 -> 1.38s) with gentle sway
            cp = ease_in_out_cubic((t - 0.15) / 1.23) if t > 0.15 else 0.0
            cl_cx = pos_cl_s[0] + cl_s.width * 0.5 - 38.0 * cp + 6.0 * math.sin(t * 3.8)
            cl_cy = pos_cl_s[1] + cl_s.height * 0.5 - 340.0 * (cp ** 1.25)
            paste_centered(canvas, cl_2x, cl_cx, cl_cy, sx=1.0 - 0.10 * cp, sy=1.0 - 0.10 * cp, alpha=1.0 - 0.35 * cp)

            cr_cx = pos_cr_s[0] + cr_s.width * 0.5 + 22.0 * cp - 5.0 * math.sin(t * 3.4)
            cr_cy = pos_cr_s[1] + cr_s.height * 0.5 - 295.0 * (cp ** 1.25)
            paste_centered(canvas, cr_2x, cr_cx, cr_cy, sx=1.0 - 0.10 * cp, sy=1.0 - 0.10 * cp, alpha=1.0 - 0.35 * cp)

            # Both yen bills flutter upward and cleanly off the top-right edge (0.20 -> 1.48s)
            yp = ease_in_out_cubic((t - 0.20) / 1.28) if t > 0.20 else 0.0
            y1_cx = pos_yen1_s[0] + yen1_s.width * 0.5 + 220.0 * (yp ** 1.2) + 8.0 * math.sin(t * 4.0)
            y1_cy = pos_yen1_s[1] + yen1_s.height * 0.5 - 320.0 * (yp ** 1.2)
            paste_centered(canvas, yen_2x, y1_cx, y1_cy, angle=5.0 * math.sin(t * 3.2) - 24.0 * yp, alpha=1.0 - 0.25 * yp)

            y2_cx = pos_yen2_s[0] + yen1_s.width * 0.5 + 240.0 * (yp ** 1.2) - 6.0 * math.sin(t * 3.6)
            y2_cy = pos_yen2_s[1] + yen1_s.height * 0.5 - 385.0 * (yp ** 1.2)
            paste_centered(canvas, yen_2x, y2_cx, y2_cy, sx=0.95, sy=0.95, angle=-6.0 + 4.0 * math.cos(t * 3.0) - 30.0 * yp, alpha=1.0 - 0.25 * yp)

        # 3. Crisp golden & mint 4-point sparkles riding the expanding radial wavefront!
        if wipe_active:
            u_w = clamp01((t - 1.66) / 0.68)
            star_ov = Image.new("RGBA", (WORK_W, WORK_H), (0, 0, 0, 0))
            sd = ImageDraw.Draw(star_ov)
            ring_alpha = int(250 * (math.sin(u_w * math.pi) ** 0.7))
            for idx, ang in enumerate(SPARKLE_ANGLES):
                r_star = max(30.0, wipe_r + (34.0 if idx % 2 == 0 else -30.0))
                sx_pt = WIPE_CX + r_star * math.cos(ang + u_w * 0.42)
                sy_pt = WIPE_CY + r_star * math.sin(ang + u_w * 0.42)
                if -60 < sx_pt < WORK_W + 60 and -60 < sy_pt < WORK_H + 60:
                    rad_s = (42.0 if idx % 2 == 0 else 28.0) * (0.75 + 0.35 * math.sin(u_w * math.pi))
                    col = (247, 206, 72, ring_alpha) if idx % 3 != 0 else (98, 214, 168, ring_alpha)
                    draw_4point_star(sd, sx_pt, sy_pt, rad_s, col)
            canvas.alpha_composite(star_ov)

        # 4. End-scene 11 sparkles & pink sakura petals (pop in right behind wave & twinkle/drift continuously!)
        if t >= 2.24:
            for idx, (sp_2x, (dx0, dy0)) in enumerate(decors_2x):
                st_delay = 2.24 + (idx % 5) * 0.08
                if t < st_delay:
                    continue
                dp = ease_out_back((t - st_delay) / 0.42)
                dcx = dx0 + decors_end[idx][0].width * 0.5
                dcy = dy0 + decors_end[idx][0].height * 0.5
                is_petal = idx in (1, 6, 8, 10)
                if is_petal:
                    drift_x = 5.5 * math.sin((t - 2.24) * 2.0 + idx)
                    drift_y = 7.5 * math.sin((t - 2.24) * 2.3 + idx * 0.7)
                    ang = 8.0 * math.sin((t - 2.24) * 2.1 + idx)
                    sc = dp
                else:
                    drift_x = 0.0
                    drift_y = 3.2 * math.sin((t - 2.24) * 2.8 + idx)
                    ang = 0.0
                    sc = dp * (0.90 + 0.16 * math.sin((t - 2.24) * 4.5 + idx * 1.3))
                paste_centered(canvas, sp_2x, dcx + drift_x, dcy + drift_y, sx=sc, sy=sc, angle=ang, alpha=clamp01((t - st_delay) / 0.22))

        # 5. Three personal app cards pop in cleanly one by one (2.42s, 2.82s, 3.22s) with pure-color bloom & gentle float!
        CARD_STARTS = [2.42, 2.82, 3.22]
        for idx, (c_2x, (cx0, cy0)) in enumerate(cards_2x):
            t0 = CARD_STARTS[idx]
            if t < t0:
                continue
            cp = (t - t0) / 0.46
            pop_s = ease_out_back(cp) if cp < 1.0 else 1.0
            fade_a = clamp01((t - t0) / 0.18)
            ccx = cx0 + cards_end[idx][0].width * 0.5
            ccy = cy0 + cards_end[idx][0].height * 0.5
            float_w = ease_out_cubic((t - t0 - 0.25) / 0.45) if t > t0 + 0.25 else 0.0
            fy = -6.5 * math.sin((t - t0) * 2.5 + idx * 1.9) * float_w
            fang = 1.6 * math.sin((t - t0) * 1.8 + idx * 1.3) * float_w
            if cp < 0.75:
                bloom_a = int(78 * math.sin((cp / 0.75) * math.pi))
                g_rgb = [(130, 232, 185), (138, 198, 245), (246, 206, 108)][idx]
                glow_ov = Image.new("RGBA", (WORK_W, WORK_H), (*g_rgb, 0))
                gd = ImageDraw.Draw(glow_ov)
                gr = int(125 * SX * pop_s)
                gd.ellipse([ccx * SX - gr, ccy * SY - gr, ccx * SX + gr, ccy * SY + gr], fill=(*g_rgb, bloom_a))
                glow_ov = glow_ov.filter(ImageFilter.GaussianBlur(28))
                canvas.alpha_composite(glow_ov)
            paste_centered(canvas, c_2x, ccx, ccy + fy, sx=pop_s, sy=pop_s, angle=fang, alpha=fade_a)

        # 6. Hero Machibako: starts cleanly UNCROPPED on right desk (t=0.00s), 2 continuous parabolic hops
        # along the open foreground desk ledge (y_ground=522 -> 505) with zero stalls, landing cleanly at t=1.65s!
        FG_DESK_Y_GROUND = 516.0  # slightly forward on open wooden desk ledge so feet ground cleanly in front of clutter!
        if t < 0.18:
            # Energetic takeoff anticipation crouch right on right desk spot (uncropped!)
            u = t / 0.18
            crouch = math.sin(u * math.pi)
            mcx = MS_CX0
            mcy = FG_DESK_Y_GROUND + 9.0 * crouch
            sx_m = 1.0 + 0.08 * crouch
            sy_m = 1.0 - 0.09 * crouch
            use_end_sprite = False
            shadow_h_frac = 0.0
            sh_y_src = 656.0
        elif t < 0.92:
            # Hop 1: continuous parabolic arc from right desk -> mid-right foreground ledge (no stall!)
            u = (t - 0.18) / 0.74
            # Slight contact crouch on landing (u > 0.88)
            mcx = MS_CX0 * (1.0 - u) + ((MS_CX0 + ME_CX0) * 0.5) * u
            arc = math.sin(u * math.pi)
            mcy = FG_DESK_Y_GROUND - 118.0 * arc
            sx_m = 1.0 - 0.06 * arc
            sy_m = 1.0 + 0.07 * arc
            use_end_sprite = False
            shadow_h_frac = arc
            sh_y_src = 656.0
        elif t < 1.65:
            # Hop 2: continuous parabolic arc from mid-right -> exact center desk landing by t=1.65s!
            u = (t - 0.92) / 0.73
            mcx = ((MS_CX0 + ME_CX0) * 0.5) * (1.0 - u) + ME_CX0 * u
            arc = math.sin(u * math.pi)
            y_base = FG_DESK_Y_GROUND * (1.0 - u) + ME_CY0 * u
            mcy = y_base - 112.0 * arc
            sx_m = 1.0 - 0.05 * arc
            sy_m = 1.0 + 0.06 * arc
            use_end_sprite = False
            shadow_h_frac = arc
            sh_y_src = 656.0 * (1.0 - u) + 642.0 * u
        else:
            # Proud center landing bounce -> cheering Machibako with joyful continuous bounce!
            mcx = ME_CX0
            dt = t - 1.65
            sh_y_src = 642.0
            if dt < 0.34:
                bp = dt / 0.34
                squish = math.sin(bp * math.pi * 2.0) * (1.0 - bp)
                sx_m = 1.0 + 0.09 * squish
                sy_m = 1.0 - 0.09 * squish
                mcy = ME_CY0 + 8.5 * max(0.0, squish)
                shadow_h_frac = max(0.0, -squish * 0.4)
            else:
                bob = math.sin((dt - 0.34) * 3.8)
                mcy = ME_CY0 - 6.5 * bob
                sx_m = 1.0 - 0.015 * bob
                sy_m = 1.0 + 0.018 * bob
                shadow_h_frac = max(0.0, bob * 0.25)
            # Clean arms-up swap right on peak rebound bounce (t=1.70s, hidden inside LED sparkle flash!)
            use_end_sprite = t >= 1.70

        # Grounded dynamic contact shadow on the wooden desk ledge (scales inversely with hop height!)
        sh_rgb = (108, 76, 38)
        sh_ov = Image.new("RGBA", (WORK_W, WORK_H), (*sh_rgb, 0))
        sh_d = ImageDraw.Draw(sh_ov)
        sh_rx = int(108 * SX * (1.0 - 0.36 * shadow_h_frac))
        sh_ry = int(18 * SY * (1.0 - 0.30 * shadow_h_frac))
        sh_alpha = int(74 * (1.0 - 0.55 * shadow_h_frac))
        sh_cx = mcx * SX
        sh_cy = sh_y_src * SY
        sh_d.ellipse([sh_cx - sh_rx, sh_cy - sh_ry, sh_cx + sh_rx, sh_cy + sh_ry], fill=(*sh_rgb, sh_alpha))
        sh_ov = sh_ov.filter(ImageFilter.GaussianBlur(14))
        canvas.alpha_composite(sh_ov)

        # Draw active Machibako sprite cleanly
        active_machi = machi_end_2x if use_end_sprite else machi_start_2x
        paste_centered(canvas, active_machi, mcx, mcy, sx=sx_m, sy=sy_m, alpha=1.0)

        # Pure-color mint LED burst right on center landing & magic wave trigger (zero dark blur fringe!)
        if t >= 1.62:
            led_pulse = 0.55 + 0.45 * math.sin((t - 1.62) * 5.2)
            if t < 2.22:
                led_pulse = max(led_pulse, 1.35 * math.sin(clamp01((t - 1.62) / 0.60) * math.pi))
            led_rgb = (128, 240, 190)
            led_ov = Image.new("RGBA", (WORK_W, WORK_H), (*led_rgb, 0))
            ld = ImageDraw.Draw(led_ov)
            lx = mcx * SX - 6.0 * SX
            ly = (mcy - 45.0) * SY
            lr = int(32.0 * SX * (0.85 + 0.45 * led_pulse))
            ld.ellipse([lx - lr, ly - lr, lx + lr, ly + lr], fill=(*led_rgb, int(min(155, 76 * led_pulse))))
            led_ov = led_ov.filter(ImageFilter.GaussianBlur(18))
            canvas.alpha_composite(led_ov)

        # 7. Smooth continuous dolly-in across full 6.00s (1.000x -> 1.072x) -> matches Shot 3's S2_END_ZOOM=1.072 seamlessly!
        zp = i / max(1, N_FRAMES - 1)
        scale = 1.0 + 0.072 * zp
        cw, ch = WORK_W / scale, WORK_H / scale
        x0c = (WORK_W - cw) * 0.5
        y0c = (WORK_H - ch) * 0.5
        cropped = canvas.convert("RGB").crop((x0c, y0c, x0c + cw, y0c + ch))
        cropped.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS).save(os.path.join(tmp, f"f_{i:04d}.png"))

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
    print(f"Rendered V5 2x-supersampled Shot 2: {OUT_MP4} ({N_FRAMES} frames @ {FPS}fps, {DURATION:.2f}s)")
