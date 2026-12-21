"""Milkweed monarch. Dimensions in mm, Blender +Y toward the head."""

from mathutils import Vector
from mathutils.geometry import interpolate_bezier

from blender_parts import ball, mesh, path

INK = "342629"
IVORY = "ffe6ae"


def mm(point):
    return Vector(point) / 1000


def oval(name, color, center, radii, segments=10):
    ball(color, *mm(center), *mm(radii), name, segments)


def wing(side, front):
    # Coordinates match the markings in monarch.svg. Each cubic runs from
    # the last endpoint through two handles to the next point on the margin.
    if front:
        root, center, baseline = (2, 4), (24, 11), 36
        contour = [
            ((11, 16), (34, 34), (52, 33)),
            ((58, 33), (60.5, 30), (58, 24)),
            ((55, 17), (48, 7), (40, 3)),
            ((29, -3), (14, -5), (2, -3)),
            ((1.8, -1), (1.8, 2), root),
        ]
    else:
        root, center, baseline = (2, 1), (23, -11), 48
        contour = [
            ((14, 1), (32, 6), (41, 0)),
            ((47, -4), (45, -12), (42, -16)),
            ((41, -19), (38, -22), (35, -22.5)),
            ((32, -25.5), (28, -26), (25, -25.3)),
            ((22, -26), (18, -24.8), (16, -22.5)),
            ((9, -19), (4, -10), (2, -4)),
            ((1.6, -2), (1.8, 0), root),
        ]
    rim = []
    start = root
    for a, b, end in contour:
        points = (Vector((*p, 0)) for p in (start, a, b, end))
        rim.extend(interpolate_bezier(*points, 10)[:-1])
        start = end
    faces, points, coords = [], [], []
    n = len(rim)

    def vertex(x, y):
        # A shallow camber. Forewings overlap the hindwings at the shoulder.
        z = (
            (10.8 if front else 10.05)
            + 0.042 * (x - 2)
            - 0.0011 * (x - 2) ** 2
            + 0.018 * y
        )
        points.append(
            mm((side * x, y, z)) if front else mm((side * x * 0.95, y * 0.92, z))
        )
        coords.append((x / 64, 1 - (baseline - y) / 80))

    vertex(*center)
    for ring in range(1, 6):
        for j, p in enumerate(rim):
            v = Vector((*center, 0)).lerp(p, ring / 5)
            vertex(v.x, v.y)
            i = len(points) - 1
            k = i + 1 if j < n - 1 else i + 1 - n
            faces.append((0, i, k) if ring == 1 else (i - n, i, k, k - n))
    data = mesh(
        "Forewing" if front else "Hindwing", "ec8024", points, faces, smooth=True
    ).data
    uv = data.uv_layers.new()
    for loop in data.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]


def monarch(joint):
    joint("Monarch")
    oval("Thorax", INK, (0, 2, 8.9), (3.25, 7.3, 3.42), 18)
    oval("Head", INK, (0, 10.7, 8.9), (3, 3.3, 2.8), 16)
    for i in range(8):
        r = 2.54 - 0.131 * i
        y, z = -4.6 - 2.35 * i, 9.2 + 0.50 * i
        oval("Abdomen", INK, (0, y, z), (r, 2.46, r), 12)
        if i != 7:
            oval("Dorsal spot", IVORY, (0, y, z + r - 0.07), (0.7, 0.41, 0.21))

    for s in (-1, 1):
        oval("Eye", "21181a", (2.12 * s, 11.72, 9.13), (1.84, 2.03, 2.12), 18)
        oval("Catchlight", "fffbea", (3.08 * s, 12.74, 10.55), (0.42, 0.40, 0.38))
        for x, y, z, r in [
            (1.7, 8.4, 10.57, 0.55),
            (2.12, 4.84, 11.1, 0.63),
            (3, 2, 9.9, 0.49),
            (1.32, 0.66, 11.91, 0.44),
            (0.94, 6.28, 11.36, 0.46),
        ]:
            oval("Speckle", IVORY, (x * s, y, z), (r, 1.26 * r, 0.72 * r))
        # The short front pair folds against the breast. Two pairs grip the brim.
        path(
            INK,
            [
                mm((s * x, y, z))
                for x, y, z in [(1.3, 6, 7), (2.1, 9, 5.2), (1.9, 11, 6)]
            ],
            0.00037,
        )

    for s in (-1, 1):
        suffix = "L" if s < 0 else "R"
        joint("MonarchFeel" + suffix, (s * 0.001, 0.011, 0.011))
        curve = interpolate_bezier(
            mm((s, 11, 11)),
            mm((s * 1.8, 14, 15)),
            mm((s * 3.6, 21, 20.3)),
            mm((s * 5.9, 26.5, 19.6)),
            12,
        )
        path(INK, curve, 0.00037)
        rod_tip = curve[-1] + (curve[-1] - curve[-2]).normalized() * 0.0015
        path(INK, [curve[-1], rod_tip], 0.00061)
        oval("Club", INK, rod_tip * 1000, (0.69, 1.1, 0.6))
        joint("MonarchLeg" + suffix, (s * 0.001, 0.002, 0.008))
        # Top of Cap_Summer at these four toe positions, in BrimPerch axes.
        for y, h, knee in [
            (-2.4, 0.75 if s < 0 else -0.19, 4.5),
            (-10, 1.64 if s < 0 else 0.87, -3),
        ]:
            path(
                INK,
                [
                    mm((s * x, j, k))
                    for x, j, k in [
                        (1, 2, 8),
                        (4.4, knee, 5.8),
                        (5.1, y + 1.45, h + 1.4),
                        (5.5, y, h + 0.27),
                    ]
                ],
                0.00043,
            )
            oval("Tarsus", INK, (s * 5.5, y, h + 0.28), (0.43, 0.64, 0.29))
        joint("Monarch" + ("Left" if s < 0 else "Right"), (s * 0.002, 0, 0.010))
        wing(s, False)
        wing(s, True)
