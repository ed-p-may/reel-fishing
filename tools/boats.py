"""From the project root run Blender -b --factory-startup --python-exit-code 1 --python tools/boats.py.
Metres. Bow along Blender +Y, water at zero, player at station zero.
The editable file keeps individual fittings. Join by finish for the runtime export.
"""

from pathlib import Path
from math import sin, cos, tau
from functools import lru_cache
import bpy
import bmesh
from mathutils import Vector

root = Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
cream, black, rubber, alloy = "fff1ce", "16232c", "26333a", "bccacf"
teak, pine, brass, cherry = "ad592c", "e3a363", "eebb65", "762e1d"
navy, red, silver, foam = "123756", "c62c22", "e2e6db", "efe7d7"
green, orange, deck = "096960", "ff810a", "53616a"
crafts = []


@lru_cache(None)
def paint(hexcode):
    color = tuple(((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(hexcode))
    mat = bpy.data.materials.new(hexcode)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get("Principled BSDF")
    mat.diffuse_color = (*color, 1)
    bs.inputs["Base Color"].default_value = (*color, 1)
    metal = hexcode in (alloy, brass, silver)
    bs.inputs["Metallic"].default_value = 0.46 if metal else 0
    bs.inputs["Roughness"].default_value = (
        0.28 if metal else (0.76 if hexcode in (deck, rubber) else 0.42)
    )
    if hexcode == "497787":
        bs.inputs["Alpha"].default_value = 0.52
    return mat


def begin(name):
    global parent
    parent = bpy.data.objects.new(name, None)
    scene.collection.objects.link(parent)
    parent.location.x = 3.6 * len(crafts)
    crafts.append(parent)


def mesh(name, color, vertices, faces, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bevel:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", clamp_overlap=True
        )
    bm.to_mesh(data)
    bm.free()
    data.update()
    for face in data.polygons:
        face.use_smooth = smooth
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.parent = parent
    data.materials.append(paint(color))
    return obj


def loft(name, c, rings, smooth=False):
    n = len(rings[0])
    faces = [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    for k in range(0, (len(rings) - 1) * n, n):
        for i in range(n):
            a, b = k + i, k + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    return mesh(name, c, [p for row in rings for p in row], faces, smooth=smooth)


def box(c, x, y, z, w, length, h, b=0.009, name="Fitting", angle=0):
    v = [
        (
            x + i * w / 2,
            y + j * length / 2 * cos(angle) - k * h / 2 * sin(angle),
            z + j * length / 2 * sin(angle) + k * h / 2 * cos(angle),
        )
        for k in (-1, 1)
        for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    ]
    return mesh(
        name,
        c,
        v,
        [(0, 1, 2, 3), (4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)],
        min(b, w * 0.45, length * 0.45, h * 0.45),
    )


def rod(c, a, b, r=0.013, n=10, name="Rail"):
    d = (Vector(b) - Vector(a)).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    return loft(
        name,
        c,
        [
            [Vector(p) + r * (cos(i * tau / n) * u + sin(i * tau / n) * v) for i in range(n)]
            for p in (a, b)
        ],
        True,
    )


def path(c, points, r=0.012):
    for a, b in zip(points, points[1:]):
        rod(c, a, b, r, 8)


def disc(c, x, y, z, r, h=0.012):
    rod(c, (x, y, z), (x, y, z + h), r, 24, "Cap")


def cleat(x, y, z):
    for d in [-0.035, 0.035]:
        rod(alloy, (x, y + d, z), (x, y + d, z + 0.035), 0.011)
    rod(alloy, (x, y - 0.084, z + 0.034), (x, y + 0.084, z + 0.034), 0.012)


def engine(y, z, scale):
    def part(c, d, h, w, length, t, b):
        box(
            c,
            0,
            y + d * scale,
            z + h * scale,
            w * scale,
            length * scale,
            t * scale,
            b * scale,
            "Outboard",
        )

    part(alloy, 0, -0.034, 0.3, 0.22, 0.19, 0.023)
    part(black, -0.22, -0.38, 0.145, 0.25, 1, 0.04)
    part(rubber, -0.26, -0.66, 0.32, 0.5, 0.032, 0.012)
    part(black, -0.26, 0.12, 0.43, 0.58, 0.55, 0.107)
    part("374757", -0.26, 0.31, 0.434, 0.59, 0.22, 0.085)
    part(red, -0.26, 0.245, 0.44, 0.592, 0.032, 0.014)
    part(silver, -0.26, 0.204, 0.44, 0.59, 0.014, 0.005)
    for j in range(4):
        part(black, -0.545, 0.32 - j * 0.018, 0.19, 0.019, 0.009, 0.003)
    for s in [-1, 1]:
        path(
            rubber,
            [(s * 0.09, y + 0.18, z - 0.14), (s * 0.21, y, z + 0.05), (s * 0.12, y - 0.1, z + 0.04)],
            0.022,
        )


def chair(x, y, z, w=0.48):
    box(black, x, y, z - 0.095, w, 0.41, 0.09, 0.04, "Seat base")
    box(foam, x, y, z - 0.04, w, 0.46, 0.112, 0.049, "Vinyl")
    box(foam, x, y - 0.245, z + 0.18, w, 0.105, 0.43, 0.05, "Bolster", 0.14)
    box(navy, x, y - 0.195, z + 0.18, w * 0.72, 0.041, 0.26, 0.018, "Piping", 0.14)
    for side in [-1, 1]:
        box("a09c91", x + side * w * 0.43, y, z + 0.009, 0.065, 0.39, 0.043, 0.02, "Seam")


def hatch(x, y, z, w, length):
    box(black, x, y, z, w, length, 0.012, 0.005, "Gasket")
    box("67767a", x, y, z + 0.009, w - 0.022, length - 0.022, 0.015, 0.006, "Hatch")
    disc(black, x, y - length * 0.31, z + 0.017, 0.039)
    box(alloy, x, y - length * 0.31, z + 0.031, 0.055, 0.014, 0.009)
    for side in [-1, 1]:
        box(alloy, x + side * w * 0.31, y + length * 0.48, z + 0.021, 0.087, 0.026, 0.009)


def console(x, y, z, w):
    box(navy, x, y, z + 0.245, w, 0.39, 0.49, 0.069, "Helm")
    box(cream, x, y, z + 0.458, w + 0.045, 0.42, 0.14, 0.05, "Dash")
    box(black, x, y - 0.218, z + 0.418, w * 0.87, 0.046, 0.16, 0.02, "Instruments")
    for i in [-1, 0, 1]:
        rod(alloy, (x + i * 0.132, y - 0.236, z + 0.43), (x + i * 0.132, y - 0.256, z + 0.43), 0.053, 16)
        rod(black, (x + i * 0.132, y - 0.256, z + 0.43), (x + i * 0.132, y - 0.263, z + 0.43), 0.045, 16)
        rod(
            cream,
            (x + i * 0.132, y - 0.265, z + 0.43),
            (x + i * 0.132 + 0.015, y - 0.265, z + 0.46),
            0.003,
        )
    hub = Vector((x, y - 0.39, z + 0.26))
    rod(alloy, (x, y - 0.17, z + 0.22), hub, 0.04)
    ring = [
        hub + Vector((cos(a) * 0.144, sin(a) * 0.045, sin(a) * 0.137))
        for a in (tau * j / 24 for j in range(25))
    ]
    path(rubber, ring, 0.016)
    for i in (0, 8, 16):
        rod(alloy, hub, ring[i], 0.012)


# Horizontal waterlines. Each chine is a separate band so paint and brightwork
# follow the sheer up to the stem. Shorter waterlines rake the ends inward.
def shell(kind, half, beam, rim, c, accent, solid=False):
    narrow = kind in ("Canoe", "Kayak")
    square = kind in ("Utility", "Bass", "Dual")

    def point(t, side, scale, h):
        t = max(-1, min(1, t))
        if narrow:
            width = 0.037 + 0.963 * (1 - abs(t) ** (2.15 if kind == "Kayak" else 1.85)) ** 0.84
        elif square:
            width = 1 - 0.09 * t * t - (0.84 if kind != "Bass" else 0.64) * max(t, 0) ** 3.4
        else:
            width = 1 - 0.36 * t * t - 0.61 * max(t, 0) ** 2.5 - 0.18 * max(-t, 0) ** 3
        sheer = (0.14 if kind == "Canoe" else 0.086) * abs(t) ** 3 * (0.55 if square and t < 0 else 1)
        return (side * width * beam * scale, half * t * (0.91 + 0.09 * scale), h + sheer)

    samples = [i / 16 for i in range(-16, 17)]

    def band(color, a, b, name):
        loft(
            name,
            color,
            [[point(t, s, k, h) for s, k, h in [(-1, *a), (1, *a), (1, *b), (-1, *b)]] for t in samples],
        )

    band(black, (0.48, -0.16), (0.75, 0.044), "Keel")
    levels = [
        (0.75, 0.044),
        (0.84, rim * 0.27),
        (0.965, rim * 0.73),
        (0.99, rim * 0.8),
        (1, rim - 0.042),
        (1, rim),
    ]
    for i, color in enumerate(
        [
            c,
            c,
            accent,
            c,
            orange if kind == "Kayak" else black if narrow else deck if kind == "Bass" else cream,
        ]
    ):
        a, b = levels[i : i + 2]
        if solid:
            band(color, a, b, "Topsides")
        else:
            for s in (-1, 1):
                loft(
                    "Strake",
                    color,
                    [
                        [
                            point(t, s, k, h)
                            for k, h in [a, b, (b[0] - 0.049, b[1]), (a[0] - 0.049, a[1])]
                        ]
                        for t in samples
                    ],
                )
            for t in (-1, 1):
                loft(
                    "Transom",
                    color,
                    [
                        [point(t, s, k, h) for s in [-1, 1] for k, h in ([a, b] if s == -1 else [b, a])]
                        for t in (t, t * 0.98)
                    ],
                )
    for s in (-1, 1):
        for d in (0, 0.06):
            path(
                accent if not d else black,
                [point(t, s, 1 - d, rim + 0.004) for t in samples],
                0.014 if not d else 0.009,
            )
    return point


def small(kind, c, half, beam, rim, trim):
    begin(kind)
    kayak = kind == "Kayak"
    row = kind == "Row"
    canoe = kind == "Canoe"
    p = shell(kind, half, beam, rim, c, trim, kayak)
    if kayak:
        for side in [-1, 1]:
            for j in range(3):
                path(
                    rubber,
                    [p(i / 16, side, 0.74 + 0.052 * j, rim + 0.017) for i in range(-14, 15)],
                    0.008,
                )
        for d in (-0.72, 0.69):
            box(black, 0, d, 0.265, 0.44, 0.60, 0.041, 0.024, "Footwell")
            for x in [-0.105, 0.105]:
                box(deck, x, d, 0.288, 0.17, 0.54, 0.02)
                for j in range(7):
                    box(rubber, x, d - 0.21 + 0.07 * j, 0.301, 0.154, 0.022, 0.009)
        for y in (-1.07, 1.1):
            disc(black, 0, y, 0.288, 0.167, 0.045)
            disc(rubber, 0, y, 0.334, 0.14)
            box(black, 0, y, 0.352, 0.19, 0.032, 0.015)
            for s in [-1, 1]:
                path(black, [(s * 0.2, y - 0.145, 0.36), (-s * 0.19, y + 0.145, 0.36)], 0.007)
        for s in [-1, 1]:
            box(black, s * 0.332, 0, 0.28, 0.045, 0.84, 0.029)
            for i in [-1, 1]:
                disc(black, s * 0.287, i * 0.472, 0.276, 0.04, 0.018)
            path(black, [(0, 1.47 * s, 0.34), (0, 1.59 * s, 0.395), (0, 1.67 * s, 0.34)], 0.015)
        box(black, 0, 0, 0.32, 0.47, 0.45, 0.085, 0.04, "Sling")
        box(deck, 0, -0.226, 0.516, 0.445, 0.055, 0.39, 0.024, "Mesh seat", 0.22)
        for i in range(7):
            box(rubber, 0, -0.26 - 0.01 * i, 0.398 + 0.044 * i, 0.422, 0.018, 0.019, 0.006)
        for s in (-1, 1):
            path(
                alloy,
                [(s * 0.233, 0.16, 0.294), (s * 0.233, -0.18, 0.34), (s * 0.233, -0.274, 0.722)],
                0.014,
            )
        return
    for i in range(-6, 7):
        t = i * 0.134
        for s in [-1, 1]:
            path(
                teak if row else rubber,
                [
                    p(t, s, k, h)
                    for k, h in [(0.004, 0.065), (0.7, 0.065), (0.92, rim * 0.78), (0.94, rim - 0.008)]
                ],
                0.017,
            )
    if row:
        for i in range(-4, 5):
            box(
                teak if i % 2 else pine,
                i * 0.089,
                0,
                0.092,
                0.084,
                3.5 - 0.125 * abs(i),
                0.037,
                0.005,
                "Floorboard",
            )
        for s in [-1, 1]:
            for i in range(3):
                path(
                    "15564e",
                    [p(t / 14, s, 0.85 + i * 0.034, rim * (0.29 + i * 0.15)) for t in range(-14, 15)],
                    0.009,
                )
    for t in [-0.51, 0, 0.51]:
        w = abs(p(t, 1, 0.97, 0)[0]) * 2
        if canoe and t:
            box(pine, 0, t * half, rim - 0.05, w, 0.088, 0.044, 0.018, "Thwart")
        else:
            for i in [-1, 0, 1]:
                box(pine if i else teak, 0, t * half + 0.104 * i, 0.366, w, 0.101, 0.068, 0.01, "Bench")
                for s in [-1, 1]:
                    disc(brass, s * (w / 2 - 0.06), t * half + 0.104 * i, 0.4, 0.009, 0.004)
    if canoe:
        box(black, 0, 0, 0.41, 0.52, 0.336, 0.036, 0.014, "Webbing")
        for i in range(-7, 8):
            box(deck, 0.033 * i, 0, 0.431, 0.018, 0.327, 0.006)
    else:
        for s in [-1, 1]:
            rod(brass, (s * 0.713, -0.34, rim), (s * 0.713, -0.34, 0.58), 0.02)
            path(
                brass,
                [
                    (s * 0.713 + j, -0.34, h)
                    for j, h in [(-0.04, 0.637), (-0.04, 0.57), (0, 0.553), (0.04, 0.57), (0.04, 0.637)]
                ],
                0.01,
            )
    if kind == "Utility":
        engine(-half, 0.4, 0.88)
        box(red, 0.24, -1.48, 0.168, 0.36, 0.46, 0.22, 0.04, "Fuel")
        disc(black, 0.24, -1.48, 0.278, 0.041, 0.03)
    for t in (-0.85, 0.85):
        box(teak if row else black, 0, t * half, p(t, 1, 1, rim)[2], p(t, 1, 0.86, 0)[0] * 2, 0.12, 0.03)
        cleat(0, t * half, p(t, 1, 1, rim)[2] + 0.015)


small("Row", green, 2.14, 0.75, 0.45, brass)
small("Utility", "457396", 2.12, 0.754, 0.45, alloy)
small("Canoe", red, 2.24, 0.464, 0.435, pine)
small("Kayak", orange, 1.66, 0.422, 0.26, black)

begin("Bass")
p = shell("Bass", 2.69, 1.045, 0.457, "942133", alloy, True)
for s in [-1, 1]:
    path(black, [p(t / 16, s, 0.99, 0.46) for t in range(-16, 17)], 0.028)
    chair(s * 0.39, -1.17, 0.817)
    box(black, s * 0.39, -1.17, 0.578, 0.41, 0.36, 0.24, 0.025)
    hatch(s * 0.39, -1.96, 0.46, 0.69, 0.74)
    hatch(s * 0.39, 0.37, 0.46, 0.73, 1.36)
    cleat(s * 0.92, -1.55, 0.48)
hatch(0, 1.445, 0.46, 1.3, 0.675)
hatch(0, 1.996, 0.46, 0.91, 0.35)
console(0.68, -0.55, 0.46, 0.48)
box(rubber, -0.46, 1.62, 0.53, 0.226, 0.365, 0.135, 0.038, "Foot control", 0.18)
box(black, -0.30, 2.275, 0.543, 0.232, 0.54, 0.14, 0.034, "Bow mount")
path(alloy, [(-0.30, 2.27, 0.58), (-0.24, 2.82, 0.61), (-0.24, 2.82, -0.36)], 0.032)
rod(black, (-0.24, 2.82, 0.44), (-0.24, 2.82, 0.94), 0.039)
rod(black, (-0.24, 2.67, 0.94), (-0.24, 2.92, 0.94), 0.08)
rod("f7c238", (-0.24, 2.88, 0.94), (-0.24, 2.91, 0.94), 0.081)
rod(black, (-0.24, 2.73, -0.36), (-0.24, 2.97, -0.36), 0.064)
path(rubber, [(-0.34, 2.09, 0.63), (-0.56, 2.32, 0.91), (-0.42, 2.62, 1.03), (-0.24, 2.73, 0.94)], 0.018)

begin("Dual")
p = shell("Dual", 2.91, 1.18, 0.509, navy, brass, True)
engine(-2.91, 0.596, 1.38)
for s in (-1, 1):
    path(cream, [p(t / 16, s, 0.93, 0.519) for t in range(-16, 17)], 0.055)
    path(navy, [p(t / 16, s, 0.90, 0.574) for t in range(-16, 17)], 0.019)
    chair(s * 0.51, -1.91, 0.85, 0.79)
    box(navy, s * 0.51, -1.91, 0.635, 0.76, 0.49, 0.25, 0.03)
    x = s * 0.62
    box(cream, x, 0.93, 0.755, 0.776, 0.58, 0.495, 0.1, "Console")
    box(navy, x, 0.91, 1, 0.81, 0.62, 0.15, 0.06, "Dash")
    a, b, d = (s * 0.225, 0.72, 1.06), (s * 0.92, 0.60, 1.06), (s * 1.013, -0.29, 0.625)
    e, f = (s * 0.247, 0.96, 1.46), (s * 0.857, 0.79, 1.411)
    # Raked walk-through screen with a swept wing.
    mesh("Screen", "497787", [a, b, d, e, f], [(0, 1, 4, 3), (1, 2, 4)])
    path(alloy, [a, e, f, d, b, a], 0.021)
    path(alloy, [b, f], 0.015)
    box(foam, s * 0.39, 1.69, 0.596, 0.41, 0.764, 0.149, 0.07, "Bow cushion")
    path(
        alloy,
        [
            (s * 0.73, 1.16, 0.62),
            (s * 0.697, 1.32, 0.765),
            (s * 0.446, 2.22, 0.77),
            (s * 0.39, 2.32, 0.61),
        ],
        0.022,
    )
    cleat(s * 1.07, -1.57, 0.55)
hatch(0, -0.984, 0.51, 1.42, 0.58)
hull_parts = set(parent.children)
chair(0, 0, 0.939)
rod(alloy, (0, 0, 0.517), (0, 0, 0.872), 0.063)
disc(black, 0, 0, 0.52, 0.141)
box(black, 0.55, 0.59, 0.966, 0.456, 0.052, 0.183, 0.02, "Helm display")
box("28828f", 0.55, 0.556, 0.966, 0.385, 0.015, 0.123)
seat_parts = set(parent.children) - hull_parts
rod(alloy, (0.34, 0.62, 0.985), (0.14, 0.462, 1.27), 0.038)
path(
    black,
    [(0.14 + 0.15 * cos(tau * i / 20), 0.46, 1.27 + 0.15 * sin(tau * i / 20)) for i in range(21)],
    0.019,
)
for i in range(3):
    rod(
        alloy,
        (0.14, 0.46, 1.27),
        (0.14 + 0.15 * cos(tau * i / 3), 0.46, 1.27 + 0.15 * sin(tau * i / 3)),
        0.013,
    )

for s in (-1, 1):
    box(navy, s * 0.803, -1.014, 0.52, 0.244, 1.503, 0.04, 0.015, "Grip mat")
    for j in range(11):
        box(deck, s * 0.803, -1.60 + j * 0.111, 0.544, 0.197, 0.057, 0.009, 0.003, "Grip")
begin("Pontoon")
for s in [-1, 1]:
    x = s * 0.906
    loft(
        "Float",
        alloy,
        [
            [(x + r * cos(tau * i / 24), y, h + r * sin(tau * i / 24)) for i in range(24)]
            for y, h, r in [
                (-3.24, 0.041, 0.196),
                (-3.17, 0.041, 0.286),
                (2.3, 0.041, 0.286),
                (2.76, 0.089, 0.249),
                (3.22, 0.221, 0.148),
                (3.38, 0.292, 0.025),
            ]
        ],
        True,
    )
    for j in range(6):
        y = -2.8 + j
        rod("859398", (x, y, 0.041), (x, y + 0.032, 0.041), 0.291, 24)
        box(alloy, x, y, 0.347, 0.376, 0.144, 0.24)
box(alloy, 0, 0, 0.46, 2.49, 6.21, 0.134, 0.047, "Skirt")
for i in range(22):
    box(
        "c19e76" if i % 2 else "c6a881", 0.11 * (i - 10.5), 0, 0.545, 0.106, 6.14, 0.04, 0.005, "Decking"
    )
for s in [-1, 1]:
    for x in [-1.19, 1.19]:
        y = s * 1.83
        box(navy, x, y, 0.898, 0.044, 2.256, 0.607, 0.018, "Side panel")
        for h in [0.61, 1.214, 1.31]:
            rod(alloy, (x, y - 1.142, h), (x, y + 1.142, h), 0.022)
        for j in range(4):
            yy = y + (j - 1.5) * 0.754
            rod(alloy, (x, yy, 0.571), (x, yy, 1.312), 0.021)
        for j in range(18):
            yy = y - 1.05 + j * 0.123
            rod(
                "244761",
                (x + 0.024 * (1 if x > 0 else -1), yy, 0.68),
                (x + 0.024 * (1 if x > 0 else -1), yy, 1.17),
                0.006,
                6,
            )
        path(
            brass,
            [(x * 1.024, y - 1.09, 0.77), (x * 1.024, y + 0.56, 0.93), (x * 1.024, y + 1.09, 1.092)],
            0.019,
        )
        cleat(x * 0.94, y + s * 1.16, 0.566)
    x = s * 0.758
    chair(x, 1.968, 1.06)
    rod(alloy, (x, 1.968, 0.567), (x, 1.968, 0.985), 0.056)
    disc(black, x, 1.968, 0.566, 0.143)
    chair(x * 0.68, -2.415, 0.996, 0.959)
    box(cream, x * 0.68, -2.412, 0.72, 0.97, 0.49, 0.34, 0.066)
    for y in [-2.2, -1.26]:
        path(alloy, [(s * 1.132, y, 1.19), (s * 1.079, -2.69, 1.73), (0, -2.69, 1.73)], 0.021)
    box(black, x * 0.6, -2.95, 0.92, 1.12, 0.06, 0.67)
    for h in [0.62, 1.26]:
        rod(alloy, (s * 1.16, -2.947, h), (0, -2.947, h), 0.021)
rod("284b62", (-1.152, -2.69, 1.73), (1.152, -2.69, 1.73), 0.105, 16, "Stowed Bimini")
for i in range(-2, 3):
    rod(black, (i * 0.43, -2.69, 1.73), (i * 0.43 + 0.042, -2.69, 1.73), 0.11)
console(0.692, -0.984, 0.565, 0.71)
engine(-3.17, 0.57, 1.118)

bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Boats.blend"), compress=True)
# Bake individual paint colours and edge shading into a glTF vertex attribute.
# Each hull has at most four draw batches, independent of fitting count.
finishes = {}
for name, rough, metal in [
    ("Enamel", 0.405, 0.08),
    ("Hardware", 0.28, 0.45),
    ("Matte", 0.81, 0),
    ("Glass", 0.18, 0.07),
]:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Base Color"].default_value = (1, 1, 1, 1)
    if name == "Glass":
        bs.inputs["Alpha"].default_value = 0.52
    finishes[name] = m
for craft in crafts:
    craft.location.x = 0
    parts = list(craft.children)
    for ob in parts:
        data = ob.data
        base = data.materials[0]
        c = base.name
        data.materials[0] = finishes[
            "Hardware"
            if c in (silver, brass, alloy)
            else "Matte"
            if c in (rubber, foam, deck, black)
            else "Glass"
            if c == "497787"
            else "Enamel"
        ]
        tint = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
        data.color_attributes.active_color = tint
        for v in data.vertices:
            shade = min(1, max(0.32, 0.64 + v.co.z * 1.16)) * (0.9 + 0.1 * v.normal.z)
            if c in (teak, pine):
                shade *= 0.93 + 0.07 * sin(v.co.y * 318 + v.co.x * 8)
            tint.data[v.index].color = (*(shade * a for a in base.diffuse_color[:3]), 1)

    def combine(items, name):
        bpy.ops.object.select_all(action="DESELECT")
        for ob in items:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = items[0]
        bpy.ops.object.join()
        items[0].name = name

    if craft.name == "Dual":
        chair_parts = [item for item in parts if item in seat_parts]
        parts = [item for item in parts if item not in seat_parts]
        combine(chair_parts, "HelmSeat")
    combine(parts, craft.name + "Hull")
bpy.ops.export_scene.gltf(
    filepath=str(root / "data/boats.glb"),
    export_format="GLB",
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=True,
    export_yup=True,
    export_animations=False,
)
