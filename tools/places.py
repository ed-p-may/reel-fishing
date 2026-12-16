"""Build the fictional lake sites in metres. Authored in game X, height, Z."""

from math import sin, cos, pi, tau
from random import Random
from pathlib import Path
import bpy

root = Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
rand = Random(1817)
wood = "885336"
light = "b58652"
dark = "44291d"
iron = "3b4140"
ivory = "e9dbc1"
objects = []
points = []
faces = []
colors = []


def shape(color, pts, polys):
    start = len(points)
    tint = rand.uniform(0.84, 1.07)
    rgb = tuple(min(1, tint * int(color[i : i + 2], 16) / 255) for i in (0, 2, 4))
    for x, h, z in pts:
        points.append((x, -z, h))
        colors.append((*rgb, 1))
    faces.extend(tuple(start + i for i in face) for face in polys)


def box(c, x, y, z, w, h, d, roll=0):
    pts = []
    for k in [-1, 1]:
        for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
            pts.append(
                (
                    x + 0.5 * (w * i * cos(roll) - h * j * sin(roll)),
                    y + 0.5 * (w * i * sin(roll) + h * j * cos(roll)),
                    z + k * d / 2,
                )
            )
    shape(
        c,
        pts,
        [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ],
    )


def rings(c, x, y, z, rows, n=24, side=False):
    pts = []
    for h, a, b in rows:
        for i in range(n):
            u = tau * i / n
            dy, dz = b * sin(u), h
            if not side:
                dy, dz = dz, dy
            pts.append((x + a * cos(u), y + dy, z + dz))
    f = []
    for j in range(len(rows) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            f.append((a, b, b + n, a + n))
    f.extend([tuple(reversed(range(n))), tuple(range(len(pts) - n, len(pts)))])
    shape(c, pts, f)


def finish(name, bevel=0.008):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    attr = mesh.color_attributes.new("Pigment", "FLOAT_COLOR", "POINT")
    for v, col in zip(attr.data, colors):
        v.color_srgb = col
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (1, 1, 1, 1)
    mat.use_backface_culling = False
    mesh.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    if bevel:
        mod = obj.modifiers.new("Worn edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.harden_normals = True
    obj.select_set(False)
    objects.append(obj)
    points.clear()
    faces.clear()
    colors.clear()
    return obj


def fieldstone(x, y, z, w, d):
    # Three rough octagonal courses per stone, with independent taper and pitch.
    pts = []
    for h, scale in [(-0.14, 0.83), (0.015, 1.04), (0.14, 0.81)]:
        for a, b in [
            (-0.7, -1),
            (0.64, -1),
            (1, -0.69),
            (1, 0.68),
            (0.71, 1),
            (-0.7, 1),
            (-1, 0.66),
            (-1, -0.71),
        ]:
            r = rand.uniform(0.44, 0.55) * scale
            pts.append(
                (x + a * r * w, y + h + rand.uniform(-0.035, 0.035), z + b * r * d)
            )
    polys = [tuple(range(8)), tuple(range(16, 24))]
    for i in range(16):
        j = 8 * (i // 8) + (i + 1) % 8
        polys.append((i, j, j + 8, i + 8))
    shape(rand.choice(["767061", "696d5b", "92836b", "827366", "62605a"]), pts, polys)


def ruin():
    # Broken courses leave two walk-through openings along the centre line.
    for side in (-1, 1):
        for k in range(3):
            for j in range(11):
                if k == 2 and rand.random() < 0.34:
                    continue
                fieldstone(
                    side * 4,
                    k * 0.24 + 0.07,
                    j * 0.66 - 3.3 + 0.13 * (k % 2),
                    0.6,
                    0.71,
                )
            for end in (-1, 1):
                for j in range(4):
                    fieldstone(
                        side * (1.37 + j * 0.665 + 0.12 * (k % 2)),
                        k * 0.24 + 0.07,
                        end * 3.42,
                        0.72,
                        0.57,
                    )
    for i in range(3):
        box(
            "918775", 0, 0.085 + i * 0.09, 4.61 - i * 0.425, 1.82, 0.28 + i * 0.18, 0.45
        )
    for k in range(23):
        for i in range(3):
            for side in (-1, 1):
                box(
                    rand.choice(["8f4530", "a85535", "653a2d"]),
                    2.9 + (i - 1) * 0.33,
                    k * 0.141 + 0.07,
                    -2.4 + side * 0.34,
                    0.324,
                    0.137,
                    0.24,
                )
            box(
                "8c442f",
                2.9 + (i - 1) * 0.36,
                k * 0.141 + 0.07,
                -2.4,
                0.35,
                0.135,
                0.45,
            )
    box("60544b", 2.9, 3.27, -2.4, 1.17, 0.15, 1.02)
    # Enamel tub with a recessed bowl, rolled lip and claw feet.
    rings(
        "bfc0a6",
        -2.65,
        0.09,
        -1.94,
        [
            (0, 0.26, 0.66),
            (0.41, 0.4, 0.87),
            (0.49, 0.44, 0.92),
            (0.525, 0.42, 0.90),
            (0.48, 0.37, 0.84),
            (0.09, 0.24, 0.6),
        ],
    )
    for s in (-1, 1):
        for t in (-1, 1):
            box(iron, -2.65 + 0.21 * s, 0.09, -1.94 + 0.54 * t, 0.08, 0.21, 0.08)
    box(wood, 1.69, 0.77, 0.63, 1.05, 0.085, 1.82)
    for s in (-1, 1):
        for t in (-1, 1):
            box(dark, 1.69 + 0.41 * s, 0.35, 0.63 + 0.77 * t, 0.085, 0.8, 0.085)
        z = 0.63 + 1.17 * s
        box(wood, 1.69, 0.45, z, 0.48, 0.07, 0.47)
        for a in (-1, 1):
            for b in (-1, 1):
                box(wood, 1.69 + 0.2 * a, 0.23, z + 0.19 * b, 0.048, 0.49, 0.048)
            box(wood, 1.69 + 0.198 * a, 0.72, z + 0.2 * s, 0.054, 0.63, 0.05)
        for i in range(3):
            box(light, 1.69, 0.74 + i * 0.115, z + 0.2 * s, 0.44, 0.053, 0.04)
        rings(
            ivory,
            1.69,
            0.816,
            0.63 + 0.55 * s,
            [
                (0, 0.1, 0.1),
                (0.034, 0.155, 0.155),
                (0.043, 0.154, 0.154),
                (0.015, 0.098, 0.098),
            ],
        )
        rings(
            "a4b9a0",
            1.97,
            0.82,
            0.63 + 0.41 * s,
            [
                (0, 0.057, 0.057),
                (0.136, 0.062, 0.062),
                (0.136, 0.054, 0.054),
                (0.015, 0.048, 0.048),
            ],
        )
        box("a7a397", 1.48, 0.823, 0.63 + 0.54 * s, 0.022, 0.014, 0.23)
    # Hollow rural delivery box, lowered door, rust-red flag.
    x, z = -1.64, 6.42
    box("71553d", x, 0.49, z, 0.145, 1.23, 0.14, -0.09)
    box("614a32", x, 1.06, z, 0.47, 0.06, 0.81)
    for s in (-1, 1):
        box("714936", x + s * 0.218, 1.196, z, 0.023, 0.223, 0.72)
    for j in range(16):
        t = pi * (j + 0.5) / 16
        box(
            "86624a",
            x + 0.216 * cos(t),
            1.30 + 0.216 * sin(t),
            z,
            0.026,
            0.048,
            0.72,
            t,
        )
    box("291f18", x, 1.205, z - 0.35, 0.43, 0.255, 0.035)
    box("78442c", x, 1.08, z + 0.54, 0.445, 0.027, 0.377)
    box("a63826", x + 0.244, 1.427, z, 0.027, 0.408, 0.042)
    box("ab3924", x + 0.244, 1.589, z + 0.087, 0.028, 0.083, 0.18)
    finish("Foundation", 0.017)


def cabin():
    # Local -Z looks toward the lake. Wide central opening, windows on three sides.
    for i in range(33):
        box(wood, -3.2 + i * 0.2, -0.065, 0, 0.197, 0.126, 7.2)
    for side in (-1, 1):
        for j in range(5):
            box(dark, side * 3.1, -1.31, j * 1.69 - 3.38, 0.24, 2.62, 0.24)
        for j in range(31):
            z = j * 0.2 - 3
            if -1.6 < z < 1.5:
                box(wood, side * 3.15, 0.43, z, 0.146, 0.86, 0.196)
                box(wood, side * 3.15, 2.53, z, 0.146, 0.54, 0.196)
            else:
                box(wood, side * 3.15, 1.4, z, 0.146, 2.8, 0.196)
        for y in (0.87, 1.59, 2.29):
            box(light, side * 3.15, y, 0, 0.19, 0.064, 3.31)
        for z in (-1.6, -0.8, 0, 0.8, 1.6):
            box(light, side * 3.15, 1.57, z, 0.175, 1.42, 0.054)
        for j in range(11):
            x = side * (1.15 + 0.19 * j)
            if 1.48 < abs(x) < 2.73:
                box(wood, x, 0.43, -3.04, 0.187, 0.86, 0.14)
                box(wood, x, 2.53, -3.04, 0.187, 0.54, 0.14)
            else:
                box(wood, x, 1.4, -3.04, 0.187, 2.8, 0.14)
        for y in (0.87, 1.57, 2.29):
            box(light, side * 2.1, y, -3.04, 1.39, 0.071, 0.18)
        for x in (1.46, 2.1, 2.73):
            box(light, side * x, 1.57, -3.04, 0.064, 1.46, 0.185)
        for z in (-3.46, 0, 3.15):
            box(dark, side * 3, 1.36, z, 0.17, 2.9, 0.17)
        box("34473e", side * 1.75, 3.41, 0, 3.88, 0.15, 7.94, -side * 0.36)
        for j in range(13):
            box(
                "28352e",
                side * 1.75,
                3.505,
                j * 0.62 - 3.72,
                3.86,
                0.037,
                0.035,
                -side * 0.36,
            )
        for z in (-3.93, 3.93):
            box(light, side * 1.75, 3.41, z, 3.89, 0.18, 0.08, -side * 0.36)
    box(dark, 0, 2.55, -3.04, 2.17, 0.52, 0.13)
    for j in range(33):
        x = j * 0.19 - 3.04
        box(wood, x, 1.4, 3.05, 0.188, 2.8, 0.149)
        for z in (-3.04, 3.05):
            h = 1.31 - 0.37 * abs(x)
            box("643e2b", x, 2.77 + h / 2, z, 0.19, h, 0.16)
    for x in (-1.13, 1.13):
        box(light, x, 1.24, -3.11, 0.125, 2.52, 0.13)
    for x in (-1.68, 1.68):
        for s in (-1, 1):
            for t in (-1, 1):
                box("70452a", x + s * 1.045, 1.05, 1.78 + 0.48 * t, 0.115, 2.11, 0.115)
        for y in (0.45, 1.53):
            box("9a643d", x, y, 1.78, 2.18, 0.245, 1.01)
            box("dfc89c", x, y + 0.17, 1.78, 2.02, 0.134, 0.96)
            box("884531", x - 0.34, y + 0.252, 1.78, 1.24, 0.055, 0.98)
            for i in range(5):
                box("d29c6e", x - 0.86 + i * 0.23, y + 0.284, 1.78, 0.028, 0.013, 0.98)
            box(ivory, x + 0.75, y + 0.27, 1.78, 0.41, 0.12, 0.73)
    finish("Cabin", 0.012)


def inscription():
    # Cut the letters into one rail only, facing the doorway (Blender +Y).
    box("9a643d", 0, 0, 0, 1.96, 0.237, 0.026)
    rail = finish("Inscription", 0)
    for text, x, y, size, tilt in [
        ("LINCOLN", 0, 0.005, 0.19, -0.028),
        ("JH 68", -0.69, -0.035, 0.085, 0.04),
        ("R + B", 0.72, 0.04, 0.09, -0.08),
        ("W.F.", -0.72, 0.067, 0.068, -0.1),
        ("MAY", 0.59, -0.06, 0.07, 0.06),
    ]:
        bpy.ops.object.text_add(location=(-x, 0.012, y), rotation=(pi / 2, tilt, pi))
        font = bpy.context.object.data
        font.body = text
        font.size = size
        font.align_x = font.align_y = "CENTER"
        font.extrude = 0.007
        font.resolution_u = 3
        font.shear = 0.11
        bpy.ops.object.convert(target="MESH")
        cutter = bpy.context.object
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles()
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.context.view_layer.objects.active = rail
        mod = rail.modifiers.new("Incise", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = cutter
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
    pigment = rail.data.color_attributes["Pigment"]
    for v in rail.data.vertices:
        pigment.data[v.index].color_srgb = (
            (0.19, 0.09, 0.03, 1) if 0.001 < v.co.y < 0.011 else (0.62, 0.403, 0.237, 1)
        )
    assert len(rail.data.vertices) > 200


def waterfront():
    # The rack is permanently timbered. Boats and drying gear are seasonal.
    for s in (-1, 1):
        box(dark, s * 1.55, 0.14, 0, 0.15, 4.6, 0.17)
        for j in range(4):
            box(light, s * 1.55, 0.15 + j * 0.63, -0.43, 0.13, 0.12, 1.28)
    finish("Rack")
    for i, c in enumerate(["3f805f", "d19d31", "447489", "b04731"]):
        # Sweep a hollow hull and two gunwales along the rising sheer.
        for pigment, profile in [
            (
                c,
                [
                    (-1, 0.15),
                    (-0.86, -0.05),
                    (-0.46, -0.19),
                    (0.46, -0.19),
                    (0.86, -0.05),
                    (1, 0.15),
                    (0.91, 0.15),
                    (0.76, -0.035),
                    (0.41, -0.145),
                    (-0.41, -0.145),
                    (-0.76, -0.035),
                    (-0.91, 0.15),
                ],
            ),
            (light, [(-1.04, 0.15), (-1.04, 0.19), (-0.89, 0.19), (-0.89, 0.15)]),
            (light, [(1.04, 0.15), (1.04, 0.19), (0.89, 0.19), (0.89, 0.15)]),
        ]:
            pts, polys = [], []
            n = len(profile)
            for j in range(25):
                t = (j - 12) / 12
                y = 0.36 + i * 0.63 + 0.22 * t**4
                w = 0.43 * (1 - 0.96 * t * t)
                for a, h in profile:
                    pts.append((t * 2.4, y + h, -0.51 + a * w))
            for k in range(24 * n):
                b = n * (k // n) + (k + 1) % n
                polys.append((k, b, b + n, k + n))
            polys.extend([tuple(range(n)), tuple(range(24 * n, 25 * n))])
            shape(pigment, pts, polys)
        for x in [-1.3, 0, 1.3]:
            box(light, x, 0.47 + i * 0.63, -0.51, 0.1, 0.04, 0.8 * (1 - (x / 2.4) ** 2))
    finish("Canoes")
    for x in (-0.75, 0.75):
        box(dark, x, 0.015, 0, 0.115, 0.85, 0.36)
    for i in range(3):
        box(light, 0, 0.46, i * 0.152 - 0.152, 2.14, 0.08, 0.142)
    finish("Bench")


ruin()
cabin()
waterfront()
inscription()
for i, obj in enumerate(objects):
    obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(root / "data/places.glb"),
    use_selection=True,
    export_apply=True,
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=True,
    export_yup=True,
)
for i, obj in enumerate(objects):
    obj.location.x = 14 * i
bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Places.blend"), compress=True)
