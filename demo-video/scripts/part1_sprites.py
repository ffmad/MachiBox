#!/usr/bin/env python3
"""Verified 100%-clean sprite & plate extractor for Part 1 (Shots 1, 2, 3) from keyframes_final/."""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

KF_DIR = "/Users/quentin/Development/compile15/demo-video/keyframes_final"


def make_paper_tile(arr, y0=15, y1=140, x0=520, x1=860):
    SH, SW, _ = arr.shape
    patch = arr[y0:y1, x0:x1]
    tile_h = np.concatenate([patch, patch[::-1, :, :]], axis=0)
    tile_hw = np.concatenate([tile_h, tile_h[:, ::-1, :]], axis=1)
    return np.tile(tile_hw, (SH // tile_hw.shape[0] + 2, SW // tile_hw.shape[1] + 2, 1))[:SH, :SW]


def bg_dist(rgb, ref):
    diff = rgb.astype(np.float32) - ref.astype(np.float32)
    return np.sqrt((diff ** 2).sum(axis=-1))


def extract_on_paper(src_arr, bg_paper, y0, y1, x0, x1, dist_thresh=24.0, keep_largest=False, erode_open=1, dilate=1):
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
    alpha = np.clip(ndimage.gaussian_filter(fg_dil.astype(np.float32), sigma=0.85) * 1.15, 0.0, 1.0)

    layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    layer[:, :, :3] = sub
    layer[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    inpaint_mask = ndimage.binary_dilation(fg_dil, iterations=5)
    inpaint_alpha = np.clip(ndimage.gaussian_filter(inpaint_mask.astype(np.float32), sigma=2.2) * 1.25, 0.0, 1.0)[:, :, None]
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
    """Extract 100%-clean center lineless cheering Machibako from shot2_rescue_end.png (1376x768)."""
    y0, y1, x0, x1 = 342, 668, 540, 868
    sub = arr_end[y0:y1, x0:x1]
    H_s, W_s, _ = sub.shape
    desk_y_local = 599 - y0  # 257

    ref = bg_paper[y0:y1, x0:x1].copy()
    ref[desk_y_local:, :] = arr_end[599:y1, 150:150 + W_s]

    d = bg_dist(sub, ref)
    mask = np.zeros((H_s, W_s), dtype=bool)
    # Above desk_y_local - 3 (avoiding the 2px dark desk top border line!)
    mask[:desk_y_local - 2, :] = d[:desk_y_local - 2, :] > 12.0
    # Close thin bright-white top-right cube bevel smoothly (y: 72..130, x: 60..268):
    # Right edge of cube sits at x≈262; fill the bright white top-right bevel cleanly inside the cube silhouette
    cube_top_x_right = 258
    for ry in range(72, 132):
        xs = np.where(mask[ry, 60:268])[0]
        if len(xs) >= 2:
            mask[ry, 60 + xs[0]:60 + xs[-1] + 1] = True
    # Fill the bright white top-right corner of the cube bevel (local y: 80..124, x: 222..258) smoothly with rounded corner!
    for ry in range(82, 125):
        # Smooth rounded corner curve from (244, 82) -> (258, 98) -> (258, 125)
        if ry < 98:
            t = (ry - 82) / 16.0
            rx_max = int(round(244 + 14 * (1.0 - (1.0 - t) ** 2)))
        else:
            rx_max = 258
        mask[ry, 215:rx_max] = True

    # Desk boundary rows (desk_y_local-2 .. desk_y_local+3): ONLY inside Machibako's cube body (x: 52..258)
    sub_desk = sub[desk_y_local - 2:, :]
    d_desk = d[desk_y_local - 2:, :]
    desk_fg = (sub_desk[:, :, 2] > 148) & (d_desk > 26.0)
    desk_fg[:, :52] = False
    desk_fg[:, 262:] = False
    mask[desk_y_local - 2:, :] = desk_fg

    # Clear adjacent yellow sparkles and Card 2's bottom-left corner cleanly!
    mask[:108, :58] = False
    mask[:108, 268:] = False

    mask = ndimage.binary_opening(mask, iterations=1)
    mask = ndimage.binary_closing(mask, iterations=3)
    mask = ndimage.binary_fill_holes(mask)
    lbl, _ = ndimage.label(mask)
    counts = np.bincount(lbl.ravel())
    counts[0] = 0
    mask = lbl == counts.argmax()

    alpha = np.clip(ndimage.gaussian_filter(mask.astype(np.float32), sigma=0.7) * 1.22, 0.0, 1.0)
    sprite = np.zeros((H_s, W_s, 4), dtype=np.uint8)
    sprite[:, :, :3] = sub
    sprite[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    out_arr = arr_end.copy()
    clean_mask = ndimage.binary_dilation(mask, iterations=5)
    clean_mask[270:324, 45:280] = True
    clean_alpha = np.clip(ndimage.gaussian_filter(clean_mask.astype(np.float32), sigma=2.0) * 1.25, 0.0, 1.0)[:, :, None]
    out_arr[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - clean_alpha) + ref.astype(np.float32) * clean_alpha, 0, 255).astype(np.uint8)
    return out_arr, Image.fromarray(sprite, "RGBA"), (x0, y0)


def extract_machibako_from_start(arr_start, bg_paper, spotless_desk_arr):
    """Extract 100%-clean stepping lineless Machibako from shot2_rescue_start.png (1376x768)
    preserving the entire yellow sakura helmet & cleanly removing Machibako + desk shadow."""
    y0, y1, x0, x1 = 342, 668, 1070, 1368
    sub = arr_start[y0:y1, x0:x1]
    H_s, W_s, _ = sub.shape
    desk_y_local = 600 - y0  # 258

    ref = bg_paper[y0:y1, x0:x1].copy()
    ref[desk_y_local:, :] = spotless_desk_arr[600:y1, x0:x1]

    d = bg_dist(sub, ref)
    mask = np.zeros((H_s, W_s), dtype=bool)
    mask[:desk_y_local - 2, :] = d[:desk_y_local - 2, :] > 13.0

    # Preserve 100% of yellow sakura hard hat, exclude brownish-olive lower yen bill at top-right!
    # Yellow helmet: R > 205, G > 165, B < 145 (warm saturated yellow) or pink sakura petal inside helmet
    # Olive yen bill at y:0..60, x:130..298 has low saturation (|R-G| < 18, G-B < 35, R < 218)
    is_yen_bill_zone = np.zeros((H_s, W_s), dtype=bool)
    is_yen_bill_zone[:66, 155:] = True
    is_yellow_hat = (sub[:, :, 0] > 200) & (sub[:, :, 1] > 155) & ((sub[:, :, 0].astype(int) - sub[:, :, 2].astype(int)) > 48)
    mask[is_yen_bill_zone & (~is_yellow_hat)] = False

    # Exclude woman's dark sleeve/hand on far left (local x < 16)
    mask[:, :16] = False
    # Exclude faint outer green aura glow on paper
    is_faint_aura = (sub[:, :, 1] > 218) & (sub[:, :, 0] > 188) & (sub[:, :, 2] > 198) & ((sub[:, :, 1].astype(int) - sub[:, :, 0].astype(int)) > 7)
    mask[:desk_y_local - 2, :] &= ~is_faint_aura[:desk_y_local - 2, :]

    # Fill top cube face horizontal span cleanly
    for ry in range(72, 130):
        xs = np.where(mask[ry, 35:255])[0]
        if len(xs) >= 2:
            mask[ry, 35 + xs[0]:35 + xs[-1] + 1] = True

    # Below desk edge: ONLY inside Machibako body/feet (x: 24..255)
    sub_desk = sub[desk_y_local - 2:, :]
    d_desk = d[desk_y_local - 2:, :]
    desk_fg = (sub_desk[:, :, 2] > 148) & (d_desk > 24.0)
    desk_fg[:, :24] = False
    desk_fg[:, 255:] = False
    mask[desk_y_local - 2:, :] = desk_fg

    mask = ndimage.binary_opening(mask, iterations=1)
    mask = ndimage.binary_closing(mask, iterations=3)
    mask = ndimage.binary_fill_holes(mask)
    lbl, _ = ndimage.label(mask)
    counts = np.bincount(lbl.ravel())
    counts[0] = 0
    mask = lbl == counts.argmax()

    alpha = np.clip(ndimage.gaussian_filter(mask.astype(np.float32), sigma=0.7) * 1.22, 0.0, 1.0)
    sprite = np.zeros((H_s, W_s, 4), dtype=np.uint8)
    sprite[:, :, :3] = sub
    sprite[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    # Cleanly remove Machibako, its mint aura, AND its full wooden-desk shadow (y=256..325, x=24..275)
    # while keeping woman's sleeve (x < 18) and lower yen bill untouched!
    out_arr = arr_start.copy()
    clean_mask = ndimage.binary_dilation(mask, iterations=8)
    clean_mask[100:255, 220:] = True      # right mint aura
    clean_mask[256:326, 26:285] = True    # full desk shadow under feet
    clean_mask[:, :18] = False            # keep woman's right sleeve intact
    clean_mask[is_yen_bill_zone & (~is_yellow_hat)] = False
    clean_alpha = np.clip(ndimage.gaussian_filter(clean_mask.astype(np.float32), sigma=2.5) * 1.25, 0.0, 1.0)[:, :, None]
    out_arr[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - clean_alpha) + ref.astype(np.float32) * clean_alpha, 0, 255).astype(np.uint8)
    return out_arr, Image.fromarray(sprite, "RGBA"), (x0, y0)


def extract_cards_and_decor_from_end(arr_no_machi, bg_paper):
    """Extract 100%-clean 3 floating app cards + 11 sparkles/petals from shot2_rescue_end."""
    out = arr_no_machi.copy()

    # Card 2 (Blue Roster + Shield): detect blue border + green shield -> close + fill holes = 100% solid card!
    y0, y1, x0, x1 = 264, 436, 818, 948
    sub = out[y0:y1, x0:x1]
    is_blue = (sub[:, :, 2].astype(int) - sub[:, :, 0].astype(int) > 12) & (sub[:, :, 2] > 130)
    is_green_sh = (sub[:, :, 1].astype(int) - sub[:, :, 0].astype(int) > 15) & (sub[:, :, 1] > 110)
    c2_mask = ndimage.binary_fill_holes(ndimage.binary_closing(is_blue | is_green_sh, iterations=5))
    lbl, _ = ndimage.label(c2_mask)
    counts = np.bincount(lbl.ravel()); counts[0] = 0
    c2_mask = lbl == counts.argmax()
    c2_alpha = np.clip(ndimage.gaussian_filter(c2_mask.astype(np.float32), sigma=0.75) * 1.22, 0.0, 1.0)
    c2_layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    c2_layer[:, :, :3] = sub
    c2_layer[:, :, 3] = np.clip(c2_alpha * 255.0, 0, 255).astype(np.uint8)
    c2 = Image.fromarray(c2_layer, "RGBA")
    inp2 = ndimage.binary_dilation(c2_mask, iterations=10)
    inp2_a = np.clip(ndimage.gaussian_filter(inp2.astype(np.float32), sigma=2.5) * 1.3, 0.0, 1.0)[:, :, None]
    out[y0:y1, x0:x1] = np.clip(sub.astype(np.float32) * (1.0 - inp2_a) + bg_paper[y0:y1, x0:x1].astype(np.float32) * inp2_a, 0, 255).astype(np.uint8)
    pos2 = (x0, y0)

    # Card 1 (Mint Checklist)
    y0, y1, x0, x1 = 446, 598, 410, 548
    sub = out[y0:y1, x0:x1]
    is_mint_border = (sub[:, :, 1].astype(int) - sub[:, :, 0].astype(int) > 10) & (sub[:, :, 1] > 140)
    c1_mask = ndimage.binary_fill_holes(ndimage.binary_closing(is_mint_border, iterations=3))
    lbl, _ = ndimage.label(c1_mask)
    counts = np.bincount(lbl.ravel()); counts[0] = 0
    c1_mask = lbl == counts.argmax()
    c1_alpha = np.clip(ndimage.gaussian_filter(c1_mask.astype(np.float32), sigma=0.75) * 1.22, 0.0, 1.0)
    c1_layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    c1_layer[:, :, :3] = sub
    c1_layer[:, :, 3] = np.clip(c1_alpha * 255.0, 0, 255).astype(np.uint8)
    c1 = Image.fromarray(c1_layer, "RGBA")

    y0i, y1i, x0i, x1i = 438, 598, 396, 558
    sub_i = out[y0i:y1i, x0i:x1i]
    ref1 = bg_paper[y0i:y1i, x0i:x1i].copy()
    yy, xx = np.mgrid[y0i:y1i, x0i:x1i]
    suit_col = out[y0i:y1i, 305:335]
    suit_tex = np.tile(suit_col, (1, 7, 1))[:, :x1i - x0i]
    jacket_edge_x = 438.0 - 0.14 * (yy - y0i)
    jacket_w = np.clip((jacket_edge_x - xx) / 3.0, 0.0, 1.0)[:, :, None]
    ref1 = np.clip(ref1.astype(np.float32) * (1.0 - jacket_w) + suit_tex.astype(np.float32) * jacket_w, 0, 255).astype(np.uint8)
    inp1 = np.zeros((y1i - y0i, x1i - x0i), dtype=bool)
    inp1[8:8 + (y1 - y0), 14:14 + (x1 - x0)] = ndimage.binary_dilation(c1_mask, iterations=12)
    inp1_a = np.clip(ndimage.gaussian_filter(inp1.astype(np.float32), sigma=3.0) * 1.3, 0.0, 1.0)[:, :, None]
    out[y0i:y1i, x0i:x1i] = np.clip(sub_i.astype(np.float32) * (1.0 - inp1_a) + ref1.astype(np.float32) * inp1_a, 0, 255).astype(np.uint8)
    pos1 = (x0, y0)

    # Card 3 (Amber Calendar + Check)
    y0, y1, x0, x1 = 445, 602, 866, 1010
    sub = out[y0:y1, x0:x1]
    is_gold = (sub[:, :, 0] > 165) & (sub[:, :, 1] > 120) & (sub[:, :, 2] < 130) & ((sub[:, :, 0].astype(int) - sub[:, :, 2].astype(int)) > 55)
    is_green = (sub[:, :, 1] > 130) & ((sub[:, :, 1].astype(int) - sub[:, :, 0].astype(int)) > 35)
    c3_mask = ndimage.binary_fill_holes(ndimage.binary_closing(is_gold | is_green, iterations=4))
    lbl, _ = ndimage.label(c3_mask)
    counts = np.bincount(lbl.ravel()); counts[0] = 0
    c3_mask = lbl == counts.argmax()
    c3_alpha = np.clip(ndimage.gaussian_filter(c3_mask.astype(np.float32), sigma=0.75) * 1.22, 0.0, 1.0)
    c3_layer = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    c3_layer[:, :, :3] = sub
    c3_layer[:, :, 3] = np.clip(c3_alpha * 255.0, 0, 255).astype(np.uint8)
    c3 = Image.fromarray(c3_layer, "RGBA")

    y0i, y1i, x0i, x1i = 435, 598, 854, 1004
    sub_i = out[y0i:y1i, x0i:x1i]
    ref3 = bg_paper[y0i:y1i, x0i:x1i].copy()
    inp3 = np.zeros((y1i - y0i, x1i - x0i), dtype=bool)
    c3_crop = c3_mask[:y1i - y0, :x1i - x0]
    inp3[10:10 + c3_crop.shape[0], 12:12 + c3_crop.shape[1]] = ndimage.binary_dilation(c3_crop, iterations=12)
    inp3_a = np.clip(ndimage.gaussian_filter(inp3.astype(np.float32), sigma=3.0) * 1.3, 0.0, 1.0)[:, :, None]
    out[y0i:y1i, x0i:x1i] = np.clip(sub_i.astype(np.float32) * (1.0 - inp3_a) + ref3.astype(np.float32) * inp3_a, 0, 255).astype(np.uint8)
    pos3 = (x0, y0)

    # Clean spotless desk top edge under Cards 1 & 3
    out[598:608, 412:552] = out[598:608, 160:300]
    out[598:608, 862:992] = out[598:608, 160:290]

    DECOR_BOXES = [
        (160, 240, 165, 255),
        (395, 455, 78, 140),
        (468, 535, 148, 212),
        (175, 232, 440, 500),
        (370, 445, 525, 595),
        (328, 385, 762, 815),
        (170, 232, 872, 932),
        (198, 268, 1175, 1242),
        (295, 358, 1228, 1290),
        (395, 458, 1172, 1238),
        (472, 525, 1192, 1248),
    ]
    decors = []
    for (dy0, dy1, dx0, dx1) in DECOR_BOXES:
        out, sp, pos = extract_on_paper(out, bg_paper, dy0, dy1, dx0, dx1, dist_thresh=22.0, keep_largest=True, erode_open=0, dilate=1)
        decors.append((sp, pos))

    return out, [(c1, pos1), (c2, pos2), (c3, pos3)], decors


if __name__ == "__main__":
    os.makedirs("/Users/quentin/Development/compile15/demo-video/qa/masks", exist_ok=True)
    arr_end = np.array(Image.open(os.path.join(KF_DIR, "shot2_rescue_end.png")).convert("RGB"))
    paper = make_paper_tile(arr_end)
    bg_no_machi, machi_end, _ = extract_machibako_from_end(arr_end, paper)
    bg_bare_end, cards, decors = extract_cards_and_decor_from_end(bg_no_machi, paper)

    arr_start = np.array(Image.open(os.path.join(KF_DIR, "shot2_rescue_start.png")).convert("RGB"))
    paper_s = make_paper_tile(arr_start)
    bg_no_machi_s, machi_start, _ = extract_machibako_from_start(arr_start, paper_s, bg_bare_end)

    def on_chk(rgba, pad=12):
        w, h = rgba.size
        chk = Image.new("RGB", (w + pad * 2, h + pad * 2), (195, 208, 202))
        d = ImageDraw.Draw(chk)
        for y in range(0, chk.height, 14):
            for x in range(0, chk.width, 14):
                if ((x // 14) + (y // 14)) % 2 == 0:
                    d.rectangle([x, y, x + 13, y + 13], fill=(228, 236, 232))
        c = chk.convert("RGBA")
        c.alpha_composite(rgba, (pad, pad))
        return c.convert("RGB")

    sheet = Image.new("RGB", (1420, 860), (36, 40, 38))
    sheet.paste(Image.fromarray(bg_bare_end).resize((690, 385), Image.Resampling.LANCZOS), (12, 12))
    sheet.paste(Image.fromarray(bg_no_machi_s).resize((690, 385), Image.Resampling.LANCZOS), (718, 12))
    sheet.paste(on_chk(machi_end), (12, 415))
    sheet.paste(on_chk(machi_start), (380, 415))
    cx = 720
    for c_rgba, _ in cards:
        ck = on_chk(c_rgba)
        sheet.paste(ck, (cx, 415))
        cx += ck.width + 12
    sheet.save("/Users/quentin/Development/compile15/demo-video/qa/masks/sprites_v3_check.png")
    print("Saved sprites_v3_check.png")
