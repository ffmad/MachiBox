#!/usr/bin/env python3
"""Extract & verify clean RGBA sprite cutouts and inpainted background plates for Part 1 (Shots 1-3)."""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT_DIR = "/Users/quentin/Development/compile15/demo-video/qa/masks"
os.makedirs(OUT_DIR, exist_ok=True)


def make_paper_tile(arr, y0=15, y1=140, x0=520, x1=860):
    SH, SW, _ = arr.shape
    patch = arr[y0:y1, x0:x1]
    tile_h = np.concatenate([patch, patch[::-1, :, :]], axis=0)
    tile_hw = np.concatenate([tile_h, tile_h[:, ::-1, :]], axis=1)
    return np.tile(tile_hw, (SH // tile_hw.shape[0] + 2, SW // tile_hw.shape[1] + 2, 1))[:SH, :SW]


def make_desk_tile(arr, y0=612, y1=685, x0=160, x1=420):
    """Build seamless warm wooden desk tile from clean desk strip in shot2_rescue_end.png."""
    SH, SW, _ = arr.shape
    patch = arr[y0:y1, x0:x1]
    tile_w = np.concatenate([patch, patch[:, ::-1, :]], axis=1)
    tiled = np.tile(tile_w, (1, SW // tile_w.shape[1] + 2, 1))[:, :SW]
    return tiled  # shape (y1-y0, SW, 3)


def bg_dist(rgb, paper_rgb):
    diff = rgb.astype(np.float32) - paper_rgb.astype(np.float32)
    return np.sqrt((diff ** 2).sum(axis=-1))


def extract_on_paper(src_arr, bg_paper, y0, y1, x0, x1, dist_thresh=24.0, keep_largest=False, erode_open=1, dilate=1):
    """Extract foreground object on warm paper, return (inpainted_arr, sprite_rgba, (x0, y0))."""
    sub = src_arr[y0:y1, x0:x1]
    sub_bg = bg_paper[y0:y1, x0:x1]
    d = bg_dist(sub, sub_bg)
    mask = d > dist_thresh
    if erode_open > 0:
        mask = ndimage.binary_opening(mask, iterations=erode_open)
    mask = ndimage.binary_fill_holes(mask)
    if keep_largest:
        lbl, n = ndimage.label(mask)
        if n > 0:
            counts = np.bincount(lbl.ravel())
            counts[0] = 0
            mask = lbl == counts.argmax()

    fg_dil = ndimage.binary_dilation(mask, iterations=dilate)
    alpha = np.clip(ndimage.gaussian_filter(fg_dil.astype(np.float32), sigma=0.9) * 1.15, 0.0, 1.0)

    layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    layer[:, :, :3] = sub
    layer[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    inpaint_mask = ndimage.binary_dilation(fg_dil, iterations=4)
    inpaint_alpha = np.clip(ndimage.gaussian_filter(inpaint_mask.astype(np.float32), sigma=2.0) * 1.25, 0.0, 1.0)[:, :, None]
    out_arr = src_arr.copy()
    sub_bg_f = sub_bg.astype(np.float32)
    border = ndimage.binary_dilation(inpaint_mask, iterations=5) & (~inpaint_mask)
    bpx = sub[border]
    bpx = bpx[(bpx[:, 0] > 230) & (bpx[:, 1] > 230)]
    if len(bpx) > 15:
        sub_bg_f = np.clip(sub_bg_f + (bpx.mean(axis=0) - sub_bg_f.mean(axis=(0, 1))), 0, 255)
    out_arr[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - inpaint_alpha) + sub_bg_f * inpaint_alpha, 0, 255).astype(np.uint8)
    return out_arr, Image.fromarray(layer, "RGBA"), (x0, y0)


def extract_machibako_from_end(arr_end, bg_paper):
    """Cleanly extract center lineless Machibako from shot2_rescue_end.png (1376x768)
    handling both paper background (y < 599) and wooden desk (y >= 599) cleanly!"""
    y0, y1, x0, x1 = 342, 668, 540, 868
    sub = arr_end[y0:y1, x0:x1]
    H_s, W_s, _ = sub.shape
    desk_y_local = 599 - y0  # row where desk top edge begins

    # Background reference: paper above desk_y_local, warm desk brown below desk_y_local
    ref = bg_paper[y0:y1, x0:x1].copy()
    # Copy clean desk rows from left spotless desk (x=150..150+W_s) for y >= 599
    clean_desk_patch = arr_end[599:y1, 150:150 + W_s]
    ref[desk_y_local:, :] = clean_desk_patch

    # Also exclude the small sparkle at top-left/top-right corners of box (not touching Machibako)
    d = bg_dist(sub, ref)
    # Note: Machibako's body is bright white/silver, feet are warm white, shadow is dark brown on desk
    # Exclude the soft drop shadow under feet from sprite (we draw crisp dynamic shadow during animation!)
    # On desk (y >= desk_y_local): feet & bottom rim are BRIGHT (R>180, G>180, B>170) vs warm brown desk (R~198, G~156, B~106 -> B<145)
    mask = np.zeros((H_s, W_s), dtype=bool)
    mask[:desk_y_local, :] = d[:desk_y_local, :] > 20.0
    # Include bright white face interior too (handled by binary_fill_holes)
    # On desk: Machibako body/feet have B > 152 (cool white/silver/cream feet) whereas wooden desk has B < 138!
    sub_desk = sub[desk_y_local:, :]
    mask[desk_y_local:, :] = (sub_desk[:, :, 2] > 145) & (d[desk_y_local:, :] > 28.0)

    # Clear tiny corners where adjacent yellow sparkles could enter (top-left x<55, y<105; top-right x>220, y<50)
    mask[:105, :55] = False
    mask[:55, 220:] = False

    mask = ndimage.binary_opening(mask, iterations=1)
    mask = ndimage.binary_fill_holes(mask)
    # Keep single largest connected component (Machibako body + helmet + arms + feet!)
    lbl, n = ndimage.label(mask)
    counts = np.bincount(lbl.ravel())
    counts[0] = 0
    mask = lbl == counts.argmax()

    fg_dil = ndimage.binary_dilation(mask, iterations=1)
    alpha = np.clip(ndimage.gaussian_filter(fg_dil.astype(np.float32), sigma=0.75) * 1.18, 0.0, 1.0)

    sprite = np.zeros((H_s, W_s, 4), dtype=np.uint8)
    sprite[:, :, :3] = sub
    sprite[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    # Build clean background plate with Machibako AND its desk drop-shadow cleanly removed
    out_arr = arr_end.copy()
    # Above desk: replace Machibako region with paper; below desk: replace Machibako + shadow oval with spotless desk
    clean_mask = ndimage.binary_dilation(mask, iterations=5)
    # Add shadow area under feet (y: 625..665, x: 600..800 in global -> local y: 283..323, x: 60..260)
    clean_mask[270:324, 45:280] = True
    clean_alpha = np.clip(ndimage.gaussian_filter(clean_mask.astype(np.float32), sigma=2.0) * 1.25, 0.0, 1.0)[:, :, None]
    out_arr[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - clean_alpha) + ref.astype(np.float32) * clean_alpha, 0, 255).astype(np.uint8)
    return out_arr, Image.fromarray(sprite, "RGBA"), (x0, y0)


def extract_cards_from_end(arr_no_machi, bg_paper):
    """Extract the 3 floating app cards from shot2_rescue_end (after Machibako removed).
    Returns (bg_no_cards, [(sprite_rgba, (x0, y0)), ...])."""
    out = arr_no_machi.copy()
    cards = []

    # Card 2 (Blue Roster+Shield): 100% pure paper around it! x:818..948, y:264..436
    out, c2, pos2 = extract_on_paper(out, bg_paper, 264, 436, 818, 948, dist_thresh=18.0, keep_largest=True, erode_open=0, dilate=1)

    # Card 1 (Mint Checklist): x:410..548, y:446..598. Left side touches dark navy suit jacket (R<110, G<120, B<135)
    y0, y1, x0, x1 = 446, 598, 410, 548
    sub = out[y0:y1, x0:x1]
    # Card 1 is bright white/mint/green (min RGB or luminance > 155, or green/mint G > R + 8) whereas suit is dark blue (max RGB < 130)
    is_suit = (sub[:, :, 0] < 115) & (sub[:, :, 1] < 125) & (sub[:, :, 2] < 145)
    is_paper = bg_dist(sub, bg_paper[y0:y1, x0:x1]) < 15.0
    # Wait: card interior is bright white (close to paper), so detect the mint-green border first, fill holes!
    is_mint_border = (sub[:, :, 1].astype(int) - sub[:, :, 0].astype(int) > 10) & (sub[:, :, 1] > 140)
    c1_mask = ndimage.binary_fill_holes(ndimage.binary_closing(is_mint_border, iterations=3))
    lbl, n = ndimage.label(c1_mask)
    counts = np.bincount(lbl.ravel()); counts[0] = 0
    c1_mask = lbl == counts.argmax()
    c1_dil = ndimage.binary_dilation(c1_mask, iterations=2)
    c1_alpha = np.clip(ndimage.gaussian_filter(c1_dil.astype(np.float32), sigma=0.9) * 1.15, 0.0, 1.0)
    c1_layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    c1_layer[:, :, :3] = sub
    c1_layer[:, :, 3] = np.clip(c1_alpha * 255.0, 0, 255).astype(np.uint8)
    c1 = Image.fromarray(c1_layer, "RGBA")
    # Inpaint behind Card 1: where x < 434 (global) & y > 470, fill with suit dark blue sampled from x=395..408; else fill with paper
    ref1 = bg_paper[y0:y1, x0:x1].copy()
    suit_strip = out[y0:y1, 392:406].mean(axis=1, keepdims=True)  # matches exact vertical suit shading
    # In global coords, man's right jacket edge goes diagonally down-left from (465,446) to (422,598)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    suit_region = xx < (445 - 0.12 * (yy - y0))
    # Smooth suit color fill with subtle texture from x=380..410
    suit_tex = np.tile(out[y0:y1, 385:408], (1, 8, 1))[:, :x1 - x0]
    ref1[suit_region] = suit_tex[suit_region]
    inp1 = ndimage.binary_dilation(c1_dil, iterations=4)
    inp1_a = np.clip(ndimage.gaussian_filter(inp1.astype(np.float32), sigma=2.0) * 1.2, 0.0, 1.0)[:, :, None]
    out[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - inp1_a) + ref1.astype(np.float32) * inp1_a, 0, 255).astype(np.uint8)
    pos1 = (x0, y0)

    # Card 3 (Amber Calendar + Check): x:866..1010, y:445..602. Detect warm gold/amber border + green circle, fill holes!
    y0, y1, x0, x1 = 445, 602, 866, 1010
    sub = out[y0:y1, x0:x1]
    is_gold = (sub[:, :, 0] > 165) & (sub[:, :, 1] > 120) & (sub[:, :, 2] < 130) & ((sub[:, :, 0].astype(int) - sub[:, :, 2].astype(int)) > 55)
    is_green = (sub[:, :, 1] > 130) & ((sub[:, :, 1].astype(int) - sub[:, :, 0].astype(int)) > 35)
    c3_mask = ndimage.binary_fill_holes(ndimage.binary_closing(is_gold | is_green, iterations=4))
    lbl, n = ndimage.label(c3_mask)
    counts = np.bincount(lbl.ravel()); counts[0] = 0
    c3_mask = lbl == counts.argmax()
    c3_dil = ndimage.binary_dilation(c3_mask, iterations=2)
    c3_alpha = np.clip(ndimage.gaussian_filter(c3_dil.astype(np.float32), sigma=0.9) * 1.15, 0.0, 1.0)
    c3_layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    c3_layer[:, :, :3] = sub
    c3_layer[:, :, 3] = np.clip(c3_alpha * 255.0, 0, 255).astype(np.uint8)
    c3 = Image.fromarray(c3_layer, "RGBA")
    # Behind Card 3 is almost 100% paper (tiny sliver of woman's white sleeve at x > 995, y > 475 -> white/light grey matches paper nicely)
    ref3 = bg_paper[y0:y1, x0:x1].copy()
    inp3 = ndimage.binary_dilation(c3_dil, iterations=4)
    inp3_a = np.clip(ndimage.gaussian_filter(inp3.astype(np.float32), sigma=2.0) * 1.2, 0.0, 1.0)[:, :, None]
    out[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - inp3_a) + ref3.astype(np.float32) * inp3_a, 0, 255).astype(np.uint8)
    pos3 = (x0, y0)

    return out, [(c1, pos1), (c2, pos2), (c3, pos3)]


# Run verification on shot2_rescue_end.png
im_end = Image.open("/Users/quentin/Development/compile15/demo-video/keyframes_final/shot2_rescue_end.png").convert("RGB")
arr_end = np.array(im_end, dtype=np.uint8)
paper_end = make_paper_tile(arr_end)

bg_no_machi, machi_end_rgba, machi_end_pos = extract_machibako_from_end(arr_end, paper_end)
bg_clean_end, cards = extract_cards_from_end(bg_no_machi, paper_end)

# Also extract all sparkles & petals from bg_clean_end!
DECOR_BOXES = [
    (160, 240, 165, 255),   # left top star
    (395, 455, 78, 140),    # left petal
    (468, 535, 148, 212),   # left bottom star
    (175, 232, 440, 500),   # mid-left top star
    (370, 445, 525, 595),   # mid-left star
    (328, 385, 762, 815),   # mid-right small star
    (170, 232, 872, 932),   # top-right petal
    (198, 268, 1175, 1242), # far-right top star
    (295, 358, 1228, 1290), # far-right mid petal
    (395, 458, 1172, 1238), # far-right mid star
    (472, 525, 1192, 1248), # far-right low petal
]
bg_bare = bg_clean_end.copy()
decors = []
for (y0, y1, x0, x1) in DECOR_BOXES:
    bg_bare, sp, pos = extract_on_paper(bg_bare, paper_end, y0, y1, x0, x1, dist_thresh=22.0, keep_largest=True, erode_open=0, dilate=1)
    decors.append((sp, pos))

# Save visual verification sheet: top-left = bg_bare (characters + spotless desk ONLY!), top-right = machi_end on checkerboard, bottom = 3 cards on checkerboard
def on_checker(rgba_img, pad=16):
    w, h = rgba_img.size
    cw, ch = w + pad * 2, h + pad * 2
    chk = Image.new("RGB", (cw, ch), (200, 210, 205))
    d = ImageDraw.Draw(chk)
    for y in range(0, ch, 16):
        for x in range(0, cw, 16):
            if ((x // 16) + (y // 16)) % 2 == 0:
                d.rectangle([x, y, x + 15, y + 15], fill=(230, 236, 232))
    chk_a = chk.convert("RGBA")
    chk_a.alpha_composite(rgba_img, (pad, pad))
    return chk_a.convert("RGB")

sheet = Image.new("RGB", (1400, 900), (40, 44, 42))
sheet.paste(Image.fromarray(bg_bare).resize((688, 384), Image.Resampling.LANCZOS), (10, 10))
sheet.paste(Image.fromarray(bg_no_machi).resize((688, 384), Image.Resampling.LANCZOS), (702, 10))
sheet.paste(on_checker(machi_end_rgba), (10, 410))
cx = 390
for c_rgba, _ in cards:
    ck = on_checker(c_rgba)
    sheet.paste(ck, (cx, 410))
    cx += ck.width + 16
sheet.save(os.path.join(OUT_DIR, "sprites_end_check.png"))
print("Saved sprites_end_check.png cleanly.")
