"""Generate Lincoln's editable Blender rig. Run from the project root with
Blender -b --factory-startup --python-exit-code 1 --python tools/lincoln.py
The mesh uses the existing game's body-local measurements, expressed here in mm.
"""

from math import sin, cos, sqrt, exp, pi, tau
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector

root = Path.cwd()
rng = Random(1615)
rand = rng.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene


def xyz(v):
    x, y, z = v
    return (x * 0.001, -z * 0.001, y * 0.001)


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def color(c, k=1):
    return tuple(min(1, max(0, ((c >> i & 255) / 255) ** 2.2 * k)) for i in (16, 8, 0))


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def interp(rows, t):
    i = 0
    while i < len(rows) - 2 and rows[i + 1][0] < t:
        i += 1
    a, b = rows[i : i + 2]
    # Cubic Hermite sections avoid bands of constant slope across the cheeks.
    h = b[0] - a[0]
    u = max(0, min(1, (t - a[0]) / h))
    before = rows[max(0, i - 1)]
    after = rows[min(len(rows) - 1, i + 2)]
    result = []
    for j in range(1, len(a)):
        left = h * (b[j] - before[j]) / (b[0] - before[0])
        right = h * (after[j] - a[j]) / (after[0] - a[0])
        result.append(
            a[j]
            + (b[j] - a[j]) * smooth(u)
            + u * (1 - u) * (left * (1 - u) - right * u)
        )
    return result


REACH = (1, 1.06, 0.98, 0.83)
# Knuckle centres follow the shallow arch across the palm, in millimetres.
KNUCKLES = (694, 675, 657, 640)


def rig():
    arm = bpy.data.armatures.new("Lincoln")
    ob = bpy.data.objects.new("Angler", arm)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, p, q, parent=None):
        b = arm.edit_bones.new(name)
        b.head, b.tail = xyz(p), xyz(q)
        b.parent = parent
        return b

    spine = bone("Spine", (0, 880, 0), (0, 1450, 0))
    pelvis = bone("Pelvis", (0, 880, 0), (0, 1020, 0), spine)
    bone("Head", (0, 1585, -19), (0, 1685, -19), spine)
    for s, side in [(-1, "L"), (1, "R")]:
        x = 209 * s
        arm_bone = bone("Upper" + side, (x, 1342, 0), (x, 966, 0), spine)
        fore = bone("Fore" + side, (x, 966, 0), (x, 666, 0), arm_bone)
        wrist = bone("Wrist" + side, (x, 666, 0), (x, 666, -61), fore)
        if s < 0:
            for i, r in enumerate(REACH):
                point = (x - 27, KNUCKLES[i])
                base = bone(f"Base{i}", (*point, -61), (*point, -61 - 32 * r), wrist)
                bone(f"Tip{i}", (*point, -61 - 32 * r), (*point, -61 - 59 * r), base)
            bone("Thumb", (x + 24, 691, -25), (x + 29, 668, -87), wrist)
        x = 104 * s
        thigh = bone("Thigh" + side, (x, 880, 0), (x, 470, -22), pelvis)
        shin = bone("Shin" + side, (x, 470, -22), (x, 97, 0), thigh)
        bone("Boot" + side, (x, 97, 0), (x, 97, -150), shin)
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


skeleton = rig()


class Surface:
    """One smooth vertex-painted mesh per independently switchable garment or feature."""

    def __init__(self, name, bone="Head", rough=0.75):
        self.name = name
        self.rough = rough
        self.bone = bone
        self.verts = []
        self.colors = []
        self.faces = []
        self.weights = []
        self.keys = {}
        self.uv = []

    def grid(self, n, m, point, wrap=True, reverse=False):
        start = len(self.verts)
        for j in range(m + 1):
            for i in range(n):
                p, c, *key = point(i / (n if wrap else n - 1), j / m)
                w = self.bone(p) if callable(self.bone) else {self.bone: 1}
                offset = Vector((0, 1585, -19) if self.bone == "Head" else (0, 0, 0))
                self.verts.append(xyz(Vector(p) + offset))
                self.colors.append(c if isinstance(c, tuple) else color(c))
                self.weights.append(w)
                if key:
                    for name, v in key[0].items():
                        self.keys.setdefault(name, {})[len(self.verts) - 1] = xyz(
                            Vector(v) + offset
                        )
                if j and (wrap or i < n - 1):
                    a = start + j * n + i
                    b = start + j * n + (i + 1) % n
                    f = (a - n, a, b, b - n)
                    self.faces.append(f[::-1] if reverse else f)

    def loft(self, rows, c, x=0, n=28):
        def sample(u, v):
            y, w, d, z = rows[round(v * (len(rows) - 1))]
            return (x + w * cos(tau * u), y, z + d * sin(tau * u)), c

        self.grid(n, len(rows) - 1, sample)

    def oval(self, x, y, z, w, h, d, c, n=14):
        def sample(u, v):
            a = pi * (v - 0.5)
            return (
                x + w * cos(a) * cos(tau * u),
                y + h * sin(a),
                z + d * cos(a) * sin(tau * u),
            ), c

        self.grid(n, max(5, n // 2), sample)

    def cord(self, points, r, c, n=7):
        pts = list(map(Vector, points))
        sections = []
        normal = Vector((0, 0, 1))
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
            if abs(t.dot(normal)) > 0.995:
                normal = Vector((1, 0, 0))
            a = t.cross(normal).normalized()
            normal = a.cross(t)
            sections.append((p, a, normal, r[i] if isinstance(r, list) else r))

        def sample(u, v):
            p, a, b, w = sections[round(v * (len(pts) - 1))]
            return p + (a * cos(tau * u) + b * sin(tau * u)) * w, c

        self.grid(n, len(pts) - 1, sample)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        if self.uv:
            flow = mesh.uv_layers.new(name="Flow")
            for loop in mesh.loops:
                flow.data[loop.index].uv = self.uv[loop.vertex_index]
        mesh.polygons.foreach_set("use_smooth", [True] * len(self.faces))
        paint = mesh.color_attributes.new(
            name="Paint", type="BYTE_COLOR", domain="POINT"
        )
        for item, c in zip(paint.data, self.colors):
            item.color = (*c, 1)
        mat = bpy.data.materials.new(self.name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        rgb = nodes.new("ShaderNodeVertexColor")
        rgb.layer_name = "Paint"
        rgb.location = (-380, 230)
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = self.rough
        mat.node_tree.links.new(rgb.outputs["Color"], shader.inputs["Base Color"])
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(self.name, mesh)
        scene.collection.objects.link(obj)
        obj.parent = skeleton
        groups = {}
        for i, w in enumerate(self.weights):
            for name, k in w.items():
                if k <= 0:
                    continue
                if name not in groups:
                    groups[name] = obj.vertex_groups.new(name=name)
                groups[name].add([i], k, "REPLACE")
        if self.keys:
            obj.shape_key_add(name="Basis")
        for name, points in self.keys.items():
            key = obj.shape_key_add(name=name)
            for i, p in points.items():
                key.data[i].co = p
        obj.modifiers.new("Motion", "ARMATURE").object = skeleton
        return obj


# Horizontal sections from throat to crown. A broad brow and tapered jaw
# frame the eye sockets. Use the same relief for eyelids, lip edges and brows.
profile = [
    (-119, 3, 7, -61),
    (-116, 25, 30, -53),
    (-111, 42, 49, -39),
    (-102, 55, 62, -31),
    (-88, 69, 75, -16),
    (-70, 75, 82, -11),
    (-48, 81, 91, -7),
    (-26, 87, 97, -1),
    (0, 89, 101, 4),
    (20, 89, 104, 5),
    (43, 90, 103, 7),
    (70, 85, 94, 10),
    (86, 72, 82, 10),
    (103, 48, 59, 12),
    (111, 25, 32, 12),
    (114, 2, 2, 12),
]


def relief(x, y):
    x = abs(x)

    def bump(a, b, w, h):
        return exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2)

    return (
        11 * bump(0, -17, 13, 33)
        + 15 * bump(0, -34, 15, 11)
        + 8 * bump(15, -36, 8, 7)
        - 3 * bump(11, -42, 5, 3)
        + 6 * bump(36, 15, 30, 11)
        - 5 * bump(38, 0, 24, 13)
        + 7.4 * bump(50, -27, 29, 23)
        + 1.8 * bump(47, -53, 27, 22)
        + 0.6 * bump(36, -10, 16, 5)
        + 1.6 * bump(5, -52, 4, 10)
        + 8 * bump(0, -64, 39, 16)
        + 5 * bump(0, -98, 26, 16)
        - 2 * bump(0, -83, 19, 4)
        - 1.5 * bump(33, -61, 8, 7)
        - 0.35 * bump(23 + (-y - 42) * 0.54, -52, 5, 12)
    )


def front(x, y):
    w, d, z = interp(profile, y)
    return z - d * max(0, 1 - abs(x / w) ** 2.45) ** 0.5 - relief(x, y)


def skinpoint(u, v):
    # A single continuous surface from the collar through the jaw to the
    # crown keeps the normals and the skin weights continuous during a turn.
    y = -235 + 349 * v
    w, d, z = interp(profile, y)
    a = tau * u
    x = w * cos(a)
    f = sin(a) < 0
    if f:
        z = front(x, y)
    else:
        z += d * sin(a)

    jaw_height = -77 + 22 * max(0, sin(a)) - 36 * max(0, -sin(a)) ** 1.45
    offset = y - jaw_height
    if y < -48:
        w, chin, back, centre = interp(
            [
                (-235, 105, -66, 108, 24),
                (-190, 98, -54, 95, 19),
                (-154, 83, -44, 85, 17),
                (-135, 69, -43, 82, 16),
                (-125, 63, -55, 79, 13),
                (-119, 62, -71, 78, 10),
                (-112, 61, -84, 77, 7),
                (-102, 62, -92, 76, 4),
                (-91, 65, -95, 75, 1),
                (-80, 69, -95, 75, -3),
                (-69, 73, -96, 76, -6),
                (-48, 81, -98, 84, -7),
            ],
            y,
        )
        tendon = exp(-(((sin(a) + 0.44 - (y + 118) * 0.006) / 0.165) ** 2)) * smooth(
            (-y - 76) / 54
        )
        blend = smooth((-y - 48) / 40)
        # The ridge descends from the ear to the chin. Pull the plane
        # just underneath it inward without pinching the front of the throat.
        angle = 1.55 * exp(-(((offset - 4) / 12) ** 2)) - 1.2 * exp(
            -(((offset + 11) / 13) ** 2)
        )
        x += blend * ((w + angle + 3.7 * tendon) * cos(a) - x)
        h = abs(sin(a))
        if f:
            # Narrow the chin where it blends into the angle of the mandible.
            depth = h ** (1 + 0.63 * exp(-(((y + 108) / 22) ** 2)))
            target = centre + (chin - centre) * depth - 2 * tendon
        else:
            target = centre + (back - centre) * h
        z += blend * (target - z)

    def g(cx, cy, rx, ry):
        return exp(-(((abs(x) - cx) / rx) ** 2) - ((y - cy) / ry) ** 2) if f else 0

    # Keep contrast in the orbital recess and around the nostrils.
    # The cheeks and corners of the mouth are soft even when he smiles.
    flush = 0.46 * g(53, -29, 34, 23) + 0.48 * g(0, -34, 22, 12)
    shade = (
        0.58 * g(38, 3, 27, 15)
        + 0.37 * g(0, -42, 19, 5)
        + 0.11 * g(32, -62, 10, 8)
        + 0.12 * g(0, -76, 18, 6)
        + 0.13 * g(15, -8, 9, 16)
        + 0.11 * g(40, -9, 20, 5)
        + 0.19 * g(13, -40, 7, 3)
        + 0.34 * g(43, 16, 37, 9)
        + 0.13 * g(76, 4, 19, 31)
    )
    c = mix(color(0xE2B29D), color(0xDA8278), flush)
    c = mix(c, color(0x925443), shade)
    c = mix(c, color(0x673D31), 0.36 * smooth((y - 12) / 42))
    c = mix(c, color(0x66402E), smooth((y - 31 + 27 * sin(a)) / 20))
    # Shadow follows the underside, falling away toward the sides of the neck.
    under = smooth((5 - offset) / 17)
    shadow = 0.86 - (0.13 + 0.24 * max(0, -sin(a))) * exp(-(((offset + 10) / 17) ** 2))
    shadow -= 0.4 * smooth((-y - 145) / 43)
    if y < -80:
        shadow += 0.12 * tendon - 0.14 * max(0, sin(a)) ** 27 * smooth((-y - 80) / 42)
    c = mix(c, color(0xE2AE97, shadow), under)
    # Paint the taper on the head itself. It follows the skin through a turn,
    # with no separate border at the neckline or temple.
    if sin(a) > -0.65:
        back = max(0, sin(a))
        lower = -25 - 52 * back**0.75 + 47 * smooth((-sin(a) - 0.22) / 0.40)
        lower += 2.2 * cos(11 * a) + 2.6 * sin(7 * a)
        taper = smooth((y - lower) / 32) * smooth((sin(a) + 0.65) / 0.15)
        grain = 1 + 0.1 * sin(a * 57 + y * 0.13) + 0.16 * sin(a * 31 - y * 0.21)
        c = mix(c, color(0x483329, grain), taper)
    # Tuck the oral cavity inside the closed lip line. The chin rises
    # toward the mouth, with a broad transition into the throat and nape.
    recess = smooth((32 - abs(x)) / 12) * smooth((12 - abs(y + 61)) / 10) if f else 0
    z += 2.1 * recess
    lift = (
        12.5
        * smooth((-y - 68) / 44)
        * smooth((y + 177) / 57)
        * smooth((0.25 - sin(a)) / 1.08)
    )
    gain = rand(0.992, 1.008)
    smile = g(43, -33, 23, 21) + 0.94 * g(40, -46, 14, 11)
    return (
        (x, y + lift, z),
        tuple(k * gain for k in c),
        {"Smile": (x, y + lift + smile * 5.8, z - smile * 4.3 + 0.9 * recess)},
    )


def complexion(surface, columns, rows):
    """Bake the sculpt's painted planes, skin variation and freckles to a
    seamless cylindrical UV layout. The packed map can be painted in Blender.
    """
    import numpy as np

    size = 1024
    noise = np.random.default_rng(1615)
    grid = np.array(surface.colors).reshape(rows + 1, columns, 3)
    u = (np.arange(size) + 0.5) / size
    v = u[:, None]

    def sample(field):
        h, w = field.shape[:2]
        i = (u * w).astype(int)
        j = (v * (h - 1)).astype(int)
        t = (u * w - i)[..., None]
        f = (v * (h - 1) - j)[..., None]
        a = field[:, i] * (1 - t) + field[:, (i + 1) % w] * t
        return a[j, np.arange(size)] * (1 - f) + a[j + 1, np.arange(size)] * f

    rgb = sample(grid)
    # Fine pores, soft warm patches and faint colour variation around the nose.
    pores = noise.normal(0, 0.033, (size, size, 1))
    for n, amount in [(32, 0.025), (94, 0.032), (280, 0.023)]:
        tint = sample(noise.normal(0, amount, (n, n, 1)))
        rgb *= 1 + tint * [0.36, 1.0, 0.89]
    rgb *= 1 + pores
    # Small, irregular groups of freckles across the cheekbones.
    for sign in (-1, 1):
        for _ in range(95):
            x = round(size * (0.75 + sign * noise.normal(0.073, 0.031)))
            y = round(size * noise.normal(0.601, 0.019))
            if not (0.58 * size < x < 0.92 * size):
                continue
            r = noise.uniform(0.55, 1.75)
            dy, dx = np.mgrid[-4:5, -4:5]
            spot = np.exp(-(dx * dx + dy * dy * 0.8) / r**2)
            rgb[y - 4 : y + 5, x - 4 : x + 5] *= 1 - spot[..., None] * noise.uniform(
                0.08, 0.36
            ) * [0.72, 1.0, 1.0]

    image = bpy.data.images.new("Lincoln skin", width=size, height=size, alpha=False)
    rgba = np.ones((size, size, 4), dtype=np.float32)
    # Blender byte images accept sRGB sample values. Encode the linear
    # paint here so the renderer decodes it exactly once.
    rgb = np.clip(rgb, 0, 1)
    rgba[:, :, :3] = np.where(
        rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055
    )
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    surface.colors = [(1, 1, 1)] * len(surface.verts)
    obj = surface.finish()
    mesh = obj.data
    uv = mesh.uv_layers.new(name="Skin")
    # Split just the UVs at the wrap seam to retain continuous normals.
    for poly in mesh.polygons:
        wrap = poly.vertices[0] % columns == columns - 1
        for idx in poly.loop_indices:
            j, i = divmod(mesh.loops[idx].vertex_index, columns)
            uv.data[idx].uv = (1 if wrap and not i else i / columns, j / rows)
    tree = mesh.materials[0].node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.location = (-390, 0)
    tex.image = image
    tree.links.new(
        tex.outputs["Color"], tree.nodes.get("Principled BSDF").inputs["Base Color"]
    )


face = Surface("Complexion", rough=0.55)
face.grid(192, 189, skinpoint)
for i, (_, _, height) in enumerate(face.verts):
    head = smooth((height - 1.392) / 0.099)
    face.weights[i] = {"Spine": 1 - head, "Head": head}
complexion(face, 192, 189)
ear = Surface("EarAndNoseDetail", rough=0.61)
for s in (-1, 1):
    # Curled helix around the concha. Widen the rim at the top and
    # roll it around the back, leaving a smaller, softer lobe.
    def auricle(u, v):
        a = tau * u
        r = sin(pi * v)
        w = r * cos(a)
        h = r * sin(a)
        depth = cos(pi * v)
        bowl = exp(-(((w - 0.1) / 0.57) ** 2) - ((h - 0.06) / 0.69) ** 2)
        rim = exp(-(((r - 0.84) / 0.12) ** 2))
        fold = exp(
            -(((w - 0.36 + 0.35 * h * h) / 0.17) ** 2) - ((h - 0.08) / 0.54) ** 2
        )
        relief = (3.9 * rim - 8.2 * bowl + 4.2 * fold) * smooth(depth / 0.4)
        x = 89 + 11.7 * w * (1 + 0.24 * h) + 3.2 * h + 9 * depth + relief * 0.82
        y = -27 + 26.3 * h
        z = 3 + 9.8 * w + 3 * h - 10.3 * depth - relief * 0.69
        return (s * x, y, z), mix(
            color(0xDB9880, 0.85 + 0.14 * depth + 0.14 * rim),
            color(0x983F36),
            0.65 * bowl * max(0, depth),
        )

    # At the centre the grid runs from the concha out to the rim,
    # so the right ear needs the opposite winding from a vertical loft.
    ear.grid(48, 44, auricle, True, s > 0)
    ear.oval(s * 94, -31, -10, 3.3, 4.8, 4.0, 0xCA8773)
    ear.cord(
        [
            (s * x, y, front(x, y) - 0.6)
            for x, y in [(5, -41), (9, -41), (13, -40), (16, -39)]
        ],
        [0.4, 1.1, 1.2, 0.1],
        0x865342,
    )
ear.finish()

eyes = Surface("Eyes", rough=0.51)
for s in [-1, 1]:

    def lid(t, v):
        x = s * (38.3 + 18.3 * t)
        y = (
            -0.78
            + (1.28 - 0.24 * s) * t
            + (v - 0.43) * 13.3 * (1 - t * t) ** 0.95
            - 0.65 * t * (1 - t * t) * v
        )
        z = front(x, y) - 0.7 - 3.55 * (1 - t * t) * (1 - 0.78 * (2 * v - 1) ** 2)
        return x, y, z

    def eye_point(u, v):
        t = u * 2 - 1
        x, y, z = lid(t, v)
        r = sqrt(((abs(x) - 37.8) * 0.71) ** 2 + ((y - 0.4) * 0.89) ** 2)
        c = (
            0x1C1716
            if r < 2.85
            else (0x656D55 if r < 5.35 else (0x33302B if r < 6.25 else 0xD0BEB6))
        )
        c = color(
            c,
            (0.36 + 0.67 * sin(pi * v) ** 0.8 - 0.25 * v)
            * (1 - 0.52 * t * t)
            * (0.98 + 0.30 * sin(4 * x + 5 * y) if r < 5.35 else 1),
        )
        if (abs(x - 1.83) - 37.8) ** 2 + (y - 1.93) ** 2 < 0.75:
            c = 0xFFFCEC
        return (
            (x, y, z),
            c,
            {
                "Blink": (x, 0.85 * t - 0.65, z + 0.48),
                "Smile": (x, y + 1.8 * (1 - t * t) * (1 - v), z),
                "Look": lid(t + s * 0.16 * (1 - t * t), v),
            },
        )

    eyes.grid(49, 16, eye_point, False, s < 0)
    for upper in (True, False):

        def rim(u, v):
            t = u * 2 - 1
            x, y, z = lid(t, int(upper))
            h = v * (10 if upper else -7.5) * (1 - 0.7 * t * t)
            fold = exp(-(((v - 0.61) / 0.115) ** 2)) if upper else 0
            base = color(0xCE957F if upper else 0xDCA590, 0.91 - 0.36 * fold)
            rim_colour = color(0x46291F if upper else 0xBA7A68)
            c = mix(rim_colour, base, smooth(v / 0.22))
            # A convex lid curves over the eye and recedes into its crease.
            z = (z - 0.39) * (1 - v) + (front(x, y + h) + 0.85) * v
            z += (0.65 * fold - (1.05 if upper else 0.21) * sin(pi * v)) * (1 - t * t)
            return (
                (x, y + h, z),
                c,
                {
                    "Blink": (x, (1 - v) * (0.85 * t - 0.65) + v * (y + h), z),
                    "Smile": (
                        x,
                        y + h + (0 if upper else 1.8 * (1 - t * t) * (1 - v)),
                        z,
                    ),
                },
            )

        eyes.grid(42, 16, rim, False, (s < 0) == upper)
    for i in range(19):
        pts = []
        for j in range(11):
            t = j / 10
            x = s * (11 + 50 * t + rand(-1.6, 1.6) + (i - 9) * 0.48)
            y = (
                10.9
                + 3.9 * sin(pi * t)
                - 2.6 * t
                + rand(-1, 1)
                + i * 0.46 * (1 - 0.72 * t * t)
                + 0.59 * s
            )
            pts.append((x, y, front(x, y) - 0.66))
        eyes.cord(
            pts,
            [0.09, 0.41, 0.65, 0.81, 0.78, 0.67, 0.58, 0.54, 0.47, 0.27, 0.05],
            rng.choice([0x604536, 0x3B2B24, 0x594131]),
            5,
        )
eyes.finish()

mouth = Surface("SmileDetail", rough=0.55)


def mouth_point(t, v, k, relief=0):
    # One curved dental arch shared by lips, tooth crowns, wire and brackets.
    # The lip corners lift asymmetrically. Collapse the hardware behind the
    # closed lips in the rest shape rather than painting it onto the smile.
    a = max(0, 1 - t * t) ** 0.64
    x = t * (31.2 + k * 4.1)
    centre = -58.1 + 2.6 * t * t + 0.65 * t + k * (5.4 * t * t + 0.83 * t - 1.18)
    cupid = 1.2 * exp(-(((abs(t) - 0.25) / 0.18) ** 2)) - 0.5 * exp(-((t / 0.13) ** 2))
    rim = min(0, v - 0.30) * 28 + max(0, v - 0.70) * (20 + 3 * cupid)
    aperture = max(-0.2, min(0.2, v - 0.5)) * (0.35 + 28.4 * k)
    y = centre + a * (aperture + rim + 0.55 * cupid)
    fullness = 2.7 * exp(-(((v - 0.21) / 0.143) ** 2)) + 2.25 * exp(
        -(((v - 0.79) / 0.15) ** 2)
    )
    inner = smooth((0.28 - abs(v - 0.5)) / 0.12)
    z = front(x, y) - 0.42 - a * fullness + inner * a * (0.67 - k * relief)
    return x, y, z


def lip(u, v):
    t = u * 2 - 1
    if 0.30 <= v <= 0.70:
        c = color(0x51272A, 0.8 - 0.27 * cos(pi * t))
    else:
        base = 0xAF6564 if v > 0.5 else 0xDA887E
        c = mix(color(base), color(0xE2A08D), smooth((abs(v - 0.5) - 0.28) / 0.22))
        c = mix(
            c,
            color(0x7B3A35),
            0.38 * (abs(t) ** 4 + exp(-(((abs(v - 0.5) - 0.2) / 0.05) ** 2))),
        )
    return mouth_point(t, v, 0), c, {"Smile": mouth_point(t, v, 1)}


mouth.grid(97, 50, lip, False)


def enamel(t, v, c, height):
    return mouth_point(t, v, 0), c, {"Smile": mouth_point(t, v, 1, height)}


for i in range(8):

    def tooth(u, v):
        t = (i - 4 + 0.5 + (u - 0.5) * 0.978) * 0.195
        edge = (2 * u - 1) ** 4
        shade = 0.9 - 0.25 * edge - 0.25 * v**3 - 0.48 * t * t
        return enamel(
            t,
            0.388 + 0.24 * v + 0.018 * edge,
            color(0xE9DED2, shade),
            1.62 - 0.26 * edge,
        )

    def bracket(u, v):
        t = (i - 3.5 + (u - 0.5) * 0.44) * 0.195
        glint = 0.48 + 0.39 * sin(v * pi) + 0.38 * cos(u * tau)
        return enamel(
            t, 0.485 + 0.086 * v, color(0xA6B1BD, glint), 2.12 + 0.18 * sin(pi * u)
        )

    mouth.grid(9, 7, tooth, False)
    mouth.grid(6, 5, bracket, False)

mouth.grid(
    96,
    3,
    lambda u, v: enamel((u - 0.5) * 1.54, 0.515 + v * 0.025, 0x606974, 2.38),
    False,
)
mouth.finish()


# Tapered, layered locks swept forward from the crown. Short hair stays
# around the ears and nape when either cap is on.
def hair():
    short = Surface("Nape")
    long = Surface("Fringe")
    shades = [0x4D392C, 0x584333, 0x634B38, 0x584433, 0x6D523B, 0x503C2F]

    def layer(surface, cols, rows, point, strands):
        # U runs across a lock, V along it. Preserve the flow for close-up shading.
        surface.grid(cols, rows, point, False)
        surface.uv.extend(
            (strands * i / (cols - 1) + (32 if cols > 5 else 0), j / rows)
            for j in range(rows + 1)
            for i in range(cols)
        )

    # Dense undercut is always present. Both hats overlap its upper edge.
    def nape(u, v):
        a = -0.635 + (pi + 1.27) * u
        back = max(0, sin(a))
        line = (
            -4 - 42 * back**0.8 + 20 * smooth((-sin(a) - 0.22) / 0.4) + 2 * cos(6 * a)
        )
        y = line + (34 - line) * v
        a += (0.063 * sin(4 * a + v * 4) + 0.26 * cos(a)) * sin(pi * v)
        w, d, z = interp(profile, y)
        wave = sin(44 * a + 4 * v + sin(a * 13)) + 0.63 * sin(79 * a - 4 * v)
        rise = smooth(v / 0.23)
        depth = (2 + rise * (1.8 + back * 6 + wave)) * (-0.54 + 1.54 * smooth(v / 0.27))
        depth *= 1 - 0.88 * smooth((y - 2) / 19)
        shade = 0.87 + 0.084 * wave + 0.095 * sin(124 * a + 6 * v) - 0.27 * v
        c = mix(color(0x483329), color(0x594331, shade), smooth(v / 0.42))
        return ((w + depth) * cos(a), y, z + (d + depth) * sin(a)), c

    layer(short, 168, 24, nape, 330)

    def scalp(u, v):
        a = tau * u
        bottom = 10 - 33 * sin(a) + 5 * cos(3 * a) + 5 * sin(14 * a)
        y = bottom + (114 - bottom) * v
        w, d, z = interp(profile, y)
        size = (10 + 2.7 * sin(17 * a + v * 3) + 1.8 * sin(29 * a - v * 5)) * (1 - v**8)
        # Bury the rim inside the close crop, leaving only the tips visible.
        size = -3 + (size + 3) * smooth(v / 0.34)
        return ((w + size) * cos(a), y + 12 * v, z + (d + size) * sin(a)), color(
            0x493629, 0.94 + 0.17 * sin(a * 63 + v * 5)
        )

    layer(long, 136, 24, scalp, 475)

    def at(r, h, angle):
        return (r * cos(angle), h, r * 1.12 * sin(angle) + 8)

    def lock(surface, path, width):
        # Curved, cambered sheets, set tangent to the scalp. Multiple locks
        # overlap so the outer edges break up without leaving holes at the roots.
        root, b, c, end = map(Vector, path)
        shade = rng.choice(shades)
        if surface is short:
            shade = 0x503A2C
        curl = rand(-0.28, 0.28)
        frames = []
        for j in range(13):
            v = j / 12
            t = 1 - v
            p = root * t**3 + b * (3 * t * t * v) + c * (3 * t * v * v) + end * v**3
            tangent = (
                (b - root) * t * t + (c - b) * 2 * t * v + (end - c) * v * v
            ).normalized()
            side = (p - Vector((0, 8, 6))).cross(tangent).normalized()
            normal = tangent.cross(side)
            frames.append((p, side, normal))

        def ribbon(u, v):
            p, side, normal = frames[round(v * 12)]
            x = u * 2 - 1
            w = width * (0.33 + 0.73 * sin(v * pi * 0.92)) * (1 - v**3.4)
            height = 0.3 * (1 - x * x) + x * curl * cos(v * pi)
            pos = p + w * (x * side + height * normal)
            return pos, color(shade, (0.74 + 0.20 * sin(pi * v)) * (1 - 0.18 * x * x))

        layer(surface, 5, 12, ribbon, width * 1.9)

    # The lower layer hugs the skull. Offset the tips to follow the ears.
    for j in range(80):
        a = (pi + 0.88) * (j + rand(0.02, 0.98)) / 80 - 0.44
        end = (
            -6
            - 27 * max(0, sin(a))
            + rand(-11, 9)
            + 15 * smooth((-sin(a) - 0.24) / 0.22)
        )
        wave = 0.16 * cos(a) + 0.09 * cos(3 * a) + rand(-0.1, 0.1)
        lock(
            short,
            [
                at(87, 24, a),
                at(93, 5, a + wave),
                at(92 + 6 * max(0, sin(a)), end + 16, a + wave * 1.5),
                at(86, end, a + wave * 1.8),
            ],
            rand(1.5, 4.1),
        )

    # Sweep out from an off-centre whorl, then turn the tips toward the forehead.
    for tier in range(3):
        for j in range(78):
            a = tau * (j + rand(-0.45, 0.45)) / 78
            wave = 0.33 * cos(3 * a) + rand(-0.33, 0.33)
            end = 18 - 19 * sin(a) + tier * 17 + rand(-21, 21)
            r = 96 + tier * 4 + rand(-3, 6) - 11 * max(0, sin(a)) * (1 - tier / 2)
            lock(
                long,
                [
                    (rand(-32, 7), rand(109, 124), rand(6, 46)),
                    at(82, 151 + tier * 5 + rand(-11, 10), a + wave),
                    at(123, 68 + tier * 13, a - wave * 0.45),
                    at(r, end, a + 0.23 * cos(a) + wave * 0.18),
                ],
                rand(0.65, 3.8),
            )
    for j in range(42):
        x = rand(-73, 73)
        z = -109 + abs(x) * 0.28
        wave = rand(-15, 19)
        lock(
            long,
            [
                (x * 0.42, 119, -18),
                (x + wave, 119, z + 10),
                (x - wave, 55, z - 12),
                (x + wave, rand(21, 55), z + 3),
            ],
            rand(1.8, 4.8),
        )
    for j in range(31):
        a = rand(0, tau)
        lock(
            long,
            [
                (-22, 114, 24),
                at(27, rand(137, 152), a + 0.45),
                at(86, rand(110, 128), a),
                at(rand(86, 109), rand(63, 98), a - 0.32),
            ],
            rand(2.5, 6),
        )
    # Fine offshoots soften the larger shapes, especially along the brow.
    for i in range(87):
        a = rand(0, tau)
        swing = rand(-0.24, 0.24)
        lock(
            long,
            [
                (0, 119, 12),
                at(83, rand(145, 181), a + swing),
                at(115, 75, a),
                at(rand(93, 114), rand(7, 34) - 14 * sin(a), a + swing),
            ],
            rand(0.6, 2),
        )
    # Loose twists at the crown and broken-up edges at both temples.
    for i in range(86):
        a = rand(0, tau)
        h = rand(42, 93)
        lock(
            long,
            [
                (-18, 113, 7),
                at(74, rand(130, 171), a + 0.3),
                at(114, h + 28, a),
                at(rand(101, 126), h, a - 0.26),
            ],
            rand(0.7, 2.8),
        )
    for side in [-1, 1]:
        for i in range(20):
            h = rand(7, 39)
            z = rand(-73, -30)
            lock(
                long,
                [
                    (side * 58, 75, -36),
                    (side * 87, 69, z - 18),
                    (side * 93, h + 21, z),
                    (side * rand(77, 87), h, z + 14),
                ],
                rand(2, 5),
            )
    # A handful of wisps peek out below the front edge of the folded cap.
    for i in range(27):
        x = rand(-76, 77)
        z = front(x, 32)
        lock(
            short,
            [
                (x, 54, z + 7),
                (x + 5, 42, z - 4),
                (x - 3, 32, z - 6),
                (x + rand(-6, 5), rand(19, 35), z - 3),
            ],
            rand(0.8, 2.9),
        )
    # Let a few locks cross from the longer crown into the close crop.
    # The ends turn inward as the head narrows below the occipital ridge.
    for j in range(68):
        a = pi * (j + rand(-0.45, 0.45)) / 67
        end = 6 - 31 * sin(a) + rand(-13, 14)
        curl = rand(-0.18, 0.18) + 0.16 * cos(a)
        lock(
            long,
            [
                at(82, 85, a - curl),
                at(112, 56, a + 0.1),
                at(100, end + 17, a + curl * 0.7),
                at(rand(88, 96), end, a + curl),
            ],
            rand(2, 5.5),
        )
    short.finish()
    long.finish()


hair()


def headwear():
    wool = Surface("Beanie")
    profile = [
        (18, 95, 112, 4),
        (20, 100, 116, 4),
        (26, 103, 118, 4),
        (73, 104, 116, 3),
        (77, 101, 114, 3),
        (78, 98, 110, 3),
        (86, 98, 108, 4),
        (108, 85, 94, 10),
        (127, 65, 74, 22),
        (140, 41, 45, 33),
        (146, 12, 18, 40),
        (145, 0, 0, 40),
    ]

    def rib(u, v):
        a = u * tau
        y, w, d, z = profile[round(v * 11)]
        f = cos(a * 65)
        k = 0.9 + 0.009 * f + 0.012 * sin(a * 6 + v * 3)
        value = 0.78 + 0.15 * f + 0.07 * sin(a * 5 + v * 2)
        return (
            w * cos(a) * k * 1.16 + v**3 * 10,
            y - 14 * sin(a) + sin(2 * a) * 2,
            z + d * sin(a) * k * 1.13,
        ), color(0xFF541D, value)

    wool.grid(260, 11, rib)

    def tag(u, v):
        x = (u - 0.5) * 32
        y = 42 + 34 * v
        d = sqrt((u - 0.5) ** 2 + (v - 0.56) ** 2)
        orange = d < 0.29 and (u > 0.45 or v < 0.55)
        c = (
            0xD57B2C
            if orange
            else (0xA89379 if v < 0.21 or min(u, 1 - u, v, 1 - v) < 0.045 else 0xEDE3CB)
        )
        return (x, y, -119 + x * x * 0.004), c

    wool.grid(24, 22, tag, False)
    wool.finish()
    cap = Surface("LakeCap")
    cap.loft(
        [
            (21, 97, 110, 4),
            (24, 102, 114, 4),
            (71, 99, 113, 4),
            (94, 90, 103, 4),
            (111, 68, 78, 4),
            (121, 30, 43, 6),
            (123, 1, 1, 7),
        ],
        0x233050,
        n=54,
    )
    cap.oval(0, 123, 7, 10, 5, 10, 0x1E2A42)
    for j in range(6):
        a = j * pi / 3
        cap.cord(
            [
                (r * cos(a), h, d * sin(a) + 4)
                for h, r, d in [
                    (22, 102, 114),
                    (72, 99, 113),
                    (94, 91, 104),
                    (112, 68, 79),
                    (123, 0, 0),
                ]
            ],
            0.96,
            0x45506A,
        )

    def brim(u, v):
        t = 2 * u - 1
        return (
            107 * t,
            27 - 14 * t * t - 8 * v,
            -41 - 137 * sqrt(1 - 0.96 * t * t) * (0.34 + 0.66 * v),
        ), (0x202942 if v < 0.94 else 0x888582)

    cap.grid(55, 12, brim, False, True)
    cap.cord(
        [
            (27, 52, -108),
            (17, 81, -108),
            (0, 62, -111),
            (-17, 81, -108),
            (-27, 52, -108),
        ],
        3.4,
        0xF14347,
    )
    cap.finish()


headwear()


def garments():
    navy = 0x303340

    def torso(p):
        waist = 1 - smooth((p[1] - 852) / 292)
        return {"Spine": 1 - waist, "Pelvis": waist}

    sweatshirt = Surface("Fleece", torso)
    rows = [
        (834, 210, 154, 1),
        (851, 211, 156, 0),
        (880, 215, 159, 0),
        (888, 220, 155, 0),
        (908, 220, 152, 0),
        (923, 217, 145, 0),
        (978, 209, 137, 0),
        (1060, 201, 129, 0),
        (1160, 217, 141, 0),
        (1245, 237, 150, -3),
        (1310, 248, 138, -4),
        (1353, 228, 122, 0),
        (1386, 162, 97, 0),
        (1420, 83, 83, 0),
    ]

    def folds(u, v):
        t = u * tau
        h = 834 + 586 * v
        w, d, z = interp(rows, h)
        # folds bunch where fabric meets the ribbed waistband or underarm
        hem = exp(-(((h - 919) / 68) ** 2))
        ridge = cos(h * 0.108 + 3 * sin(3 * t) + 2 * cos(t * 4 + h * 0.016))
        drape = sin(10 * t + 2 * v) + cos(14 * t - 5 * v)
        f = (
            hem * ridge * 4
            + drape * (1 + 3 * sin(pi * v))
            + 1.3 * cos(21 * t - h * 0.013)
        )
        factor = (
            0.91
            + 0.12 * drape
            + 0.22 * ridge * hem
            - 0.31 * abs(cos(t)) ** 7
            - 0.28 * max(0, sin(t)) ** 4 * smooth((h - 1080) / 154)
        )
        return ((w + f) * cos(t), h + 1.5 * sin(t * 3), z + (d + f) * sin(t)), color(
            navy if h > 883 else 0x191C26, factor
        )

    sweatshirt.grid(72, 62, folds)

    # Turn the ribbing back inside the shirt. The front sits below the nape.
    # The inner lip overlaps the neck so its edge stays closed as the head turns.
    def collar(u, v):
        t = tau * u
        y, width, depth = [
            (1380, 138, 102),
            (1403, 123, 97),
            (1426, 110, 94),
            (1435, 104, 92),
            (1439, 99, 90),
            (1440, 93, 87),
            (1439, 87, 83),
            (1435, 80, 74),
            (1428, 72, 61),
            (1413, 65, 50),
        ][round(9 * v)]
        rib = 0.7 * sin(60 * t)
        y += (10 * sin(t) + 2 * cos(t * 3 + 1)) * smooth(v * 3)
        shade = 0.92 + 0.18 * rib - 0.57 * smooth((v - 0.53) / 0.36)
        return ((width + rib) * cos(t), y, -1 + (depth + rib) * sin(t)), color(
            0x21222D, shade
        )

    sweatshirt.grid(180, 9, collar)
    # Hood draped down the back with a rolled edge, a sunken centre and centre seam.
    hood = [
        (1095, 7, 10, 131),
        (1101, 58, 23, 136),
        (1124, 91, 34, 139),
        (1195, 148, 43, 124),
        (1291, 160, 52, 110),
        (1374, 162, 112, 58),
        (1427, 148, 105, 29),
        (1450, 102, 88, 24),
    ]

    def hoodpoint(u, v):
        t = u * tau
        h = 1095 + 355 * v
        w, d, z = interp(hood, h)
        drape = cos(9 * t + v * 2) * 5 + sin(6 * t - 3 * v) * 5
        hollow = max(0, sin(t)) ** 14 * sin(pi * v) ** 0.9
        drape -= 15 * hollow
        return (
            (w + drape) * cos(t),
            h
            - (68 * max(0, -sin(t)) + 28 * cos(t) ** 4) * v
            + 6 * cos(t) * sin(v * pi),
            z + (d + drape) * sin(t),
        ), color(0x303340, 0.87 + 0.013 * drape + 0.17 * v)

    sweatshirt.grid(54, 34, hoodpoint)
    # Follow the fabric valley down the middle with a flat-felled seam.
    sweatshirt.cord([hoodpoint(0.25, i / 34)[0] for i in range(35)], 1.7, 0x292B36)
    for s in (-1, 1):
        sweatshirt.cord(
            [
                (s * x, y, z)
                for x, y, z in [
                    (12, 1356, -118),
                    (52, 1379, -112),
                    (87, 1398, -91),
                    (119, 1412, -66),
                    (139, 1411, -32),
                    (144, 1413, 22),
                    (143, 1408, 60),
                    (130, 1407, 123),
                    (112, 1360, 163),
                ]
            ],
            [11, 15, 17, 18, 20, 21, 20, 17, 4],
            0x232433,
            14,
        )
        sweatshirt.cord(
            [
                (s * x, y, z)
                for x, y, z in [
                    (56, 1397, -122),
                    (60, 1353, -146),
                    (54, 1284, -163),
                    (52, 1211, -164),
                    (60, 1144 + s * 19, -150),
                ]
            ],
            4,
            0x12141E,
        )
        sweatshirt.oval(s * 60, 1144 + s * 19, -150, 4, 13, 4, 0x555463)
        sweatshirt.cord(
            [
                (s * x, y, z)
                for x, y, z in [
                    (72, 1075, -130),
                    (102, 1016, -128),
                    (159, 942, -106),
                    (151, 908, -119),
                ]
            ],
            4,
            0x383843,
        )
    sweatshirt.finish()
    zip = Surface("Zip", torso)
    for x in [-4, 0, 4]:
        zip.cord(
            [(x, y, z - d - 6) for y, w, d, z in rows[:-1]],
            2.8,
            0x646368 if x == 0 else 0x181923,
        )
    zip.oval(0, 1328, -153, 7, 17, 4, 0xB5B1A8)
    zip.finish()
    for s, side in [(-1, "L"), (1, "R")]:

        def arms(p):
            f = smooth((1044 - p[1]) / 156)
            shoulder = smooth((p[1] - 1230) / 162) * (
                min(1, 0.8 - 0.22 * s * (p[0] - 209 * s) / 100)
            )
            return {
                "Upper" + side: 1 - f - shoulder,
                "Fore" + side: f,
                "Spine": shoulder,
            }

        def legs(p):
            f = smooth((548 - p[1]) / 152)
            # Both inside seams meet on the same bone, even at full stride.
            hip = max(
                smooth((p[1] - 755) / 125),
                smooth((p[1] - 678) / 55) * smooth((72 - abs(p[0])) / 71),
            )
            return {"Thigh" + side: 1 - f - hip, "Shin" + side: f, "Pelvis": hip}

        sleeve = Surface("Sleeve" + side, arms)

        def fabric(u, v):
            a = u * tau
            y = 682 + 727 * v
            (w,) = interp(
                [
                    (682, 43),
                    (721, 46),
                    (732, 59),
                    (765, 60),
                    (821, 56),
                    (910, 61),
                    (958, 56),
                    (987, 53),
                    (1024, 56),
                    (1105, 61),
                    (1170, 65),
                    (1302, 71),
                    (1344, 71),
                    (1374, 64),
                    (1396, 42),
                    (1409, 4),
                ],
                y,
            )
            ridge = cos(0.136 * y + 2 * sin(a * 2) + sin(5 * a - y * 0.031))
            q = (0.46 - 0.38 * sin(a)) * exp(-(((y - 965) / 62) ** 2)) + 0.54 * exp(
                -(((y - 758) / 55) ** 2)
            )
            f = (
                4.4 * q * ridge
                + 2.7 * sin(a * 7 + v * 10)
                + 2.8 * cos(a * 3 + y * 0.048)
            )
            # Turn the sleeve cap inward under the collar instead of
            # ending it in a second peak above the deltoid.
            cap = smooth((y - 1274) / 138)
            centre = s * (209 - 75 * cap)
            # A sleeve crease has form as well as shading. Gather the
            # inside fabric as the elbow flexes while keeping the cuff fixed.
            fold = cos(0.16 * (y - 967) + 2.3 * cos(a) + 0.4 * sin(a * 4))
            inside = max(0, -sin(a)) ** 1.2 * exp(-(((y - 988) / 86) ** 2))
            # The far side of a bent elbow pulls taut over the point of the ulna.
            point = max(0, sin(a)) ** 4 * exp(-(((y - 966) / 36) ** 2))

            def section(radius):
                return (
                    centre + radius * cos(a),
                    # Roll the shoulder into the collar. Expose the heel of the
                    # palm without moving the hand off its grip.
                    y
                    - 17 * cap
                    - 2 * max(0, s * cos(a)) * smooth((y - 1260) / 100)
                    + 13 * smooth((870 - y) / 100),
                    radius * (0.96 + 0.42 * cap) * sin(a),
                )

            rib = cos(34 * a) if y <= 721 else 0
            radius = max(
                1, w + f + 0.55 * rib
            )  # Keep the last ring from folding through its axis.
            c = color(
                navy if y > 721 else 0x161823,
                0.94
                + 0.33 * ridge * q
                + 0.12 * sin(7 * a + v * 10)
                + 0.14 * rib
                - 0.30 * max(0, -s * cos(a)) ** 3
                - 0.26 * inside * (1 - fold),
            )
            return (
                section(radius),
                c,
                {"Flex": section(radius + inside * (10 * fold - 5.9) + 15 * point)},
            )

        sleeve.grid(64, 88, fabric)
        sleeve.finish()
        trouser = Surface("Jogger" + side, legs)

        def pants(u, v):
            # Unroll each trouser leg into half of the waistband above the
            # inseam. The two patterns share their front and back edge.
            a = tau * (u - 0.5)
            y = 95 + 840 * v
            (w,) = interp(
                [
                    (95, 59),
                    (125, 65),
                    (145, 82),
                    (221, 78),
                    (337, 85),
                    (425, 82),
                    (471, 88),
                    (540, 87),
                    (637, 95),
                    (753, 104),
                    (885, 107),
                    (935, 70),
                ],
                y,
            )
            # Gather inside the top of the boot before the fabric flares.
            w -= smooth((223 - y) / 46) * 22
            fold = sin(y * 0.104 + 3 * cos(a * 2) + sin(6 * a + y * 0.02))
            q = 0.8 * exp(-(((y - 180) / 95) ** 2)) + 0.48 * exp(
                -(((y - 455) / 90) ** 2)
            )
            f = 7 * fold * q + sin(9 * a + y * 0.011) * 2
            f *= smooth((y - 168) / 65)
            rise = smooth((y - 739) / 96)
            seam = smooth((y - 665) / 70) * smooth((-cos(a) - 0.4) / 0.6)
            radius = w + f + (104 - w - f) * seam
            x = 104 + radius * cos(a)
            z = radius * 1.13 * sin(a) - 22 * exp(-(((y - 470) / 140) ** 2))
            x += ((196 + f) * cos(a / 2) - x) * rise
            z += (127 * sin(a / 2) + 6 - z) * rise
            k = 0.86 + 0.084 * cos(5 * a + v * 5) + 0.24 * fold * q + 0.13 * cos(a)
            k -= 0.24 * exp(-(((y - 830) / 32) ** 2)) + 0.1 * seam
            if y < 131:
                k *= 0.68
            return (s * x, y, z), color(0xADACAF, k)

        trouser.grid(49, 73, pants, False, s < 0)
        trouser.finish()
        # Boots around the ankle pivots, with the loaded sole 95 mm below.
        boot = Surface("Leather" + side, "Boot" + side, rough=0.62)
        x = s * 104
        boot.loft(
            [
                (2, 0, 0, -48),
                (3, 85, 161, -48),
                (8, 94, 173, -48),
                (29, 95, 173, -48),
                (34, 92, 171, -48),
            ],
            0x2D2A26,
            x,
        )
        boot.loft(
            [(29, 96, 174, -48), (35, 96, 174, -48), (42, 91, 170, -48)], 0x796A54, x
        )
        boot.loft(
            [
                (41, 92, 170, -48),
                (58, 91, 165, -46),
                (77, 88, 144, -30),
                (107, 83, 110, -2),
                (157, 79, 92, 6),
                (188, 80, 87, 8),
                (194, 69, 82, 9),
            ],
            0x786249,
            x,
        )
        boot.loft(
            [(37, 94, 172, -48), (60, 93, 169, -48), (75, 87, 143, -31)], 0x3F3930, x
        )
        boot.loft(
            [(172, 82, 92, 8), (191, 83, 91, 7), (199, 78, 89, 7), (198, 60, 70, 7)],
            0x302E2B,
            x,
        )
        for sign in [-1, 1]:
            boot.cord(
                [
                    (x + sign * w, h, z)
                    for w, h, z in [
                        (71, 69, -119),
                        (83, 93, -32),
                        (80, 126, 9),
                        (76, 178, 21),
                    ]
                ],
                3,
                0xAD9365,
            )
            for j in range(6):
                h = 86 + 14 * j
                z = -145 + min(j, 3) * 18 + max(j - 3, 0) * 4
                boot.oval(x + sign * 39, h, z, 7, 6, 5, 0x332E27, 8)
                boot.cord(
                    [
                        (x + sign * 39, h, z),
                        (x, h + 6, z - 12),
                        (x - sign * 39, h + 13, z + 4),
                    ],
                    2.9,
                    0xB9A47E,
                )
        for i, (bx, by, bz) in enumerate(boot.verts):
            # Taper the heel and pull the back of the sole in toward the ankle.
            lateral = bx - x * 0.001
            boot.verts[i] = (
                x * 0.001 + lateral * (0.78 + 0.1 * smooth((by + 0.04) / 0.18)),
                by * 0.89 + 0.009,
                bz * 0.91,
            )
        boot.finish()


def hands():
    skin = 0xD49D8B
    nail = 0xEABDAE
    for s, side in [(-1, "L"), (1, "R")]:
        x = 209 * s
        hand = Surface("Hand" + side, "Wrist" + side)

        # The underside of the cuff follows the forearm even while
        # the palm turns independently around the crank.
        hand.bone = "Fore" + side
        hand.loft(
            [(655, 23, 22, 0), (670, 30, 30, 0), (687, 34, 32, 0), (721, 36, 34, 0)],
            0xC48A73,
            x,
        )
        hand.bone = "Wrist" + side

        # Palm heel, thenar pad and metacarpals, continuous into the cuff.
        def palm(u, v):
            a = tau * u
            z = 23 - v * 101
            w, h, dx = interp(
                [
                    (-78, 2, 9, 24),
                    (-66, 19, 37, 23),
                    (-49, 25, 39, 20),
                    (-30, 28, 38, 13),
                    (-10, 31, 34, 6),
                    (8, 29, 30, 0),
                    (23, 14, 19, 0),
                ],
                z,
            )
            tendons = sin(12 * a + 0.3) * sin(pi * v)
            return (x + s * (dx + (w + tendons) * cos(a)), 666 + h * sin(a), z), color(
                skin, 0.86 + 0.14 * cos(a) + 0.1 * tendons
            )

        hand.grid(36, 22, palm, True, s < 0)
        if s > 0:
            # Fingers wrap the cork, index finger above the stem.
            hand.oval(x + 29, 666, -72, 19, 36, 28, skin, 24)
            for i, r in enumerate(REACH):
                # The shorter little finger stops on the side of the grip.
                # Stagger the knuckles and carry the nail with the fingertip.
                z = -89 + 18 * i
                tip = 19 + 41 * (r - 0.83) - 1.45 * i
                stop = (1, 0, 3, 10)[i]
                fall = (0, 2, 0, -5)[i]
                path = [
                    (35, 0),
                    (32, -17),
                    (23, -27),
                    (8, -32),
                    (-7, -33),
                    (-20, -28),
                    (-28, -20),
                    (-32, -6),
                    (-31, 7),
                    (-27, tip - 6),
                    (-20, tip + 1),
                    (-13, tip + 5),
                    (-9, tip + 6),
                    (-7, tip + 6),
                ]
                hand.cord(
                    [
                        (
                            x + a * 0.91 - stop * smooth((j - 7) / 5),
                            666 + b * 0.9 - fall * smooth(1 - abs(j - 4) / 4),
                            z + (1.08 - i) * j * 0.05,
                        )
                        for j, (a, b) in enumerate(path)
                    ],
                    [
                        w * (1.13 - 0.034 * i) * (1 - 0.14 * smooth((j - 8) / 4))
                        for j, w in enumerate(
                            [
                                14,
                                13,
                                12,
                                11.4,
                                12,
                                11.4,
                                10.7,
                                10,
                                10,
                                9.6,
                                9.1,
                                7.7,
                                5.6,
                                0.5,
                            ]
                        )
                    ],
                    0xCF9781,
                    18,
                )

                # The nail follows the last phalanx around the handle.
                def plate(u, v):
                    a = tau * u
                    reach = sin(pi * v)
                    t = 6 * reach * cos(a)
                    across = 5.6 * reach * sin(a)
                    outward = 8.5 - 0.25 * i + 1.1 * cos(pi * v) - 0.051 * across**2
                    return (
                        x - 17 - stop * 0.88 + 0.83 * t - 0.56 * outward,
                        666 + (tip + 1) * 0.9 + 0.56 * t + 0.83 * outward,
                        z + (1.08 - i) * 0.54 + across,
                    ), nail

                hand.grid(14, 8, plate, reverse=True)
            hand.cord(
                [
                    (x + 28, 681, -30),
                    (x + 28, 691, -45),
                    (x + 20, 697, -57),
                    (x + 8, 700, -64),
                    (x - 5, 699, -70),
                    (x - 16, 695, -75),
                    (x - 23, 687, -80),
                ],
                [20, 18, 15, 13, 12, 11, 10.4],
                skin,
                12,
            )
            hand.oval(x - 23, 687, -80, 10.6, 11, 11, skin, 20)
            hand.oval(x - 20, 696, -79, 7, 2, 7.5, nail)
        else:
            hand.oval(x + 6, 681, -29, 19, 19, 27, skin)
            for i, r in enumerate(REACH):
                y = KNUCKLES[i]
                hand.bone = "WristL"
                hand.oval(x - 26, y, -52, 12, 10.8, 18, 0xCD937B, 22)

                def finger(p):
                    k = smooth(((-61 - p[2]) / r - 23) / 18)
                    # Blend the knuckle into the palm before curling the middle joint.
                    base = smooth((-p[2] - 46) / 23)
                    return {"WristL": 1 - base, f"Base{i}": base - k, f"Tip{i}": k}

                hand.bone = finger
                hand.cord(
                    [
                        (
                            x - 27 + 4 * smooth((t - 45) / 22),
                            y + (1.5 - i) * 0.32 * smooth(t / 59),
                            -61 - t * r,
                        )
                        for t in [
                            -14,
                            -7,
                            0,
                            6,
                            16,
                            24,
                            29,
                            32,
                            35,
                            41,
                            49,
                            54,
                            59,
                            63,
                            66,
                            68,
                        ]
                    ],
                    [
                        w * (1.066 - 0.038 * i)
                        for w in [
                            11,
                            12,
                            12,
                            11,
                            10,
                            9.8,
                            10,
                            10.7,
                            10,
                            9.5,
                            8.9,
                            9,
                            8.8,
                            7.6,
                            5,
                            0.5,
                        ]
                    ],
                    skin,
                    20,
                )
                hand.bone = f"Tip{i}"
                hand.oval(x - 33.7 + 0.40 * i, y, -61 - 57 * r, 1.5, 5.8, 7, nail)
            hand.bone = "Thumb"
            hand.cord(
                [
                    (x + 17, 689, -22),
                    (x + 28, 694, -46),
                    (x + 32, 691, -56),
                    (x + 32, 681, -76),
                    (x + 29, 668, -87),
                ],
                [15, 13, 12, 10.7, 9.5],
                skin,
                12,
            )
            hand.oval(x + 22, 690, -37, 16, 14, 24, skin)
            hand.oval(x + 29, 668, -87, 10.6, 11, 10.5, skin)
            hand.oval(x + 38.5, 672, -83, 1.6, 7, 6, nail)
        # Warmer fingertips and contact shade under the cuff and between fingers.
        for i, (px, back, height) in enumerate(hand.verts):
            along = back * 1000
            across = height * 1000 - 666
            if s > 0:
                across = along - 60
            gaps = max(0, cos(tau * across / (18.4 if s > 0 else 18))) ** 3
            shade = (
                1
                - 0.32 * gaps * smooth((along - 40) / 28)
                - 0.29 * smooth((20 - along) / 26)
            )
            hand.colors[i] = tuple(k * shade for k in hand.colors[i])
        hand.finish()


garments()
hands()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=str(root / "data/lincoln.glb"),
    export_format="GLB",
    export_animations=False,
    export_morph=True,
    export_vertex_color="MATERIAL",
    export_skins=True,
    export_all_influences=False,
)
# Keep both hat models available in the Outliner, with the full haircut on display.
for name in ["LakeCap", "Beanie"]:
    bpy.data.objects[name].hide_set(True)
    bpy.data.objects[name].hide_render = True
bpy.ops.object.select_all(action="DESELECT")
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        area.spaces.active.region_3d.view_location = (0, 0, 1.22)
        area.spaces.active.region_3d.view_distance = 1.65
        area.spaces.active.shading.type = "MATERIAL"
bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Lincoln.blend"), compress=True)
