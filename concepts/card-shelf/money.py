# Money shelf look test (PLAN 65.18). Run:
#   nice -n 15 /opt/homebrew/bin/blender -b -t 2 --factory-startup -P concepts/card-shelf/money.py
# Env: CS_RES (default 1024), CS_SAMPLES (default 192), CS_OUT (default money-tile.png), CS_SHEET=1 builds money-vs-bar.png
import bpy, bmesh, os, math
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
RES = int(os.environ.get("CS_RES", "1024"))
SAMPLES = int(os.environ.get("CS_SAMPLES", "192"))
OUT = os.path.join(HERE, os.environ.get("CS_OUT", "money-tile.png"))

def srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

def lin(h):
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb(h)) + (1.0,)

PAPER, INK, INK2, RULE, CUT = "#f7f2e8", "#1c1a17", "#5f584d", "#ddd3c1", "#ff9a3c"
STAMP = "#0a7c55"  # Money green, from the label swatches

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob)
scene = bpy.context.scene
coll = scene.collection
rng = np.random.default_rng(7)

def link(ob):
    coll.objects.link(ob)
    return ob

# ---------- materials ----------
def principled(name, color, rough, coat=0.0, coat_rough=0.05, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(color) if isinstance(color, str) else color
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    return m, b

def add_bump(m, bsdf, scale, strength, distance, detail=6, target="Normal", extra=None):
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    tex.inputs["Detail"].default_value = detail
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs[target])
    return tex, bump

# satin-gloss black, same family as the box and Pour
rack_mat, rb = principled("RackSatin", (0.010, 0.010, 0.011, 1), 0.42, coat=0.75, coat_rough=0.11)
add_bump(rack_mat, rb, 900, 0.04, 0.0004)

floor_mat, fb = principled("Sweep", (0.014, 0.014, 0.015, 1), 0.3)
fb.inputs["Specular IOR Level"].default_value = 0.6
nt = floor_mat.node_tree
rn = nt.nodes.new("ShaderNodeTexNoise"); rn.inputs["Scale"].default_value = 3.0
mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["To Min"].default_value = 0.13; mr.inputs["To Max"].default_value = 0.24
nt.links.new(rn.outputs["Fac"], mr.inputs["Value"]); nt.links.new(mr.outputs["Result"], fb.inputs["Roughness"])

def paper_mat(name, image=None):
    m, b = principled(name, PAPER, 0.78)
    b.inputs["Sheen Weight"].default_value = 0.25
    b.inputs["Sheen Roughness"].default_value = 0.6
    b.inputs["Subsurface Weight"].default_value = 0.04
    b.inputs["Subsurface Radius"].default_value = (0.002, 0.002, 0.002)
    if image:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = image
        t.interpolation = "Cubic"
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    add_bump(m, b, 1800, 0.09, 0.00008, detail=10)
    return m

def ink_mat(name, color, rough=0.55):
    m, b = principled(name, color, rough)
    return m

def alpha_mat(name, image, rough=0.6, sheen=0.2):
    m, b = principled(name, PAPER, rough)
    b.inputs["Sheen Weight"].default_value = sheen
    t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = image; t.interpolation = "Cubic"
    m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    m.node_tree.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    add_bump(m, b, 1800, 0.08, 0.00008, detail=10)
    return m

# ---------- procedural print images ----------
def np_image(name, arr):
    h, w, _ = arr.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    img.pack()
    return img

CW, CH = 0.105, 0.148  # card leaf, metres
def card_face_image():
    W, H = 840, 1184
    ppm = H / CH
    a = np.ones((H, W, 4), np.float32)
    a[..., :3] = srgb(PAPER)
    a[..., :3] *= (1 + rng.normal(0, 0.012, (H, W, 1))).astype(np.float32)  # fibre
    # orange cut line (the 65.15 tape) with its soft 35% underglow
    row = int((CH - 0.048) * ppm)
    a[row - 12:row + 12, :, :3] = srgb(CUT)
    glow = np.array(srgb(CUT)) * 0.35 + np.array(srgb(PAPER)) * 0.65
    a[row - 19:row - 12, :, :3] = glow
    # dashed rule near the foot
    r2 = int(0.022 * ppm)
    x = np.arange(W)
    dash = (x % 26) < 15
    a[r2 - 1:r2 + 1, dash, :3] = srgb(RULE)
    # faint handled edges
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy))
    a[..., :3] *= (0.955 + 0.045 * np.clip(d / 9.0, 0, 1))[..., None]
    return np_image("CardFace", a)

def stamp_image(color):
    W, H = 260, 312
    a = np.zeros((H, W, 4), np.float32)
    a[..., :3] = srgb("#faf6ee"); a[..., 3] = 1
    yy, xx = np.mgrid[0:H, 0:W]
    b = 26
    inner = (xx >= b) & (xx < W - b) & (yy >= b) & (yy < H - b)
    c = np.array(srgb(color))
    tone = 1 + rng.normal(0, 0.035, (H, W, 1))
    a[inner, :3] = (c * tone[inner])
    frame = inner & ((np.abs(xx - b - 9) < 2) | (np.abs(xx - (W - b - 10)) < 2) | (np.abs(yy - b - 9) < 2) | (np.abs(yy - (H - b - 10)) < 2))
    frame &= (xx >= b + 7) & (xx <= W - b - 8) & (yy >= b + 7) & (yy <= H - b - 8)
    a[frame, :3] = srgb("#f1ead9")
    # perforations: bites along every edge
    pitch, rad = 21.0, 7.5
    bite = np.zeros((H, W), bool)
    for cx in np.arange(pitch / 2, W, pitch):
        bite |= ((xx - cx) ** 2 + yy ** 2 < rad ** 2) | ((xx - cx) ** 2 + (yy - H + 1) ** 2 < rad ** 2)
    for cy in np.arange(pitch / 2, H, pitch):
        bite |= (xx ** 2 + (yy - cy) ** 2 < rad ** 2) | ((xx - W + 1) ** 2 + (yy - cy) ** 2 < rad ** 2)
    a[bite, 3] = 0
    return np_image("Stamp", a)

def postmark_image():
    W, H = 480, 240
    a = np.zeros((H, W, 4), np.float32)
    a[..., :3] = srgb("#23211e")
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    m = np.zeros((H, W), np.float32)
    for i in range(4):
        cy = 50 + i * 40 + 9 * np.sin(xx / 34.0 + i * 0.6)
        m = np.maximum(m, np.clip(2.6 - np.abs(yy - cy), 0, 1))
    m[:, :150] = 0
    r = np.sqrt((xx - 95) ** 2 + (yy - 120) ** 2)
    m = np.maximum(m, np.clip(3.0 - np.abs(r - 86), 0, 1))
    m = np.maximum(m, np.clip(2.0 - np.abs(r - 70), 0, 1))
    blot = rng.random((H // 8 + 1, W // 8 + 1))
    blot = np.kron(blot, np.ones((8, 8)))[:H, :W]
    a[..., 3] = m * (0.35 + 0.45 * blot)
    return np_image("Postmark", a)

face_img = card_face_image()
stamp_img = stamp_image(STAMP)
pm_img = postmark_image()
face_mat = paper_mat("CardFace", face_img)
plain_mat = paper_mat("CardPlain")
stamp_mat = alpha_mat("StampMat", stamp_img, rough=0.5, sheen=0.3)
pm_mat = alpha_mat("PostmarkMat", pm_img, rough=0.7, sheen=0.0)
pm_mat.node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = 0
ink = ink_mat("Ink", INK, 0.5)
ink2 = ink_mat("Ink2", INK2, 0.55)
stamp_ink = ink_mat("StampInk", "#f4eee2", 0.5)

FONT_SANS = bpy.data.fonts.load("/System/Library/Fonts/SFNS.ttf")
FONT_MONO = bpy.data.fonts.load("/System/Library/Fonts/SFNSMono.ttf")

# ---------- geometry helpers ----------
def mesh_obj(name, verts, faces, mats, face_mats=None, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    if face_mats:
        for p, i in zip(me.polygons, face_mats):
            p.material_index = i
    if uvs:
        uv = me.uv_layers.new()
        for p in me.polygons:
            for li in p.loop_indices:
                v = me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv = uvs(v)
    return link(bpy.data.objects.new(name, me))

def select_only(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

def finish_hard(ob, width, segs=4):
    bv = ob.modifiers.new("Bevel", "BEVEL")
    bv.width = width; bv.segments = segs; bv.limit_method = "ANGLE"
    bv.harden_normals = True
    for p in ob.data.polygons:
        p.use_smooth = True

def prism(name, pts_yz, x0, x1, mat):
    n = len(pts_yz)
    verts = [(x0, y, z) for y, z in pts_yz] + [(x1, y, z) for y, z in pts_yz]
    faces = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, n + j, n + i])
    ob = mesh_obj(name, verts, faces, [mat])
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    return ob

def box(name, size, loc, rot, mat):
    sx, sy, sz = (s / 2 for s in size)
    v = [(-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz),
         (-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = mesh_obj(name, v, f, [mat])
    ob.location = loc; ob.rotation_euler = rot
    return ob

# ---------- backdrop sweep ----------
pts = [(y, 0.0) for y in np.linspace(-3.0, 0.25, 30)]
R = 0.55
for k in range(1, 25):
    t = k / 24 * math.pi / 2
    pts.append((0.25 + R * math.sin(t), R - R * math.cos(t)))
pts += [(0.25 + R, z) for z in np.linspace(R + 0.1, 3.0, 12)]
verts, faces = [], []
xs = [-3.0, 3.0]
for x in xs:
    for y, z in pts:
        verts.append((x, y, z))
n = len(pts)
for i in range(n - 1):
    faces.append([i, i + 1, n + i + 1, n + i])
sweep = mesh_obj("Sweep", verts, faces, [floor_mat])
for p in sweep.data.polygons:
    p.use_smooth = True

# ---------- rack: a countertop card pocket ----------
LEAN = math.radians(14)
RW, LIP_H, BASE_T, WALL = 0.285, 0.040, 0.012, 0.010
BACK_H = 0.115
BACK_H = 0.16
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

# ---------- cards ----------
CT = 0.00055  # leaf thickness

def leaf(name, printed):
    v = [(0, 0, 0), (CW, 0, 0), (CW, 0, CH), (0, 0, CH), (0, CT, 0), (CW, CT, 0), (CW, CT, CH), (0, CT, CH)]
    f = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    mats = [face_mat, plain_mat] if printed else [plain_mat]
    fm = [0, 1, 1, 1, 1, 1] if printed else None
    return mesh_obj(name, v, f, mats, fm, uvs=lambda co: (co.x / CW, co.z / CH))

def flat(name, w, h, mat, parent, x, z, y):
    v = [(0, 0, 0), (w, 0, 0), (w, 0, h), (0, 0, h)]
    ob = mesh_obj(name, v, [(0, 1, 2, 3)], [mat], uvs=lambda co: (co.x / w, co.z / h))
    ob.parent = parent; ob.location = (x, y, z)
    return ob

def text(parent, body, font, size, x, z, mat, weight=0.0, align="LEFT", spacing=1.0, y=-0.00012, name="Txt"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body; cu.font = font; cu.size = size; cu.offset = weight
    cu.align_x = align; cu.space_character = spacing; cu.space_line = 1.18
    cu.materials.append(mat)
    ob = link(bpy.data.objects.new(name, cu))
    ob.parent = parent; ob.location = (x, y, z); ob.rotation_euler = (math.pi / 2, 0, 0)
    return ob

def card(name, title, body, loc, lean, rz, opened):
    root = link(bpy.data.objects.new(name, None))
    root.location = loc; root.rotation_euler = (-lean, 0, rz)
    back = leaf(name + "Back", False); back.parent = root; back.location = (-CW / 2, CT + 0.0002, 0)
    front = leaf(name + "Front", True); front.parent = root; front.location = (-CW / 2, 0, 0)
    front.rotation_euler = (0, 0, -math.radians(opened))
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=CT * 1.15, depth=CH)
    spine = bpy.context.active_object; spine.data.materials.append(plain_mat)
    spine.parent = root; spine.location = (-CW / 2, CT * 0.7, CH / 2)
    # print
    text(front, "MONEY", FONT_MONO, 0.0041, 0.009, CH - 0.0175, ink2, weight=0.00004, spacing=1.25)
    text(front, "NO. 01", FONT_MONO, 0.0041, 0.009, CH - 0.0245, ink2, spacing=1.25)
    text(front, title, FONT_SANS, 0.0105, 0.009, CH - 0.064, ink, weight=0.00011)
    text(front, body, FONT_MONO, 0.0033, 0.009, CH - 0.094, ink2)
    text(front, "boxcutter", FONT_MONO, 0.0032, 0.009, 0.0105, ink2, weight=0.00003, spacing=1.1)
    # stamp + "$" + postmark
    sw, sh = 0.031, 0.037
    sx, sz = CW - 0.0085 - sw, CH - 0.0085 - sh
    flat(name + "Stamp", sw, sh, stamp_mat, front, sx, sz, -0.00009)
    text(front, "$", FONT_SANS, 0.021, sx + sw / 2, sz + sh / 2 - 0.0075, stamp_ink, weight=0.0003, align="CENTER", y=-0.00014)
    flat(name + "Postmark", 0.040, 0.020, pm_mat, front, sx - 0.016, sz - 0.004, -0.00019)
    return root, front

cards = [
    ("CardL", "Overdue,\nstill nice", "Hey ____, the invoice from\n____ slipped by. Easy fix:", (-0.077, 0.064, 0.05), math.radians(14), math.radians(3.0), 2.0),
    ("CardR", "Deposit\nbefore we start", "Hey ____, to lock in ____\nI just need the deposit.", (0.078, 0.062, 0.05), math.radians(14), math.radians(-2.5), 2.5),
    ("CardF", "Friendly\npayment reminder", "Hey ____, quick nudge on\ninvoice ____. No rush, just\ndidn't want it to get lost.", (0.002, -0.048, BASE_T), math.radians(16), math.radians(-1.5), 3.0),
]
fronts = {}
for c in cards:
    root, front = card(*c)
    fronts[c[0]] = root

# ---------- the object: glossy black coins ----------
coin_mat, cb = principled("CoinBlack", (0.010, 0.010, 0.011, 1), 0.16, coat=1.0, coat_rough=0.04)
nt = coin_mat.node_tree
tc = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], sep.inputs[0])
at = nt.nodes.new("ShaderNodeMath"); at.operation = "ARCTAN2"
nt.links.new(sep.outputs["Y"], at.inputs[0]); nt.links.new(sep.outputs["X"], at.inputs[1])
mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 110
nt.links.new(at.outputs[0], mul.inputs[0])
sn = nt.nodes.new("ShaderNodeMath"); sn.operation = "SINE"; nt.links.new(mul.outputs[0], sn.inputs[0])
sepn = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Normal"], sepn.inputs[0])
ab = nt.nodes.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"; nt.links.new(sepn.outputs["Z"], ab.inputs[0])
lt = nt.nodes.new("ShaderNodeMath"); lt.operation = "LESS_THAN"; lt.inputs[1].default_value = 0.3
nt.links.new(ab.outputs[0], lt.inputs[0])
mk = nt.nodes.new("ShaderNodeMath"); mk.operation = "MULTIPLY"
nt.links.new(sn.outputs[0], mk.inputs[0]); nt.links.new(lt.outputs[0], mk.inputs[1])
bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.5; bp.inputs["Distance"].default_value = 0.0002
nt.links.new(mk.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], cb.inputs["Normal"])

CR, CTH = 0.028, 0.0054

def coin(name, glyph):
    bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=CR, depth=CTH)
    ob = bpy.context.active_object; ob.name = name
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    caps = [f for f in bm.faces if abs(f.normal.z) > 0.9]
    for f in caps:
        r = bmesh.ops.inset_region(bm, faces=[f], thickness=0.0032, depth=0)
        r2 = bmesh.ops.inset_region(bm, faces=[f], thickness=0.0009, depth=-0.0006)
    bm.to_mesh(me); bm.free()
    me.materials.append(coin_mat)
    finish_hard(ob, 0.0005, 3)
    if glyph:
        cu = bpy.data.curves.new(name + "G", "FONT")
        cu.body = "$"; cu.font = FONT_SANS; cu.size = 0.030; cu.extrude = 0.0008
        cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.offset = 0.0005
        cu.bevel_depth = 0.00018; cu.bevel_resolution = 3
        cu.materials.append(coin_mat)
        g = link(bpy.data.objects.new(name + "G", cu))
        g.parent = ob; g.location = (0, 0, CTH / 2 - 0.0002)
    return ob

stack_xy = Vector((0.195, -0.105))
for i in range(6):
    c = coin("Coin%d" % i, False)
    off = Vector((rng.normal(0, 0.0022), rng.normal(0, 0.0022)))
    c.location = (stack_xy.x + off.x, stack_xy.y + off.y, CTH / 2 + i * (CTH + 0.00005))
    c.rotation_euler = (0, 0, rng.uniform(0, 6.28))
# one coin on edge, leaning on the stack, face to camera
tilt = math.radians(68)
lc = coin("CoinLean", True)
lc.rotation_euler = (tilt, 0, math.radians(-16))
up = lc.rotation_euler.to_matrix() @ Vector((0, 1, 0))
lc.location = Vector((0.128, -0.145, 0)) + up * CR

# ---------- light ----------
def area(name, loc, target, size, power, color, shape="RECTANGLE", sy=None, spread=180):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = shape; ld.size = size; ld.size_y = sy or size
    ld.energy = power; ld.color = color
    ld.spread = math.radians(spread)
    ob = link(bpy.data.objects.new(name, ld))
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob

area("Key", (-0.5, -0.6, 0.7), (0.02, 0.0, 0.08), 0.45, 4.2, (1.0, 0.95, 0.9), spread=65)
area("Softbox", (-0.15, -0.25, 0.95), (0.0, 0.0, 0.05), 1.1, 1.4, (1.0, 0.97, 0.93), sy=0.35, spread=80)
area("Rim", (0.65, 0.55, 0.45), (0.05, 0.0, 0.08), 0.25, 9, (0.80, 0.88, 1.0), sy=1.0)
area("RimL", (-0.6, 0.45, 0.35), (0.0, 0.0, 0.1), 0.2, 3, (0.85, 0.9, 1.0), sy=0.8)
area("Kick", (0.55, -0.55, 0.07), (0.17, -0.12, 0.02), 0.18, 1.6, (1.0, 0.95, 0.9))
w = scene.world or bpy.data.worlds.new("W")
scene.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.0015, 0.0015, 0.0018, 1)

# ---------- camera ----------
cd = bpy.data.cameras.new("Cam"); cd.lens = 77
cam = link(bpy.data.objects.new("Cam", cd))
cam.location = (0.25, -0.84, 0.25)
aim = Vector((0.05, -0.012, 0.068))
cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
cd.dof.use_dof = True
cd.dof.focus_distance = (Vector((0.02, -0.04, 0.11)) - cam.location).length
cd.dof.aperture_fstop = 5.6

# ---------- render ----------
r = scene.render
r.engine = "CYCLES"
r.resolution_x = r.resolution_y = RES
r.resolution_percentage = 100
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.device = "CPU"
scene.cycles.max_bounces = 8
# PBR Neutral keeps the brand orange and stamp green true; AgX washed them to salmon and mint
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = -0.2
r.image_settings.file_format = "PNG"
r.filepath = OUT
bpy.ops.render.render(write_still=True)

# ---------- contact sheet: tile next to the bar ----------
if os.environ.get("CS_SHEET") == "1":
    Hh, gap = 1024, 28
    paths = [OUT, os.path.join(ROOT, "public/site/media/box-poster.jpg"), os.path.join(ROOT, "concepts/meshy/pour-v1-front.png")]
    tiles = []
    for p in paths:
        im = bpy.data.images.load(p)
        w0, h0 = im.size
        im.scale(max(1, round(w0 * Hh / h0)), Hh)
        a = np.array(im.pixels[:], np.float32).reshape(Hh, im.size[0], 4)
        a[..., 3] = 1
        tiles.append(a)
    W = sum(t.shape[1] for t in tiles) + gap * (len(tiles) + 1)
    sheet = np.zeros((Hh + 2 * gap, W, 4), np.float32)
    sheet[..., :3] = 0.035; sheet[..., 3] = 1
    x = gap
    for t in tiles:
        sheet[gap:gap + Hh, x:x + t.shape[1]] = t
        x += t.shape[1] + gap
    out = bpy.data.images.new("Sheet", W, Hh + 2 * gap, alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = os.path.join(HERE, "money-vs-bar.png")
    out.file_format = "PNG"
    out.save()
