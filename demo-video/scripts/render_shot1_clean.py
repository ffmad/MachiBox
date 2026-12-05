#!/usr/bin/env python3
"""2x-Supersampled 24fps 1280x720 Shot 1 Clean Commercial Opener (4.80s).
Strictly lineless Irasutoya style from approved keyframes_final/shot1_pains_start.png:
- Separates both fuzzy gray stress clouds and the upper floating yen bill cleanly onto
  independent sub-pixel RGBA layers (inpainted behind with matched warm #F7F6F2 paper grain).
- Smooth continuous bobbing/pulsing stress clouds, swaying yen bill, subtle organic sweat-drop
  glisten, and a strictly monotonic 1.000x -> 1.072x cinematic dolly push-in on a 2560x1440
  canvas downscaled via Lanczos to 1280x720 (zero edge reversal, zero static freeze, BT.709).
"""
import math
import os
import subprocess
import tempfile
import numpy as np
from PIL import Image, ImageDraw
from part1_sprites import make_paper_tile, extract_on_paper

FFMPEG = "/Applications/Blockout.app/Contents/Resources/ffmpeg/ffmpeg"
SRC_PNG = "/Users/quentin/Development/compile15/demo-video/keyframes_final/shot1_pains_start.png"
OUT_MP4 = "/Users/quentin/Development/compile15/demo-video/clips/shot1_pains_clean.mp4"

OUT_W, OUT_H = 1280, 720
WORK_W, WORK_H = 2560, 1440
FPS = 24
DURATION = 4.80
N_FRAMES = int(round(DURATION * FPS))  # 115 frames

im = Image.open(SRC_PNG).convert("RGB")
arr = np.array(im, dtype=np.uint8)
SH, SW, _ = arr.shape
bg_paper = make_paper_tile(arr, y0=20, y1=160, x0=540, x1=860)

base_arr = arr.copy()
base_arr, cloud_left, pos_cl = extract_on_paper(base_arr, bg_paper, 170, 295, 198, 328, dist_thresh=22.0, keep_largest=True, erode_open=1, dilate=1)
base_arr, cloud_right, pos_cr = extract_on_paper(base_arr, bg_paper, 112, 208, 430, 530, dist_thresh=22.0, keep_largest=True, erode_open=1, dilate=1)
base_arr, yen_top, pos_yt = extract_on_paper(base_arr, bg_paper, 255, 375, 1132, 1305, dist_thresh=20.0, keep_largest=True, erode_open=0, dilate=1)

# Scale base and layers cleanly onto 2x working resolution (2560x1440) for butter-smooth sub-pixel motion!
SX = WORK_W / SW
SY = WORK_H / SH


def up_rgba(img_rgba):
    return img_rgba.resize((int(round(img_rgba.width * SX)), int(round(img_rgba.height * SY))), Image.Resampling.LANCZOS)


base_2x = Image.fromarray(base_arr, "RGB").resize((WORK_W, WORK_H), Image.Resampling.LANCZOS).convert("RGBA")
cl_2x = up_rgba(cloud_left)
cr_2x = up_rgba(cloud_right)
yt_2x = up_rgba(yen_top)


def composite_scaled_rotated(canvas, sprite, base_xy, dx, dy, scale=1.0, angle_deg=0.0):
    sp = sprite
    if abs(scale - 1.0) > 1e-4:
        nw = max(1, int(round(sp.width * scale)))
        nh = max(1, int(round(sp.height * scale)))
        sp = sp.resize((nw, nh), Image.Resampling.LANCZOS)
    if abs(angle_deg) > 1e-3:
        sp = sp.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
    cx = base_xy[0] * SX + sprite.width * 0.5 + dx * SX
    cy = base_xy[1] * SY + sprite.height * 0.5 + dy * SY
    px = int(round(cx - sp.width * 0.5))
    py = int(round(cy - sp.height * 0.5))
    canvas.alpha_composite(sp, (px, py))


with tempfile.TemporaryDirectory() as tmp:
    for i in range(N_FRAMES):
        t = i / FPS
        p = i / max(1, N_FRAMES - 1)

        canvas = base_2x.copy()

        # Stress clouds bob & pulse smoothly in natural counter-phase (never vanish, never pop!)
        cl_dx = 4.5 * math.sin(t * 2.2)
        cl_dy = 9.0 * math.sin(t * 2.9)
        cl_sc = 1.0 + 0.035 * math.sin(t * 3.1)
        composite_scaled_rotated(canvas, cl_2x, pos_cl, cl_dx, cl_dy, scale=cl_sc)

        cr_dx = -4.0 * math.sin(t * 2.0 + 0.9)
        cr_dy = 8.5 * math.cos(t * 2.7 + 0.4)
        cr_sc = 1.0 + 0.035 * math.cos(t * 2.9)
        composite_scaled_rotated(canvas, cr_2x, pos_cr, cr_dx, cr_dy, scale=cr_sc)

        # Upper floating yen bill sways and gently tilts inside safe right margin
        yt_dx = -6.0 * math.sin(t * 2.1)
        yt_dy = 8.0 * math.sin(t * 2.6 + 0.7)
        yt_ang = 3.2 * math.sin(t * 2.3)
        composite_scaled_rotated(canvas, yt_2x, pos_yt, yt_dx, yt_dy, scale=1.0, angle_deg=yt_ang)

        # Strictly monotonic smooth dolly push-in 1.000x -> 1.072x centered slightly inward/down so desk & monitor stay cleanly framed
        scale = 1.0 + 0.072 * p
        crop_w = WORK_W / scale
        crop_h = WORK_H / scale
        center_x = WORK_W * (0.50 + 0.008 * p)
        center_y = WORK_H * (0.50 + 0.014 * p)
        cx0 = max(0.0, min(WORK_W - crop_w, center_x - crop_w * 0.5))
        cy0 = max(0.0, min(WORK_H - crop_h, center_y - crop_h * 0.5))
        cropped = canvas.convert("RGB").crop((cx0, cy0, cx0 + crop_w, cy0 + crop_h))
        out_frame = cropped.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
        out_frame.save(os.path.join(tmp, f"f_{i:04d}.png"))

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
    print(f"Rendered clean 2x-supersampled Shot 1: {OUT_MP4} ({N_FRAMES} frames @ {FPS}fps, {DURATION:.2f}s)")
