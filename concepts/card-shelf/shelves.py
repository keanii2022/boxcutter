# Card shelves (PLAN 65.18): one rack, camera and light; each shelf swaps stamp color/mark + one object.
#   nice -n 15 /opt/homebrew/bin/blender -b -t 2 --factory-startup -P concepts/card-shelf/shelves.py
# Env: CS_RES (640), CS_SAMPLES (160), CS_ONLY=money,thanks (subset), CS_OUTDIR (default public/tools/shelves),
#      CS_SHEET (default concepts/card-shelf/all-six.png, "" to skip), CS_SMALL (optional 170px check sheet path)
import bpy, bmesh, os, math
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
RES = int(os.environ.get("CS_RES", "640"))
SAMPLES = int(os.environ.get("CS_SAMPLES", "160"))
OUTDIR = os.environ.get("CS_OUTDIR", os.path.join(ROOT, "public/tools/shelves"))
SHEET = os.environ.get("CS_SHEET", os.path.join(HERE, "all-six.png"))
SMALL = os.environ.get("CS_SMALL", "")

SHELVES = [  # id, stamp color (label swatches + amber)
    ("money", "#0a7c55"), ("schedule", "#1f4fd1"), ("upset", "#5b3cc4"),
    ("thanks", "#b38b12"), ("no", "#b4233c"), ("winback", "#c4410c"),
]
ONLY = [s for s in os.environ.get("CS_ONLY", "").split(",") if s]

def srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

def lin(h):
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb(h)) + (1.0,)

PAPER, CUT, RULE = "#f7f2e8", "#ff9a3c", "#ddd3c1"
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob)
scene = bpy.context.scene
coll = scene.collection
rng = np.random.default_rng(7)

def link(ob):
    coll.objects.link(ob)
    return ob

# ---------------- materials ----------------
def principled(name, color, rough, coat=0.0, coat_rough=0.05):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(color) if isinstance(color, str) else color
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    return m, b

def add_bump(m, bsdf, scale, strength, distance, detail=6):
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    tex.inputs["Detail"].default_value = detail
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

rack_mat, rb = principled("RackSatin", (0.010, 0.010, 0.011, 1), 0.42, coat=0.75, coat_rough=0.11)
add_bump(rack_mat, rb, 900, 0.04, 0.0004)
gloss_mat, _ = principled("GlossBlack", (0.010, 0.010, 0.011, 1), 0.16, coat=1.0, coat_rough=0.035)
# coins a touch softer so their faces catch the key instead of mirroring black
coin_mat, _ = principled("CoinBlack", (0.012, 0.012, 0.013, 1), 0.27, coat=0.6, coat_rough=0.06)

floor_mat, fb = principled("Sweep", (0.016, 0.016, 0.016, 1), 0.3)
fb.inputs["Specular IOR Level"].default_value = 0.6
nt = floor_mat.node_tree
rn = nt.nodes.new("ShaderNodeTexNoise"); rn.inputs["Scale"].default_value = 3.0
mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["To Min"].default_value = 0.13; mr.inputs["To Max"].default_value = 0.24
nt.links.new(rn.outputs["Fac"], mr.inputs["Value"]); nt.links.new(mr.outputs["Result"], fb.inputs["Roughness"])

def paper_mat(name, image=None, alpha=False, rough=0.78, sheen=0.25):
    m, b = principled(name, PAPER, rough)
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Sheen Roughness"].default_value = 0.6
    if not alpha:
        b.inputs["Subsurface Weight"].default_value = 0.04
        b.inputs["Subsurface Radius"].default_value = (0.002, 0.002, 0.002)
    if image:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = image; t.interpolation = "Cubic"
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if alpha:
            m.node_tree.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    add_bump(m, b, 1800, 0.09, 0.00008, detail=10)
    return m

ink_light, _ = principled("InkLight", "#efe8da", 0.45)
twine_mat, tw = principled("Twine", "#d8cdb9", 0.9)
add_bump(twine_mat, tw, 4000, 0.3, 0.0002)

# ---------------- print images (numpy) ----------------
def np_image(name, arr):
    h, w, _ = arr.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    img.pack()
    return img

def seg_mask(xx, yy, x0, y0, x1, y1, w):
    px, py = xx - x0, yy - y0
    dx, dy = x1 - x0, y1 - y0
    t = np.clip((px * dx + py * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
    d = np.hypot(px - t * dx, py - t * dy)
    return np.clip(w / 2 - d + 0.5, 0, 1)

def poly_mask(xx, yy, pts):
    inside = np.zeros(xx.shape, bool)
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]; x1, y1 = pts[(i + 1) % n]
        cond = ((y0 > yy) != (y1 > yy))
        xint = (x1 - x0) * (yy - y0) / ((y1 - y0) + 1e-9) + x0
        inside ^= cond & (xx < xint)
    return inside.astype(np.float32)

CW, CH = 0.105, 0.148
def card_face_image(name, seed):
    W, H = 840, 1184
    ppm = H / CH
    r = np.random.default_rng(seed)
    a = np.ones((H, W, 4), np.float32)
    a[..., :3] = srgb(PAPER)
    a[..., :3] *= (1 + r.normal(0, 0.012, (H, W, 1))).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    def bar(top_m, length_m, h_m, color):
        y = (CH - top_m) * ppm
        x0 = 0.009 * ppm
        m = seg_mask(xx, yy, x0 + h_m * ppm / 2, y, x0 + length_m * ppm - h_m * ppm / 2, y, h_m * ppm)
        a[..., :3] = a[..., :3] * (1 - m[..., None]) + np.array(srgb(color)) * m[..., None]
    # words become soft bars: the app is English and Spanish
    bar(0.0165, 0.017, 0.0022, "#b9b1a3")
    bar(0.0235, 0.011, 0.0022, "#c9c1b3")
    bar(0.061, r.uniform(0.042, 0.056), 0.0052, "#8f877b")
    bar(0.073, r.uniform(0.060, 0.074), 0.0052, "#8f877b")
    for k, top in enumerate((0.089, 0.0955, 0.102)):
        bar(top, r.uniform(0.05, 0.078) if k < 2 else r.uniform(0.03, 0.05), 0.0022, "#d2c9ba")
    bar(CH - 0.0105, 0.019, 0.0018, "#c3bbad")
    row = int((CH - 0.048) * ppm)
    a[row - 12:row + 12, :, :3] = srgb(CUT)
    glow = np.array(srgb(CUT)) * 0.35 + np.array(srgb(PAPER)) * 0.65
    a[row - 19:row - 12, :, :3] = glow
    r2 = int(0.022 * ppm)
    dash = (np.arange(W) % 26) < 15
    a[r2 - 1:r2 + 1, dash, :3] = srgb(RULE)
    d = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy))
    a[..., :3] *= (0.955 + 0.045 * np.clip(d / 9.0, 0, 1))[..., None]
    return np_image(name, a)

def stamp_image(sid, color):
    W, H = 260, 312
    a = np.zeros((H, W, 4), np.float32)
    a[..., :3] = srgb("#faf6ee"); a[..., 3] = 1
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    b = 26
    inner = (xx >= b) & (xx < W - b) & (yy >= b) & (yy < H - b)
    c = np.array(srgb(color))
    tone = 1 + rng.normal(0, 0.035, (H, W, 1))
    a[inner, :3] = c * tone[inner]
    frame = inner & ((np.abs(xx - b - 9) < 2) | (np.abs(xx - (W - b - 10)) < 2) | (np.abs(yy - b - 9) < 2) | (np.abs(yy - (H - b - 10)) < 2))
    frame &= (xx >= b + 7) & (xx <= W - b - 8) & (yy >= b + 7) & (yy <= H - b - 8)
    a[frame, :3] = srgb("#f1ead9")
    # the shelf mark, in paper white
    cx, cy = 130.0, 156.0
    d = np.hypot(xx - cx, yy - cy)
    m = np.zeros((H, W), np.float32)
    if sid == "schedule":
        m = np.maximum(m, np.clip(6 - np.abs(d - 58) + 0.5, 0, 1))
        m = np.maximum(m, seg_mask(xx, yy, cx, cy, cx - 28, cy + 20, 11))
        m = np.maximum(m, seg_mask(xx, yy, cx, cy, cx + 30, cy + 34, 8))
    elif sid == "upset":
        m = np.maximum(m, poly_mask(xx, yy, [(78, 200), (182, 200), (174, 140), (156, 112), (104, 112), (86, 140)]))
        ring = np.clip(6 - np.abs(np.hypot(xx - 180, yy - 165) - 20) + 0.5, 0, 1) * (xx > 178)
        m = np.maximum(m, ring)
        m = np.maximum(m, seg_mask(xx, yy, 66, 96, 194, 96, 10))
        m = np.maximum(m, seg_mask(xx, yy, 112, 216, 118, 238, 7))
        m = np.maximum(m, seg_mask(xx, yy, 140, 216, 146, 238, 7))
    elif sid == "thanks":
        pts = []
        for k in range(10):
            ang = math.pi / 2 + k * math.pi / 5
            rr = 72 if k % 2 == 0 else 30
            pts.append((cx + rr * math.cos(ang), cy - 4 + rr * math.sin(ang)))
        m = poly_mask(xx, yy, pts)
    elif sid == "no":
        m = poly_mask(xx, yy, [(88, 82), (172, 82), (172, 186), (130, 226), (88, 186)])
        m *= 1 - np.clip(12 - np.hypot(xx - 130, yy - 192) + 0.5, 0, 1)
        m = np.maximum(m, seg_mask(xx, yy, 130, 192, 178, 238, 5) * (np.hypot(xx - 130, yy - 192) > 12))
    elif sid == "winback":
        arc = np.clip(12 - np.abs(d - 46) + 0.5, 0, 1) * (yy <= cy)
        legs = np.zeros_like(arc)
        for sx in (-46, 46):
            legs = np.maximum(legs, seg_mask(xx, yy, cx + sx, cy, cx + sx, cy + 62, 24))
        m = np.maximum(arc, legs)
        m *= 1 - ((np.abs(yy - (cy + 40)) < 3) & (np.abs(np.abs(xx - cx) - 46) < 14))
    m = m * inner
    a[..., :3] = a[..., :3] * (1 - m[..., None]) + np.array(srgb("#f4eee2")) * m[..., None]
    pitch, rad = 21.0, 7.5
    bite = np.zeros((H, W), bool)
    for x in np.arange(pitch / 2, W, pitch):
        bite |= ((xx - x) ** 2 + yy ** 2 < rad ** 2) | ((xx - x) ** 2 + (yy - H + 1) ** 2 < rad ** 2)
    for y in np.arange(pitch / 2, H, pitch):
        bite |= (xx ** 2 + (yy - y) ** 2 < rad ** 2) | ((xx - W + 1) ** 2 + (yy - y) ** 2 < rad ** 2)
    a[bite, 3] = 0
    return np_image("Stamp_" + sid, a)

def postmark_image():
    W, H = 480, 240
    a = np.zeros((H, W, 4), np.float32)
    a[..., :3] = srgb("#23211e")
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    m = np.zeros((H, W), np.float32)
    for i in range(4):
        c = 50 + i * 40 + 9 * np.sin(xx / 34.0 + i * 0.6)
        m = np.maximum(m, np.clip(2.6 - np.abs(yy - c), 0, 1))
    m[:, :150] = 0
    r = np.sqrt((xx - 95) ** 2 + (yy - 120) ** 2)
    m = np.maximum(m, np.clip(3.0 - np.abs(r - 86), 0, 1))
    m = np.maximum(m, np.clip(2.0 - np.abs(r - 70), 0, 1))
    blot = np.kron(rng.random((H // 8 + 1, W // 8 + 1)), np.ones((8, 8)))[:H, :W]
    a[..., 3] = m * (0.35 + 0.45 * blot)
    return np_image("Postmark", a)

face_mats = [paper_mat("CardFace%d" % i, card_face_image("CardFace%d" % i, 11 + i)) for i in range(3)]
plain_mat = paper_mat("CardPlain")
stamp_mats = {sid: paper_mat("StampMat_" + sid, stamp_image(sid, col), alpha=True, rough=0.5, sheen=0.3) for sid, col in SHELVES}
pm_mat = paper_mat("PostmarkMat", postmark_image(), alpha=True, rough=0.7, sheen=0.0)
FONT_SANS = bpy.data.fonts.load("/System/Library/Fonts/SFNS.ttf")

# ---------------- helpers ----------------
def mesh_obj(name, verts, faces, mats, uvs=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    if uvs:
        uv = me.uv_layers.new()
        for p in me.polygons:
            for li in p.loop_indices:
                uv.data[li].uv = uvs(me.vertices[me.loops[li].vertex_index].co)
    for p in me.polygons:
        p.use_smooth = smooth
    return link(bpy.data.objects.new(name, me))

def finish_hard(ob, width, segs=4, angle=30, harden=True):
    bv = ob.modifiers.new("Bevel", "BEVEL")
    bv.width = width; bv.segments = segs; bv.limit_method = "ANGLE"
    bv.angle_limit = math.radians(angle); bv.harden_normals = harden
    for p in ob.data.polygons:
        p.use_smooth = True

def recalc(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()

def prism(name, pts_yz, x0, x1, mat):
    n = len(pts_yz)
    verts = [(x0, y, z) for y, z in pts_yz] + [(x1, y, z) for y, z in pts_yz]
    faces = [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    ob = mesh_obj(name, verts, faces, [mat]); recalc(ob)
    return ob

def box(name, size, loc, rot, mat):
    sx, sy, sz = (s / 2 for s in size)
    v = [(-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz),
         (-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = mesh_obj(name, v, f, [mat], smooth=False)
    ob.location = loc; ob.rotation_euler = rot
    return ob

def group(name, loc, rot=(0, 0, 0), scale=1.0):
    e = link(bpy.data.objects.new(name, None))
    e.location = loc; e.rotation_euler = rot; e.scale = (scale,) * 3
    return e

def parent(obs, p):
    for o in obs:
        o.parent = p

def lathe(name, prof, mat, steps=128, subsurf=2):
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), steps=steps, angle=2 * math.pi)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me)); recalc(ob)
    if subsurf:
        ob.modifiers.new("Sub", "SUBSURF").levels = subsurf
        ob.modifiers["Sub"].render_levels = subsurf
    return ob

def prim(kind, mat, **kw):
    getattr(bpy.ops.mesh, "primitive_%s_add" % kind)(**kw)
    ob = bpy.context.active_object
    ob.data.materials.append(mat)
    return ob

def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob

# ---------------- backdrop sweep ----------------
pts = [(y, 0.0) for y in np.linspace(-3.0, 0.25, 30)]
R = 0.55
for k in range(1, 25):
    t = k / 24 * math.pi / 2
    pts.append((0.25 + R * math.sin(t), R - R * math.cos(t)))
pts += [(0.25 + R, z) for z in np.linspace(R + 0.1, 3.0, 12)]
verts = [(x, y, z) for x in (-3.0, 3.0) for y, z in pts]
n = len(pts)
mesh_obj("Sweep", verts, [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)], [floor_mat])

# ---------------- rack ----------------
LEAN = math.radians(14)
RW, LIP_H, BASE_T, WALL, BACK_H = 0.285, 0.040, 0.012, 0.010, 0.16
box("RackBase", (RW, 0.15, BASE_T), (0, 0, BASE_T / 2), (0, 0, 0), rack_mat)
box("RackLip", (RW, WALL, LIP_H), (0, -0.07, LIP_H / 2), (0, 0, 0), rack_mat)
box("RackRiser", (RW - 0.004, 0.075, 0.05), (0, 0.0375, 0.025), (0, 0, 0), rack_mat)
bc = Vector((0, 0.075, 0)) + Vector((0, math.sin(LEAN), math.cos(LEAN))) * (BACK_H / 2)
box("RackBack", (RW, WALL, BACK_H), bc, (-LEAN, 0, 0), rack_mat)
side_pts = [(-0.075, 0.0), (0.08, 0.0), (0.08 + 0.15 * math.sin(LEAN), 0.15 * math.cos(LEAN)), (-0.075, LIP_H + 0.004)]
for sx in (-1, 1):
    x0 = sx * RW / 2 - (WALL if sx > 0 else 0)
    prism("RackSide%+d" % sx, side_pts, x0, x0 + WALL, rack_mat)
for ob in [o for o in coll.objects if o.name.startswith("Rack")]:
    finish_hard(ob, 0.0028)

# ---------------- cards (bowed paper) ----------------
CT = 0.00055

def bow(x, z, k):
    # a gentle bow across the width plus a little forward curl at the top, like real card stock
    return -k * (0.0017 * math.sin(math.pi * x / CW) + 0.0011 * (z / CH) ** 2)

def sheet(name, x0, z0, w, h, mat, k, y_off, nx, nz, thick=0.0):
    verts, faces = [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            x, z = x0 + w * i / nx, z0 + h * j / nz
            verts.append((x, bow(x, z, k) + y_off, z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    ob = mesh_obj(name, verts, faces, [mat], uvs=lambda co: ((co.x - x0) / w, (co.z - z0) / h))
    if thick:
        s = ob.modifiers.new("Solid", "SOLIDIFY"); s.thickness = thick; s.offset = -1.0  # grow away from the camera so stamps stay on top
    return ob

stamp_objs, money_glyphs = [], []

def card(name, face_mat, loc, lean, rz, ry, opened, k):
    root = group(name, loc, (-lean, ry, rz))
    back = sheet(name + "Back", 0, 0, CW, CH, plain_mat, k, CT + 0.0002, 18, 14, CT)
    back.parent = root; back.location = (-CW / 2, 0, 0)
    front = sheet(name + "Front", 0, 0, CW, CH, face_mat, k, 0, 24, 20, CT)
    front.parent = root; front.location = (-CW / 2, 0, 0); front.rotation_euler = (0, 0, -math.radians(opened))
    sp = prim("cylinder", plain_mat, vertices=16, radius=CT * 1.15, depth=CH)
    sp.parent = root; sp.location = (-CW / 2, CT * 0.7, CH / 2)
    sw, sh = 0.031, 0.037
    sx, sz = CW - 0.0085 - sw, CH - 0.0085 - sh
    st = sheet(name + "Stamp", sx, sz, sw, sh, stamp_mats["money"], k, -0.00009, 6, 6)
    st.parent = front; stamp_objs.append(st)
    pm = sheet(name + "Postmark", sx - 0.016, sz - 0.004, 0.040, 0.020, pm_mat, k, -0.00019, 8, 4)
    pm.parent = front
    cu = bpy.data.curves.new(name + "Dollar", "FONT")
    cu.body = "$"; cu.font = FONT_SANS; cu.size = 0.021; cu.offset = 0.0003; cu.align_x = "CENTER"
    cu.materials.append(ink_light)
    g = link(bpy.data.objects.new(name + "Dollar", cu))
    gx, gz = sx + sw / 2, sz + sh / 2 - 0.0075
    g.parent = front; g.location = (gx, bow(gx, sz + sh / 2, k) - 0.00014, gz); g.rotation_euler = (math.pi / 2, 0, 0)
    money_glyphs.append(g)

card("CardL", face_mats[0], (-0.077, 0.064, 0.05), math.radians(14), math.radians(3.0), math.radians(-1.2), 2.0, 1.0)
card("CardR", face_mats[1], (0.078, 0.062, 0.05), math.radians(14.5), math.radians(-2.5), math.radians(1.0), 2.5, 0.8)
card("CardF", face_mats[2], (0.002, -0.048, BASE_T), math.radians(16), math.radians(-1.5), math.radians(0.6), 3.0, 1.2)

# ---------------- the six objects ----------------
OBJ = {}

def coin(name, r, t, glyph=False):
    ob = prim("cylinder", coin_mat, vertices=200, radius=r, depth=t); ob.name = name
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for f in [f for f in bm.faces if abs(f.normal.z) > 0.9]:
        bmesh.ops.inset_region(bm, faces=[f], thickness=0.0022, depth=0)
        bmesh.ops.inset_region(bm, faces=[f], thickness=0.0007, depth=-0.00035)
    # reeded edge: every other outer vertex pulled in a hair
    for v in bm.verts:
        rr = math.hypot(v.co.x, v.co.y)
        if rr > r * 0.995:
            k = round(math.atan2(v.co.y, v.co.x) / (2 * math.pi / 200))
            if k % 2:
                s = (r - 0.00016) / rr
                v.co.x *= s; v.co.y *= s
    bm.to_mesh(ob.data); bm.free()
    finish_hard(ob, 0.0003, 2, angle=55, harden=False)
    if glyph:
        cu = bpy.data.curves.new(name + "G", "FONT")
        cu.body = "$"; cu.font = FONT_SANS; cu.size = r * 1.1; cu.extrude = 0.0006
        cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.offset = 0.0004
        cu.bevel_depth = 0.00015; cu.bevel_resolution = 3
        cu.materials.append(coin_mat)
        g = link(bpy.data.objects.new(name + "G", cu)); g.parent = ob; g.location = (0, 0, t / 2 - 0.00025)
        return [ob, g]
    return [ob]

def build_money():
    obs = []
    CR, CTH = 0.021, 0.0029
    base = Vector((0.192, -0.102))
    for i in range(11):
        o = coin("Coin%d" % i, CR, CTH)
        off = Vector((rng.normal(0, 0.0013), rng.normal(0, 0.0013)))
        o[0].location = (base.x + off.x, base.y + off.y, CTH / 2 + i * (CTH + 0.00003))
        o[0].rotation_euler = (rng.normal(0, 0.006), rng.normal(0, 0.006), rng.uniform(0, 6.28))
        obs += o
    lc = coin("CoinLean", CR, CTH, glyph=True)
    tilt = math.radians(70)
    lc[0].rotation_euler = (tilt, 0, math.radians(-14))
    up = lc[0].rotation_euler.to_matrix() @ Vector((0, 1, 0))
    lc[0].location = Vector((0.137, -0.128, 0)) + up * CR
    return obs + lc

def build_schedule():
    g = group("Clock", (0.19, -0.11, 0), (0, 0, math.radians(18)))
    cz = 0.0405
    body = prim("cylinder", gloss_mat, vertices=96, radius=0.031, depth=0.024, location=(0, 0, cz), rotation=(math.pi / 2, 0, 0))
    finish_hard(body, 0.0022, 4)
    bez = smooth(prim("torus", gloss_mat, major_radius=0.0305, minor_radius=0.0026, major_segments=96, minor_segments=16,
                      location=(0, -0.012, cz), rotation=(math.pi / 2, 0, 0)))
    face = prim("cylinder", rack_mat, vertices=96, radius=0.028, depth=0.001, location=(0, -0.0121, cz), rotation=(math.pi / 2, 0, 0))
    parts = [body, bez, face]
    for h in range(12):
        a = h * math.pi / 6
        big = h % 3 == 0
        m = box("Tick%d" % h, (0.0016 if big else 0.0009, 0.0008, 0.0045 if big else 0.0026),
                (math.sin(a) * 0.0225, -0.0128, cz + math.cos(a) * 0.0225), (0, a, 0), ink_light)
        parts.append(m)
    for nm, ang, L, wd in (("Hour", -58, 0.013, 0.0022), ("Minute", 62, 0.019, 0.0015)):
        a = math.radians(ang)
        parts.append(box(nm, (wd, 0.0007, L), (math.sin(a) * L / 2, -0.0136, cz + math.cos(a) * L / 2), (0, a, 0), ink_light))
    parts.append(smooth(prim("cylinder", ink_light, vertices=32, radius=0.0018, depth=0.0012, location=(0, -0.0138, cz), rotation=(math.pi / 2, 0, 0))))
    for s in (-1, 1):
        a = math.radians(40) * s
        bell = smooth(prim("uv_sphere", gloss_mat, segments=48, ring_count=24, radius=0.0135,
                           location=(math.sin(a) * 0.031, 0.002, cz + math.cos(a) * 0.031), rotation=(0, a, 0)))
        bell.scale = (1, 1, 0.72)
        knob = smooth(prim("uv_sphere", gloss_mat, segments=24, ring_count=12, radius=0.0025,
                           location=(math.sin(a) * 0.0425, 0.002, cz + math.cos(a) * 0.0425)))
        b = math.radians(35) * s
        leg = smooth(prim("cylinder", gloss_mat, vertices=24, radius=0.0026, depth=0.02,
                          location=(math.sin(b) * 0.036, 0.0, cz - math.cos(b) * 0.036), rotation=(0, -b, 0)))
        foot = smooth(prim("uv_sphere", gloss_mat, segments=24, ring_count=12, radius=0.0034,
                           location=(math.sin(b) * 0.045, 0.0, cz - math.cos(b) * 0.045)))
        parts += [bell, knob, leg, foot]
    hd = smooth(prim("torus", gloss_mat, major_radius=0.016, minor_radius=0.0021, major_segments=64, minor_segments=12,
                     location=(0, 0.004, cz + 0.026), rotation=(math.pi / 2, 0, 0)))
    parts.append(hd)
    parent(parts, g)
    return [g] + parts

def build_upset():
    g = group("Tea", (0.188, -0.108, 0), (0, 0, math.radians(-25)), 0.92)
    saucer = lathe("Saucer", [(0, 0.0018), (0.026, 0.0018), (0.028, 0), (0.032, 0), (0.046, 0.005), (0.057, 0.0095),
                              (0.0605, 0.0112), (0.0602, 0.0122), (0.0565, 0.0108), (0.045, 0.0072), (0.03, 0.0055), (0, 0.0055)], gloss_mat)
    cup = lathe("Cup", [(0, 0.0085), (0.015, 0.0085), (0.0165, 0.0055), (0.0195, 0.0055), (0.0205, 0.0085), (0.028, 0.016),
                        (0.0325, 0.029), (0.0345, 0.042), (0.0355, 0.0515), (0.0352, 0.0525), (0.0335, 0.0515),
                        (0.0325, 0.042), (0.0305, 0.03), (0.026, 0.0185), (0.016, 0.012), (0, 0.011)], gloss_mat)
    handle = smooth(prim("torus", gloss_mat, major_radius=0.0115, minor_radius=0.003, major_segments=64, minor_segments=16,
                         location=(0.037, 0, 0.033), rotation=(math.pi / 2, 0, 0)))
    handle.scale = (0.9, 1.15, 1)
    tea, _ = principled("Tea", (0.03, 0.012, 0.004, 1), 0.05)
    liquid = smooth(prim("cylinder", tea, vertices=96, radius=0.0318, depth=0.0005, location=(0, 0, 0.044)))
    parts = [saucer, cup, handle, liquid]
    parent(parts, g)
    return [g] + parts

def build_thanks():
    g = group("Star", (0.212, -0.175, 0), (0, 0, math.radians(14)))
    R, r, D = 0.042, 0.0175, 0.012
    rim = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5
        rr = R if k % 2 == 0 else r
        rim.append((rr * math.cos(a), 0, rr * math.sin(a)))
    verts = rim + [(0, -D, 0), (0, D, 0)]
    faces = []
    for k in range(10):
        j = (k + 1) % 10
        faces.append((k, j, 10))
        faces.append((j, k, 11))
    star = mesh_obj("StarMesh", verts, faces, [gloss_mat], smooth=False); recalc(star)
    bv = star.modifiers.new("Bevel", "BEVEL"); bv.width = 0.0007; bv.segments = 3; bv.limit_method = "ANGLE"
    # stands on its two lower points
    star.location = (0, 0, R * math.sin(math.radians(54)))
    parent([star], g)
    return [g, star]

def build_no():
    g = group("Tag", (0.15, -0.094, 0), (-math.radians(13), 0, math.radians(10)))
    T = 0.0028
    out = [(-0.0225, 0), (0.0225, 0), (0.0225, 0.056), (0.008, 0.072), (-0.008, 0.072), (-0.0225, 0.056)]
    n = len(out)
    verts = [(x, 0, z) for x, z in out] + [(x, T, z) for x, z in out]
    faces = [list(range(n)), list(range(n, 2 * n))[::-1]] + [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)]
    tag = mesh_obj("TagMesh", verts, faces, [gloss_mat], smooth=False); recalc(tag)
    cutter = prim("cylinder", gloss_mat, vertices=48, radius=0.0042, depth=0.02, location=(0.15, -0.094, 0), rotation=(math.pi / 2, 0, 0))
    cutter.parent = g; cutter.location = (0, T / 2, 0.06); cutter.rotation_euler = (math.pi / 2, 0, 0)
    cutter.hide_render = True; cutter.hide_viewport = True
    bo = tag.modifiers.new("Hole", "BOOLEAN"); bo.object = cutter; bo.operation = "DIFFERENCE"
    finish_hard(tag, 0.0009, 3)
    eye = smooth(prim("torus", gloss_mat, major_radius=0.0049, minor_radius=0.0009, major_segments=48, minor_segments=10,
                      location=(0.15, -0.094, 0), rotation=(math.pi / 2, 0, 0)))
    eye.parent = g; eye.location = (0, -0.0003, 0.06); eye.rotation_euler = (math.pi / 2, 0, 0)
    cu = bpy.data.curves.new("String", "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = 0.0007; cu.bevel_resolution = 4; cu.resolution_u = 24
    loop = [(0, -0.004, 0.06), (0, 0.0075, 0.06), (0.002, 0.008, 0.07), (0.003, 0.0, 0.08), (0.001, -0.007, 0.07)]
    sp = cu.splines.new("NURBS"); sp.points.add(len(loop) - 1)
    for p, co in zip(sp.points, loop):
        p.co = (*co, 1)
    sp.use_cyclic_u = True; sp.order_u = 4
    tail = [(0.003, 0.0, 0.08), (0.02, -0.004, 0.088), (0.04, -0.012, 0.07), (0.05, -0.02, 0.035), (0.062, -0.03, 0.012), (0.08, -0.025, 0.004)]
    sp2 = cu.splines.new("NURBS"); sp2.points.add(len(tail) - 1)
    for p, co in zip(sp2.points, tail):
        p.co = (*co, 1)
    sp2.order_u = 4; sp2.use_endpoint_u = True
    cu.materials.append(twine_mat)
    string = link(bpy.data.objects.new("String", cu))
    tag.parent = g; string.parent = g
    return [g, tag, eye, string]

def build_winback():
    # horseshoe magnet: pulling customers back
    g = group("Magnet", (0.19, -0.105, 0), (0, 0, math.radians(16)))
    Ro, Ri, L, D = 0.031, 0.0145, 0.03, 0.016
    cz = Ro
    out = [(-Ro, cz + L), (-Ro, cz)]
    out += [(-Ro * math.cos(t), cz - Ro * math.sin(t)) for t in np.linspace(0, math.pi, 40)[1:-1]]
    out += [(Ro, cz), (Ro, cz + L), (Ri, cz + L), (Ri, cz)]
    out += [(Ri * math.cos(t), cz - Ri * math.sin(t)) for t in np.linspace(0, math.pi, 28)[1:-1]]
    out += [(-Ri, cz), (-Ri, cz + L)]
    n = len(out)
    verts = [(x, -D / 2, z) for x, z in out] + [(x, D / 2, z) for x, z in out]
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    bm.faces.new(vs[:n]); bm.faces.new(vs[n:][::-1])
    for k in range(n):
        bm.faces.new((vs[k], vs[(k + 1) % n], vs[n + (k + 1) % n], vs[n + k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("MagnetMesh"); bm.to_mesh(me); bm.free()
    me.materials.append(gloss_mat)
    u = link(bpy.data.objects.new("MagnetU", me))
    finish_hard(u, 0.0022, 4)
    steel, sb = principled("Steel", (0.75, 0.74, 0.72, 1), 0.22)
    sb.inputs["Metallic"].default_value = 1.0
    tips = []
    for sx in (-1, 1):
        t = box("MagTip%+d" % sx, (Ro - Ri, D, 0.011), (sx * (Ro + Ri) / 2, 0, cz + L + 0.0055), (0, 0, 0), steel)
        finish_hard(t, 0.0012, 3)
        tips.append(t)
    parent([u] + tips, g)
    return [g, u] + tips

from mathutils import Matrix
# hero scale: the object has to carry the section at 170px, so it is a touch larger than life
HERO = {"money": (1.7, (0.175, -0.115)), "schedule": (1.3, (0.19, -0.11)), "upset": (1.3, (0.19, -0.11)),
        "thanks": (1.3, (0.212, -0.175)), "no": (1.15, (0.15, -0.094)), "winback": (1.25, (0.19, -0.105))}
for sid, fn in (("money", build_money), ("schedule", build_schedule), ("upset", build_upset),
                ("thanks", build_thanks), ("no", build_no), ("winback", build_winback)):
    made = fn()
    sc, (ax, ay) = HERO[sid]
    master = group("Hero_" + sid, (ax, ay, 0), (0, 0, 0), sc)
    for o in made:
        if o.parent is None:
            o.parent = master
            o.matrix_parent_inverse = Matrix.Translation((-ax, -ay, 0))
    OBJ[sid] = [o for o in made if o.type != "EMPTY"]

# ---------------- light ----------------
def area(name, loc, target, size, power, color, sy=None, spread=180):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"; ld.size = size; ld.size_y = sy or size
    ld.energy = power; ld.color = color; ld.spread = math.radians(spread)
    ob = link(bpy.data.objects.new(name, ld))
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob

area("Key", (-0.5, -0.6, 0.7), (0.02, 0.0, 0.08), 0.45, 4.2, (1.0, 0.96, 0.92), spread=65)
area("Softbox", (-0.15, -0.25, 0.95), (0.0, 0.0, 0.05), 1.1, 1.4, (1.0, 0.98, 0.95), sy=0.35, spread=80)
area("Rim", (0.65, 0.55, 0.45), (0.05, 0.0, 0.08), 0.25, 8, (1.0, 0.97, 0.94), sy=1.0)
area("RimL", (-0.6, 0.45, 0.35), (0.0, 0.0, 0.1), 0.2, 2.6, (1.0, 0.97, 0.94), sy=0.8)
area("Kick", (0.55, -0.55, 0.07), (0.17, -0.12, 0.03), 0.18, 1.6, (1.0, 0.96, 0.92))
# soft neutral glow on the sweep behind the rack, like the box poster backdrop
area("Wall", (0.0, 0.3, 0.32), (0.0, 1.0, 0.45), 0.6, 3.0, (1.0, 0.99, 0.97), spread=100)
# thanks only: a rim from behind right so the black star keeps its outline against black
STAR_RIM = area("StarRim", (0.45, 0.05, 0.2), (0.212, -0.175, 0.04), 0.2, 9.0, (1.0, 0.97, 0.94))
w = scene.world or bpy.data.worlds.new("W")
scene.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.0016, 0.0016, 0.0016, 1)

# ---------------- camera + render ----------------
cd = bpy.data.cameras.new("Cam"); cd.lens = 70
cam = link(bpy.data.objects.new("Cam", cd))
cam.location = (0.25, -0.84, 0.25)
aim = Vector((0.056, -0.014, 0.07))
cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
cd.dof.use_dof = True
cd.dof.focus_distance = (Vector((0.02, -0.04, 0.11)) - cam.location).length
cd.dof.aperture_fstop = 5.6

r = scene.render
r.engine = "CYCLES"
r.resolution_x = r.resolution_y = RES
r.resolution_percentage = 100
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.device = "CPU"
scene.cycles.max_bounces = 8
# PBR Neutral keeps the brand orange and stamp colors true; AgX washed them out
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = -0.2
r.image_settings.file_format = "WEBP"
r.image_settings.quality = 85
os.makedirs(OUTDIR, exist_ok=True)

done = []
for sid, _ in SHELVES:
    if ONLY and sid not in ONLY:
        continue
    for k, obs in OBJ.items():
        for o in obs:
            o.hide_render = k != sid
    for st in stamp_objs:
        st.data.materials[0] = stamp_mats[sid]
    STAR_RIM.hide_render = sid != "thanks"
    for gl in money_glyphs:
        gl.hide_render = sid != "money"
    r.filepath = os.path.join(OUTDIR, sid + ".webp")
    bpy.ops.render.render(write_still=True)
    done.append(r.filepath)

def contact(paths, size, out, cols=3, gap=24):
    rows = math.ceil(len(paths) / cols)
    W = cols * size + (cols + 1) * gap; H = rows * size + (rows + 1) * gap
    sheet_px = np.zeros((H, W, 4), np.float32); sheet_px[..., :3] = 0.035; sheet_px[..., 3] = 1
    for i, p in enumerate(paths):
        im = bpy.data.images.load(p); im.scale(size, size)
        a = np.array(im.pixels[:], np.float32).reshape(size, size, 4); a[..., 3] = 1
        cx = gap + (i % cols) * (size + gap)
        cy = H - (gap + (i // cols + 1) * (size + gap)) + gap
        sheet_px[cy:cy + size, cx:cx + size] = a
    img = bpy.data.images.new("Sheet%d" % size, W, H, alpha=True)
    img.pixels.foreach_set(sheet_px.ravel())
    img.filepath_raw = out; img.file_format = "PNG"; img.save()

# sheet always shows all six from OUTDIR, so a partial re-render still refreshes it
all_six = [os.path.join(OUTDIR, sid + ".webp") for sid, _ in SHELVES if os.path.exists(os.path.join(OUTDIR, sid + ".webp"))]
if SHEET and done:
    contact(all_six, RES, SHEET)
if SMALL and done:
    contact(done, 170, SMALL, gap=12)
