# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow"]
# ///
"""Generate painterly Breath-of-the-Wild-style textures for Lincoln's MPFB2 character model.

Standalone usage:
  uv run tools/lincoln_textures.py --out /tmp/lincoln_tex
Pass --pbr to also synthesize optional normal and roughness maps for PBR lookdev.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import shutil

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

MPFB_DATA = Path.home() / "Library/Application Support/Blender/5.3/extensions/.user/blender_org/mpfb/data"


def fbm_noise(h: int, w: int, seed: int, octaves=(16, 48, 128, 384), weights=(0.35, 0.30, 0.20, 0.15)) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    for res, wt in zip(octaves, weights):
        grid = rng.normal(0.0, 1.0, (res, res)).astype(np.float32)
        im = Image.fromarray(((grid * 0.25 + 0.5).clip(0, 1) * 255).astype(np.uint8))
        up = np.asarray(im.resize((w, h), Image.Resampling.BICUBIC), dtype=np.float32) / 255.0 - 0.5
        acc += up * wt
    return acc


def height_to_normal(height: np.ndarray, strength: float = 2.5) -> Image.Image:
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = dy
    nz = np.ones_like(height)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack([(nx / norm) * 0.5 + 0.5, (ny / norm) * 0.5 + 0.5, (nz / norm) * 0.5 + 0.5], axis=-1)
    return Image.fromarray((rgb.clip(0, 1) * 255).astype(np.uint8), mode="RGB")


def make_skin_textures(tex_dir: Path, include_pbr: bool):
    src_alb = MPFB_DATA / "skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png"
    src_nrm = MPFB_DATA / "skins/mindfront_aksel_skin/Aksel_Skin_NRM.png"
    src_spec = MPFB_DATA / "skins/mindfront_aksel_skin/Aksel_Skin_SPEC.png"

    raw = Image.open(src_alb).convert("RGB").resize((2048, 2048), Image.Resampling.LANCZOS)
    # Painterly BotW smoothing: erase pores/grit & compress harsh dark photo creases into clean peach skin
    smooth = raw.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(4.5))
    r_arr = np.asarray(raw, dtype=np.float32) / 255.0
    s_arr = np.asarray(smooth, dtype=np.float32) / 255.0
    arr = s_arr * 0.84 + r_arr * 0.16

    # Clean Hands UV island (bottom-center y in [1580..2048], x in [720..1580]) for smooth cel shading
    hand_smooth = raw.filter(ImageFilter.GaussianBlur(9.0))
    hs_arr = np.asarray(hand_smooth, dtype=np.float32) / 255.0
    yy, xx = np.mgrid[0:2048, 0:2048]
    hand_mask = ((yy >= 1580) & (xx >= 720) & (xx <= 1580)).astype(np.float32)[..., None]
    arr = arr * (1.0 - 0.80 * hand_mask) + hs_arr * (0.80 * hand_mask)
    hand_target = np.array([0.88, 0.72, 0.60], dtype=np.float32)
    hand_lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    hand_grime = np.clip((0.68 - hand_lum) / 0.35, 0.0, 1.0)[..., None] * hand_mask
    arr = arr * (1.0 - 0.65 * hand_grime) + hand_target * (0.65 * hand_grime)

    # Lift overly dark shadows in eye sockets / nostrils toward warm teen peach-cream
    base_peach = np.array([0.89, 0.73, 0.61], dtype=np.float32)
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    sat = arr.max(axis=-1) - arr.min(axis=-1)
    dark_mud = np.clip((0.56 - lum) / 0.35, 0.0, 1.0) * np.clip(1.0 - sat * 2.4, 0.0, 1.0)
    arr = arr * (1.0 - 0.80 * dark_mud[..., None]) + base_peach * (0.80 * dark_mud[..., None])

    # Clean fair neutral-warm teen BotW complexion + subtle cheek warmth + neutralize orange-red nose cast
    arr = np.clip(arr * np.array([1.03, 1.01, 0.98], dtype=np.float32) + np.array([0.03, 0.03, 0.03], dtype=np.float32), 0.0, 1.0)
    face_island = ((yy >= 680) & (yy <= 1360) & (xx >= 1520)).astype(np.float32)
    red_excess = np.clip((arr[..., 0] - arr[..., 2] - 0.25) / 0.25, 0.0, 1.0) * face_island * 0.28
    fair_peach = np.array([0.89, 0.74, 0.63], dtype=np.float32)
    arr = arr * (1.0 - red_excess[..., None]) + fair_peach * red_excess[..., None]
    cheek_warm = (
        np.exp(-(((xx - 1835) / 55.0) ** 2 + ((yy - 930) / 55.0) ** 2))
        + np.exp(-(((xx - 1835) / 55.0) ** 2 + ((yy - 1125) / 55.0) ** 2))
    ) * 0.16
    arr = np.clip(arr + cheek_warm[..., None] * np.array([0.018, -0.002, -0.004], dtype=np.float32), 0.0, 1.0)

    # A broad skin midtone lets the lighting describe the jaw instead of painting a second crease.
    wash = np.clip((xx - 1510) / 100, 0, 1) * np.clip((375 - abs(yy - 1058)) / 90, 0, 1)
    wash = (0.42 * wash).astype(np.float32)[..., None]
    arr = arr * (1.0 - wash) + np.array([0.87, 0.685, 0.58], dtype=np.float32) * wash
    # The lip seam crosses a UV fold. Follow both sides of it, fading toward the corners.
    side = abs(yy - 1058.5)
    lip = np.exp(-(((xx - 1858) / 26) ** 4 + (side / 43) ** 4))
    seam = np.exp(-(((xx - 1860) / 18) ** 4 + (side / 46) ** 4))
    arr -= lip[..., None] * np.array([0.018, 0.050, 0.029], dtype=np.float32)
    arr -= seam[..., None] * np.array([0.084, 0.083, 0.068], dtype=np.float32)
    # Soft lid shadow and flushed upper cheek. Keep the lower face clear.
    lids = np.exp(-(((xx - 1705) / 12) ** 2 + ((side - 66) / 30) ** 4))
    blush = np.exp(-(((xx - 1772) / 32) ** 2 + ((side - 97) / 46) ** 2))
    arr -= lids[..., None] * np.array([0.074, 0.07, 0.054], dtype=np.float32)
    arr += blush[..., None] * np.array([0.012, -0.023, -0.012], dtype=np.float32)
    ear_ao = (
        np.exp(-(((xx - 1728.0) / 22.0) ** 2 + ((yy - 771.0) / 18.0) ** 2))
        + np.exp(-(((xx - 1728.0) / 22.0) ** 2 + ((yy - 1346.0) / 18.0) ** 2))
    )
    arr = np.clip(arr - ear_ao[..., None] * np.array([0.055, 0.080, 0.075], dtype=np.float32), 0.0, 1.0)
    Image.fromarray((arr * 255).astype(np.uint8)).save(tex_dir / "skin_albedo.png", optimize=True)

    if include_pbr and src_nrm.exists() and src_spec.exists():
        nrm = Image.open(src_nrm).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
        n_arr = np.asarray(nrm, dtype=np.float32)
        flat = np.array([128.0, 128.0, 255.0], dtype=np.float32)
        n_arr = flat + (n_arr - flat) * 0.20
        Image.fromarray(np.clip(n_arr, 0, 255).astype(np.uint8)).save(tex_dir / "skin_normal.png", optimize=True)

        spec = np.asarray(Image.open(src_spec).convert("L").resize((1024, 1024), Image.Resampling.LANCZOS), dtype=np.float32) / 255.0
        rough = np.clip(0.68 - spec * 0.22, 0.42, 0.76)
        Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(tex_dir / "skin_roughness.png", optimize=True)


def paint_stylized_eye_on(arr: np.ndarray, cx: float, cy: float, r_iris: float = 128.0, r_pupil: float = 50.0):
    h, w, _ = arr.shape
    yy, xx = np.mgrid[0:h, 0:w]
    dx = xx - cx
    dy = yy - cy
    dist = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)

    in_eye = dist < 275.0
    sclera_grad = np.clip(1.0 - (dist / 290.0) ** 2 * 0.14, 0.80, 1.0)
    sclera_col = np.stack([0.82 * sclera_grad, 0.79 * sclera_grad, 0.77 * sclera_grad], axis=-1)
    lid_shade = np.clip((-dy - 2.0) / 130.0, 0.0, 1.0) * 0.24
    sclera_col *= (1.0 - lid_shade[..., None])

    t_r = np.clip(dist / r_iris, 0.0, 1.5)
    spokes = 0.5 + 0.5 * np.sin(ang * 24.0 + np.sin(ang * 7.0) * 1.4)
    iris_slate = np.array([0.27, 0.35, 0.40], dtype=np.float32)
    iris_amber = np.array([0.39, 0.40, 0.32], dtype=np.float32)
    iris_limbal = np.array([0.11, 0.15, 0.19], dtype=np.float32)

    iris_col = iris_slate[None, None, :] * (0.86 + 0.24 * spokes[..., None])
    inner_ring = np.exp(-((t_r - 0.50) / 0.18) ** 2)
    lower_glow = np.clip((dy / r_iris) * 0.65 + 0.35, 0.25, 1.0)
    iris_col = iris_col * (1.0 - 0.38 * inner_ring[..., None]) + iris_amber[None, None, :] * (0.38 * inner_ring[..., None])
    iris_col *= (0.88 + 0.18 * lower_glow[..., None])

    limbal_w = np.clip((t_r - 0.80) / 0.18, 0.0, 1.0)
    iris_col = iris_col * (1.0 - 0.82 * limbal_w[..., None]) + iris_limbal[None, None, :] * (0.82 * limbal_w[..., None])
    iris_col *= (1.0 - lid_shade[..., None] * 0.9)

    iris_alpha = np.clip((r_iris - dist) / 3.5, 0.0, 1.0)
    pupil_alpha = np.clip((r_pupil - dist) / 3.0, 0.0, 1.0)

    eye_rgb = sclera_col * (1.0 - iris_alpha[..., None]) + iris_col * iris_alpha[..., None]
    pupil_col = np.array([0.04, 0.05, 0.05], dtype=np.float32)
    eye_rgb = eye_rgb * (1.0 - pupil_alpha[..., None]) + pupil_col[None, None, :] * pupil_alpha[..., None]

    # Clean BotW specular catchlights
    c1 = np.exp(-(((dx + 34.0) / 19.0) ** 2 + ((dy + 34.0) / 16.0) ** 2) ** 2)
    c2 = np.exp(-(((dx - 36.0) / 9.5) ** 2 + ((dy - 38.0) / 9.5) ** 2) ** 2)
    catch = np.clip(c1 + 0.72 * c2, 0.0, 1.0)
    eye_rgb = eye_rgb * (1.0 - catch[..., None]) + np.array([0.99, 0.99, 0.98], dtype=np.float32) * catch[..., None]

    arr[in_eye, :3] = eye_rgb[in_eye]


def make_eye_and_hair_textures(tex_dir: Path, include_pbr: bool):
    eye_src = MPFB_DATA / "eyes/materials/green_eye.png"
    eye = Image.open(eye_src).convert("RGBA")
    arr = np.asarray(eye, dtype=np.float32) / 255.0
    arr[:, :, :3] = np.array([0.92, 0.92, 0.90], dtype=np.float32)
    arr[850:, 850:, :3] = np.array([1.0, 1.0, 1.0], dtype=np.float32)
    paint_stylized_eye_on(arr, cx=723.0, cy=304.0, r_iris=122.0, r_pupil=47.0)
    paint_stylized_eye_on(arr, cx=301.0, cy=719.0, r_iris=122.0, r_pupil=47.0)
    Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), mode="RGBA").save(tex_dir / "eye_albedo.png", optimize=True)

    # Cool medium ash-brown / taupe dirty-blonde hair texture from tousled MPFB short02_diffuse.png
    hair_src = MPFB_DATA / "hair/short02/short02_diffuse.png"
    h_raw = Image.open(hair_src).convert("RGBA")
    h_rgb_sm = h_raw.convert("RGB").filter(ImageFilter.GaussianBlur(3.5))
    raw_arr = np.asarray(h_raw, dtype=np.float32) / 255.0
    sm_rgb = np.asarray(h_rgb_sm, dtype=np.float32) / 255.0
    rgb = sm_rgb * 0.91 + raw_arr[..., :3] * 0.09

    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    t = np.clip((lum - 0.08) / 0.42, 0.0, 1.0)
    c_root = np.array([0.35, 0.32, 0.29], dtype=np.float32)
    c_mid = np.array([0.54, 0.50, 0.46], dtype=np.float32)
    c_tip = np.array([0.72, 0.67, 0.58], dtype=np.float32)
    lo = np.clip(t * 2.0, 0.0, 1.0)[..., None]
    hi = np.clip((t - 0.5) * 2.0, 0.0, 1.0)[..., None]
    tinted = np.where(t[..., None] < 0.5, c_root * (1.0 - lo) + c_mid * lo, c_mid * (1.0 - hi) + c_tip * hi)

    alpha = np.clip((raw_arr[..., 3] - 0.06) * 1.35, 0.0, 1.0)
    out_hair = np.dstack([tinted, alpha])
    Image.fromarray((np.clip(out_hair, 0, 1) * 255).astype(np.uint8), mode="RGBA").save(tex_dir / "hair_albedo.png", optimize=True)

    if include_pbr:
        hair_nrm_src = MPFB_DATA / "hair/short02/short02_normal.png"
        if hair_nrm_src.exists():
            shutil.copy2(hair_nrm_src, tex_dir / "hair_normal.png")

    # Front projection in millimetres from the face centre and pupil line (see fit_brows).
    # Use a single quiet arch with a soft start and a fine outer tail.
    y, x = np.mgrid[0:128, 0:288].astype(np.float32)
    x = (x + 0.5) / 4
    z = 28 - (y + 0.5) / 4
    t = np.clip((x - 11) / 51, 0, 1)
    arch = 16.3 + 2.6 * np.sin(t * np.pi) - 5.0 * t ** 5
    radius = 3.55 * np.clip(t / 0.16, 0, 1) ** 0.5 * (1 - t ** 2.7)
    alpha = np.clip((radius - np.abs(z - arch)) / 1.35 + 0.36, 0, 1)
    alpha *= np.clip((x - 11) / 4, 0, 1) * np.clip((62 - x) / 3, 0, 1)
    color = np.array([0.425, 0.345, 0.285], dtype=np.float32)
    stroke = color * (1.0 + 0.14 * (1 - t[..., None]) + 0.38 * (1 - alpha[..., None]))
    Image.fromarray((np.dstack([stroke, alpha]) * 255).astype(np.uint8)).save(tex_dir / "eyebrow_albedo.png")

    # Keep enamel below the highlights on the brackets
    t_im = Image.open(MPFB_DATA / "teeth/teeth_base/teeth.png").convert("RGB")
    t_arr = np.asarray(t_im, dtype=np.float32) / 255.0
    t_arr = np.clip(t_arr * 0.84 + 0.04, 0.0, 0.83)
    Image.fromarray((t_arr * 255).astype(np.uint8)).save(tex_dir / "teeth_albedo.png", optimize=True)


def draw_salisbury_logo(draw: ImageDraw.ImageDraw, cx: int, cy: int, scale: float = 1.0):
    s = scale
    box = [cx - int(22 * s), cy - int(26 * s), cx + int(22 * s), cy + int(20 * s)]
    draw.rounded_rectangle(box, radius=int(6 * s), fill=(196, 46, 52), outline=(238, 238, 242), width=max(2, int(3 * s)))
    try:
        font_big = ImageFont.truetype("/System/Library/Fonts/Supplemental/Georgia Bold.ttf", int(36 * s))
        font_sm = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", int(10 * s))
    except Exception:
        font_big = ImageFont.load_default()
        font_sm = ImageFont.load_default()
    draw.text((cx, cy - int(3 * s)), "S", fill=(248, 246, 242), font=font_big, anchor="mm")
    draw.text((cx, cy + int(30 * s)), "SALISBURY", fill=(235, 235, 238), font=font_sm, anchor="mm")


def draw_oregon_o_logo(draw: ImageDraw.ImageDraw, cx: int, cy: int, scale: float = 1.0):
    s = scale
    outer = [cx - int(48 * s), cy - int(58 * s), cx + int(48 * s), cy + int(58 * s)]
    inner = [cx - int(20 * s), cy - int(30 * s), cx + int(20 * s), cy + int(30 * s)]
    draw.ellipse(outer, fill=(246, 212, 32))
    draw.ellipse(inner, fill=(46, 50, 60))
    bar = [cx - int(26 * s), cy + int(68 * s), cx + int(26 * s), cy + int(84 * s)]
    draw.rounded_rectangle(bar, radius=int(7 * s), fill=(246, 212, 32))


def make_hoodie_textures(tex_dir: Path, include_pbr: bool):
    H = W = 2048
    n_coarse = fbm_noise(H, W, 202, octaves=(12, 48, 128), weights=(0.55, 0.30, 0.15))
    yy, xx = np.mgrid[0:H, 0:W]
    weave = 0.25 * np.sin(xx * 0.75) * np.sin(yy * 0.75)
    rib_mask = np.zeros((H, W), dtype=np.float32)
    rib_mask[885:988, 35:990] = 1.0
    rib_mask[885:988, 1060:2012] = 1.0
    rib_mask[1838:1972, 35:1400] = 1.0

    stitch = Image.new("L", (W, H), 0)
    sd = ImageDraw.Draw(stitch)
    sd.line([(360, 885), (360, 745), (410, 705), (614, 705), (664, 745), (664, 885)], fill=215, width=6)
    sd.rectangle([45, 45, 978, 978], outline=150, width=4)
    sd.rectangle([1069, 45, 2002, 978], outline=150, width=4)
    sd.line([(41, 1470), (696, 1470)], fill=235, width=6)
    sd.line([(737, 1470), (1393, 1470)], fill=235, width=6)
    stitch_arr = np.asarray(stitch.filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float32) / 255.0

    if include_pbr:
        rib_wave = np.sin(xx * 0.28) * rib_mask
        height = weave * 0.18 + n_coarse * 0.25 + rib_wave * 0.75 - stitch_arr * 0.85
        height_to_normal(height, strength=2.2).save(tex_dir / "hoodie_normal.png", optimize=True)
        rough = np.clip(0.86 + n_coarse * 0.06, 0.76, 0.95)
        Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(tex_dir / "hoodie_roughness.png", optimize=True)

    # Dark slate-charcoal winter hoodie (#383E4C) with Salisbury crest + center zip welt
    w_base = np.zeros((H, W, 3), dtype=np.float32)
    w_base[..., 0] = 0.235
    w_base[..., 1] = 0.258
    w_base[..., 2] = 0.308
    w_base *= (1.0 + n_coarse[..., None] * 0.08 + weave[..., None] * 0.015)
    w_base *= (1.0 - rib_mask[..., None] * 0.12 - stitch_arr[..., None] * 0.24)
    w_im = Image.fromarray((np.clip(w_base, 0, 1) * 255).astype(np.uint8))
    w_draw = ImageDraw.Draw(w_im)
    draw_salisbury_logo(w_draw, cx=645, cy=320, scale=1.48)
    w_draw.rectangle([507, 45, 517, 978], fill=(32, 35, 43))
    w_im.save(tex_dir / "hoodie_winter_albedo.png", optimize=True)

    # Summer colorblock hoodie: charcoal + Kelly green sleeves + gold O
    s_base = w_base.copy()
    green = np.array([0.145, 0.61, 0.30], dtype=np.float32)
    mask_green = np.zeros((H, W), dtype=np.float32)
    mask_green[1470:1975, 35:1400] = 1.0
    cuff_green = np.array([0.105, 0.48, 0.23], dtype=np.float32)
    g_col = green * (1.0 - rib_mask[..., None]) + cuff_green * rib_mask[..., None]
    g_col *= (1.0 + n_coarse[..., None] * 0.08 + weave[..., None] * 0.015)
    s_base = s_base * (1.0 - mask_green[..., None]) + g_col * mask_green[..., None]
    s_base *= (1.0 - stitch_arr[..., None] * 0.24)
    s_im = Image.fromarray((np.clip(s_base, 0, 1) * 255).astype(np.uint8))
    s_draw = ImageDraw.Draw(s_im)
    draw_oregon_o_logo(s_draw, cx=512, cy=355, scale=1.55)
    s_im.save(tex_dir / "hoodie_summer_albedo.png", optimize=True)


def make_pants_textures(tex_dir: Path, include_pbr: bool):
    H = W = 1024
    n_coarse = fbm_noise(H, W, 303, octaves=(12, 48, 128), weights=(0.50, 0.32, 0.18))
    fleck = fbm_noise(H, W, 304, octaves=(64, 192), weights=(0.6, 0.4))
    rib = np.zeros((H, W), dtype=np.float32)
    rib[:75, :] = 1.0
    rib[945:, :] = 1.0
    if include_pbr:
        _, xx = np.mgrid[0:H, 0:W]
        height = n_coarse * 0.25 + fleck * 0.10 + np.sin(xx * 0.60) * rib * 0.7
        height_to_normal(height, strength=1.8).save(tex_dir / "pants_normal.png", optimize=True)
        rough = np.clip(0.88 + n_coarse * 0.05, 0.78, 0.96)
        Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(tex_dir / "pants_roughness.png", optimize=True)

    gray = np.ones((H, W, 3), dtype=np.float32) * np.array([0.66, 0.68, 0.71], dtype=np.float32)
    gray *= (1.0 + n_coarse[..., None] * 0.07 + fleck[..., None] * 0.04)
    gray *= (1.0 - rib[..., None] * 0.08)
    Image.fromarray((np.clip(gray, 0, 1) * 255).astype(np.uint8)).save(tex_dir / "pants_gray_albedo.png", optimize=True)

    dark = np.ones((H, W, 3), dtype=np.float32) * np.array([0.19, 0.22, 0.28], dtype=np.float32)
    dark *= (1.0 + n_coarse[..., None] * 0.08 + fleck[..., None] * 0.03)
    dark *= (1.0 - rib[..., None] * 0.08)
    Image.fromarray((np.clip(dark, 0, 1) * 255).astype(np.uint8)).save(tex_dir / "pants_dark_albedo.png", optimize=True)


def make_hat_textures(tex_dir: Path, include_pbr: bool):
    H = W = 1024
    _, xx = np.mgrid[0:H, 0:W]
    noise = fbm_noise(H, W, 404, octaves=(16, 48, 128), weights=(0.50, 0.32, 0.18))
    rib = np.cos(xx * (2 * np.pi * 40 / W))
    if include_pbr:
        b_height = rib * 0.65 + noise * 0.15
        height_to_normal(b_height, strength=2.6).save(tex_dir / "beanie_normal.png", optimize=True)
        b_rough = np.clip(0.88 - rib * 0.03, 0.80, 0.95)
        Image.fromarray((b_rough * 255).astype(np.uint8), mode="L").save(tex_dir / "beanie_roughness.png", optimize=True)

    orange = np.ones((H, W, 3), dtype=np.float32) * np.array([0.82, 0.32, 0.075], dtype=np.float32)
    orange *= (0.93 + 0.065 * rib[..., None] + 0.022 * noise[..., None])
    Image.fromarray((np.clip(orange, 0, 1) * 255).astype(np.uint8)).save(tex_dir / "beanie_albedo.png", optimize=True)

    p_im = Image.new("RGB", (512, 512), (242, 232, 212))
    pd = ImageDraw.Draw(p_im)
    pd.rectangle([14, 14, 498, 498], outline=(168, 148, 120), width=12)
    pd.rectangle([30, 30, 482, 482], outline=(212, 198, 174), width=4)
    pd.arc([124, 124, 388, 388], start=35, end=310, fill=(218, 126, 38), width=44)
    p_im.save(tex_dir / "beanie_patch.png", optimize=True)

    # Summer 6-panel Cap at 1024x1024 (scaled coordinates preserve exact U=0.25, V=0.707 'M' alignment)
    CH = CW = 1024
    cnoise = fbm_noise(CH, CW, 408, octaves=(16, 48, 128), weights=(0.50, 0.32, 0.18))
    if include_pbr:
        cyy, cxx = np.mgrid[0:CH, 0:CW]
        twill = np.sin((cxx + cyy) * 1.4) * 0.10 + cnoise * 0.16
        height_to_normal(twill, strength=1.5).save(tex_dir / "cap_normal.png", optimize=True)
        c_rough = np.clip(0.82 + cnoise * 0.05, 0.74, 0.92)
        Image.fromarray((c_rough * 255).astype(np.uint8), mode="L").save(tex_dir / "cap_roughness.png", optimize=True)

    cap_col = np.ones((CH, CW, 3), dtype=np.float32) * np.array([0.21, 0.27, 0.43], dtype=np.float32)
    cap_col *= (1.0 + cnoise[..., None] * 0.06)
    cap_col[665:, 512:] = np.array([0.62, 0.64, 0.66], dtype=np.float32) * (1.0 + cnoise[665:, 512:, None] * 0.04)
    c_im = Image.fromarray((np.clip(cap_col, 0, 1) * 255).astype(np.uint8))
    cd = ImageDraw.Draw(c_im)

    seam_col = (36, 48, 80)
    cd.line([(256, 0), (256, 512)], fill=seam_col, width=2)
    cd.line([(819, 0), (819, 512)], fill=seam_col, width=2)

    pts_m = [(196, 340), (212, 268), (256, 311), (300, 268), (316, 340)]
    cd.line(pts_m, fill=(242, 242, 246), width=21, joint="curve")
    cd.line(pts_m, fill=(204, 34, 42), width=15, joint="curve")
    star = [(256, 244), (264, 257), (256, 270), (248, 257)]
    cd.polygon(star, fill=(242, 242, 246))
    star_in = [(256, 248), (262, 257), (256, 266), (250, 257)]
    cd.polygon(star_in, fill=(204, 34, 42))
    c_im.save(tex_dir / "cap_albedo.png", optimize=True)


def make_boot_textures(tex_dir: Path, include_pbr: bool):
    H = W = 1024
    noise = fbm_noise(H, W, 505, octaves=(16, 48, 128), weights=(0.50, 0.32, 0.18))
    if include_pbr:
        height_to_normal(noise * 0.35, strength=1.8).save(tex_dir / "boot_normal.png", optimize=True)
        rough = np.clip(0.78 + noise * 0.08, 0.64, 0.90)
        Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(tex_dir / "boot_roughness.png", optimize=True)

    leather = np.ones((H, W, 3), dtype=np.float32) * np.array([0.54, 0.39, 0.25], dtype=np.float32)
    leather *= (1.0 + noise[..., None] * 0.10)
    Image.fromarray((np.clip(leather, 0, 1) * 255).astype(np.uint8)).save(tex_dir / "boot_leather_albedo.png", optimize=True)


def main():
    parser = argparse.ArgumentParser(description="Generate Lincoln BotW albedo textures.")
    parser.add_argument("--out", type=Path, required=True, help="Output directory for generated PNG textures.")
    parser.add_argument("--pbr", action="store_true", help="Also write normal and roughness maps for PBR lookdev.")
    args = parser.parse_args()

    args.out.mkdir(parents=True, exist_ok=True)
    make_skin_textures(args.out, args.pbr)
    make_eye_and_hair_textures(args.out, args.pbr)
    make_hoodie_textures(args.out, args.pbr)
    make_pants_textures(args.out, args.pbr)
    make_hat_textures(args.out, args.pbr)
    make_boot_textures(args.out, args.pbr)
    print(f"Generated Lincoln textures in {args.out} (pbr={args.pbr})")


if __name__ == "__main__":
    main()
