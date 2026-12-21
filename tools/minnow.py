"""Silverleaf. Millimetres in the profiles, Blender +Y towards the nose."""

from math import cos, sin, tau

from blender_parts import ball, loft, mesh


def map_surface(obj, coords):
    # Godot flips V on import. The first tile follows the body's contour,
    # the second spreads the rays of each fin. Eyes use vertex pigment only.
    data = obj.data
    uv = data.uv_layers.new()
    for loop in data.loops:
        u, v = coords[loop.vertex_index]
        uv.data[loop.index].uv = (u, 1 - v)


def fin(name, rows):
    """Each row runs from the fin root to the free edge."""
    points, coords, faces = [], [], []
    for j, (base, tip) in enumerate(rows):
        for k in range(4):
            t = k / 3
            points.append(tuple((a + (b - a) * t) / 1000 for a, b in zip(base, tip)))
            coords.append((2 + t, j / (len(rows) - 1)))
            if j and k:
                i = len(points) - 1
                faces.append((i - 5, i - 4, i, i - 1))
    map_surface(mesh(name, "dfc788", points, faces, smooth=True), coords)


def minnow():
    # Longitudinal station, half beam, crown, keel. Narrow peduncle and
    # a slightly upturned mouth. Keep the 96 mm length of the original.
    profile = [
        (41, 0.4, 1.6, 0.2),
        (40, 2.0, 2.7, -1),
        (36, 4.3, 4.9, -3.4),
        (31, 5.8, 6.8, -5.7),
        (25, 6.8, 8.3, -7.9),
        (18, 7.5, 9.6, -9.5),
        (9, 7.7, 10.2, -10),
        (0, 7.2, 9.8, -9.1),
        (-10, 6.1, 8.4, -7.1),
        (-21, 4.1, 5.9, -4.5),
        (-31, 2.4, 3.9, -2.4),
        (-36, 1.9, 3.7, -2.2),
        (-40, 1.3, 4.6, -3.3),
    ]
    rings, coords = [], []
    for y, w, top, bottom in profile:
        ring = []
        for j in range(20):
            angle = tau * j / 20
            h = (1 + sin(angle)) / 2
            ring.append(
                (w * cos(angle) / 1000, y / 1000, (bottom + h * (top - bottom)) / 1000)
            )
            coords.append((0.1 + (41 - y) / 81, h))
        rings.append(ring)
    map_surface(loft("Flank", "c3d8c5", rings, True), coords)

    fin(
        "Fork",
        [
            ((0, -36, 3.5), (0, -54.5, 13.5)),
            ((0, -37, 2.6), (0, -53.5, 10)),
            ((0, -38, 1.9), (0, -50, 5)),
            ((0, -38.5, 0.6), (0, -48.5, 0.6)),
            ((0, -38, -0.8), (0, -50, -3.6)),
            ((0, -37, -1.8), (0, -54, -9)),
            ((0, -36, -2.2), (0, -55, -11.5)),
        ],
    )
    fin(
        "Dorsal",
        [
            ((0, 6, 9), (0, -4, 17)),
            ((0, 3, 9), (0, -7, 17.7)),
            ((0, 0, 8.4), (0, -9, 16)),
            ((0, -4, 8), (0, -11, 12)),
            ((0, -7, 7), (0, -14, 8)),
        ],
    )
    fin(
        "Anal",
        [
            ((0, -9, -6), (0, -18, -12)),
            ((0, -12, -5), (0, -21, -12.5)),
            ((0, -16, -4), (0, -22, -11)),
            ((0, -18, -3), (0, -22, -5)),
        ],
    )
    for side in (-1, 1):
        fin(
            "Pectoral",
            [
                ((6 * side, 20, -2), (10 * side, 7, -2)),
                ((6 * side, 19, -2.6), (11 * side, 5, -3)),
                ((6 * side, 18, -3), (11 * side, 6, -5)),
                ((6 * side, 17, -3.5), (10 * side, 10, -7)),
                ((6 * side, 16, -4), (9 * side, 14, -6.5)),
            ],
        )
        fin(
            "Pelvic",
            [
                ((2 * side, 5, -8), (5 * side, -4, -13)),
                ((2 * side, 3, -8), (5 * side, -6, -13.4)),
                ((2 * side, 1, -8), (4 * side, -6, -12)),
                ((2 * side, -1, -8), (3 * side, -4, -9)),
            ],
        )

        def eye(name, color, x, y, z, r):
            ball(
                color,
                side * x / 1000,
                y / 1000,
                z / 1000,
                r * 0.52 / 1000,
                r / 1000,
                r / 1000,
                name,
                20 if r > 1 else 8,
            )

        eye("Iris", "c6a566", 5.62, 30.8, 1.6, 2.85)
        eye("Pupil", "171512", 6.41, 30.8, 1.6, 2.17)
        eye("Glint", "fff9e4", 7.38, 30.12, 2.45, 0.53)
