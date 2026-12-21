"""Build the nine encounter characters. Blender coordinates are right, forward, up in metres.

Run from the repo root with Blender 5.3 in background factory mode.
Writes assets/Encounters.blend and data/encounters/*.glb. See context/GRAPHICS.md.
"""

from math import cos, sin, pi, tau
from pathlib import Path
from random import Random

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path.cwd()
OUTPUT = ROOT / "data/encounters"
SIDES = (-1, 1)
BODY, HEAD, TAIL, DETAIL = "Spine", "Head", "Tail", "Detail"
DARK = "211a17"


def rgb(hexcode):
    return Vector(tuple(int(hexcode[i : i + 2], 16) / 255 for i in (0, 2, 4)))


def paint():
    """UV swatches: directional guard hairs, mottled hide, vanes and paddle scales."""
    rng = np.random.default_rng(143)
    n = 512
    y, x = np.indices((n, n))

    def grain(h, w):
        a = rng.standard_normal((h, w))
        i, j = y * h / n, x * w / n
        u, v = i % 1, j % 1
        i, j = i.astype(int), j.astype(int)
        return sum(
            a[(i + dy) % h, (j + dx) % w] * (u if dy else 1 - u) * (v if dx else 1 - v)
            for dx in range(2)
            for dy in range(2)
        )

    # Short, broken clumps over a dense undercoat. Keep the other swatches stable.
    original = rng
    rng = np.random.default_rng(791)
    hair = grain(135, 390) * 0.16 + grain(440, 470) * 0.14 + grain(37, 45) * 0.07
    hair = hair[y, (x + grain(42, 40) * 4).astype(int) % n]
    rng = original
    rng.standard_normal(25 * 310 + 57 * 470 + 15 * 56 + 13 * 16)
    hide = sum(grain(w, w) * 0.084 for w in (8, 22, 65, 160, 380))
    vane = 0.11 * np.sin(y * 0.81 - abs(x - 256) * 0.83) + 0.2 * np.exp(-abs(x - 256) / 6) + 0.07 * grain(70, 17)
    paddle = 0.08 * grain(82, 43) - 0.26 * (np.cos(x * 0.37 + y * 0.51) + np.cos(x * 0.37 - y * 0.51) > 1)
    luminance = np.clip(0.806 + np.block([[hair, hide], [vane, paddle]]), 0.24, 1)
    pixels = np.ones((2 * n, 2 * n, 4), dtype=np.float32)
    pixels[:, :, :3] = luminance[:, :, None]
    image = bpy.data.images.new("Coat", n * 2, n * 2, alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(OUTPUT / "coat.png")
    image.file_format = "PNG"
    image.save()
    image.pack()
    return image


class Character:
    """Cross-section sculpting and skin weights in the same rest space as the rig."""

    def __init__(self, name):
        self.name = name
        self.bones = {BODY: ((0, 0, 0), None)}
        self.points, self.colors, self.weights, self.faces, self.uv = [], [], [], [], []
        self.random = Random(27)
        self.fur_normals = []

    def joint(self, name, pivot, parent=BODY):
        self.bones[name] = (pivot, parent)
        return name

    def loft(
        self,
        bone,
        color,
        sections,
        *,
        sides=16,
        tile=0,
        axis=0,
        steps=2,
        shade=None,
        rough=0,
    ):
        """Rows give centre x,y,z and two radii. Axis 0 runs along Y, 1 along Z, 2 along X.
        A callable bone blends adjacent influences along the length of a form.
        """
        rings = []
        for i in range(len(sections) - 1):
            for j in range(steps):
                t = j / steps
                rings.append(
                    tuple(
                        b + 0.5 * t * ((c - a) + t * ((2 * a - 5 * b + 4 * c - d) + t * (3 * b - a - 3 * c + d)))
                        for a, b, c, d in zip(
                            sections[max(0, i - 1)],
                            sections[i],
                            sections[i + 1],
                            sections[min(i + 2, len(sections) - 1)],
                        )
                    )
                )
        rings.append(sections[-1])
        start = len(self.points)
        tint = rgb(color)

        def uv(j, i):
            return (
                (tile % 2 + 0.008 + 0.984 * j / sides) * 0.5,
                (tile // 2 + 0.008 + 0.984 * i / (len(rings) - 1)) * 0.5,
            )

        for i, (x, y, z, a, b) in enumerate(rings):
            f = i / (len(rings) - 1)
            for j in range(sides):
                angle = tau * j / sides - pi / 2
                u, v = cos(angle), sin(angle)
                jitter = 1 + self.random.uniform(-rough, rough)
                p, q = max(0.0001, a) * u * jitter, max(0.0001, b) * v * jitter
                delta = ((p, 0, q), (p, q, 0), (0, p, q))[axis]
                xyz = Vector((x, y, z)) + Vector(delta)
                self.points.append(xyz)
                self.weights.append(bone(xyz) if callable(bone) else {bone: 1})
                c = shade(tint, f, u, v) if shade else tint
                self.colors.append(c * (1 + self.random.uniform(-rough, rough)))
                if i:
                    k = start + (i - 1) * sides
                    left, right = k + j, k + (j + 1) % sides
                    self.faces.append((left, left + sides, right + sides, right))
                    self.uv.append((uv(j, i - 1), uv(j, i), uv(j + 1, i), uv(j + 1, i - 1)))
        for i in (0, len(rings) - 1):
            self.faces.append(tuple(start + i * sides + j for j in range(sides)))
            self.uv.append([uv(0, i)] * sides)

    def bead(self, bone, color, centre, radii, sides=10):
        x, y, z = centre
        a, b, c = radii
        self.loft(
            bone,
            color,
            [
                (
                    x,
                    y - b * cos(i * pi / 8),
                    z,
                    a * sin(i * pi / 8),
                    c * sin(i * pi / 8),
                )
                for i in range(9)
            ],
            steps=1,
            sides=sides,
            tile=1,
        )

    def strand(self, bone, color, points, radius, *, sides=6, tile=0):
        """Taper along a curved centreline, used for whiskers, claws and antler tines."""
        path = list(map(Vector, points))
        start = len(self.points)
        for i, p in enumerate(path):
            tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if i == 0:
                across = tangent.orthogonal().normalized()
            normal = tangent.cross(across).normalized()
            across = normal.cross(tangent)
            for j in range(sides):
                a = tau * j / sides
                self.points.append(p + radius[i] * (cos(a) * across + sin(a) * normal))
                self.weights.append({bone: 1})
                self.colors.append(rgb(color) * (1 + 0.12 * i / len(path)))
                if i:
                    k = start + (i - 1) * sides
                    left, right = k + j, k + (j + 1) % sides
                    self.faces.append((left, left + sides, right + sides, right))
                    self.uv.append(
                        [
                            (
                                (tile % 2 + 0.02 + 0.9 * u / sides) / 2,
                                (tile // 2 + 0.02 + 0.9 * v / len(path)) / 2,
                            )
                            for u, v in ((j, i - 1), (j, i), (j + 1, i), (j + 1, i - 1))
                        ]
                    )

    def eyes(self, x, y, z, r, blink=False):
        for s in SIDES:
            bone = DETAIL if blink else HEAD
            if self.name in ("Otter", "Bears", "Moose"):
                # Low brow and tapered eyelid following the cheek plane.
                self.strand(
                    HEAD,
                    "39281d",
                    [
                        (s * (x + r * 0.3), y + r * 1.5, z + r * 0.2),
                        (s * (x + r * 0.75), y, z + r * 0.89),
                        (s * (x + r), y - r * 1.8, z + r * 0.36),
                    ],
                    [r * 0.12, r * 0.47, r * 0.14],
                )
            self.bead(HEAD, "483626", (s * x, y, z), (r * 1.16, r * 1.43, r * 1.22))
            self.bead(
                bone,
                "100d09",
                (s * (x + 0.36 * r), y + 0.35 * r, z),
                (r, r * 1.03, r * 0.92),
            )
            self.bead(
                bone,
                "fff6d8",
                (s * (x + 1.08 * r), y + 0.92 * r, z + 0.38 * r),
                (r * 0.21,) * 3,
            )

    def build(self, material):
        bpy.ops.object.select_all(action="DESELECT")
        arm = bpy.data.armatures.new(self.name)
        rig = bpy.data.objects.new(self.name, arm)
        bpy.context.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        for name, (pivot, parent) in self.bones.items():
            b = arm.edit_bones.new(name)
            b.head = pivot
            b.tail = Vector(pivot) + Vector((0, 0, 0.07))
            if parent:
                b.parent = arm.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        mesh = bpy.data.meshes.new(self.name + "Skin")
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = rig
        obj.modifiers.new("Deform", "ARMATURE").object = rig
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        groups = {name: obj.vertex_groups.new(name=name) for name in self.bones}
        for i, weights in enumerate(self.weights):
            for bone, w in weights.items():
                if w > 0:
                    groups[bone].add([i], w, "REPLACE")
        uv = mesh.uv_layers.new(name="Coat")
        uv.data.foreach_set(
            "uv",
            np.array([p for face in self.uv for p in face], dtype=np.float32).ravel(),
        )
        colors = mesh.color_attributes.new("Pigment", "FLOAT_COLOR", "POINT")
        for point, c in zip(colors.data, self.colors):
            point.color_srgb = (*c, 1)
        mesh.materials.append(material)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.shade_smooth()
        if self.fur_normals:
            # Smooth the narrow wedges into the coat, preserving the skin's own normals.
            mesh.normals_split_custom_set_from_vertices(
                [(0, 0, 0)] * self.fur_start
                + self.fur_normals
                + [(0, 0, 0)] * (len(self.points) - self.fur_start - len(self.fur_normals))
            )
        return rig

    def export(self, material):
        rig = self.build(material)
        bpy.ops.export_scene.gltf(
            filepath=str(OUTPUT / (self.name + ".glb")),
            use_selection=True,
            export_animations=False,
            export_skins=True,
            export_vertex_color="ACTIVE",
            export_all_influences=False,
            export_image_format="NONE",
        )
        return rig


def blend(bone, weight):
    w = min(1, max(0, weight))
    w = w * w * (3 - 2 * w)
    return {BODY: 1 - w, bone: w}


def paws(c, width, along, height, radius, coat, *, toes=5):
    for i in range(4):
        s = SIDES[i % 2]
        x, y = s * width, along if i < 2 else -along
        foot = c.joint(f"Foot{i}", (x, y, 0))
        knee = y + radius * (-0.68 if i < 2 else 0.78)
        ankle = y - radius * 0.58
        c.loft(
            lambda p: blend(foot, 0.26 - p.z / height * 1.12),
            coat,
            [
                (x * 0.73, y, height * 0.36, radius * 0.54, radius * 0.64),
                (x * 0.91, y, height * 0.08, radius * 1.3, radius * 1.52),
                (x, knee, -height * 0.44, radius, radius * 1.1),
                (x, ankle, -height * 0.76, radius * 0.72, radius * 0.74),
                (x, y, -height + radius * 0.4, radius * 0.67, radius * 0.62),
            ],
            axis=1,
            rough=0.024,
        )
        c.loft(
            foot,
            DARK,
            [
                (
                    x,
                    ankle - radius * 0.5,
                    -height + radius * 0.58,
                    0.2 * radius,
                    0.2 * radius,
                ),
                (x, ankle, -height + radius * 0.56, 0.83 * radius, 0.57 * radius),
                (x, y + radius * 0.74, -height + radius * 0.4, radius, 0.4 * radius),
                (
                    x,
                    y + radius * 1.34,
                    -height + radius * 0.36,
                    0.48 * radius,
                    0.22 * radius,
                ),
            ],
            sides=10,
        )
        for j in range(toes):
            f = (j - (toes - 1) * 0.5) * 0.39
            tip = y + (1.95 - 0.49 * abs(f)) * radius
            xx = x + f * radius
            z = -height + 0.28 * radius
            c.bead(
                foot,
                "362923",
                (xx, tip - 0.55 * radius, z),
                (0.26 * radius, 0.58 * radius, 0.26 * radius),
                8,
            )
            c.strand(
                foot,
                "887761",
                [
                    (xx, tip - 0.22 * radius, z + 0.07 * radius),
                    (xx, tip, z + 0.06 * radius),
                    (xx, tip + 0.18 * radius, z - 0.13 * radius),
                ],
                [radius * 0.117, radius * 0.087, 0.0005],
            )


def groom(c, size, *, extent=None):
    upright = extent is None
    # Sample the subdivided skin itself so guard hairs follow the weighted neck.
    c.fur_start = len(c.points)
    rand = Random(73)
    for face in c.faces.copy():
        if len(face) != 4:
            continue
        a, b, d, e = (c.points[i] for i in face)
        normal = (b - a).cross(e - a).normalized()
        for _ in range(3):
            u, v = rand.random(), rand.random()
            root = a.lerp(b, u).lerp(e.lerp(d, u), v)
            head = root.z > 2.11 if upright else root.y > c.bones[HEAD][0][1]
            length = size * rand.uniform(0.52, 1.25) * (0.36 if head else 1)
            flow = Vector((rand.uniform(-0.32, 0.32), -1, -0.42 + rand.uniform(-0.34, 0.34)))
            if upright:
                normal = -(b - a).cross(e - a).normalized()
                flow = Vector((flow.x, rand.uniform(-0.18, 0.18), -1))
            tangent = (flow - normal * flow.dot(normal)).normalized()
            width = normal.cross(tangent) * length * 0.064
            c.fur_normals.extend([(normal - tangent * rand.uniform(0.03, 0.36)).normalized()] * 4)
            base = root - normal * length * 0.077
            tip = root + (tangent + normal * rand.uniform(0.18, 0.53)) * length
            tint = c.colors[face[0]] * rand.uniform(0.68, 1.54)
            start = len(c.points)
            c.points.extend((base - width, base + width, root + normal * length * 0.1, tip))
            c.colors.extend((tint * 0.8, tint * 0.8, tint, tint * 1.12))
            if upright:
                weights = c.weights[face[0]]
            else:
                weights = blend(HEAD, (root.y - c.bones[HEAD][0][1]) / (extent * 0.32) + 0.45)
            c.weights.extend([weights] * 4)
            for indices in ((0, 1, 2), (0, 3, 1), (1, 3, 2), (2, 3, 0)):
                c.faces.append(tuple(start + i for i in indices))
                c.uv.append(((0.21, 0.24), (0.22, 0.24), (0.215, 0.26)))


def muzzle(c, x, y, z, r):
    c.loft(
        HEAD,
        "251d1b",
        [
            (0, y - r * 0.34, z, r * 0.67, r * 0.42),
            (0, y, z, r, r * 0.57),
            (0, y + r * 0.47, z - r * 0.07, r * 0.68, r * 0.32),
        ],
        sides=16,
    )
    for s in SIDES:
        c.bead(
            HEAD,
            "0d0b09",
            (s * r * 0.51, y + 0.42 * r, z),
            (0.23 * r, 0.11 * r, 0.14 * r),
        )
        for i in range(18):
            u = c.random.uniform(-1, 1)
            start = Vector((s * x, y - r * (1 + i * 0.067), z - r * 0.57 + u * r * 0.3))
            c.strand(
                HEAD,
                "c2b298",
                [
                    start,
                    start + Vector((s * r * 1.5, r * 0.41, u * r * 0.57)),
                    start + Vector((s * r * (3.5 + u), -r * 0.32, u * r * 1.2 - r * 0.54)),
                ],
                [0.00062, 0.00036, 0.00011],
                sides=4,
            )


def otter_body():
    c = Character("Otter")
    neck = c.joint("Neck", (0, 0.107, 0.024))
    c.joint(HEAD, (0, 0.22, 0.075), neck)
    c.joint(TAIL, (0, -0.224, -0.006))
    tip = c.joint("Tip", (0, -0.43, -0.035), TAIL)

    def spine(p):
        if p.y > 0.16:
            w = blend(HEAD, (p.y - 0.16) / 0.087)[HEAD]
            return {neck: 1 - w, HEAD: w}
        if p.y < -0.31:
            w = blend(tip, (-p.y - 0.31) / 0.237)[tip]
            return {TAIL: 1 - w, tip: w}
        if p.y < 0:
            return blend(TAIL, (-p.y - 0.14) / 0.17)
        return blend(neck, (p.y - 0.042) / 0.118)

    # One unbroken wet coat from the tail to the nose. Each interval spans
    # 100 units in otter-fur.svg, starting at the nose and mirrored at the crest.
    c.loft(
        spine,
        "503125",
        [
            (0.04, -0.637, -0.02, 0.004, 0.004),
            (0.036, -0.61, -0.03, 0.021, 0.016),
            (0.016, -0.529, -0.043, 0.036, 0.031),
            (0, -0.43, -0.04, 0.05, 0.04),
            (0, -0.34, -0.024, 0.064, 0.055),
            (0, -0.266, -0.012, 0.084, 0.083),
            (0, -0.193, -0.005, 0.106, 0.098),
            (0, -0.126, -0.002, 0.113, 0.105),
            (0, -0.057, -0.005, 0.108, 0.104),
            (0, 0.025, -0.003, 0.102, 0.101),
            (0, 0.093, 0.006, 0.101, 0.105),
            (0, 0.15, 0.026, 0.088, 0.097),
            (0, 0.2, 0.056, 0.078, 0.084),
            (0, 0.24, 0.079, 0.079, 0.078),
            (0, 0.275, 0.093, 0.084, 0.071),
            (0, 0.302, 0.095, 0.078, 0.062),
            (0, 0.326, 0.092, 0.063, 0.05),
            (0, 0.343, 0.082, 0.055, 0.042),
            (0, 0.364, 0.079, 0.047, 0.034),
            (0, 0.378, 0.079, 0.03, 0.025),
            (0, 0.382, 0.08, 0.008, 0.01),
        ],
        sides=40,
        steps=3,
        tile=2,
        shade=lambda tint, f, u, v: tint * (0.88 + 0.16 * v + 0.07 * f),
    )

    for i in range(4):
        front = i < 2
        s = SIDES[i % 2]
        x, y = s * 0.086, 0.135 if front else -0.139
        heel = y - (0.018 if front else 0.042)
        knee = y + (-0.033 if front else 0.014)
        leg = c.joint(f"Foot{i}", (x, y, 0))
        ankle = c.joint(f"Ankle{i}", (x, heel, -0.136), leg)

        def weights(p):
            if p.z > -0.08:
                return blend(leg, (0.043 - p.z) / 0.123)
            w = blend(ankle, (-p.z - 0.08) / 0.064)[ankle]
            return {leg: 1 - w, ankle: w}

        c.loft(
            weights,
            "503126",
            [
                (x * 0.71, y, 0.058, 0.023, 0.03),
                (x * 0.92, y, 0.029, 0.038, 0.053),
                (x, y - 0.006, -0.01, 0.042, 0.055),
                (x, knee, -0.063, 0.035, 0.041),
                (x, (knee + heel) / 2, -0.099, 0.029, 0.033),
                (x, heel, -0.131, 0.026, 0.028),
                (x, heel + 0.01, -0.149, 0.021, 0.023),
            ],
            axis=1,
            sides=20,
            steps=3,
            tile=3,
            shade=lambda tint, f, u, v: tint.lerp(rgb("29201c"), f) * (1.22 - 0.22 * f + 0.1 * v),
        )
        c.loft(
            ankle,
            "292020",
            [
                (x, heel - 0.023, -0.134, 0.009, 0.008),
                (x, heel, -0.14, 0.026, 0.02),
                (x, heel + 0.032, -0.143, 0.031, 0.017),
                (x, heel + 0.059, -0.147, 0.032, 0.012),
                (x, heel + 0.07, -0.149, 0.021, 0.008),
            ],
        )
        for j in range(-2, 3):
            toe = x + j * 0.013
            end = heel + 0.073 - j * j * 0.003
            c.bead(ankle, "251d1b", (toe, end, -0.15), (0.008, 0.019, 0.01))
            c.strand(
                ankle,
                "886951",
                [(toe, end + 0.011, -0.145), (toe, end + 0.019, -0.148), (toe, end + 0.024, -0.154)],
                [0.003, 0.0025, 0.0004],
            )

    return c


def otter():
    c = otter_body()
    for s in SIDES:
        c.strand(
            HEAD,
            "583527",
            [(s * 0.04, 0.338, 0.115), (s * 0.056, 0.321, 0.126), (s * 0.067, 0.301, 0.123)],
            [0.0003, 0.0015, 0.0002],
        )
        c.bead(HEAD, "603821", (s * 0.073, 0.238, 0.111), (0.016, 0.017, 0.02), 16)
        c.bead(HEAD, "402820", (s * 0.083, 0.245, 0.111), (0.01, 0.012, 0.014), 16)
        c.bead(HEAD, "4b2d22", (s * 0.088, 0.25, 0.107), (0.007, 0.008, 0.009))
        c.bead(HEAD, "caa278", (s * 0.023, 0.353, 0.078), (0.032, 0.031, 0.017), 20)
        c.strand(
            HEAD,
            "55372b",
            [(0, 0.376, 0.06), (s * 0.026, 0.363, 0.056), (s * 0.049, 0.334, 0.06)],
            [0.001, 0.0015, 0.0004],
        )
        for j in range(5):
            root = Vector((s * (0.048 - 0.003 * j), 0.348 + 0.005 * j, 0.08 - 0.002 * (j % 3)))
            c.strand(
                HEAD,
                "cfad87",
                [
                    root,
                    root + Vector((s * 0.029, 0.002 * j - 0.009, -0.007)),
                    root + Vector((s * 0.062, 0.005 * j - 0.02, -0.024 - 0.004 * j)),
                    root + Vector((s * 0.085, 0.007 * j - 0.037, -0.048 - 0.005 * j)),
                ],
                [0.00065, 0.00056, 0.00041, 0.0001],
                sides=5,
            )
    c.eyes(0.054, 0.329, 0.116, 0.0085)
    c.bead(HEAD, "433531", (0, 0.376, 0.098), (0.025, 0.014, 0.014), 20)
    for s in SIDES:
        c.bead(HEAD, "100e0d", (s * 0.013, 0.386, 0.097), (0.006, 0.003, 0.003))
    return c


def beaver():
    c = Character("Beaver")
    c.joint(HEAD, (0, 0.19, 0.037))
    c.joint(TAIL, (0, -0.255, 0))
    c.joint("Paddle", (0, -0.435, 0), TAIL)

    # Reserve the feather quadrant for the continuous fur surface. Its section
    # numbers and angle around the back address the mirrored coat drawing.
    def chestnut(tint, f, u, v):
        muzzle = min(1, max(0, (f - 0.74 - 0.09 * v) * 11))
        return tint.lerp(rgb("dd9058"), muzzle) * (0.91 + 0.09 * v)

    c.loft(
        lambda p: blend(HEAD, (p.y - 0.076) / 0.194),
        "ae582f",
        [
            (0, -0.324, -0.018, 0.042, 0.046),
            (0, -0.273, -0.006, 0.133, 0.127),
            (0, -0.151, 0.002, 0.185, 0.167),
            (0, -0.046, 0, 0.182, 0.164),
            (0, 0.072, 0.002, 0.16, 0.144),
            (0, 0.164, 0.012, 0.149, 0.123),
            (0, 0.246, 0.036, 0.137, 0.12),
            (0, 0.309, 0.047, 0.132, 0.114),
            (0, 0.371, 0.04, 0.114, 0.096),
            (0, 0.422, 0.036, 0.098, 0.075),
            (0, 0.457, 0.039, 0.074, 0.058),
            (0, 0.482, 0.043, 0.019, 0.033),
        ],
        tile=2,
        shade=chestnut,
        sides=56,
        steps=6,
    )
    # Very few swept tips break the otherwise continuous outline.
    for bone, root, end, width in (
        (HEAD, (0.398, 0.111), (0.351, 0.155), 0.011),
        (HEAD, (0.324, 0.153), (0.267, 0.161), 0.009),
        (BODY, (0.064, 0.136), (-0.009, 0.17), 0.012),
        (BODY, (-0.094, 0.161), (-0.166, 0.172), 0.016),
    ):
        y, z = root
        tip_y, tip_z = end
        c.loft(
            bone,
            "b1582c",
            [
                (0, y, z, width, 0.005),
                (0, 0.55 * y + 0.45 * tip_y, 0.55 * z + 0.45 * tip_z + 0.003, width * 0.75, 0.004),
                (0, tip_y, tip_z, 0.0003, 0.0002),
            ],
            sides=8,
        )
    paws(c, 0.103, 0.164, 0.193, 0.047, "884227")
    for s in SIDES:
        # The ear folds into the cheek, with a peaked inner crease and a slim rim.
        c.loft(
            HEAD,
            "743c25",
            [
                (s * 0.106, 0.276, 0.102, 0.002, 0.004),
                (s * 0.102, 0.282, 0.117, 0.012, 0.015),
                (s * 0.095, 0.295, 0.126, 0.013, 0.016),
                (s * 0.091, 0.309, 0.124, 0.009, 0.009),
                (s * 0.088, 0.321, 0.119, 0.003, 0.002),
            ],
            tile=1,
        )
        c.strand(
            HEAD,
            "644031",
            [
                (s * 0.094, 0.319, 0.121),
                (s * 0.105, 0.298, 0.125),
                (s * 0.109, 0.286, 0.121),
                (s * 0.106, 0.283, 0.101),
            ],
            [0.001, 0.009, 0.009, 0.001],
            sides=12,
        )
        c.strand(
            HEAD,
            "e78e4e",
            [
                (s * 0.087, 0.323, 0.119),
                (s * 0.096, 0.31, 0.132),
                (s * 0.098, 0.302, 0.139),
                (s * 0.1, 0.296, 0.14),
                (s * 0.102, 0.289, 0.139),
                (s * 0.104, 0.284, 0.133),
                (s * 0.111, 0.275, 0.116),
            ],
            [0.0004, 0.0012, 0.0017, 0.0018, 0.0014, 0.001, 0.0003],
        )
        # Warm iris inside a darker socket. Offset the pupil towards the nose.
        c.bead(HEAD, "4b2a20", (s * 0.082, 0.375, 0.104), (0.013, 0.016, 0.013), 20)
        c.bead(HEAD, "281d19", (s * 0.088, 0.377, 0.104), (0.011, 0.012, 0.012), 20)
        c.bead(HEAD, "74513c", (s * 0.093, 0.38, 0.104), (0.008, 0.009, 0.009), 16)
        c.bead(HEAD, "473127", (s * 0.096, 0.38, 0.104), (0.006, 0.006, 0.006), 16)
        c.bead(HEAD, "fff6d8", (s * 0.098, 0.385, 0.109), (0.0022,) * 3)
        c.strand(
            HEAD,
            "633523",
            [
                (s * 0.074, 0.397, 0.099),
                (s * 0.083, 0.386, 0.111),
                (s * 0.088, 0.376, 0.116),
                (s * 0.093, 0.365, 0.115),
                (s * 0.101, 0.354, 0.109),
            ],
            [0.0003, 0.0015, 0.0019, 0.0016, 0.0002],
        )
        c.bead(HEAD, "d67e46", (s * 0.037, 0.439, 0.047), (0.055, 0.04, 0.042), 24)
        c.bead(HEAD, "452a1e", (s * 0.033, 0.464, 0.078), (0.004, 0.006, 0.005), 14)
        c.strand(
            HEAD,
            "6d3822",
            [
                (0, 0.482, 0.043),
                (s * 0.026, 0.478, 0.031),
                (s * 0.05, 0.467, 0.023),
                (s * 0.068, 0.451, 0.018),
                (s * 0.087, 0.421, 0.014),
            ],
            [0.0006, 0.0013, 0.001, 0.0009, 0.0002],
        )

        # Individual follicle marks and unequal, tapering whiskers.
        def lip(y, z):
            return 0.037 + 0.055 * (1 - ((y - 0.439) / 0.04) ** 2 - ((z - 0.047) / 0.042) ** 2) ** 0.5

        for y, z in [(0.459, 0.064), (0.451, 0.069), (0.466, 0.05), (0.458, 0.043), (0.449, 0.038)]:
            c.strand(
                HEAD,
                "b46338",
                [(s * lip(y, z), y, z), (s * lip(y - 0.002, z - 0.003), y - 0.002, z - 0.003)],
                [0.0013, 0.0004],
                sides=5,
            )
        for i, drop in enumerate((0.014, 0.035, 0.024, 0.04, 0.031, 0.046, 0.035)):
            y, z = 0.432 + i * 0.0029 + 0.0025 * cos(i * 4), 0.069 - i * 0.0036 + 0.002 * sin(i * 3)
            x = lip(y, z)
            c.bead(HEAD, "b36136", (s * x, y, z), (0.0013, 0.001, 0.0018))
            path, widths = [], []
            for k in range(10):
                t = k / 9
                path.append(
                    (
                        s * (x + (0.041 + 0.005 * sin(i * 5)) * t),
                        y - (0.06 - 0.004 * i + 0.006 * cos(i * 3)) * t,
                        z + (0.036 - i * 0.007) * t * (1 - t) - drop * t**1.55,
                    )
                )
                widths.append(0.00078 - 0.0007 * t)
            c.strand(HEAD, "efb878", path, widths, sides=5)
    c.loft(
        HEAD,
        "885f4a",
        [
            (0, 0.449, 0.082, 0.025, 0.01),
            (0, 0.461, 0.084, 0.034, 0.019),
            (0, 0.474, 0.079, 0.031, 0.02),
            (0, 0.482, 0.075, 0.014, 0.014),
        ],
        sides=24,
        tile=1,
    )

    def paddle(p):
        w = blend("Paddle", (-p.y - 0.355) / 0.16)
        return {TAIL: w[BODY], "Paddle": w["Paddle"]}

    c.loft(
        paddle,
        "634d44",
        [
            (0, -0.215, 0, 0.055, 0.035),
            (0, -0.316, 0, 0.061, 0.031),
            (0, -0.448, 0, 0.113, 0.024),
            (0, -0.575, 0, 0.113, 0.02),
            (0, -0.667, 0, 0.079, 0.012),
            (0, -0.692, 0, 0.021, 0.004),
        ],
        tile=3,
        steps=6,
        sides=36,
    )
    return c


def bears():
    c = Character("Bears")
    neck = c.joint("Neck", (0, 0.292, 0.065))
    c.joint(HEAD, (0, 0.488, 0.127), neck)

    def spine(p):
        if p.y < 0.38:
            return blend(neck, (p.y - 0.19) / 0.19)
        w = blend(HEAD, (p.y - 0.38) / 0.16)[HEAD]
        return {neck: 1 - w, HEAD: w}

    # Each section spans 100 units on bears-fur.svg, counting from the nose.
    c.loft(
        spine,
        "352f2d",
        [
            (0, -0.744, -0.016, 0.016, 0.024),
            (0, -0.702, -0.014, 0.137, 0.158),
            (0, -0.59, 0.017, 0.247, 0.282),
            (0, -0.423, 0.021, 0.303, 0.34),
            (0, -0.264, 0.012, 0.321, 0.333),
            (0, -0.08, 0.002, 0.314, 0.303),
            (0, 0.092, 0.004, 0.302, 0.282),
            (0, 0.236, 0.025, 0.294, 0.283),
            (0, 0.36, 0.05, 0.264, 0.268),
            (0, 0.465, 0.088, 0.223, 0.214),
            (0, 0.545, 0.119, 0.206, 0.187),
            (0, 0.623, 0.139, 0.195, 0.171),
            (0, 0.691, 0.133, 0.165, 0.147),
            (0, 0.745, 0.109, 0.132, 0.114),
            (0, 0.803, 0.102, 0.111, 0.095),
            (0, 0.867, 0.096, 0.093, 0.077),
            (0, 0.905, 0.1, 0.059, 0.057),
            (0, 0.917, 0.11, 0.013, 0.017),
        ],
        sides=48, steps=4, tile=2,
        shade=lambda tint, f, u, v: tint * (0.91 + 0.09 * v),
    )
    for i, s in enumerate(SIDES):
        ear = c.joint(f"Ear{i}", (s * 0.131, 0.538, 0.244), HEAD)
        # Roll the lip inward and back to form a recessed ear cup.
        c.loft(
            ear, "302d2a",
            [
                (s * 0.14, 0.486, 0.301, 0.006, 0.01),
                (s * 0.15, 0.509, 0.304, 0.066, 0.079),
                (s * 0.158, 0.545, 0.303, 0.074, 0.085),
                (s * 0.163, 0.574, 0.304, 0.061, 0.072),
                (s * 0.164, 0.561, 0.303, 0.045, 0.056),
                (s * 0.163, 0.535, 0.30, 0.009, 0.012),
            ],
            sides=24, steps=3, tile=1,
            shade=lambda tint, f, u, v: tint * (0.52 if f > 0.62 else 1 + 0.09 * v),
        )
        c.strand(HEAD, "1a1514", [
            (s * 0.086, 0.742, 0.192), (s * 0.126, 0.701, 0.207),
            (s * 0.163, 0.666, 0.188),
        ], [0.001, 0.011, 0.001])
        c.strand(HEAD, "201413", [
            (0, 0.917, 0.108), (s * 0.05, 0.908, 0.078),
            (s * 0.091, 0.87, 0.069), (s * 0.106, 0.8, 0.067),
            (s * 0.119, 0.742, 0.068),
        ], [0.003, 0.004, 0.005, 0.006, 0.001])
    c.eyes(0.124, 0.71, 0.184, 0.017)
    c.loft(HEAD, "1c1919", [
        (0, 0.853, 0.158, 0.036, 0.022), (0, 0.89, 0.15, 0.059, 0.042),
        (0, 0.923, 0.149, 0.056, 0.04), (0, 0.937, 0.142, 0.026, 0.023),
    ], sides=24, steps=3, tile=1)
    for s in SIDES:
        c.bead(HEAD, "070607", (s * 0.037, 0.929, 0.144), (0.014, 0.008, 0.012))
    for i in range(4):
        front = i < 2
        x, y = SIDES[i % 2] * 0.167, 0.313 if front else -0.39
        leg = c.joint(f"Foot{i}", (x, y, -0.52))
        knee = c.joint(f"Knee{i}", (x, y, -0.25))
        hock = c.joint(f"Hock{i}", (x, y - 0.043, -0.435))

        def weights(p):
            if p.z > -0.25:
                return blend(knee, (0.165 - p.z) / 0.415)
            if p.z > -0.435:
                w = blend(hock, (-p.z - 0.25) / 0.185)[hock]
                return {knee: 1 - w, hock: w}
            w = blend(leg, (-p.z - 0.435) / 0.085)[leg]
            return {hock: 1 - w, leg: w}

        # The rump continues down behind the knee. Keep the heel low and
        # the metatarsals on the ground, even at the back of the stride.
        profile = [
            (0.17, 0, 0.066, 0.099),
            (0.04, 0, 0.145, 0.184),
            (-0.12, -0.019, 0.137, 0.17),
            (-0.25, -0.055, 0.108, 0.124),
            (-0.37, -0.022, 0.091, 0.105),
            (-0.443, -0.018, 0.082, 0.089),
        ] if front else [
            (0.251, -0.011, 0.081, 0.12),
            (0.119, -0.008, 0.144, 0.23),
            (-0.04, 0.017, 0.156, 0.248),
            (-0.163, 0.039, 0.151, 0.221),
            (-0.249, 0.045, 0.136, 0.183),
            (-0.347, 0.002, 0.119, 0.143),
            (-0.437, -0.041, 0.103, 0.113),
        ]
        c.loft(weights, "332d2b", [
            (x * (0.78 if z > 0 else 1), y + offset, z, a, b) for z, offset, a, b in profile
        ] + [
            (x, y - 0.027, -0.512, 0.081, 0.091),
            (x, y, -0.551, 0.046, 0.057),
        ], axis=1, tile=3, sides=24, steps=3)
        c.loft(leg, "2c2625", [
            (x, y - 0.126, -0.517, 0.026, 0.029),
            (x, y - 0.069, -0.52, 0.084, 0.06),
            (x, y + 0.073, -0.532, 0.094, 0.048),
            (x, y + 0.13, -0.537, 0.055, 0.034),
        ], tile=3)
        for j in range(-2, 3):
            xx, toe = x + 0.034 * j, y + 0.125 - 0.009 * abs(j)
            c.bead(leg, "231e1e", (xx, toe, -0.549), (0.021, 0.043, 0.029), 8)
            c.strand(leg, "766254", [(xx, toe + 0.028, -0.539), (xx, toe + 0.055, -0.556)],
                     [0.008, 0.001])
    return c


def antlers(c, s):
    # Sweep one unbroken rim from the rear tines to the brow. Each station
    # describes distance forward, root and tip height and palm thickness.
    profile = [
        (0.745, 0.912, 0.919, 0.004),
        (0.768, 0.843, 0.956, 0.021),
        (0.813, 0.768, 0.851, 0.03),
        (0.858, 0.728, 0.873, 0.034),
        (0.892, 0.688, 1.022, 0.042),
        (0.921, 0.661, 1.047, 0.044),
        (0.967, 0.623, 0.925, 0.051),
        (1.024, 0.594, 0.921, 0.056),
        (1.075, 0.575, 1.076, 0.057),
        (1.104, 0.567, 1.086, 0.058),
        (1.151, 0.552, 0.879, 0.062),
        (1.205, 0.538, 0.862, 0.062),
        (1.27, 0.526, 0.964, 0.057),
        (1.294, 0.524, 0.97, 0.055),
        (1.339, 0.526, 0.747, 0.051),
        (1.391, 0.538, 0.702, 0.049),
        (1.447, 0.556, 0.837, 0.045),
        (1.479, 0.57, 0.84, 0.042),
        (1.512, 0.595, 0.704, 0.035),
        (1.551, 0.642, 0.668, 0.016),
        (1.562, 0.661, 0.666, 0.002),
    ]
    start = len(c.points)
    c.loft(
        HEAD, "db9b59", [(0, y, (lo + hi) / 2, w, (hi - lo) / 2) for y, lo, hi, w in profile], steps=6, sides=28, tile=3
    )
    # Cup the palm across the beam. Curl the ends back towards the centre.
    for i in range(start, len(c.points)):
        p = c.points[i]
        h = p.z - 0.53
        centre = 0.556 + 1.4 * h - 1.88 * h * h + 0.05 * (1.32 - p.y)
        p.x = s * (centre + p.x)
        p.y += 0.13 * h + (p.y - 1.16) * h * 0.48
        p.z += 0.065 * (1 - 1.8 * h) + 0.045 * (1.15 - p.y)
        c.colors[i] *= 0.74 + 0.51 * h - 2.05 * s * (p.x - s * centre)
    c.loft(
        HEAD,
        "c6884c",
        [
            (s * x, y, z, r, r * 0.88)
            for x, y, z, r in [
                (0.051, 1.382, 0.451, 0.074),
                (0.17, 1.347, 0.505, 0.067),
                (0.282, 1.329, 0.542, 0.053),
                (0.428, 1.308, 0.578, 0.062),
                (0.555, 1.24, 0.619, 0.074),
                (0.703, 1.155, 0.704, 0.041),
            ]
        ],
        axis=2,
        tile=3,
    )
    c.strand(
        HEAD,
        "dc9f62",
        [
            (s * 0.311, 1.313, 0.542),
            (s * 0.416, 1.467, 0.555),
            (s * 0.423, 1.538, 0.604),
            (s * 0.412, 1.567, 0.652),
            (s * 0.399, 1.571, 0.696),
        ],
        [0.049, 0.047, 0.038, 0.025, 0.004],
        tile=3,
        sides=12,
    )


def moose():
    c = Character("Moose")
    c.joint("Neck", (0, 0.7, 0.32))
    c.joint(HEAD, (0, 1.18, 0.324), "Neck")
    c.joint("Jaw", (0, 1.5, 0.076), HEAD)
    c.joint(DETAIL, (0, 1.84, -0.032), "Jaw")

    def neck(p):
        front = blend(HEAD, (p.y - 0.91) / 0.4)[HEAD]
        back = blend("Neck", (p.y - 0.36) / 0.52)[BODY]
        return {BODY: back, "Neck": 1 - back - front, HEAD: front}

    def walnut(tint, f, u, v):
        nose = max(0, min(1, (f - 0.726 + 0.018 * v) * 6.8))
        return tint.lerp(rgb("996641"), nose) * (0.93 + 0.078 * v)

    # The rings run rump to lip. Keep in step with moose-fur.svg.
    c.loft(
        neck,
        "743f2a",
        [
            (0, -1.156, 0.177, 0.038, 0.084),
            (0, -1.061, 0.162, 0.224, 0.251),
            (0, -0.81, 0.128, 0.346, 0.382),
            (0, -0.562, 0.085, 0.36, 0.406),
            (0, -0.324, 0.056, 0.38, 0.442),
            (0, 0.014, 0.073, 0.4, 0.5),
            (0, 0.303, 0.132, 0.419, 0.567),
            (0, 0.542, 0.181, 0.427, 0.618),
            (0, 0.759, 0.183, 0.373, 0.597),
            (0, 0.903, 0.166, 0.332, 0.469),
            (0, 1.075, 0.203, 0.3, 0.351),
            (0, 1.227, 0.238, 0.24, 0.283),
            (0, 1.379, 0.266, 0.217, 0.266),
            (0, 1.509, 0.241, 0.205, 0.231),
            (0, 1.634, 0.18, 0.177, 0.153),
            (0, 1.776, 0.123, 0.183, 0.151),
            (0, 1.883, 0.079, 0.181, 0.177),
            (0, 1.961, 0.058, 0.125, 0.128),
            (0, 1.992, 0.054, 0.031, 0.069),
        ],
        steps=5,
        sides=48,
        shade=walnut,
        tile=2,
    )

    # A few tapered tufts on the crest and the lower edge of the bell.
    for y, z, reach in [(0.64, 0.794, 0.25), (0.458, 0.776, 0.255), (0.277, 0.695, 0.211)]:
        c.loft(
            neck,
            "82432a",
            [
                (0, y, z - 0.062, 0.115, 0.048),
                (0, y - 0.085, z - 0.002, 0.089, 0.036),
                (0, y - reach, z - 0.029, 0.004, 0.002),
            ],
            sides=12,
        )
    c.loft(
        "Neck",
        "422419",
        [
            (0, 1.073, 0.128, 0.172, 0.197),
            (0, 1.105, -0.048, 0.152, 0.159),
            (0, 1.128, -0.241, 0.127, 0.122),
            (0, 1.097, -0.381, 0.073, 0.068),
            (0, 1.064, -0.447, 0.004, 0.004),
        ],
        axis=1,
    )
    for s in SIDES:
        c.loft(
            "Neck",
            "4a2a20",
            [
                (0.093 * s, 1.079, -0.075, 0.087, 0.097),
                (0.082 * s, 1.041, -0.197, 0.082, 0.091),
                (0.133 * s, 0.967, -0.283, 0.003, 0.005),
            ],
            axis=1,
            sides=12,
        )
    c.loft(
        "Jaw",
        "815638",
        [
            (0, 1.492, 0.082, 0.11, 0.101),
            (0, 1.607, 0.039, 0.146, 0.081),
            (0, 1.755, -0.027, 0.138, 0.069),
            (0, 1.853, -0.05, 0.112, 0.052),
            (0, 1.903, -0.048, 0.014, 0.008),
        ],
    )
    c.eyes(0.193, 1.502, 0.299, 0.029)
    for i, s in enumerate(SIDES):
        # Fold the warm inner pinna into a dark rim.
        ear = c.joint(f"Ear{i}", (s * 0.145, 1.2, 0.36), HEAD)
        for inner in (False, True):
            c.loft(
                ear,
                "a76439" if inner else "653824",
                [
                    (s * x, y + (0.042 if inner else 0), z, w * (0.435 if inner else 1), h * (0.74 if inner else 1))
                    for x, y, z, w, h in [
                        (0.144, 1.218, 0.368, 0.022, 0.038),
                        (0.24, 1.189, 0.341, 0.068, 0.081),
                        (0.344, 1.14, 0.414, 0.067, 0.099),
                        (0.418, 1.105, 0.439, 0.038, 0.059),
                        (0.487, 1.076, 0.486, 0.003, 0.004),
                    ]
                ],
                axis=2,
            )
        c.strand(
            ear,
            "532d20",
            [(s * 0.18, 1.261, 0.352), (s * 0.266, 1.242, 0.367), (s * 0.346, 1.205, 0.406), (s * 0.418, 1.138, 0.449)],
            [0.016, 0.022, 0.016, 0.002],
        )
        c.strand(
            HEAD,
            "633720",
            [(s * 0.163, 1.404, 0.342), (s * 0.199, 1.46, 0.353), (s * 0.2, 1.52, 0.345), (s * 0.17, 1.569, 0.303)],
            [0.014, 0.033, 0.023, 0.004],
            sides=12,
        )
        # Turn the nostril into the side of the heavy upper lip.
        c.bead(HEAD, "845134", (s * 0.145, 1.874, 0.112), (0.059, 0.084, 0.063), 16)
        c.loft(
            HEAD,
            "2c1913",
            [
                (s * x, y, z, w, h)
                for x, y, z, w, h in [
                    (0.185, 1.824, 0.137, 0.01, 0.009),
                    (0.202, 1.849, 0.117, 0.018, 0.031),
                    (0.186, 1.896, 0.096, 0.025, 0.018),
                    (0.169, 1.92, 0.066, 0.016, 0.006),
                ]
            ],
            sides=14,
        )
        c.strand(
            HEAD,
            "2b1811",
            [
                (s * 0.144, 1.568, 0.049),
                (s * 0.145, 1.634, 0.035),
                (s * 0.133, 1.727, 0.002),
                (s * 0.104, 1.82, -0.036),
                (s * 0.054, 1.875, -0.073),
            ],
            [0.002, 0.012, 0.01, 0.012, 0.002],
            sides=10,
        )
        antlers(c, s)
    # Build each ham into the croup. The stifle sits forward of the hock
    # and the long cannon descends almost vertically to the fetlock.
    for i in range(4):
        x = SIDES[i % 2] * 0.225
        rear = i >= 2
        y = -0.925 if rear else 0.59
        foot = c.joint(f"Foot{i}", (x, y, 0))
        if rear:
            stifle = c.joint(f"Stifle{i}", (x, -0.73, -0.30))
            hock = c.joint(f"Hock{i}", (x, -1.015, -0.64))

        def leg(p):
            if not rear:
                return blend(foot, (0.02 - p.z) / 1.07)
            if p.z > -0.30:
                return blend(stifle, (0.19 - p.z) / 0.49)
            if p.z > -0.64:
                w = (-0.30 - p.z) / 0.34
                return {stifle: 1 - w, hock: w}
            w = min(1, (-0.64 - p.z) / 0.445)
            return {hock: 1 - w, foot: w}

        sections = (
            [
                (x * 0.52, -0.805, 0.434, 0.088, 0.097),
                (x * 0.74, -0.826, 0.321, 0.146, 0.253),
                (x * 0.91, -0.846, 0.148, 0.182, 0.307),
                (x, -0.836, -0.041, 0.171, 0.307),
                (x, -0.791, -0.194, 0.157, 0.277),
                (x, -0.764, -0.313, 0.125, 0.204),
                (x, -0.842, -0.44, 0.095, 0.139),
                (x, -0.951, -0.551, 0.070, 0.094),
                (x, -1.017, -0.618, 0.062, 0.078),
                (x, -1.014, -0.686, 0.058, 0.060),
                (x, -0.97, -0.86, 0.045, 0.049),
                (x, -0.946, -1.035, 0.042, 0.046),
                (x, -0.948, -1.077, 0.053, 0.057),
                (x, y, -1.15, 0.052, 0.059),
            ]
            if rear
            else [
                (x * 0.58, 0.46, 0.385, 0.134, 0.163),
                (x, 0.508, 0.13, 0.191, 0.27),
                (x, 0.508, -0.154, 0.179, 0.222),
                (x, 0.508, -0.353, 0.117, 0.159),
                (x, 0.545, -0.54, 0.079, 0.095),
                (x, 0.567, -0.704, 0.065, 0.073),
                (x, 0.568, -0.773, 0.069, 0.074),
                (x, 0.573, -1.043, 0.044, 0.053),
                (x, 0.569, -1.084, 0.05, 0.058),
                (x, y, -1.15, 0.052, 0.059),
            ]
        )
        c.loft(
            leg,
            "713f29",
            sections,
            axis=1,
            steps=3,
            sides=20,
            shade=lambda col, f, u, v: col.lerp(rgb("917354"), min(1, max(0, (f - 0.393) * 3.6))) * (0.89 + 0.095 * v),
        )
        for d in SIDES:
            c.loft(
                foot,
                DARK,
                [
                    (x + d * 0.033, y + 0.027, -1.099, 0.032, 0.045),
                    (x + d * 0.034, y + 0.061, -1.177, 0.038, 0.094),
                    (x + d * 0.041, y + 0.073, -1.22, 0.037, 0.098),
                ],
                axis=1,
            )
    for i in range(8):
        x = c.random.uniform(-0.103, 0.103)
        length = c.random.uniform(0.23, 0.41)
        c.strand(
            DETAIL,
            c.random.choice(["394816", "59651f", "677622"]),
            [
                (
                    x + 0.023 * sin(j * 2 + i),
                    1.847 + 0.028 * cos(j + i),
                    -0.032 - length * j / 8,
                )
                for j in range(9)
            ],
            [0.009, 0.014, 0.016, 0.009, 0.012, 0.015, 0.008, 0.009, 0.002],
            sides=5,
        )
    return c


def eagle_wing(c, i, s):
    wing = c.joint(f"Wing{i}", (s * 0.078, 0.064, 0.05))
    wrist = c.joint(f"Wrist{i}", (s * 0.567, 0.071, 0.12), wing)

    def bend(p):
        w = min(1, max(0, (abs(p.x) - 0.45) / 0.23))
        w = w * w * (3 - 2 * w)
        return {wing: 1 - w, wrist: w}

    # Continuous airfoil. Tile 2 runs shoulder to tip on each wing.
    c.loft(
        bend,
        "553626",
        [
            (s * x, y, z, a, b)
            for x, y, z, a, b in [
                (0.045, 0.018, 0.044, 0.12, 0.056),
                (0.155, 0.006, 0.065, 0.168, 0.072),
                (0.29, 0.014, 0.086, 0.174, 0.059),
                (0.44, 0.046, 0.105, 0.166, 0.049),
                (0.567, 0.068, 0.12, 0.148, 0.038),
                (0.69, 0.08, 0.127, 0.109, 0.031),
                (0.79, 0.082, 0.131, 0.071, 0.021),
                (0.893, 0.091, 0.136, 0.004, 0.004),
            ]
        ],
        axis=2,
        sides=28,
        steps=4,
        tile=2,
    )

    def feather(start, end, width, curl):
        # Turn a flat loft in the wing plane. Weight it after rotation so the
        # overlapping blades and wing surface bend together at the wrist.
        x, y, z = start
        dx, dy, dz = (a - b for a, b in zip(end, start))
        length = (dx * dx + dy * dy) ** 0.5
        first = len(c.points)
        c.loft(
            wing,
            "39241e",
            [
                (f * length, 0.022 * sin(f * pi), f * dz + curl * f * f, width * w, h)
                for f, w, h in [
                    (0, 0.57, 0.009),
                    (0.38, 1, 0.013),
                    (0.67, 0.89, 0.01),
                    (0.89, 0.61, 0.006),
                    (0.98, 0.34, 0.003),
                    (1, 0.032, 0.001),
                ]
            ],
            axis=2,
            sides=10,
            steps=2,
            tile=0,
        )
        for k in range(first, len(c.points)):
            a, b, h = c.points[k]
            p = Vector((s * (x + (a * dx - b * dy) / length), y + (a * dy + b * dx) / length, z + h))
            c.points[k] = p
            c.weights[k] = bend(p)

    # Broad, overlapping secondaries give a scalloped edge at fishing distance.
    for j in range(8):
        f = j / 7
        feather(
            (0.11 + 0.421 * f, 0.032 + 0.026 * f, 0.042 + 0.054 * f),
            (0.149 + 0.515 * f, -0.275 - 0.08 * sin(f * pi) + 0.012 * f, 0.013 + 0.067 * f),
            0.074,
            0.001,
        )
    # Only the outside primaries split into fingers.
    for j, (x, y) in enumerate(
        [(0.79, -0.29), (0.932, -0.254), (1.05, -0.178), (1.13, -0.072), (1.159, 0.04), (1.124, 0.147), (1.018, 0.256)]
    ):
        f = j / 6
        feather(
            (0.475 + 0.085 * f, -0.057 + 0.172 * f, 0.107 + 0.016 * f),
            (x, y, 0.092 + 0.034 * f),
            0.066 - 0.008 * f,
            0.016 + 0.017 * f,
        )


def eagle():
    c = Character("Eagle")
    c.joint(HEAD, (0, 0.159, 0.039))
    c.joint(TAIL, (0, -0.221, 0.02))
    # Both feet and the fish move on one arc from the hips. The forward
    # toes can open independently of the opposing claws and the catch.
    legs = c.joint("Legs", (0, 0, -0.08))
    grip = c.joint("Grip", (0, 0.13, -0.257), legs)
    c.joint(DETAIL, (0, 0.13, -0.304), legs)
    c.loft(
        BODY,
        "492e23",
        [
            (0, -0.391, 0.015, 0.025, 0.028),
            (0, -0.288, 0.012, 0.091, 0.083),
            (0, -0.14, 0.012, 0.143, 0.138),
            (0, 0.021, 0.003, 0.164, 0.162),
            (0, 0.133, 0.009, 0.141, 0.15),
            (0, 0.218, 0.027, 0.106, 0.109),
            (0, 0.258, 0.04, 0.07, 0.073),
        ],
        steps=4,
        sides=28,
    )
    for j in range(-3, 4):
        f = j / 3
        c.loft(
            TAIL,
            "fff3db",
            [
                (f * 0.055, -0.227, 0.021, 0.04, 0.013),
                (f * 0.103, -0.394, 0.019, 0.055, 0.012),
                (f * 0.153, -0.575 + 0.044 * f * f, 0.016 - 0.027 * f * f, 0.039, 0.008),
                (f * 0.163, -0.644 + 0.054 * f * f, 0.013 - 0.027 * f * f, 0.005, 0.002),
            ],
            sides=10,
        )

    # Sculpt the white hood as a single surface with swept, pointed locks
    # at its trailing edge. Keep the forehead and bill silhouette smooth.
    start = len(c.points)
    c.loft(
        HEAD,
        "fff3dd",
        [
            (0, 0.119, 0.03, 0.091, 0.085),
            (0, 0.158, 0.039, 0.136, 0.133),
            (0, 0.207, 0.058, 0.131, 0.135),
            (0, 0.29, 0.078, 0.113, 0.116),
            (0, 0.354, 0.079, 0.085, 0.083),
            (0, 0.394, 0.067, 0.06, 0.059),
            (0, 0.410, 0.057, 0.042, 0.033),
        ],
        steps=4,
        sides=64,
    )
    for k in range(start, len(c.points)):
        p = c.points[k]
        angle = tau * (k - start) / 64
        point = max(0, 1 - abs((angle * 8 / tau + 0.5) % 1 - 0.5) * 2)
        lock = point * max(0, 1 - abs(p.y - 0.153) / 0.07)
        p.y -= 0.046 * lock
        p.z += 0.006 * lock * (p.z - 0.04) / 0.14
        p.x *= 1 + 0.07 * lock

    # The upper mandible curves past the lower lip.
    c.loft(
        HEAD,
        "ffb43b",
        [
            (0, 0.32, 0.05, 0.055, 0.026),
            (0, 0.365, 0.066, 0.075, 0.049),
            (0, 0.411, 0.073, 0.066, 0.052),
            (0, 0.456, 0.067, 0.048, 0.046),
            (0, 0.497, 0.041, 0.026, 0.035),
            (0, 0.507, 0.012, 0.014, 0.023),
            (0, 0.499, -0.013, 0.004, 0.005),
        ],
        sides=24,
        steps=4,
    )
    c.loft(
        HEAD,
        "cd7623",
        [
            (0, 0.343, 0.032, 0.043, 0.014),
            (0, 0.389, 0.025, 0.068, 0.019),
            (0, 0.44, 0.022, 0.043, 0.013),
            (0, 0.481, 0.014, 0.015, 0.008),
        ],
        sides=16,
    )
    for i, s in enumerate(SIDES):
        # Three swept cheek feathers carry the white hood over the shoulder.
        for y, z, base, width in [
            (0.078, 0.139, 0.098, 0.04),
            (0.076, 0.032, 0.051, 0.049),
            (0.109, -0.088, -0.012, 0.052),
        ]:
            c.loft(
                HEAD,
                "fff3dd",
                [
                    (s * 0.156, y, z, 0.002, 0.002),
                    (s * 0.145, y + 0.034, z * 0.56 + base * 0.44, 0.016, width * 0.65),
                    (s * 0.124, 0.182, base, 0.02, width),
                    (s * 0.107, 0.246, base + 0.016, 0.014, width * 0.86),
                    (s * 0.094, 0.289, base + 0.03, 0.003, 0.006),
                ],
                sides=12,
                steps=3,
            )
        c.bead(HEAD, "9c531a", (s * 0.058, 0.432, 0.085), (0.005, 0.011, 0.005))
        c.strand(
            HEAD,
            "703913",
            [
                (s * 0.063, 0.347, 0.039),
                (s * 0.075, 0.373, 0.034),
                (s * 0.065, 0.412, 0.033),
                (s * 0.045, 0.452, 0.028),
                (s * 0.022, 0.48, 0.016),
            ],
            [0.001, 0.003, 0.0028, 0.002, 0.001],
        )
        c.bead(HEAD, "513321", (s * 0.099, 0.303, 0.086), (0.018, 0.032, 0.026), 16)
        c.bead(HEAD, "bb7227", (s * 0.106, 0.306, 0.086), (0.014, 0.025, 0.023), 16)
        c.bead(HEAD, "221814", (s * 0.113, 0.31, 0.088), (0.011, 0.018, 0.017), 16)
        c.bead(HEAD, "ffffff", (s * 0.123, 0.315, 0.096), (0.004, 0.004, 0.004))
        c.loft(
            HEAD,
            "dad8cb",
            [
                (s * 0.124, 0.222, 0.133, 0.004, 0.003),
                (s * 0.118, 0.268, 0.121, 0.012, 0.012),
                (s * 0.106, 0.311, 0.11, 0.015, 0.012),
                (s * 0.087, 0.34, 0.109, 0.012, 0.008),
                (s * 0.076, 0.362, 0.116, 0.006, 0.002),
            ],
            sides=12,
        )
        eagle_wing(c, i, s)
        c.loft(
            legs,
            "623a25",
            [
                (s * 0.078, -0.011, -0.059, 0.063, 0.07),
                (s * 0.077, 0.006, -0.141, 0.055, 0.066),
                (s * 0.073, 0.033, -0.188, 0.038, 0.047),
                (s * 0.067, 0.052, -0.217, 0.025, 0.026),
            ],
            axis=1,
        )
        c.strand(
            legs,
            "eba333",
            [
                (s * 0.067, 0.048, -0.202),
                (s * 0.066, 0.064, -0.232),
                (s * 0.054, 0.112, -0.254),
                (s * 0.053, 0.143, -0.26),
            ],
            [0.021, 0.018, 0.018, 0.022],
            sides=12,
        )
        for j in range(4):
            rear = j == 3
            bone = legs if rear else grip
            x = s * (0.047 if rear else 0.052 + (j - 1) * 0.022)
            y = 0.069 if rear else 0.202 - 0.015 * abs(j - 1)
            dy = -0.01 if rear else 0.01
            c.strand(
                bone,
                "f6ab30",
                [(s * 0.054, 0.135, -0.258), (x, 0.5 * (0.135 + y), -0.26), (x, y, -0.269), (x, y + dy, -0.287)],
                [0.015, 0.014, 0.012, 0.009],
                sides=9,
            )
            c.strand(
                bone,
                "241a18",
                [
                    (x, y + dy, -0.282),
                    (x, y + dy * 1.5, -0.297),
                    (x * 0.98, y + dy * 1.7, -0.317),
                    (x * 0.85, y + dy, -0.337),
                    (x * 0.63, y, -0.331),
                ],
                [0.009, 0.008, 0.006, 0.003, 0.0006],
                sides=8,
            )
    # A separate visual prey bone keeps the fish outside the population and tackle.
    c.loft(
        DETAIL,
        "c4d4cd",
        [
            (0, -0.052, -0.304, 0.008, 0.013),
            (0, 0.038, -0.295, 0.023, 0.037),
            (0, 0.171, -0.3, 0.041, 0.058),
            (0, 0.283, -0.307, 0.028, 0.037),
            (0, 0.324, -0.311, 0.006, 0.01),
        ],
        shade=lambda col, f, u, v: col.lerp(rgb("495f5e"), max(0, v)),
        tile=1,
    )
    c.loft(
        DETAIL,
        "839791",
        [
            (0, -0.125, -0.3, 0.003, 0.068),
            (0, -0.092, -0.302, 0.009, 0.049),
            (0, -0.038, -0.304, 0.012, 0.013),
        ],
        tile=1,
    )
    for s in SIDES:
        c.bead(DETAIL, DARK, (s * 0.026, 0.28, -0.301), (0.006, 0.008, 0.008))

    # Eagle.gdshader gives every point on tile 2 a copper wing highlight.
    mantle = set()
    for face, coords in zip(c.faces, c.uv, strict=True):
        for vertex, (u, v) in zip(face, coords, strict=True):
            if u < 0.5 and v > 0.5:
                mantle.update(bone for bone, weight in c.weights[vertex].items() if weight > 0)
    if mantle != {"Wing0", "Wing1", "Wrist0", "Wrist1"}:
        raise ValueError("Use coat tile 2 only for the two eagle wing mantles, from shoulder through wrist")
    return c


def carapace(c):
    """Low dome with a scalloped lip. Planar UVs keep the plates continuous over the crown."""
    count = 144
    start = len(c.points)
    radii = [0.006] + [i / 18 for i in range(1, 17)] + [0.93, 0.97, 0.995, 1, 0.974, 0.78]
    coords = []
    for i, r in enumerate(radii):
        for j in range(count):
            a = tau * j / count
            x, y = cos(a) * r, sin(a) * r
            lip = max(0, (r - 0.81) / 0.19)
            scallop = lip * (0.5 - 0.5 * cos(20 * a)) * (0.76 + 0.24 * max(0, -y))
            keel = sum(max(0, 1 - abs(x - d) * 8) ** 2 for d in (-0.46, 0, 0.46))
            h = 0.09 + 0.249 * (1 - r * r) ** 0.92 + 0.012 * keel * (1 - r)
            if i >= len(radii) - 4:
                h = (0.1, 0.082, 0.058, -0.04)[i - len(radii)]
            w = 1 + 0.027 * scallop
            p = (0.527 * x * (1 - 0.1 * y) * w, 0.66 * y * w - 0.079, h - 0.019 * scallop)
            c.points.append(Vector(p))
            tint = "514326" if i >= len(radii) - 2 else "97804a" if i >= len(radii) - 4 else "7e6d3a"
            c.colors.append(rgb(tint))
            c.weights.append({BODY: 1})
            coords.append((0.25 + 0.24 * x, 0.75 + 0.24 * y))
        if i:
            for j in range(count):
                k = (i - 1) * count
                m = (j + 1) % count
                face = (k + j, k + j + count, k + m + count, k + m)
                c.faces.append(tuple(start + n for n in face))
                c.uv.append([coords[n] for n in face])
    for i in (0, len(radii) - 1):
        ring = range(i * count, (i + 1) * count)
        c.faces.append(tuple(start + n for n in ring))
        c.uv.append([coords[n] for n in ring])


def snapper():
    c = Character("Snapper")
    neck = c.joint("Neck", (0, 0.337, 0.013))
    c.joint(HEAD, (0, 0.649, 0.055), neck)
    c.joint(DETAIL, (0, 0.82, 0.131), HEAD)
    c.joint(TAIL, (0, -0.507, 0))
    tip = c.joint("Tip", (0, -0.966, -0.117), TAIL)
    carapace(c)
    c.loft(
        BODY,
        "58452d",
        [
            (0, -0.625, 0.012, 0.09, 0.06),
            (0, -0.39, 0, 0.35, 0.144),
            (0, 0.033, -0.012, 0.45, 0.157),
            (0, 0.39, 0, 0.33, 0.14),
            (0, 0.54, 0.012, 0.135, 0.107),
        ],
        tile=1,
        sides=24,
    )

    def throat(p):
        if p.y < 0.55:
            return blend(neck, (p.y - 0.29) / 0.21)
        w = min(1, (p.y - 0.55) / 0.121)
        return {neck: 1 - w, HEAD: w}

    def folds(tint, f, u, v):
        # Recessed skin between the broad folds stays darker when the neck stretches.
        shade = min(1, min(abs(13 * f - i) for i in (2, 4, 6)))
        return tint * (0.69 + 0.31 * shade)

    # Large loose folds, a flat brow and the overhanging tip of the upper bill.
    c.loft(
        throat,
        "9a804f",
        [
            (0, 0.28, 0, 0.158, 0.123),
            (0, 0.392, 0.012, 0.196, 0.155),
            (0, 0.445, 0.016, 0.182, 0.145),
            (0, 0.475, 0.019, 0.209, 0.174),
            (0, 0.527, 0.025, 0.174, 0.139),
            (0, 0.564, 0.029, 0.202, 0.169),
            (0, 0.615, 0.037, 0.174, 0.141),
            (0, 0.685, 0.057, 0.19, 0.154),
            (0, 0.752, 0.079, 0.183, 0.135),
            (0, 0.825, 0.092, 0.156, 0.108),
            (0, 0.904, 0.095, 0.114, 0.087),
            (0, 0.971, 0.078, 0.07, 0.07),
            (0, 0.998, 0.045, 0.034, 0.05),
            (0, 1.001, -0.008, 0.004, 0.008),
        ],
        tile=1,
        sides=28,
        steps=3,
        shade=folds,
    )
    c.loft(
        HEAD,
        "d5a460",
        [
            (0, 0.629, 0.002, 0.139, 0.084),
            (0, 0.714, -0.02, 0.181, 0.09),
            (0, 0.826, -0.014, 0.164, 0.071),
            (0, 0.917, -0.004, 0.114, 0.044),
            (0, 0.976, 0.017, 0.044, 0.014),
        ],
        tile=1,
        sides=22,
    )
    for s in SIDES:
        c.strand(
            HEAD,
            "412c16",
            [
                (s * 0.024, 0.984, 0.021),
                (s * 0.106, 0.92, 0.019),
                (s * 0.154, 0.843, 0.013),
                (s * 0.173, 0.764, 0.015),
                (s * 0.191, 0.686, 0.026),
            ],
            [0.002, 0.003, 0.004, 0.003, 0.001],
        )
        c.bead(HEAD, "332215", (s * 0.049, 0.936, 0.156), (0.009, 0.012, 0.007))
        c.bead(HEAD, "70502b", (s * 0.149, 0.816, 0.128), (0.028, 0.045, 0.039))
        c.bead(DETAIL, "c8862a", (s * 0.165, 0.82, 0.131), (0.02, 0.032, 0.03), 16)
        c.bead(DETAIL, "160e06", (s * 0.175, 0.826, 0.133), (0.016, 0.024, 0.024), 16)
        c.bead(DETAIL, "fff8dc", (s * 0.186, 0.837, 0.144), (0.006,) * 3)
        c.strand(
            HEAD,
            "af8853",
            [
                (s * 0.178, 0.713, 0.126),
                (s * 0.165, 0.781, 0.165),
                (s * 0.144, 0.821, 0.174),
                (s * 0.089, 0.907, 0.155),
            ],
            [0.002, 0.011, 0.013, 0.002],
            sides=10,
        )

    def tail(p):
        if p.y > -0.72:
            return blend(TAIL, (-p.y - 0.43) / 0.24)
        w = min(1, max(0, (-p.y - 0.83) / 0.25))
        return {TAIL: 1 - w, tip: w}

    c.loft(
        tail,
        "927748",
        [
            (0, -0.412, 0.009, 0.147, 0.125),
            (0, -0.642, -0.045, 0.127, 0.103),
            (0, -0.907, -0.105, 0.078, 0.064),
            (0, -1.18, -0.133, 0.041, 0.032),
            (0, -1.408, -0.144, 0.004, 0.005),
        ],
        steps=5,
        tile=1,
    )
    for i in range(12):
        f = i / 12
        y = -0.687 - 0.687 * f
        z = 0.036 - 0.294 * f + 0.12 * f * f
        r = 0.042 - 0.028 * f
        start = len(c.points)
        c.strand(
            TAIL,
            "b48a42",
            [(0, y, z - r * 1.6), (0, y, z), (0, y - 0.93 * r, z + 1.1 * r)],
            [r, r * 0.79, 0.002],
            sides=8,
        )
        for k in range(start, len(c.points)):
            c.weights[k] = tail(c.points[k])

    for i in range(4):
        s = SIDES[i % 2]
        y = 0.267 if i < 2 else -0.364
        joint = c.joint(f"Bend{i}", (s * 0.47, y, 0))
        leg = c.joint(f"Foot{i}", (s * 0.562, y + 0.163, -0.164))

        def limb(p):
            weights = blend(joint, (abs(p.x) - 0.218) / 0.222)
            # Split the moving weight between bend and pad across the whole loft.
            weights[leg] = weights[joint] * min(1, max(0, (0.002 - p.z) / 0.145))
            weights[joint] -= weights[leg]
            return weights

        c.loft(
            limb,
            "907347",
            [
                (s * 0.554, y + 0.128, -0.187, 0.086, 0.086),
                (s * 0.556, y + 0.122, -0.139, 0.118, 0.097),
                (s * 0.543, y + 0.079, -0.094, 0.119, 0.114),
                (s * 0.511, y + 0.052, -0.067, 0.133, 0.122),
                (s * 0.452, y + 0.033, -0.03, 0.183, 0.135),
                (s * 0.422, y + 0.019, 0.002, 0.199, 0.144),
                (s * 0.418, y + 0.011, 0.033, 0.168, 0.128),
                (s * 0.398, y + 0.006, 0.055, 0.106, 0.092),
                (s * 0.38, y, 0.071, 0.02, 0.027),
            ],
            axis=1,
            tile=3,
            sides=24,
            steps=3,
            shade=lambda tint, f, u, v: tint * (0.9 + 0.16 * f),
        )
        c.bead(leg, "917449", (s * 0.562, y + 0.165, -0.165), (0.118, 0.106, 0.052), 16)
        toes = 5 if i < 2 else 4
        for j in range(toes):
            u = j - (toes - 1) * 0.5
            x = s * (0.562 + u * 0.043)
            front = y + 0.221 - 0.012 * u * u
            c.bead(leg, "987a4d", (x, front, -0.167), (0.033, 0.063, 0.043), 8)
            c.strand(
                leg,
                "bc996a",
                [
                    (x, front + 0.024, -0.153),
                    (x + s * 0.006 * u, front + 0.058, -0.151),
                    (x + s * 0.011 * u, front + 0.086, -0.17),
                    (x + s * 0.013 * u, front + 0.10, -0.192),
                    (x + s * 0.013 * u, front + 0.106, -0.216),
                ],
                [0.019, 0.018, 0.013, 0.007, 0.001],
                sides=9,
                tile=1,
            )
    return c


def sasquatch():
    c = Character("Sasquatch")
    c.joint(HEAD, (0, 0.16, 2.03))

    # Upright sections, weighted into the stooped neck and swinging limbs.
    def shag(bone, rows, coat):
        c.loft(bone, coat, rows, axis=1, sides=24, steps=3, rough=0.025)

    shag(
        lambda p: blend(HEAD, (p.z - 1.88) / 0.36),
        [
            (0, 0, 0.96, 0.17, 0.14),
            (0, -0.05, 1.18, 0.37, 0.27),
            (0, -0.03, 1.48, 0.32, 0.25),
            (0, 0.04, 1.82, 0.49, 0.34),
            (0, 0.09, 2, 0.44, 0.29),
            (0, 0.14, 2.14, 0.26, 0.21),
            (0, 0.24, 2.3, 0.194, 0.205),
            (0, 0.22, 2.47, 0.135, 0.15),
            (0, 0.2, 2.52, 0.04, 0.06),
        ],
        "593a25",
    )
    for i, s in enumerate(SIDES):
        arm = c.joint(f"Foot{i}", (s * 0.43, 0.05, 1.89))
        leg = c.joint(f"Foot{i + 2}", (s * 0.185, 0, 1.13))
        shag(
            lambda p: blend(arm, (2.04 - p.z) / 0.31),
            [
                (s * 0.59, 0.23, 0.84, 0.095, 0.08),
                (s * 0.61, 0.17, 1.06, 0.133, 0.124),
                (s * 0.62, -0.02, 1.36, 0.135, 0.155),
                (s * 0.55, 0.01, 1.67, 0.17, 0.19),
                (s * 0.46, 0.06, 1.88, 0.18, 0.19),
                (s * 0.39, 0.07, 2.01, 0.08, 0.09),
            ],
            "50321e",
        )
        shag(
            lambda p: blend(leg, (1.33 - p.z) / 0.34),
            [
                (s * 0.22, -0.06, 0.105, 0.091, 0.12),
                (s * 0.22, -0.10, 0.34, 0.139, 0.159),
                (s * 0.21, 0.065, 0.63, 0.143, 0.164),
                (s * 0.195, 0.01, 0.91, 0.18, 0.2),
                (s * 0.18, -0.05, 1.15, 0.185, 0.2),
                (s * 0.16, 0, 1.29, 0.1, 0.105),
            ],
            "432f23",
        )
    groom(c, 0.129)
    c.bead(HEAD, "39251b", (0, 0.392, 2.214), (0.15, 0.106, 0.135))
    c.bead(HEAD, "211916", (0, 0.474, 2.246), (0.076, 0.052, 0.05))
    for i, s in enumerate(SIDES):
        c.bead(HEAD, "443021", (s * 0.076, 0.413, 2.345), (0.111, 0.055, 0.038))
        c.bead(HEAD, "130e0b", (s * 0.077, 0.439, 2.303), (0.026, 0.021, 0.016))
        arm, leg = f"Foot{i}", f"Foot{i + 2}"
        c.bead(arm, "34251c", (s * 0.59, 0.256, 0.803), (0.09, 0.106, 0.136))
        c.bead(leg, "36241b", (s * 0.22, 0.05, 0.083), (0.126, 0.218, 0.082))
        for j in range(5):
            c.bead(leg, "412d21", (s * (0.13 + 0.043 * j), 0.237 - 0.009 * j, 0.056), (0.031, 0.071, 0.044))
            c.strand(
                arm,
                "38281c",
                [
                    (s * 0.59, 0.18 + 0.038 * j, 0.79),
                    (s * 0.58, 0.19 + 0.038 * j, 0.651 + 0.01 * abs(j - 2)),
                    (s * 0.538, 0.21 + 0.038 * j, 0.618 + 0.012 * abs(j - 2)),
                ],
                [0.026, 0.022, 0.01],
            )
    return c


def humps():
    c = Character("Humps")
    # Only the three dorsal crests exist. Their common spine stays submerged.
    for bone, y, k in [(HEAD, 3.18, 1), (BODY, 0, 0.86), (TAIL, -2.93, 0.7)]:
        if bone != BODY:
            c.joint(bone, (0, y, 0))
        c.loft(
            bone,
            "43504a",
            [
                (0, y + t * 1.65 * k, -0.62 * t * t, k * (0.61 - 0.43 * t * t), k * (0.57 - 0.34 * t * t))
                for t in [i / 8 for i in range(-8, 9)]
            ],
            tile=1,
            sides=32,
            rough=0.012,
            shade=lambda tint, f, u, v: tint * (0.73 + 0.22 * v),
        )
    return c


def shadow():
    c = Character("Shadow")
    c.joint(TAIL, (0, -1.93, 0))

    def sweep(p):
        return blend(TAIL, (-p.y - 1.42) / 1.56)

    # The forward mass dissolves in the water. No head or face to uncover.
    c.loft(
        sweep,
        "172522",
        [
            (0, y, 0, w, h)
            for y, w, h in [
                (-3, 0.28, 0.29),
                (-2.4, 0.315, 0.37),
                (-1.51, 0.59, 0.66),
                (-0.24, 0.82, 0.95),
                (1, 0.84, 0.93),
                (2.1, 0.71, 0.76),
                (3.03, 0.46, 0.51),
                (3.55, 0.17, 0.19),
            ]
        ],
        tile=1,
        sides=32,
        steps=5,
    )
    for s in SIDES:
        c.loft(
            TAIL,
            "1d2c24",
            [
                (0, -2.69, 0, 0.26, 0.28),
                (0, -3.24, s * 0.28, 0.19, 0.44),
                (0, -3.81, s * 0.59, 0.103, 0.51),
                (0, -4.19, s * 0.91, 0.046, 0.27),
                (0, -4.31, s * 1.12, 0.018, 0.06),
            ],
            tile=2,
        )
        c.loft(
            BODY,
            "1b2823",
            [
                (s * 0.55, 1.68, 0, 0.09, 0.1),
                (s * 0.88, 1.16, -0.12, 0.24, 0.09),
                (s * 1.21, 0.51, -0.23, 0.22, 0.06),
                (s * 1.36, 0.28, -0.26, 0.032, 0.015),
            ],
            tile=2,
        )
    return c


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    OUTPUT.mkdir(exist_ok=True)
    image = paint()
    for i, build in enumerate([otter, beaver, bears, moose, eagle, snapper, sasquatch, humps, shadow]):
        character = build()
        mat = bpy.data.materials.new(character.name + "Coat")
        tree = mat.node_tree
        bsdf = tree.nodes.get("Principled BSDF")
        bsdf.inputs["Roughness"].default_value = 0.69 if character.name in ("Otter", "Beaver") else 0.78
        texture = tree.nodes.new("ShaderNodeTexImage")
        texture.image = image
        texture.location = (-720, 0)
        pigment = tree.nodes.new("ShaderNodeVertexColor")
        pigment.layer_name = "Pigment"
        pigment.location = (-720, 310)
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.location = (-395, 220)
        tree.links.new(texture.outputs["Color"], mix.inputs[1])
        tree.links.new(pigment.outputs["Color"], mix.inputs[2])
        tree.links.new(mix.outputs[0], bsdf.inputs["Base Color"])
        rig = character.export(mat)
        rig.location.x = i * 3
    image.filepath = "//../data/encounters/coat.png"
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "assets/Encounters.blend"), compress=True)


if __name__ == "__main__":
    main()
