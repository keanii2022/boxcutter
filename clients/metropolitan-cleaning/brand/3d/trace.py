"""Trace logo-original.png into vector loops (shapes.json) for build.py.

Run with Blender's bundled python (has numpy):
  .../Blender.app/Contents/Resources/5.3/python/bin/python3.13 trace.py
Layers: ring (fitted circle), plate (white backing: skyline halo + banner), navy (all navy art).
"""
import json
import os

import numpy as np

from pngread import read_png

HERE = os.path.dirname(os.path.abspath(__file__))
# LOGO=sf traces the San Francisco skyline version (../logo-sf.png -> shapes-sf.json) and leaves the original alone.
VARIANT = os.environ.get('LOGO', '')
SRC = os.path.join(HERE, '..', f'logo-{VARIANT}.png' if VARIANT else 'logo-original.png')
OUT = os.path.join(HERE, f'shapes-{VARIANT}.json' if VARIANT else 'shapes.json')
SIMPLIFY_PX = 0.35


def blur(field, sigma):
    radius = int(3 * sigma + 0.5)
    k = np.exp(-0.5 * (np.arange(-radius, radius + 1) / sigma) ** 2)
    k /= k.sum()
    padded = np.pad(field, radius, mode='edge')
    rows = sum(k[i] * padded[:, i:i + field.shape[1]] for i in range(len(k)))
    return sum(k[i] * rows[i:i + field.shape[0], :] for i in range(len(k)))


def gray_dilate(field, radius):
    out = field.copy()
    h, w = field.shape
    padded = np.pad(field, radius)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx * dx + dy * dy <= radius * radius:
                np.maximum(out, padded[radius + dy:radius + dy + h, radius + dx:radius + dx + w], out=out)
    return out


def marching_squares(field, level=0.5):
    """Closed iso-contours. Inside = field > level. Returns loops of (x, y) in pixel coords."""
    f = np.pad(field, 1)  # zero border closes every loop
    tl, tr, br, bl = f[:-1, :-1], f[:-1, 1:], f[1:, 1:], f[1:, :-1]
    case = ((tl > level) * 8 + (tr > level) * 4 + (br > level) * 2 + (bl > level) * 1).astype(np.uint8)

    def point(r, c, edge):
        # edge: 0 top, 1 right, 2 bottom, 3 left; result in unpadded pixel coords
        if edge == 0:
            a, b = f[r, c], f[r, c + 1]; t = (level - a) / (b - a); return (c + t - 1, r - 1)
        if edge == 1:
            a, b = f[r, c + 1], f[r + 1, c + 1]; t = (level - a) / (b - a); return (c, r + t - 1)
        if edge == 2:
            a, b = f[r + 1, c], f[r + 1, c + 1]; t = (level - a) / (b - a); return (c + t - 1, r)
        a, b = f[r, c], f[r + 1, c]; t = (level - a) / (b - a); return (c - 1, r + t - 1)

    # segments oriented so inside is on the left (in image coords, y down)
    table = {1: [(3, 2)], 2: [(2, 1)], 3: [(3, 1)], 4: [(1, 0)], 6: [(2, 0)], 7: [(3, 0)],
             8: [(0, 3)], 9: [(0, 2)], 11: [(0, 1)], 12: [(1, 3)], 13: [(1, 2)], 14: [(2, 3)]}
    edge_key = {0: lambda r, c: ('h', r, c), 2: lambda r, c: ('h', r + 1, c),
                3: lambda r, c: ('v', r, c), 1: lambda r, c: ('v', r, c + 1)}
    nxt, pts = {}, {}
    rows, cols = np.nonzero((case != 0) & (case != 15))
    for r, c in zip(rows.tolist(), cols.tolist()):
        cs = int(case[r, c])
        if cs in (5, 10):
            center = (tl[r, c] + tr[r, c] + br[r, c] + bl[r, c]) / 4 > level
            if cs == 5:
                segs = [(3, 0), (1, 2)] if center else [(3, 2), (1, 0)]
            else:
                segs = [(0, 1), (2, 3)] if center else [(0, 3), (2, 1)]
        else:
            segs = table[cs]
        for e0, e1 in segs:
            k0, k1 = edge_key[e0](r, c), edge_key[e1](r, c)
            nxt[k0] = k1
            pts.setdefault(k0, point(r, c, e0))
            pts.setdefault(k1, point(r, c, e1))
    loops, seen = [], set()
    for start in nxt:
        if start in seen:
            continue
        loop, k = [], start
        while k not in seen:
            seen.add(k)
            loop.append(pts[k])
            k = nxt[k]
        loops.append(loop)
    return loops


def simplify_closed(loop, tol):
    pts = np.array(loop)
    # split at the point farthest from the first so DP runs on two open chains
    far = int(np.argmax(((pts - pts[0]) ** 2).sum(1)))
    def dp(chain):
        keep = np.zeros(len(chain), bool); keep[0] = keep[-1] = True
        stack = [(0, len(chain) - 1)]
        while stack:
            a, b = stack.pop()
            if b <= a + 1:
                continue
            p, q = chain[a], chain[b]
            d = q - p
            seg = chain[a + 1:b] - p
            n = np.hypot(*d)
            dist = np.abs(d[0] * seg[:, 1] - d[1] * seg[:, 0]) / n if n > 1e-9 else np.hypot(seg[:, 0], seg[:, 1])
            i = int(np.argmax(dist))
            if dist[i] > tol:
                keep[a + 1 + i] = True
                stack += [(a, a + 1 + i), (a + 1 + i, b)]
        return chain[keep]
    first = dp(pts[:far + 1])
    second = dp(np.vstack([pts[far:], pts[:1]]))
    return np.vstack([first[:-1], second[:-1]])


def signed_area(loop):
    x, y = loop[:, 0], loop[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def kasa_fit(xs, ys):
    A = np.column_stack([xs, ys, np.ones_like(xs)])
    b = xs ** 2 + ys ** 2
    (a, bb, c), *_ = np.linalg.lstsq(A, b, rcond=None)
    cx, cy = a / 2, bb / 2
    return cx, cy, np.sqrt(c + cx ** 2 + cy ** 2)


def main():
    img = read_png(SRC)
    R, G, B = img[..., 0], img[..., 1], img[..., 2]
    h, w = R.shape
    navy = np.clip(1.0 - R, 0, 1)  # navy R~0, red R~0.85, white R~1
    red = (R > 0.6) & (G < 0.4)

    # banner: rows where navy spans most of the width
    wide = (navy > 0.5).sum(1) > 900
    bar_rows = np.nonzero(wide)[0]
    top, bottom = int(bar_rows.min()), int(bar_rows.max())
    cols = np.nonzero((navy[top:bottom + 1] > 0.5).sum(0) > 0.9 * (bottom - top))[0]
    left, right = int(cols.min()), int(cols.max())

    # ring: fit circles to red/white boundary pixels below the banner
    edge = red & ~np.roll(red, 1, 0) | red & ~np.roll(red, -1, 0) | red & ~np.roll(red, 1, 1) | red & ~np.roll(red, -1, 1)
    edge[:bottom + 10] = False
    ys, xs = np.nonzero(edge)
    xs, ys = xs.astype(float), ys.astype(float)
    cx0, cy0, _ = kasa_fit(xs, ys)
    rr = np.hypot(xs - cx0, ys - cy0)
    split = (rr.min() + rr.max()) / 2
    co = kasa_fit(xs[rr > split], ys[rr > split])
    ci = kasa_fit(xs[rr < split], ys[rr < split])
    cx, cy = (co[0] + ci[0]) / 2, (co[1] + ci[1]) / 2

    # halo width: measure white gap between red and navy on rows crossing the left towers
    gaps = []
    for y in range(380, 520, 4):
        row_r, row_n = red[y], navy[y] > 0.5
        for x in range(450, 700):
            if row_r[x] and not row_r[x + 1]:
                j = x + 1
                while j < w and not row_n[j] and not row_r[j]:
                    j += 1
                if j < w and row_n[j] and j - x < 30:
                    gaps.append(j - x - 1)
                break
    halo = int(round(np.median(gaps))) if gaps else 9

    navy_field = blur(navy, 0.6)
    sky = navy.copy(); sky[top - 2:] = 0
    plate = gray_dilate(sky, halo + 1)
    # wherever the art paints white over the ring, the backing plate has to reach, however far from navy it is
    yy, xx = np.mgrid[0:h, 0:w]
    rr_all = np.hypot(xx - cx, yy - cy)
    covered = (R > 0.9) & (G > 0.9) & (rr_all < co[2] - 1.5) & (rr_all > ci[2] + 1.5)
    covered[top - 2:] = False
    plate = np.maximum(plate, covered.astype(plate.dtype))
    plate[top:bottom + 1, left:right + 1] = 1.0
    plate_field = blur(plate, 0.8)

    def loops_of(field, keep_holes, min_area=6.0):
        out = []
        for lp in marching_squares(field):
            if len(lp) < 4:
                continue
            s = simplify_closed(lp, SIMPLIFY_PX)
            a = signed_area(s)
            if abs(a) < min_area:
                continue
            if not keep_holes and a < 0:  # outer loops come out positive with this winding
                continue
            out.append(s)
        return out

    navy_loops = loops_of(navy_field, True)
    plate_loops = loops_of(plate_field, False)

    allpts = np.vstack(plate_loops + navy_loops)
    ymin = min(allpts[:, 1].min(), co[1] - co[2])
    ymax = max(allpts[:, 1].max(), co[1] + co[2])
    ox, oy = cx, (ymin + ymax) / 2
    scale = 2.0 / (right - left)

    def to_units(loop):
        return [[round((x - ox) * scale, 5), round(-(y - oy) * scale, 5)] for x, y in loop]

    data = {
        'scale': scale,
        'ring': {'center': [round((cx - ox) * scale, 5), round(-(cy - oy) * scale, 5)],
                 'outer': co[2] * scale, 'inner': ci[2] * scale},
        'plate': [to_units(l) for l in plate_loops],
        'navy': [to_units(l) for l in navy_loops],
    }
    json.dump(data, open(OUT, 'w'))
    print(f'banner x{left}-{right} y{top}-{bottom}  ring c=({cx:.1f},{cy:.1f}) ro={co[2]:.1f} ri={ci[2]:.1f} '
          f'(centers {co[0]:.1f},{co[1]:.1f} / {ci[0]:.1f},{ci[1]:.1f})  halo={halo}px')
    print(f'plate loops {len(plate_loops)} pts {sum(map(len, plate_loops))}; '
          f'navy loops {len(navy_loops)} pts {sum(map(len, navy_loops))}')


if __name__ == '__main__':
    main()
