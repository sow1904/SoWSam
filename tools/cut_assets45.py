# Cuts the building icons of the author's second sheets for the geographic
# maps out of resources/ (kept out of the repository) into
#   4안 (수묵 채색): resources/map4/map4_assets2.png -> assets/map4/icons/
#   5안 (고전 게임): resources/map5/map5_assets_*.png -> assets/map5/icons/
# Both sheets hold the castles of tiers 1-5, the palace, the fort, the pass,
# the port and the ruined site, each with its ruin, the white flag, and new:
# the village (마을, drawn on every 거점) and the camp (진). 5안's sheet is in
# three parts, named by what each holds; it draws two villages and two camps,
# of which the first of each is used (the user's choice, 2026-12-05).
# The green ground is keyed out, each icon trimmed and scaled down (4안 by 2,
# 5안, drawn finer, by 3). The sheets were made with Gemini; its corner mark
# on the 5안 parts is painted over first.
# usage: python tools/cut_assets45.py [4] [5]
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import pngio  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), "..")


def read(path):
    try:  # Pillow is much faster on these large sheets
        from PIL import Image
        return np.array(Image.open(path).convert("RGBA"))
    except ImportError:
        return pngio.read_png(path)


# 4안: a 5 x 4 grid on 2048 x 2048, each name written under its icon.
C4 = [(0, 409), (409, 819), (819, 1228), (1228, 1638), (1638, 2048)]
R4 = [(0, 358), (426, 770), (838, 1215), (1290, 1660)]  # clear of the names above
G4 = [
    ["forts/fort", "forts/fort_ruin", "forts/pass", "forts/pass_ruin", "cities/c1"],
    ["cities/c1_ruin", "cities/c2", "cities/c2_ruin", "cities/c3", "cities/c3_ruin"],
    ["cities/c4", "cities/c4_ruin", "cities/c5", "cities/c5_ruin", "cities/palace"],
    ["cities/palace_ruin", "cities/port", "forts/site", "sites/village", "sites/camp"],
]
BOX4 = {name: (C4[c], R4[r]) for r, row in enumerate(G4) for c, name in enumerate(row)}
BOX4["cities/port"] = (C4[1], (1290, 1686))
BOX4["ui/flag_white"] = (C4[4], (1712, 1971))

# 5안: three sheets of 2 x 4 on 1792 x 2400, the ruin to the right.
C5 = [(0, 896), (896, 1792)]
R5 = [(0, 636), (636, 1200), (1200, 1796), (1796, 2400)]
G5 = {
    "요새_관문_성1단계_성2단계": [["forts/fort", "forts/fort_ruin"], ["forts/pass", "forts/pass_ruin"],
                         ["cities/c1", "cities/c1_ruin"], ["cities/c2", "cities/c2_ruin"]],
    "성3단계_성4단계_성5단계_황궁": [["cities/c3", "cities/c3_ruin"], ["cities/c4", "cities/c4_ruin"],
                          ["cities/c5", "cities/c5_ruin"], ["cities/palace", "cities/palace_ruin"]],
    "항구_성터_마을_깃발": [["cities/port", "forts/site"], ["sites/village", "sites/camp"],
                    [None, None], ["ui/flag_white", None]],  # the second village and camp are not used
}
MARK5 = (1628, 2236, 1736, 2342)  # x0, y0, x1, y1: the generator's mark

SETS = {
    # sheet ground: about this much greener than red and blue; fully solid at SOLID
    "4": {"ground": 225, "solid": 120, "scale": 2},
    "5": {"ground": 125, "solid": 55, "scale": 3},
}


def shrink(img, n):
    h, w = img.shape[0] // n * n, img.shape[1] // n * n
    f = img[:h, :w].astype(float)
    a = f[..., 3:4] / 255
    rgb = (f[..., :3] * a).reshape(h // n, n, w // n, n, 3).sum(axis=(1, 3))
    al = a.reshape(h // n, n, w // n, n, 1).sum(axis=(1, 3))
    out = np.zeros((h // n, w // n, 4))
    out[..., :3] = np.where(al > 0, rgb / np.maximum(al, 1e-6), 0)
    out[..., 3] = al[..., 0] / (n * n) * 255
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


# Smoke over the green ground keys out green: take the green off all of it.
SMOKY = {"forts/fort_ruin", "forts/pass_ruin", "cities/c2_ruin", "cities/c3_ruin", "cities/c4_ruin", "cities/c5_ruin", "cities/palace_ruin"}


def key(px, green, ground, solid, smoky=False):
    rgb = px[..., :3].astype(float)
    gs = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    a = np.clip((ground - gs) / (ground - solid), 0, 1)
    fg = (rgb - (1 - a[..., None]) * green) / np.maximum(a[..., None], 1e-3)
    # take the green spill off the soft edges
    g = fg[..., 1]
    soft = np.ones_like(a, bool) if smoky else a < 1
    fg[..., 1] = np.where(soft, np.minimum(g, np.maximum(fg[..., 0], fg[..., 2])), g)
    out = np.zeros(px.shape, float)
    out[..., :3] = np.clip(fg, 0, 255)
    out[..., 3] = a * 255
    return np.round(out).astype(np.uint8)


def cut(sheet, boxes, cfg, outdir):
    rgb = sheet[..., :3].astype(int)
    bg = (rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) > cfg["ground"] + 10
    green = np.median(sheet[bg][:, :3].astype(float), axis=0)
    for name, ((l, r), (t, b)) in boxes.items():
        if not name:
            continue
        px = key(sheet[t:b, l:r], green, cfg["ground"], cfg["solid"], name in SMOKY)
        keep = px[..., 3] > 60
        ys = np.where(keep.sum(axis=1) > 3)[0]
        xs = np.where(keep.sum(axis=0) > 3)[0]
        px = px[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
        px[px[..., 3] < 12] = 0  # stray specks of the ground
        out = shrink(px, cfg["scale"])
        path = os.path.join(outdir, name + ".png")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        pngio.write_png(path, out)
        print(name, out.shape[1], "x", out.shape[0], os.path.getsize(path) // 1024, "KB")


def main(which):
    if "4" in which:
        sheet = read(os.path.join(ROOT, "resources", "map4", "map4_assets2.png"))
        cut(sheet, BOX4, SETS["4"], os.path.join(ROOT, "assets", "map4", "icons"))
    if "5" in which:
        for part, grid in G5.items():
            sheet = read(os.path.join(ROOT, "resources", "map5", "map5_assets_" + part + ".png"))
            x0, y0, x1, y1 = MARK5
            near = sheet[y0 - 20:y0, x0:x1, :3].reshape(-1, 3)
            sheet[y0:y1, x0:x1, :3] = np.median(near, axis=0).astype(np.uint8)
            boxes = {name: (C5[c], R5[r]) for r, row in enumerate(grid) for c, name in enumerate(row) if name}
            cut(sheet, boxes, SETS["5"], os.path.join(ROOT, "assets", "map5", "icons"))


main(sys.argv[1:] or ["4", "5"])
