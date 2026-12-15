"""Articulated lake visitors. Blender metres, +Y forward. Run from the repo root."""

import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_parts import ball, group, loft, mesh, path, rod  # noqa: E402

INK, CREAM, DARK = "16151b", "fff0cb", "433730"
joints = []


def joint(name, pivot=(0, 0, 0)):
    """Keep editable components and assign a pivot to each joined moving part."""
    joints.append((group(name), Vector(pivot)))


def eye(x, y, z, r):
    ball("100e0b", x, y, z, r, r, r, "Eye", 14)
    ball("fffbea", x * 1.025, y + 0.68 * r, z + 0.56 * r, r * 0.21, r * 0.21, r * 0.21, "Glint")


def leaf(color, points, z, name="Feather"):
    mesh(name, color, [(x, y, z) for x, y in points], [tuple(range(len(points)))])


def insect(monarch):
    kind = "Monarch" if monarch else "Dragonfly"
    joint(kind)
    blue = "1a9fe9"
    ball(INK, 0, 0.001, 0.008, 0.003, 0.014, 0.003, "Thorax", 14)
    for i in range(8):
        r = (0.0024 if monarch else 0.0018) * (1 - i * 0.052)
        ball(
            INK if monarch or i == 7 else blue,
            0,
            -0.007 - i * (0.002 if monarch else 0.005),
            0.009 + i * 0.0007,
            r,
            0.0026,
            r,
            "Abdomen",
        )
    for s in (-1, 1):
        ball(INK if monarch else "148b9c", s * 0.0021, 0.012, 0.009, 0.0026, 0.003, 0.003, "Eye")
        if monarch:
            path(INK, [(0, 0.012, 0.01), (s * 0.004, 0.019, 0.015), (s * 0.008, 0.023, 0.017)], 0.00042)
        else:
            rod(blue, (s * 0.0027, -0.004, 0.008), (s * 0.0027, 0.008, 0.008), 0.0009)
    for s in (-1, 1):
        joint(kind + ("LegL" if s < 0 else "LegR"), (0, 0.003, 0.008))
        for i in (-1, 0, 1):
            path(
                INK,
                [(0, 0.003, 0.008), (s * 0.005, 0.003 + i * 0.004, 0.006), (s * 0.002, 0.003 + i * 0.006, 0)],
                0.00048,
            )
        joint(kind + ("Left" if s < 0 else "Right"), (s * 0.002, 0, 0.01))
        for front in (False, True):
            if monarch:
                outline = (
                    [(2, 3), (20, 23), (42, 32), (56, 33), (59, 28), (55, 16), (44, 3), (27, -4), (3, -6)]
                    if front
                    else [(2, 1), (31, 1), (44, -6), (44, -14), (39, -22), (27, -26), (17, -23), (3, -8)]
                )
            else:
                outline = [(2, 4), (28, 12), (43, 13), (47, 10), (35, 6), (3, 0)]
                if not front:
                    outline = [(x, -y + 1) for x, y in outline]
            points = [(x * s * 0.001, y * 0.001) for x, y in outline]
            z = 0.0108 if front else 0.0101
            leaf(INK if monarch else "94c6d2", points, z, "Wing")
            center = Vector((s * 0.019, 0.006 if front else -0.007))
            for i, (a, b) in enumerate(zip(points, points[1:])):
                if monarch:
                    inset = 0.78 if 1 < i < 6 else 0.91
                    patch = [center.lerp(Vector(p), inset) for p in (a, b)]
                    for dz in [-0.00012, 0.00012]:
                        leaf("ff8616" if i % 2 else "f76b09", [center, *patch], z + dz, "Wing cell")
                    if 1 <= i <= 6:
                        x, y = center.lerp((Vector(a) + Vector(b)) * 0.5, 0.92)
                        ball(CREAM, x, y, z, 0.0012, 0.0012, 0.00024, "Spot", 6)
                else:
                    rod("24485d", (*a, z), (*b, z), 0.0004, 6)
                    if i in (1, 2, 3):
                        rod("508894", (*points[0], z), (*b, z), 0.00022, 6)
            if monarch:
                for x, y in points[1:-1]:
                    rod(INK, (*center, z), (x, y, z), 0.00062, 6)


def mammal(raccoon):
    name = "Raccoon" if raccoon else "Otter"
    coat = "766a5f" if raccoon else "63472e"
    joint(name)
    if raccoon:
        # Hind paws at the origin, shoulders below the stern. Arms pivot to
        # follow the rail while the feet stay on the bank.
        ball(coat, 0, 0, 0.167, 0.142, 0.145, 0.176, "Haunch", 20)
        ball(coat, 0, 0.073, 0.324, 0.126, 0.137, 0.216, "Back", 20)
        ball("a69b84", 0, 0.173, 0.324, 0.094, 0.054, 0.164, "Bib", 16)
        for s in (-1, 1):
            joint("FootL" if s < 0 else "FootR", (s * 0.088, 0, 0.114))
            rod(coat, (s * 0.088, 0, 0.114), (s * 0.088, 0.024, 0.032), 0.042, 12)
            ball(DARK, s * 0.088, 0.046, 0.033, 0.046, 0.089, 0.033, "Hind foot")
        y, z = 0.184, 0.535
    else:
        ball(coat, 0, -0.165, -0.134, 0.115, 0.252, 0.121, "Body", 20)
        ball(coat, 0, -0.042, -0.053, 0.086, 0.118, 0.12, "Neck", 18)
        for s in (-1, 1):
            ball(DARK, s * 0.089, 0.017, -0.147, 0.038, 0.083, 0.029, "Paw")
        y, z = 0, 0.019
    joint(name + "Head", (0, y, z))
    ball(coat, 0, y, z, 0.102, 0.099, 0.096, "Crown", 24)
    ball("b39b77", 0, y + 0.042, z - 0.039, 0.087, 0.069, 0.058, "Chin", 18)
    for s in (-1, 1):
        if raccoon:
            for c, dy, r in [(CREAM, 0, 0.043), (DARK, 0.009, 0.03)]:
                ball(c, s * 0.077, y - 0.017 + dy, z + 0.075, r, 0.023, r * 1.2, "Ear", 14)
            ball(CREAM, s * 0.059, y + 0.064, z, 0.062, 0.04, 0.06, "Cheek")
            ball("272223", s * 0.055, y + 0.091, z + 0.008, 0.057, 0.025, 0.032, "Mask", 18)
            ball(CREAM, s * 0.043, y + 0.081, z + 0.045, 0.044, 0.013, 0.012, "Brow")
        else:
            ball(coat, s * 0.089, y - 0.024, z + 0.047, 0.021, 0.019, 0.026, "Ear")
        eye(s * 0.046, y + (0.114 if raccoon else 0.081), z + 0.018, 0.0115)
        ball("e6d3b1", s * 0.022, y + 0.112, z - 0.017, 0.036, 0.038, 0.026, "Muzzle", 16)
        for i in range(5):
            path(
                "eedbb5",
                [
                    (s * 0.036, y + 0.142, z - 0.01 - i * 0.004),
                    (s * 0.083, y + 0.155, z - 0.01 - i * 0.006),
                    (s * (0.133 - i * 0.005), y + 0.138, z + 0.008 - i * 0.011),
                ],
                0.00095,
            )
    ball(INK, 0, y + 0.146, z + 0.001, 0.026, 0.015, 0.017, "Nose", 16)
    joint(name + "Tail", (0, -0.098, 0.146 if raccoon else -0.16))
    if raccoon:
        for i in range(9):
            r = 0.059 - 0.003 * i
            ball(
                INK if i % 2 == 0 else "ae9c7e", 0, -0.102 - 0.043 * i, 0.144 - 0.012 * i, r, 0.055, r, "Band", 14
            )
        for s in (-1, 1):
            joint("PawL" if s < 0 else "PawR", (s * 0.089, 0.133, 0.405))
            rod(coat, (s * 0.089, 0.133, 0.405), (s * 0.089, 0.304, 0.479), 0.037, 12)
            ball(DARK, s * 0.089, 0.324, 0.486, 0.04, 0.055, 0.024, "Front paw")
            for j in range(-2, 3):
                rod(INK, (s * 0.089 + j * 0.012, 0.351, 0.48), (s * 0.089 + j * 0.012, 0.38, 0.466), 0.005)
    else:
        rod(coat, (0, -0.31, -0.15), (0, -0.57, -0.21), 0.043, 12)


def minnow():
    joint("Minnow")
    rings = [
        (-0.041, 0.003, 0.004),
        (-0.025, 0.006, 0.008),
        (0.004, 0.009, 0.013),
        (0.027, 0.007, 0.01),
        (0.041, 0.002, 0.004),
    ]
    loft(
        "Silver flank",
        "ddecdf",
        [[(w * cos(i * tau / 12), y, h * sin(i * tau / 12)) for i in range(12)] for y, w, h in rings],
        True,
    )
    for s in (-1, 1):
        eye(s * 0.0066, 0.026, 0.003, 0.0027)
        path("366658", [(s * w, y, 0.001) for y, w, h in rings], 0.0014)
    ball("708c6e", 0, 0.001, 0.009, 0.006, 0.027, 0.004, "Back")
    joint("MinnowTail", (0, -0.033, 0))
    mesh(
        "Fork",
        "e1bc72",
        [(0, -0.033, 0.003), (0, -0.055, 0.013), (0, -0.05, 0), (0, -0.055, -0.013), (0, -0.033, -0.003)],
        [(0, 1, 2, 3, 4)],
    )


def chickadee():
    joint("Chickadee")
    ball("e8d1ac", 0, 0, 0.048, 0.034, 0.05, 0.037, "Breast", 20)
    ball("646979", 0, -0.011, 0.064, 0.033, 0.04, 0.024, "Mantle")
    for s in (-1, 1):
        path("50483c", [(s * 0.013, 0, 0.038), (s * 0.014, -0.008, 0.02), (s * 0.014, 0.002, 0.002)], 0.0028)
        for i in (-1, 0, 1):
            rod(DARK, (s * 0.014, 0.002, 0.002), (s * 0.014 + i * 0.006, 0.018, 0.001), 0.0015)
        rod("383941", (s * 0.006, -0.031, 0.052), (s * 0.013, -0.099, 0.043), 0.0065)
    joint("BirdHead", (0, 0.031, 0.077))
    ball(INK, 0, 0.031, 0.083, 0.028, 0.031, 0.029, "Cap", 20)
    ball(INK, 0, 0.051, 0.064, 0.02, 0.012, 0.019, "Bib")
    for s in (-1, 1):
        ball(CREAM, s * 0.018, 0.032, 0.078, 0.012, 0.024, 0.012, "Cheek", 14)
        eye(s * 0.02, 0.051, 0.091, 0.004)
    loft(
        "Bill",
        INK,
        [
            [(r * cos(i * tau / 8), y, 0.085 + r * sin(i * tau / 8)) for i in range(8)]
            for r, y in [(0.007, 0.058), (0.0006, 0.079)]
        ],
    )
    for s in (-1, 1):
        joint("BirdLeft" if s < 0 else "BirdRight", (s * 0.023, 0.011, 0.068))
        for i in range(7):
            x = s * (0.025 + 0.002 * i)
            rod(
                "505868" if i % 2 else "89909a",
                (x, 0.008, 0.066),
                (x, -0.068 + i * 0.006, 0.049 - i * 0.002),
                0.0045,
            )
        ball("626977", s * 0.029, -0.006, 0.061, 0.01, 0.027, 0.015, "Shoulder")
        rod(CREAM, (s * 0.039, 0.005, 0.053), (s * 0.039, -0.014, 0.061), 0.002)


def turtle():
    joint("Turtle")
    olive, stripe, red = "38432b", "ffcf42", "e34521"

    def ring(r, z):
        return [(0.113 * r * cos(i * tau / 32), 0.153 * r * sin(i * tau / 32), z) for i in range(32)]

    loft("Plastron", "d9a145", [ring(0.72, 0.019), ring(1, 0.043)], True)
    # Broken central markings on the yellow underside, seen from the water.
    for i in range(-2, 3):
        y = i * 0.035
        w = 0.045 - 0.005 * i * i
        ball("4a392a", 0, y, 0.019, w, 0.018, 0.0015, "Blotch", 14)
        ball("de8d2c", 0, y, 0.018, w * 0.58, 0.013, 0.001, "Scute", 14)
    loft(
        "Shell",
        olive,
        [ring(1, 0.041), ring(0.97, 0.063), ring(0.76, 0.095), ring(0.42, 0.114), ring(0.1, 0.12)],
        True,
    )
    for i in range(20):
        a = i * tau / 20
        ball(red, 0.111 * cos(a), 0.15 * sin(a), 0.048, 0.009, 0.011, 0.006, "Rim")
        path(
            "827538",
            [
                (0.112 * cos(a), 0.152 * sin(a), 0.056),
                (0.085 * cos(a), 0.115 * sin(a), 0.095),
                (0.045 * cos(a), 0.065 * sin(a), 0.114),
            ],
            0.0014,
        )
    for r, z in [(0.75, 0.096), (0.41, 0.115)]:
        pts = ring(r, z)
        path("a08b48", pts + [pts[0]], 0.0014)
    joint("TurtleHead", (0, 0.11, 0.057))
    rod(olive, (0, 0.101, 0.051), (0, 0.17, 0.081), 0.025)
    ball(olive, 0, 0.18, 0.085, 0.034, 0.048, 0.031, "Head", 18)
    for s in (-1, 1):
        eye(s * 0.028, 0.199, 0.096, 0.006)
        for i in range(2):
            path(
                stripe,
                [
                    (s * 0.021, 0.118, 0.056 - i * 0.008),
                    (s * 0.025, 0.156, 0.088 - i * 0.01),
                    (s * 0.034, 0.183, 0.087 - i * 0.009),
                    (s * 0.026, 0.21, 0.084 - i * 0.007),
                ],
                0.0028,
            )
        for front in (False, True):
            y = 0.083 if front else -0.083
            joint(("Fore" if front else "Hind") + ("L" if s < 0 else "R"), (s * 0.073, y, 0.049))
            toe = y + (0.049 if front else -0.039)
            rod(olive, (s * 0.073, y, 0.049), (s * 0.128, toe, 0.017), 0.016)
            rod(red, (s * 0.082, y, 0.059), (s * 0.135, toe, 0.025), 0.003)
            ball(olive, s * 0.13, toe, 0.012, 0.023, 0.026, 0.012, "Foot")
            for i in range(-1, 2):
                rod(
                    CREAM,
                    (s * 0.13 + i * 0.008, toe + 0.015, 0.012),
                    (s * 0.13 + i * 0.008, toe + 0.038, 0.002),
                    0.002,
                )


def export():
    root = Path.cwd()
    models = {}
    for obj, pivot in joints:
        if obj.name in ("Monarch", "Raccoon", "Otter", "Minnow", "Chickadee", "Dragonfly", "Turtle"):
            model = obj
            model.location.x = len(models) * 1.5
        else:
            obj.parent = model
        models[obj] = pivot
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Wildlife.blend"), compress=True)
    finish = bpy.data.materials.new("Plumage")
    for obj, pivot in models.items():
        bpy.ops.object.select_all(action="DESELECT")
        parts = [p for p in obj.children if p.type == "MESH"]
        for part in parts:
            part.select_set(True)
            data = part.data
            tint = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
            data.color_attributes.active_color = tint
            paint = data.materials[0].diffuse_color[:3]
            for v in data.vertices:
                v.co -= pivot
                k = 0.87 + 0.13 * v.normal.z
                tint.data[v.index].color = (*(k * c for c in paint), 1)
            data.materials[0] = finish
        obj.location = pivot
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        parts[0].name = obj.name + "Mesh"
    bpy.ops.export_scene.gltf(
        filepath=str(root / "data/wildlife.glb"),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=True,
        export_yup=True,
        export_animations=False,
    )


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    insect(True)
    mammal(True)
    mammal(False)
    minnow()
    chickadee()
    insect(False)
    turtle()
    export()
