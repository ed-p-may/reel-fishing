"""Decks, upholstery and hardware for the powered boats. All coordinates in metres."""

from math import cos, sin, tau

from blender_parts import box, disc, loft, mesh, path, rod

alloy, black, rubber, navy, foam = "bccacf", "16232c", "26333a", "123756", "efe7d7"


def molded(color, x, y, z, width, length, height, radius, name, angle=0):
    """Round all three intersecting edges together, including their corner patches."""

    def point(i, j, k, direction):
        dx, dy, dz = direction
        a = i * (width / 2 - radius) + radius * dx
        b = j * (length / 2 - radius) + radius * dy
        c = k * (height / 2 - radius) + radius * dz
        return (x + a, y + b * cos(angle) - c * sin(angle), z + c * cos(angle) + b * sin(angle))

    # Sweep a fillet around the four corners, then lift it over the ends.
    rings = []
    for k in (-1, 1):
        for step in (3, 2, 1, 0) if k < 0 else (0, 1, 2, 3):
            pitch = step * tau / 13
            ring = []
            for quadrant, (i, j) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for seg in range(4):
                    a = (quadrant + seg / 3) * tau / 4
                    ring.append(
                        point(i, j, k, (cos(a) * cos(pitch), sin(a) * cos(pitch), k * sin(pitch)))
                    )
            rings.append(ring)
    return loft(name, color, rings, True)


def sport_hull(half, beam, deck, paint, trim, taper, floor=None):
    """Level casting surface inside a swept rub rail. Keep the deck clear of locker lids."""
    stations = [j / 40 for j in range(-40, 41)]

    def point(t, k, z):
        width = 1 - 0.09 * t * t - taper * max(t, 0) ** 3.4
        rake = 0.29 * max(0, deck - z) * max(t, 0) ** 5
        return (beam * k * width, half * t - rake, z)

    def band(name, color, section):
        ob = loft(name, color, [[point(t, k, z) for k, z in section] for t in stations], True)
        for f in list(ob.data.polygons)[:2]:
            f.use_smooth = False

    levels = [
        (0.43, -0.16),
        (0.735, 0.041),
        (0.866, 0.133),
        (0.958, deck - 0.147),
        (0.965, deck - 0.132),
        (0.993, deck - 0.06),
        (0.999, deck - 0.028),
    ]
    for i, color in enumerate([black, paint, paint, trim, paint, black]):
        (a, z), (b, h) = levels[i : i + 2]
        band("Gelcoat", color, [(-a, z), (a, z), (b, h), (-b, h)])
    for side in (-1, 1):
        for color, section in [
            (
                black,
                [
                    (0.94, -0.032),
                    (1, -0.041),
                    (1.007, 0.002),
                    (1, 0.022),
                    (0.981, 0.031),
                    (0.944, 0.029),
                    (0.94, 0.023),
                ],
            ),
            (alloy, [(1, -0.012), (1.009, -0.008), (1.009, 0.004), (1, 0.009)]),
        ]:
            band("Rub rail", color, [(side * k, deck + h) for k, h in section])
    for t in (-1, 1):
        x, y, _ = point(t, 1, deck)
        box(alloy, 0, y - t * 0.025, deck, x * 2, 0.05, 0.053, 0.009, "End trim")
    # A grid carries contact shading around pedestals and under the coaming.
    verts = [point(t, j * 0.95 / 20, deck) for t in stations for j in range(-20, 21)]
    if floor:
        # Drop the central stern panels into the engine well.
        verts = [(x, y, z - 0.086 if abs(x) < 0.26 and y < -2.424 else z) for x, y, z in verts]
    mesh(
        "Sole" if floor else "Carpet",
        floor or "626b72",
        verts,
        [(i, i + 1, i + 42, i + 41) for i in range(len(verts) - 41) if i % 41 != 40],
    )
    return point


def bucket(x, y, z, w=0.52, piping="b3a790"):
    """Vinyl with a crowned centre, piped side bolsters and exposed hinge plates."""
    molded(black, x, y, z - 0.106, w * 0.92, 0.415, 0.072, 0.026, "Seat pan")
    molded("b5a992", x, y, z - 0.057, w, 0.467, 0.087, 0.04, "Welt")
    molded(foam, x, y, z - 0.034, w * 0.79, 0.45, 0.093, 0.042, "Vinyl")
    molded("c6bba7", x, y - 0.249, z + 0.178, w, 0.094, 0.45, 0.046, "Seat shell", 0.155)
    molded(foam, x, y - 0.218, z + 0.175, w * 0.98, 0.124, 0.447, 0.06, "Bolster", 0.155)
    for i in range(3):
        molded(
            "e3d7c0",
            x,
            y - 0.135 - i * 0.017,
            z + 0.076 + i * 0.104,
            w * 0.6,
            0.059,
            0.103,
            0.029,
            "Vinyl",
            0.155,
        )
    for side in (-1, 1):
        bx = x + side * w * 0.406
        molded(foam, bx, y, z - 0.012, w * 0.196, 0.46, 0.124, 0.055, "Bolster")
        bolster = molded(
            foam, bx, y - 0.179, z + 0.17, w * 0.19, 0.152, 0.413, 0.045, "Bolster", 0.154
        )
        for v in bolster.data.vertices:
            rise = max(0, (v.co.z - z) / 0.38)
            v.co.y -= 0.036 * rise**2
            v.co.x -= side * 0.033 * rise**2
        bolster.data.update()
        rod(
            piping,
            (bx - side * w * 0.094, y - 0.188, z + 0.013),
            (bx - side * w * 0.094, y + 0.187, z + 0.013),
            0.005,
        )
        hx = x + side * w * 0.5
        box(alloy, hx, y - 0.2, z + 0.039, 0.016, 0.054, 0.217, 0.007, "Hinge", 0.29)
        for h in (-0.035, 0.108):
            yy = y - 0.186 - h * 0.3
            rod(black, (hx, yy, z + h), (hx + side * 0.012, yy, z + h), 0.011)


def locker(x, y, z, w, length, color="687178"):
    box(black if color == "687178" else "817c6e", x, y, z + 0.002, w, length, 0.006, 0.002, "Gasket")
    box(
        color,
        x,
        y,
        z + 0.005,
        w - 0.019,
        length - 0.019,
        0.007,
        0.003,
        "Carpet lid" if color == "687178" else "Locker lid",
    )
    pull = y - length * 0.34
    disc(alloy, x, pull, z + 0.008, 0.042, 0.006)
    disc(black, x, pull, z + 0.014, 0.032, 0.003)
    box(alloy, x, pull, z + 0.019, 0.049, 0.012, 0.007)
    for side in (-1, 1):
        hx = x + side * w * 0.314
        hy = y + length / 2 - 0.009
        box(alloy, hx, hy, z + 0.011, 0.069, 0.043, 0.008)
        rod(rubber, (hx - 0.034, hy, z + 0.016), (hx + 0.034, hy, z + 0.016), 0.005)


def trolling_motor():
    box(black, -0.46, 1.633, 0.503, 0.258, 0.368, 0.04, 0.016, "Tray")
    molded(rubber, -0.46, 1.63, 0.571, 0.217, 0.337, 0.115, 0.036, "Pedal", 0.18)
    for i in range(-3, 4):
        box(black, -0.46, 1.62 + i * 0.034, 0.63 + i * 0.006, 0.169, 0.016, 0.008, 0.003, "Tread")
    box(black, -0.26, 2.275, 0.519, 0.221, 0.55, 0.068, 0.018, "Mount")
    for s in (-1, 1):
        x = -0.26 + s * 0.081
        box("384048", x, 2.29, 0.584, 0.039, 0.43, 0.139, 0.018, "Bracket")
        for y in (2.12, 2.45):
            rod(alloy, (x, y, 0.586), (x + s * 0.027, y, 0.586), 0.024)
        rod(alloy, (x, 2.33, 0.624), (-0.24 + s * 0.044, 2.82, 0.608), 0.022)
    rod(black, (-0.26, 2.14, 0.59), (-0.24, 2.82, 0.59), 0.041)
    rod(alloy, (-0.24, 2.82, -0.36), (-0.24, 2.82, 0.94), 0.024)
    for h in (0.523, 0.683, 0.816):
        disc(black, -0.24, 2.82, h, 0.047, 0.063)
    molded(black, -0.24, 2.82, 0.94, 0.168, 0.311, 0.148, 0.072, "Control head")
    molded("46505a", -0.24, 2.82, 0.992, 0.155, 0.283, 0.063, 0.029, "Cover")
    box("dba452", -0.24, 2.938, 1.019, 0.063, 0.032, 0.012)
    rod(black, (-0.24, 2.69, -0.333), (-0.24, 2.97, -0.333), 0.062)
    # Flexible helical control lead between the bracket and steering head.
    points = []
    for j in range(161):
        t = j / 160
        a = 20 * tau * t
        points.append(
            (
                -0.33 + 0.09 * t + 0.021 * cos(a),
                2.1 + 0.61 * t * t + 0.022 * (1 - t) * sin(a),
                0.643 + 0.294 * t + 0.241 * sin(3.24 * t) + 0.022 * t * sin(a),
            )
        )
    path(rubber, points, 0.008)
    path(
        black,
        [(-0.46, 1.79, 0.55), (-0.453, 1.916, 0.51), (-0.386, 1.986, 0.51), (-0.31, 2.036, 0.536)],
        0.013,
    )
