"""Pond Blue. Millimetres, +Y facing forward, origin at Tackle.GuidePerch."""

from math import cos, sin, tau

from mathutils import Vector

from blender_parts import ball, loft, mesh, path

INK = "283348"
BLUE = "419fe4"


def mm(x, y, z):
    return Vector((x, y, z)) / 1000


def oval(name, color, center, radii, n=14):
    ball(color, *mm(*center), *mm(*radii), name, n)


def abdomen():
    # Contiguous cuticle with a narrow dark joint between blue segments.
    def ring(d, r):
        return [
            mm(
                r * cos(i * tau / 14),
                -d,
                8.9 + 0.094 * d + r * 0.86 * sin(i * tau / 14),
            )
            for i in range(14)
        ]

    loft("Waist", INK, [ring(3, 2.42), ring(6, 1.75), ring(8.3, 1.57)], True)
    for i in range(7):
        d = 7.9 + 4.52 * i
        r = 1.73 - 0.07 * i
        loft(
            "Segment",
            BLUE,
            [
                ring(d, r - 0.11),
                ring(d + 0.32, r),
                ring(d + 4.14, r - 0.05),
                ring(d + 4.33, r - 0.16),
            ],
            True,
        )
        loft("Suture", INK, [ring(d + 4.29, r - 0.14), ring(d + 4.56, r - 0.17)], True)
    loft(
        "Tip",
        INK,
        [ring(39.49, 1.14), ring(40.3, 1.23), ring(42.8, 0.99), ring(44.4, 0.28)],
        True,
    )


def wing(side, front):
    # Stations along the span, from root to rounded tip. UV.y runs from
    # trailing to leading edge on each membrane, with a broader hindwing base.
    stations = [
        (1.8, 2.5, 0.58),
        (4, 3.22, 1.26),
        (9, 4.88, 1.96),
        (15, 6.44, 2.49),
        (22, 8.07, 2.92),
        (30, 9.47, 3.24),
        (36, 10.24, 3.34),
        (40, 10.68, 3.04),
        (43, 10.99, 2.52),
        (45, 11.11, 1.9),
        (46.45, 11.22, 1.1),
        (46.98, 11.28, 0.39),
        (47.06, 11.29, 0.05),
    ]
    points, uv, faces = [], [], []
    for i, (x, mid, width) in enumerate(stations):
        if not front:
            mid = 1 - mid
            width *= 1.53 - 0.52 * x / 47
        for j in range(5):
            v = j / 4
            z = (
                (10.83 if front else 10.31)
                + 0.19 * sin(v * tau / 2)
                - 0.00041 * (x - 20) ** 2
            )
            points.append(mm(side * x, mid + width * (2 * v - 1), z))
            uv.append(((x - 1.8) / 45.26, v))
            if i and j:
                k = len(points) - 1
                faces.append((k - 6, k - 1, k, k - 5))
    data = mesh("Wing", "a5ced7", points, faces, smooth=True).data
    layer = data.uv_layers.new()
    for loop in data.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]


def legs(side):
    # Contact on the 12-sided, 5.01 mm radius brass collar. The rod runs
    # across the insect at 1.12 radians. Stagger the tarsi along its 12 mm length.
    c, s = cos(1.12), sin(1.12)
    for i, (x, near, far) in enumerate(
        [(-3.55, 9.7, 4.6), (0.1, 7.25, 1.55), (3.55, 4.42, 0.89)]
    ):
        z = near if side == 1 else far

        def toe(u):
            h = (
                5.01 - (2 - 3**0.5) * abs(u)
                if abs(u) < 2.505
                else 5.01 * (1 + 3**0.5) / 2 - abs(u)
            )
            return mm(
                c * u + s * z, s * u - c * z, h - 5 + (0.20 if abs(u) < 2.505 else 0.28)
            )

        sign = 1 if i >= 1 else -1
        shin = toe(x - 1.16 * sign) + mm(0, 0, 1.54)
        path(
            "282431",
            [
                mm(1.2 * side, 4 * i - 2, 7.6),
                mm(side * 4.88, 3.6 * i - 5.4, 4.26),
                shin,
            ],
            0.00037,
        )
        path("382931", [shin, toe(x), toe(x + 0.62 * sign)], 0.00019)


def dragonfly(joint):
    joint("Dragonfly")
    oval("Thorax", INK, (0, 1.5, 8.95), (3.64, 8.96, 3.2), 20)
    oval("Collar", "314259", (0, 7.9, 8.96), (3.17, 3.28, 2.74))
    for side in (-1, 1):
        oval("Flank", BLUE, (3.34 * side, 3.14, 8.53), (0.6, 5.07, 1.0))
        oval("Shoulder", "3c4a60", (2.19 * side, 1.4, 10.91), (1.04, 3.9, 1.04))
        oval("Wing base", "384157", (2.78 * side, 3.0, 10.84), (0.82, 1.8, 0.63))
        oval("Dorsal mark", BLUE, (1.24 * side, -5.3, 10.83), (0.74, 2.09, 0.53))
    joint("DragonflyHead", mm(0, 9.15, 9))
    oval("Face", INK, (0, 12.16, 8.95), (3.28, 2.61, 2.5))
    oval("Labrum", "345365", (0, 14.36, 8.12), (1.55, 0.76, 1.03))
    for side in (-1, 1):
        oval("Eye", "147681", (side * 2.26, 12.01, 9.42), (2.72, 2.84, 2.98), 22)
    joint("DragonflyTail", mm(0, -4, 9.35))
    abdomen()
    for side, name in [(-1, "L"), (1, "R")]:
        joint("DragonflyLeg" + name, mm(side * 1.2, 2, 7.6))
        legs(side)
        for front in (True, False):
            joint(
                ("DragonflyFore" if front else "DragonflyHind") + name,
                mm(1.8 * side, 2.5 if front else -1.5, 10.7 if front else 10.2),
            )
            wing(side, front)
