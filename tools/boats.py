"""From the project root run Blender -b --factory-startup --python-exit-code 1 --python tools/boats.py.
Metres. Bow along Blender +Y, water at zero, player at station zero.
The editable file keeps individual fittings. Join by finish for the runtime export.
"""

from pathlib import Path
from math import sin, cos, tau, copysign
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rowboat
from powerboats import bucket, locker, molded, sport_hull, trolling_motor
from blender_parts import box, disc, group, loft, mesh, path, rod

root = Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
cream, black, rubber, alloy = "fff1ce", "16232c", "26333a", "bccacf"
brass = "eebb65"
navy, red, silver, foam = "123756", "c62c22", "e2e6db", "efe7d7"
deck = "53616a"
crafts = []


def begin(name):
    global parent
    parent = group(name)
    parent.location.x = 3.6 * len(crafts)
    crafts.append(parent)


def cleat(x, y, z):
    for d in [-0.035, 0.035]:
        rod(alloy, (x, y + d, z), (x, y + d, z + 0.035), 0.011)
    rod(alloy, (x, y - 0.084, z + 0.034), (x, y + 0.084, z + 0.034), 0.012)


def outboard(y, z, scale, tiller=True):
    """Stack rounded cowling sections around a tapered leg and transom bracket."""

    def point(x, d, h):
        return x * scale, y + d * scale, z + h * scale

    def corner(value):
        return copysign(abs(value) ** 0.58, value)

    def casing(color, rings, name):
        part = loft(
            name,
            color,
            [
                [
                    point(w * corner(cos(a)), d + length * corner(sin(a)), h)
                    for a in (tau * i / 40 for i in range(40))
                ]
                for h, d, w, length in rings
            ],
            True,
        )
        # Keep the caps flat without pinching the sides.
        for face in list(part.data.polygons)[:2]:
            face.use_smooth = False

    box("303941", *point(0, -0.13, -0.08), 0.24 * scale, 0.26 * scale, 0.17 * scale, 0.03, "Swivel")
    if tiller:
        rod(rubber, point(0.11, 0, 0.049), point(0.23, 0.48, 0.148), 0.023 * scale, 12, "Tiller")
        rod(black, point(0.23, 0.48, 0.148), point(0.267, 0.63, 0.181), 0.033 * scale, 12, "Grip")
    casing(
        "192128",
        [
            (-0.91, -0.32, 0.043, 0.11),
            (-0.6, -0.31, 0.065, 0.135),
            (-0.21, -0.27, 0.093, 0.16),
            (-0.08, -0.27, 0.14, 0.19),
        ],
        "Leg",
    )
    casing(black, [(-0.65, -0.34, 0.158, 0.24), (-0.63, -0.34, 0.158, 0.24)], "Plate")
    rod(black, point(0, -0.12, -0.76), point(0, -0.53, -0.76), 0.066 * scale, 16)
    for a in (0, tau / 3, 2 * tau / 3):
        rod(
            black,
            point(0, -0.48, -0.76),
            point(0.147 * cos(a), -0.53, -0.76 + 0.147 * sin(a)),
            0.033 * scale,
        )
    casing(
        "303941",
        [
            (-0.38, -0.28, 0.092, 0.166),
            (-0.35, -0.28, 0.105, 0.181),
            (-0.21, -0.27, 0.122, 0.2),
            (-0.11, -0.27, 0.154, 0.208),
        ],
        "Lower housing",
    )
    casing(rubber, [(-0.395, -0.29, 0.129, 0.226), (-0.373, -0.29, 0.13, 0.226)], "Spray plate")
    casing("27333b", [(-1.01, -0.36, 0.009, 0.034), (-0.8, -0.3, 0.015, 0.112)], "Skeg")
    sections = [
        (-0.14, -0.28, 0.137, 0.205),
        (-0.07, -0.28, 0.195, 0.268),
        (0.053, -0.29, 0.218, 0.316),
        (0.075, -0.29, 0.223, 0.321),
        (0.11, -0.29, 0.226, 0.324),
        (0.14, -0.29, 0.227, 0.325),
        (0.29, -0.26, 0.206, 0.286),
        (0.335, -0.235, 0.177, 0.247),
        (0.35, -0.226, 0.138, 0.211),
    ]
    sections = [(h, d, w * 0.91, length * 0.92) for h, d, w, length in sections]
    for j, color in enumerate(
        ("202933", "202933", rubber, "2f3941", "ad2521", "303941", "37414a", "404b56")
    ):
        casing(color, sections[j : j + 2], "Cowl")
    for side in (-1, 1):
        x = side * 0.108
        box(
            rubber, *point(x, -0.045, -0.025), 0.06 * scale, 0.15 * scale, 0.26 * scale, 0.012, "Clamp"
        )
        rod(alloy, point(x, 0.1, -0.04), point(x, -0.16, -0.04), 0.015 * scale)
        rod(black, point(x, 0.105, -0.1), point(x, 0.105, 0.02), 0.015 * scale)
        for j in range(4):
            box(
                black,
                *point(side * (0.21 - j * 0.005), -0.29, 0.25 + j * 0.018),
                0.016 * scale,
                0.14 * scale,
                0.009 * scale,
                0.002,
                "Louvre",
            )
    # Cable boot at the bracket. The tank line is routed by the hull.
    rod(rubber, point(0, -0.18, 0.09), point(0.1, 0.04, 0.07), 0.024 * scale)


def console(x, y, z, w):
    molded(navy, x, y, z + 0.245, w, 0.39, 0.49, 0.069, "Helm")
    molded(cream, x, y, z + 0.455, w + 0.04, 0.426, 0.116, 0.022, "Dash")
    molded("c3ae84", x, y, z + 0.407, w + 0.054, 0.434, 0.019, 0.008, "Dash lip")
    molded(black, x, y - 0.218, z + 0.418, w * 0.87, 0.046, 0.16, 0.02, "Instruments")
    for i in [-1, 0, 1]:
        rod(
            alloy,
            (x + i * 0.132, y - 0.236, z + 0.43),
            (x + i * 0.132, y - 0.256, z + 0.43),
            0.053,
            16,
        )
        rod(
            black,
            (x + i * 0.132, y - 0.256, z + 0.43),
            (x + i * 0.132, y - 0.263, z + 0.43),
            0.045,
            16,
        )
        rod(
            cream,
            (x + i * 0.132, y - 0.265, z + 0.43),
            (x + i * 0.132 + 0.015, y - 0.265, z + 0.46),
            0.003,
        )
    wheel(x, y, z)


def wheel(x, y, z):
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
def utility_shell(half, beam, rim, c, accent):
    def point(t, side, scale, h):
        t = max(-1, min(1, t))
        width = 1 - 0.09 * t * t - 0.84 * max(t, 0) ** 3.4
        sheer = 0.086 * abs(t) ** 3 * (0.55 if t < 0 else 1)
        return (side * width * beam * scale, half * t * (0.91 + 0.09 * scale), h + sheer)

    samples = [i / 16 for i in range(-16, 17)]

    def band(color, a, b, name):
        loft(
            name,
            color,
            [
                [point(t, s, k, h) for s, k, h in [(-1, *a), (1, *a), (1, *b), (-1, *b)]]
                for t in samples
            ],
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
    for i, color in enumerate([c, c, accent, c, alloy]):
        a, b = levels[i : i + 2]
        for s in (-1, 1):
            loft(
                "Strake",
                color,
                [
                    [point(t, s, k, h) for k, h in [a, b, (b[0] - 0.049, b[1]), (a[0] - 0.049, a[1])]]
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
    return point


def kayak():
    begin("Kayak")
    samples = [i / 32 for i in range(-32, 33)]

    def p(t, k, h):
        width = 0.002 + 0.42 * (1 - abs(t) ** 2.15) ** 0.84
        return (k * width, 1.66 * t - t**5 * max(0, 0.26 - h) ** 2, h + 0.086 * abs(t) ** 3)

    def band(name, color, section, stations=samples):
        part = loft(name, color, [[p(t, k, h) for k, h in section] for t in stations], True)
        for face in list(part.data.polygons)[:2]:
            face.use_smooth = False

    band(
        "Keel",
        rubber,
        [
            (-0.48, -0.145),
            (0.48, -0.145),
            (0.68, -0.037),
            (0.78, 0.054),
            (-0.78, 0.054),
            (-0.68, -0.037),
        ],
    )
    band(
        "Polyethylene",
        "ed711c",
        [
            (-0.78, 0.054),
            (0.78, 0.054),
            (0.864, 0.092),
            (0.955, 0.18),
            (0.992, 0.214),
            (1, 0.239),
            (0.985, 0.253),
            (0.94, 0.261),
            (0.58, 0.261),
            (0.53, 0.238),
            (0.45, 0.228),
            (0, 0.228),
            (-0.45, 0.228),
            (-0.53, 0.238),
            (-0.58, 0.261),
            (-0.94, 0.261),
            (-0.985, 0.253),
            (-1, 0.239),
            (-0.992, 0.214),
            (-0.955, 0.18),
            (-0.864, 0.092),
        ],
    )
    for s in (-1, 1):
        band(
            "End guard",
            rubber,
            [
                (-1.015, 0.284),
                (-1.015, 0.298),
                (-0.88, 0.306),
                (0.88, 0.306),
                (1.015, 0.298),
                (1.015, 0.284),
            ],
            [s * t for t in (0.977, 0.988, 0.995, 1)],
        )
        band(
            "Rub strip",
            rubber,
            [
                (s * k, h)
                for k, h in [
                    (0.943, 0.178),
                    (0.965, 0.178),
                    (0.976, 0.183),
                    (0.969, 0.189),
                    (0.945, 0.189),
                ]
            ],
        )
        band(
            "Molded lip",
            "fa8229",
            [
                (s * k, h)
                for k, h in [
                    (0.58, 0.26),
                    (0.655, 0.278),
                    (0.697, 0.292),
                    (0.93, 0.292),
                    (0.976, 0.276),
                    (0.979, 0.251),
                    (0.58, 0.244),
                ]
            ],
        )
        band(
            "Track",
            black,
            [
                (s * k, h)
                for k, h in [
                    (0.762, 0.29),
                    (0.762, 0.301),
                    (0.776, 0.307),
                    (0.846, 0.307),
                    (0.86, 0.3),
                    (0.86, 0.29),
                ]
            ],
            samples,
        )
        band(
            "Track groove",
            rubber,
            [(s * k, h) for k, h in [(0.789, 0.306), (0.789, 0.309), (0.835, 0.309), (0.835, 0.306)]],
            samples[4:-4],
        )
        for t in (-0.86, -0.66, -0.25, 0.25, 0.66, 0.86):
            disc(alloy, *p(t, 0.811 * s, 0.308), 0.006, 0.003)
        for d in (-1, 1):
            disc(black, s * 0.284, d * 0.451, 0.275, 0.038, 0.024)
            disc(rubber, s * 0.284, d * 0.451, 0.299, 0.027, 0.006)
        # Seat tubes rise from the molded foot mounts. Rear straps brace the backrest.
        x = s * 0.233
        for y in (-0.228, 0.216):
            box(black, x, y, 0.258, 0.058, 0.083, 0.066, 0.009, "Foot mount")
        path(
            alloy,
            [
                (x, 0.216, 0.282),
                (x, 0.17, 0.332),
                (x, -0.174, 0.332),
                (x, -0.215, 0.374),
                (x, -0.288, 0.709),
            ],
            0.013,
        )
        rod(alloy, (x, -0.228, 0.279), (x, -0.17, 0.332), 0.013)
        rod(rubber, (x, 0.189, 0.329), (x, -0.26, 0.61), 0.012)
        disc(black, x, -0.293, 0.708, 0.015, 0.009)
        for j in (-1, 1):
            disc(black, 0.046 * j, 1.493 * s, 0.292, 0.017, 0.052)
        path(
            rubber,
            [(-0.046, 1.493 * s, 0.341), (0, 1.60 * s, 0.377), (0.046, 1.493 * s, 0.341)],
            0.012,
        )
        rod(black, (-0.048, 1.49 * s, 0.35), (0.048, 1.49 * s, 0.35), 0.017)
        d = 0.679 * s
        box("be5119", 0, d, 0.257, 0.457, 0.56, 0.076, 0.022, "Molded well")
        box(black, 0, d, 0.296, 0.429, 0.536, 0.022, 0.01, "Gasket")
        for x in (-0.103, 0.103):
            box(deck, x, d, 0.307, 0.193, 0.513, 0.014, 0.005, "Traction")
            for j in range(-3, 4):
                box(rubber, x, d + 0.069 * j, 0.315, 0.159, 0.014, 0.006, 0.002, "Tread")
        y = s * 1.136
        disc("be5119", 0, y, 0.279, 0.174, 0.034)
        disc(black, 0, y, 0.308, 0.16, 0.029)
        disc(deck, 0, y, 0.337, 0.144, 0.009)
        disc(rubber, 0, y, 0.346, 0.133, 0.004)
        box(black, 0, y, 0.356, 0.15, 0.027, 0.013, 0.006, "Latch")
        for j in (-1, 1):
            a = p(0.569 * s, 0.809 * j, 0.316)
            b = p(0.796 * s, -0.809 * j, 0.316)
            for x, yy, h in (a, b):
                disc(black, x, yy, h - 0.01, 0.014, 0.016)
            path(
                black,
                [
                    a,
                    (0.067 * j, y - 0.084 * s, 0.356),
                    (0, y, 0.369),
                    (-0.052 * j, y + 0.071 * s, 0.355),
                    b,
                ],
                0.005,
            )
    for j in (-1, 1):
        for v in range(3):
            box("b74d1d", j * (0.048 + 0.052 * v), 0, 0.236, 0.033, 0.638, 0.023, 0.01, "Channel")
    box(black, 0, 0, 0.332, 0.47, 0.42, 0.034, 0.014, "Sling")
    for j in range(-3, 4):
        box(rubber, j * 0.061, 0, 0.349 + j * j * 0.001, 0.06, 0.408, 0.022, 0.01, "Padding")
    box(rubber, 0, -0.244, 0.53, 0.441, 0.027, 0.36, 0.012, "Mesh seat", 0.217)
    for j in range(-3, 4):
        box(
            deck, 0, -0.229 - 0.01 * j, 0.532 + 0.046 * j, 0.409, 0.018, 0.037, 0.009, "Binding", 0.217
        )
        box(
            "3e484c",
            0,
            -0.263 - 0.01 * j,
            0.527 + 0.046 * j,
            0.442,
            0.015,
            0.024,
            0.006,
            "Binding",
            0.217,
        )
    rod(black, (-0.226, -0.283, 0.7), (0.226, -0.283, 0.7), 0.016)


def canoe():
    begin("Canoe")
    half = 2.24
    stations = [i / 40 for i in range(-40, 41)]

    def point(t, scale, h):
        width = 0.009 + 0.455 * (1 - abs(t) ** 1.85) ** 0.84
        # Rocker and rake turn the ends under the decks.
        rake = 0.23 * max(0, 1 - h / 0.421) ** 2
        return (width * scale, t * half - t**5 * rake, h + 0.14 * abs(t) ** 3)

    def strip(name, color, section, ts=stations):
        return loft(name, color, [[point(t, scale, h) for scale, h in section] for t in ts])

    strip(
        "Keel",
        black,
        [
            (-0.37, -0.115),
            (0.37, -0.115),
            (0.58, -0.055),
            (0.71, 0.035),
            (-0.71, 0.035),
            (-0.58, -0.055),
        ],
    )
    strip("Liner", "928777", [(-0.71, 0.03), (0.71, 0.03), (0.7, 0.055), (-0.7, 0.055)])
    sections = [
        (0.71, 0.035),
        (0.82, 0.106),
        (0.925, 0.201),
        (0.982, 0.31),
        (0.992, 0.352),
        (0.994, 0.36),
        (1, 0.423),
    ]
    for s in (-1, 1):
        for i, ((a, low), (b, high)) in enumerate(zip(sections, sections[1:])):
            strip(
                "Canoe skin",
                "c69751" if i == 4 else "972029",
                [(s * a, low), (s * b, high), (s * (b - 0.02), high), (s * (a - 0.02), low)],
            )
        liner = [(k - 0.02, h) for k, h in sections] + [(k - 0.037, h) for k, h in reversed(sections)]
        loft("Liner", "a79a87", [[point(t, s * k, h) for k, h in liner] for t in stations], True)
        strip(
            "Gunwale",
            rowboat.ASH,
            [
                (s * k, h)
                for k, h in [
                    (0.914, 0.414),
                    (1.023, 0.414),
                    (1.023, 0.442),
                    (1.011, 0.448),
                    (0.925, 0.448),
                    (0.914, 0.443),
                ]
            ],
        )
        for t in (-0.9, -0.83, -0.54, 0.5, 0.82, 0.91):
            # Short tapered rub marks along the loaded edge.
            mesh(
                "Rub",
                "c78261",
                [
                    point(t + d, s * k, h)
                    for d, k, h in [
                        (-0.018, 1.003, 0.407),
                        (0, 1.003, 0.401),
                        (0.03, 1.003, 0.407),
                        (0.005, 1.003, 0.409),
                    ]
                ],
                [(0, 1, 2, 3)],
            )
        for i in range(-6, 7):
            t = i / 8
            loft(
                "Frame",
                rowboat.HONEY,
                [
                    [
                        point(t + dy, s * (k - dk), h + dz)
                        for dy, dk, dz in [
                            (-0.006, 0.036, 0),
                            (0.006, 0.036, 0),
                            (0.006, 0.079, 0.006),
                            (-0.006, 0.079, 0.006),
                        ]
                    ]
                    for k, h in [(0.036, 0.054), (0.703, 0.054), *sections[1:]]
                ],
            )
            disc(alloy, *point(t, s * 0.974, 0.447), 0.005, 0.002)
        ts = [s * t for t in stations if t >= 0.8]
        strip(
            "End deck",
            rowboat.HONEY,
            [(-0.94, 0.418), (0.94, 0.418), (0.94, 0.444), (-0.94, 0.444)],
            ts,
        )
        loft(
            "Stem",
            "86212a",
            [
                [
                    point(s * t, k, h)
                    for k, t in [(-0.87, 0.992), (-1, 1), (0, 1), (1, 1), (0.87, 0.992)]
                ]
                for _, h in sections
            ],
        )
        cleat(*point(s * 0.854, 0, 0.444))
        y = s * half * 0.51
        box(rowboat.ASH, 0, y, 0.407, point(0.51, 0.94, 0)[0] * 2, 0.069, 0.039, 0.012, "Thwart")
        box(rowboat.HONEY, 0, s * 0.158, 0.393, 0.883, 0.046, 0.045, 0.007, "Thwart")
        box(rowboat.ASH, s * 0.254, 0, 0.394, 0.038, 0.31, 0.041, 0.006, "Seat stile")
        for y in (-0.158, 0.158):
            disc(brass, s * 0.407, y, 0.415, 0.007, 0.003)

    # Each strap alternates over and under its neighbour.
    for across, count, length in [(True, 4, 0.271), (False, 6, 0.18)]:
        for i in range(-count, count + 1):
            rings = []
            for j in range(-8, 9):
                h = 0.419 + (0.0023 if across else -0.0023) * (-1) ** (i + j)
                along = max(-length, min(length, j * 0.036)) if abs(j) < 8 else length * j / 8
                if rings and abs(along) == length and abs(j) < 8:
                    continue
                rings.append(
                    [
                        ((along, i * 0.036 + d, h + z) if across else (i * 0.036 + d, along, h + z))
                        for d, z in [
                            (-0.016, -0.001),
                            (0.016, -0.001),
                            (0.016, 0.001),
                            (-0.016, 0.001),
                        ]
                    ]
                )
            loft("Webbing", rubber if across else black, rings)
    rowboat.prepare_wood(parent, root / "data/materials/ash.webp")


def utility():
    half = 2.12
    begin("Utility")
    p = utility_shell(half, 0.754, 0.45, "426587", "436487")
    stations = [i / 32 for i in range(-32, 33)]
    loft(
        "Sole",
        deck,
        [
            [
                p(t, side, k, h)
                for side, k, h in [
                    (-1, 0.72, 0.042),
                    (1, 0.72, 0.042),
                    (1, 0.72, 0.06),
                    (-1, 0.72, 0.06),
                ]
            ]
            for t in stations
        ],
    )
    for side in (-1, 1):
        loft(
            "Rolled rail",
            alloy,
            [
                [
                    p(t, side, k, h)
                    for k, h in [
                        (0.933, 0.432),
                        (1.008, 0.432),
                        (1.008, 0.46),
                        (1, 0.47),
                        (0.941, 0.47),
                        (0.933, 0.46),
                    ]
                ]
                for t in stations
            ],
        )
        for color, k, h in [(alloy, 0.84, 0.12), ("41607b", 0.908, 0.221)]:
            loft(
                "Pressed chine",
                color,
                [
                    [
                        p(t, side, k + dk, h + dh)
                        for dk, dh in [
                            (-0.015, -0.009),
                            (0.008, -0.009),
                            (0.014, 0),
                            (0.008, 0.009),
                            (-0.015, 0.009),
                        ]
                    ]
                    for t in stations
                ],
            )
        for t in stations[2:-2:2]:
            x, y, z = p(t, side, 0.98, 0.344)
            rod(alloy, (x, y, z), (x + side * 0.006, y, z), 0.004, 6, "Rivet")
        for i in range(-6, 7):
            t = i * 0.134
            loft(
                "Stamped rib",
                alloy,
                [
                    [
                        p(t + dy / half, side, k - dk, h + dz)
                        for dy, dk, dz in [
                            (-0.018, 0, 0),
                            (0.018, 0, 0),
                            (0.018, 0.03, 0.01),
                            (-0.018, 0.03, 0.01),
                        ]
                    ]
                    for k, h in [
                        (0, 0.058),
                        (0.67, 0.058),
                        (0.79, 0.123),
                        (0.92, 0.325),
                        (0.949, 0.441),
                    ]
                ],
            )
        x = side * 0.713
        box(alloy, x, -0.34, 0.449, 0.086, 0.14, 0.022, 0.008, "Socket")
        rod(brass, (x, -0.34, 0.45), (x, -0.34, 0.56), 0.014)
        path(
            brass,
            [
                (x + d, -0.34, h)
                for d, h in [(-0.04, 0.637), (-0.04, 0.57), (0, 0.553), (0.04, 0.57), (0.04, 0.637)]
            ],
            0.009,
        )
        loft(
            "Gusset",
            alloy,
            [
                [(side * x, y, h) for x, y in [(0.49, -2.11), (0.69, -2.11), (0.69, -1.9)]]
                for h in (0.48, 0.497)
            ],
        )
    for t in (-0.51, 0, 0.51):
        for j in (-1, 0, 1):
            y = t * half + 0.104 * j
            width = 2 * min(p((y + d) / half, 1, 0.925, 0)[0] for d in (-0.052, 0.052))
            loft(
                "Thwart",
                rowboat.ASH if j else rowboat.HONEY,
                [
                    [
                        (x, y + d, h)
                        for d, h in [
                            (-0.051, 0.356),
                            (0.051, 0.356),
                            (0.051, 0.396),
                            (0.047, 0.4),
                            (-0.047, 0.4),
                            (-0.051, 0.396),
                        ]
                    ]
                    for x in (
                        -width / 2,
                        -0.51,
                        -0.45,
                        -0.42,
                        -0.39,
                        -0.21,
                        0,
                        0.21,
                        0.39,
                        0.42,
                        0.45,
                        0.51,
                        width / 2,
                    )
                ],
            )
            for side in (-1, 1):
                disc(brass, side * (width / 2 - 0.045), y, 0.399, 0.006, 0.003)
                box(alloy, side * (width / 2 - 0.014), y, 0.337, 0.056, 0.1, 0.04, 0.004, "Bracket")
    for t in (-0.85, 0.85):
        h = p(t, 1, 1, 0.45)[2]
        box(deck, 0, t * half, h, p(t, 1, 0.87, 0)[0] * 2, 0.12, 0.03)
        cleat(0, t * half, h + 0.015)
    outboard(-half, 0.48, 0.88)
    # Lead a loop past the end of the cross-brace and back up to the fuel cap.
    path(
        rubber,
        [
            (0.088, -2.085, 0.542),
            (0.15, -2.03, 0.51),
            (0.22, -2, 0.394),
            (0.25, -1.972, 0.221),
            (0.225, -1.95, 0.14),
            (0.145, -1.93, 0.103),
            (0.059, -1.9, 0.111),
            (0.034, -1.856, 0.17),
            (0.033, -1.84, 0.25),
            (0.062, -1.817, 0.311),
            (0.12, -1.79, 0.345),
            (0.184, -1.732, 0.349),
            (0.19, -1.59, 0.313),
        ],
        0.011,
    )
    disc(alloy, 0.19, -1.59, 0.297, 0.017, 0.023)
    box("ae241d", 0.24, -1.48, 0.19, 0.36, 0.46, 0.22, 0.04, "Fuel")
    disc(black, 0.33, -1.58, 0.3, 0.041, 0.03)
    box(red, 0.19, -1.45, 0.313, 0.044, 0.176, 0.035, 0.014, "Tank grip")
    box(black, 0.24, -1.41, 0.302, 0.362, 0.028, 0.009, 0.002, "Strap")
    rowboat.prepare_wood(parent, root / "data/materials/ash.webp")


begin("Row")
rowboat.build(cleat)
rowboat.prepare_wood(parent, root / "data/materials/ash.webp")
utility()
canoe()
kayak()

begin("Bass")
p = sport_hull(2.69, 1.045, 0.485, "aa2232", alloy, 0.64)
for s in (-1, 1):
    bucket(s * 0.39, -1.17, 0.817)
    box(black, s * 0.39, -1.17, 0.59, 0.452, 0.422, 0.21, 0.025, "Seat base")
    box(rubber, s * 0.39, -1.17, 0.666, 0.463, 0.433, 0.019, 0.007, "Seat rim")
    locker(s * 0.39, -1.99, 0.485, 0.682, 0.74)
    locker(s * 0.39, 0.37, 0.485, 0.73, 1.36)
    cleat(s * 0.92, -1.55, 0.485)
    cleat(s * 0.835, 1.55, 0.485)
locker(0, 1.239, 0.485, 1.312, 0.312)
locker(0.155, 1.682, 0.485, 0.819, 0.476)
locker(0.164, 2.164, 0.485, 0.503, 0.37)
console(0.68, -0.475, 0.485, 0.48)
molded(rubber, 0.68, -0.475, 0.502, 0.528, 0.421, 0.046, 0.018, "Plinth")
rod(black, (0.68, -0.795, 0.745), (0.68, -0.898, 0.745), 0.053)
molded(alloy, 0.68, -0.475, 0.856, 0.491, 0.39, 0.021, 0.009, "Dash trim")
rod(alloy, (0.68, -0.898, 0.745), (0.68, -0.906, 0.745), 0.039)
trolling_motor()

begin("Dual")
p = sport_hull(2.91, 1.18, 0.514, navy, brass, 0.84, cream)
outboard(-2.91, 0.596, 1.38, False)
for s in (-1, 1):
    for c, section in [
        (
            cream,
            [
                (0.87, 0.492),
                (0.87, 0.56),
                (0.885, 0.588),
                (0.91, 0.602),
                (0.978, 0.602),
                (0.998, 0.584),
                (1, 0.551),
                (1, 0.529),
            ],
        ),
        (silver, [(0.803, 0.085), (0.821, 0.085), (0.85, 0.106), (0.822, 0.106)]),
    ]:
        loft("Sheer", c, [[p(i / 40, s * k, h) for k, h in section] for i in range(-40, 41)], True)
    x = s * 0.505
    bucket(x, -1.91, 0.859, 0.824, navy)
    molded(navy, x, -1.91, 0.619, 0.803, 0.49, 0.215, 0.038, "Seat base")
    molded(alloy, x, -1.91, 0.538, 0.828, 0.511, 0.021, 0.009, "Shoe")
    locker(s * 0.621, -2.531, 0.514, 0.522, 0.48, cream)
    cleat(s * 0.953, -2.57, 0.602)
    path(
        black,
        [
            (s * 0.144, -3.127, 0.673),
            (s * 0.23, -2.99, 0.699),
            (s * 0.253, -2.812, 0.663),
            (s * 0.246, -2.67, 0.525),
        ],
        0.023,
    )
    disc(rubber, s * 0.246, -2.67, 0.483, 0.059, 0.056)
    x = s * 0.62
    pod = molded(cream, x, 0.848, 0.75, 0.803, 0.472, 0.503, 0.088, "Console")
    for v in pod.data.vertices:
        rise = v.co.z - 1
        v.co.x += rise * (v.co.x - x) * 0.61
        v.co.y += rise * (v.co.y - 0.76) * 0.65
    pod.data.update()
    molded(navy, x, 0.835, 1.009, 0.823, 0.497, 0.152, 0.067, "Dash")
    molded(cream, x, 1.02, 0.966, 0.797, 0.165, 0.143, 0.067, "Brow")
    molded(alloy, x, 0.863, 0.529, 0.587, 0.416, 0.033, 0.014, "Foot")
    molded(navy, x, 0.733, 0.939, 0.756, 0.277, 0.055, 0.027, "Dash seal")
    molded("7b5742", x, 0.623, 0.847, 0.579, 0.048, 0.215, 0.022, "Bezel")
    molded(black, x, 0.601, 0.852, 0.539, 0.022, 0.178, 0.01, "Recess")
    molded(cream, s * 0.956, 0.845, 0.709, 0.309, 0.46, 0.448, 0.061, "Wing support")
    molded(navy, s * 0.954, 0.842, 0.974, 0.239, 0.431, 0.138, 0.064, "Return")
    molded(black, x, 0.603, 1.011, 0.559, 0.047, 0.115, 0.021, "Instruments")
    if s < 0:
        molded("33495a", x, 0.576, 1.011, 0.513, 0.019, 0.093, 0.008, "Glove box")
        rod(alloy, (x - 0.093, 0.563, 1.011), (x + 0.093, 0.563, 1.011), 0.009)
    for j in (-1, 0, 1) if s > 0 else ():
        xx = x + j * 0.144
        rod(alloy, (xx, 0.612, 1.009), (xx, 0.573, 1.009), 0.048, 20)
        rod(black, (xx, 0.573, 1.009), (xx, 0.569, 1.009), 0.041, 20)
        rod(foam, (xx, 0.564, 1.009), (xx + 0.021 * j, 0.564, 1.041), 0.005)
    a, b, d = (s * 0.239, 0.954, 1.081), (s * 0.953, 0.882, 1.073), (s * 1.073, 0.259, 0.639)
    e, f = (s * 0.25, 1.126, 1.46), (s * 0.888, 1.037, 1.416)
    mesh("Screen", "497787", [a, b, d, e, f], [(0, 1, 4, 3), (1, 2, 4)])
    molded(navy, s * 1.073, 0.259, 0.617, 0.083, 0.157, 0.049, 0.017, "Screen foot")
    molded(navy, s * 0.605, 0.916, 1.071, 0.768, 0.189, 0.049, 0.017, "Sill")
    path(rubber, [d, b, a], 0.024)
    path(alloy, [a, e, f, d], 0.019)
    rod(alloy, b, f, 0.014)
    molded(cream, s * 1.016, 0.849, 0.589, 0.212, 0.732, 0.136, 0.065, "Fairing")
    rod(alloy, (s * 1.065, 0.545, 0.647), b, 0.015)
    molded(cream, s * 0.391, 1.705, 0.554, 0.446, 0.791, 0.093, 0.041, "Cushion base")
    molded(foam, s * 0.391, 1.705, 0.628, 0.414, 0.771, 0.154, 0.071, "Bow cushion")
    for j in (-1, 0, 1):
        molded("e3d7c0", s * 0.391, 1.705 + 0.205 * j, 0.693, 0.316, 0.201, 0.067, 0.032, "Vinyl")
    rail = [
        (s * 0.761, 1.295, 0.519),
        (s * 0.697, 1.32, 0.765),
        (s * 0.446, 2.22, 0.77),
        (s * 0.39, 2.32, 0.529),
    ]
    path(alloy, rail, 0.021)
    for xx, yy, _ in (rail[0], rail[-1]):
        disc(alloy, xx, yy, 0.514, 0.051, 0.026)
    cleat(s * 0.97, 1.55, 0.602)
    molded(navy, s * 0.803, -0.994, 0.524, 0.253, 1.41, 0.024, 0.01, "Grip mat")
    for j in range(17):
        box("445976", s * 0.803, -1.637 + j * 0.08, 0.537, 0.226, 0.067, 0.008, 0.003, "Tread")
    box(alloy, s * 0.081, -0.31, 0.519, 0.028, 0.896, 0.01, 0.004, "Seat slide")
    molded(cream, s * 0.298, -2.623, 0.516, 0.058, 0.531, 0.033, 0.016, "Well flange")
molded(cream, 0, -2.383, 0.516, 0.614, 0.068, 0.033, 0.016, "Well flange")
molded("696655", 0, -2.637, 0.437, 0.413, 0.404, 0.016, 0.006, "Splash well")
molded(cream, 0, 2.818, 0.552, 0.275, 0.164, 0.104, 0.042, "Stem")
molded(cream, 0, -2.884, 0.553, 2.122, 0.059, 0.088, 0.025, "Transom cap")
# Leave the central pedestal track exposed.
for s in (-1, 1):
    molded(navy, s * 0.38, -0.509, 0.516, 0.639, 2.36, 0.007, 0.003, "Binding")
    verts = [
        (s * (0.079 + i * 0.0332), -1.672 + j * 0.0581, 0.521) for j in range(41) for i in range(19)
    ]
    mesh(
        "Carpet mat", "999d9f", verts, [(i, i + 1, i + 20, i + 19) for i in range(760) if i % 19 != 18]
    )
    for y in (-1.58, 0.435):
        disc(alloy, s * 0.601, y, 0.521, 0.017, 0.006)
# Keep the display fixed to the starboard console while the seat slides.
molded(black, 0.548, 0.572, 0.846, 0.374, 0.079, 0.211, 0.033, "Helm display")
box("357d91", 0.531, 0.528, 0.846, 0.293, 0.014, 0.155, 0.005, "Chart")
for j in range(4):
    rod(alloy, (0.705, 0.535, 0.79 + j * 0.037), (0.705, 0.526, 0.79 + j * 0.037), 0.009)
hull_parts = set(parent.children)
bucket(0, 0, 0.939, 0.49, navy)
rod(alloy, (0, 0, 0.531), (0, 0, 0.872), 0.055, 20)
disc(black, 0, 0, 0.523, 0.141, 0.023)
disc(alloy, 0, 0, 0.546, 0.119, 0.016)
disc(black, 0, 0, 0.752, 0.077, 0.046)
seat_parts = set(parent.children) - hull_parts
rod(rubber, (0.14, 0.416, 1.27), (0.14, 0.492, 1.27), 0.052)
rod(alloy, (0.14, 0.41, 1.27), (0.14, 0.416, 1.27), 0.036)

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

begin("Pontoon")
for s in (-1, 1):
    x = s * 0.906
    # Rounded aft head and tapered bow. Intermediate sections carry weld and waterline tints.
    rings = [
        (-3.265, 0.041, 0.034),
        (-3.25, 0.041, 0.169),
        (-3.217, 0.041, 0.253),
        (-3.177, 0.041, 0.283),
    ]
    rings.extend([(-3.15 + 0.1 * j, 0.041, 0.286) for j in range(55)])
    rings.extend(
        [
            (2.53, 0.056, 0.277),
            (2.76, 0.089, 0.249),
            (3.04, 0.154, 0.194),
            (3.22, 0.221, 0.134),
            (3.34, 0.28, 0.067),
            (3.38, 0.292, 0.025),
        ]
    )
    loft(
        "Float",
        alloy,
        [
            [(x + r * cos(tau * i / 40), y, h + r * sin(tau * i / 40)) for i in range(40)]
            for y, h, r in rings
        ],
        True,
    )
    for y in (-3.138, -2.15, -1.05, 0.05, 1.15, 2.25):
        rod("859398", (x, y - 0.008, 0.041), (x, y + 0.008, 0.041), 0.288, 40, "Weld")
        rod(alloy, (x, y - 0.004, 0.041), (x, y + 0.004, 0.041), 0.29, 40, "Bead")
    for j in range(8):
        y = -2.845 + j * 0.81
        for side in (-1, 1):
            box(alloy, x + side * 0.156, y, 0.341, 0.032, 0.222, 0.183, 0.006, "Saddle")
        box(rubber, x, y, 0.422, 0.482, 0.213, 0.033, 0.006, "Isolator")
    box(alloy, x, 2.945, 0.383, 0.121, 0.192, 0.161, 0.011, "Bow support")
    box(alloy, s * 1.211, 0, 0.487, 0.067, 6.182, 0.143, 0.011, "Edge")
    box(black, s * 1.246, 0, 0.489, 0.013, 6.184, 0.027, 0.005, "Rub strip")
    box(alloy, s * 1.249, 0, 0.552, 0.012, 6.19, 0.023, 0.005, "Edging")
    for j in range(14):
        yy = -2.99 + 0.46 * j
        rod(black, (s * 1.238, yy, 0.523), (s * 1.248, yy, 0.523), 0.009, 8, "Rivet")
    molded(alloy, 0, s * 3.08, 0.493, 2.498, 0.062, 0.139, 0.026, "Threshold")
box("52636c", 0, 0, 0.472, 2.398, 6.136, 0.108, 0.017, "Underdeck")
for i in range(22):
    x = 0.108 * (i - 10.5)
    loft(
        "Floorboard",
        rowboat.ASH,
        [
            [
                (x + u, y * 3.052 / 20, h)
                for u, h in [
                    (-0.05, 0.523),
                    (0.05, 0.523),
                    (0.05, 0.562),
                    (0.047, 0.566),
                    (-0.047, 0.566),
                    (-0.05, 0.562),
                ]
            ]
            for y in range(-20, 21)
        ],
    )
for s in (-1, 1):
    x = s * 1.187
    for end in (-1, 1):
        y = end * 1.83
        box(navy, x, y, 0.906, 0.033, 2.256, 0.604, 0.009, "Fence")
        for h in (0.607, 1.214, 1.31):
            box(alloy, x, y, h, 0.059, 2.298, 0.049, 0.009, "Extrusion")
        for j in range(4):
            yy = y + (j - 1.5) * 0.754
            box(
                alloy,
                x if j in (0, 3) else s * 1.161,
                yy,
                0.943,
                0.05,
                0.024 if j in (1, 2) else 0.042,
                0.764,
                0.006,
                "Post",
            )
            box(alloy, x, yy, 1.33, 0.061, 0.054, 0.018, 0.006, "Post cap")
            box(alloy, x, yy, 0.575, 0.082, 0.087, 0.026, 0.005, "Foot")
            for h in (0.607, 1.214):
                rod(black, (s * 1.212, yy, h), (s * 1.22, yy, h), 0.009, 8, "Rivet")
        for j in range(12):
            h = 0.66 + j * 0.046
            rod("0e2335", (s * 1.203, y - 1.103, h), (s * 1.203, y + 1.103, h), 0.002, 6, "Flute")
        mesh(
            "Stripe",
            "e4bd74",
            [
                (s * 1.21, y + dy, h + dz)
                for dy, h in [(-1.09, 0.753), (0.55, 0.945), (1.09, 1.109)]
                for dz in (-0.017, 0.017)
            ],
            [(0, 1, 3, 2), (2, 3, 5, 4)],
        )
        cleat(s * 1.089, y + end * 1.115, 0.566)
    x = s * 0.758
    bucket(x, 1.968, 1.06, 0.519, navy)
    rod(alloy, (x, 1.968, 0.566), (x, 1.968, 0.985), 0.054, 20)
    disc(alloy, x, 1.968, 0.566, 0.143, 0.017)
    disc(rubber, x, 1.968, 0.582, 0.078, 0.033)
    disc(rubber, x, 1.968, 0.865, 0.087, 0.061)
    bucket(s * 0.511, -2.415, 0.996, 0.959, navy)
    molded(cream, s * 0.511, -2.412, 0.72, 0.947, 0.489, 0.317, 0.061, "Bench")
    for y in (-2.208, -1.221):
        box(alloy, s * 1.143, y, 1.216, 0.084, 0.102, 0.065, 0.013, "Pivot")
        rod(alloy, (s * 1.136, y, 1.216), (s * 1.074, -2.69, 1.73), 0.018)
        rod(black, (s * 1.093, y, 1.216), (s * 1.113, y, 1.216), 0.012)
box(navy, 0, -2.95, 0.917, 2.36, 0.041, 0.632, 0.011, "Stern fence")
for h in (0.61, 1.231, 1.31):
    box(alloy, 0, -2.947, h, 2.388, 0.055, 0.046, 0.006, "Aft rail")


# Loose folds gather at each webbing strap.
def canvas(x, a):
    r = (
        0.102
        + 0.009 * cos(8 * a + 5 * sin(11 * x))
        + 0.004 * sin(41 * x + 5 * a)
        - 0.012 * cos(x * tau / 0.431)
    )
    return (x, -2.69 + r * cos(a), 1.73 + r * sin(a))


loft(
    "Bimini",
    "304865",
    [[canvas(j * 1.15 / 68, i * tau / 24) for i in range(24)] for j in range(-68, 69)],
    True,
)
for j in range(-2, 3):
    x = j * 0.431
    rod(black, (x - 0.019, -2.69, 1.73), (x + 0.019, -2.69, 1.73), 0.106, 24, "Strap")
    box("69767c", x, -2.778, 1.788, 0.05, 0.01, 0.032, 0.004, "Buckle")
helm = molded(cream, 0.63, -0.984, 0.955, 0.648, 0.504, 0.804, 0.083, "Helm")
for v in helm.data.vertices:
    rise = v.co.z - 1.29
    v.co.x += (v.co.x - 0.63) * 0.33 * rise
    v.co.y += 0.19 * rise - 0.14 * max(0, 1.0 - v.co.z) ** 2
helm.data.update()
molded(black, 0.63, -1.057, 0.582, 0.557, 0.515, 0.044, 0.019, "Helm base")
molded(cream, 0.63, -1.009, 1.329, 0.683, 0.431, 0.184, 0.085, "Cowl top")
mesh(
    "Visor",
    "497787",
    [(0.359, -0.879, 1.395), (0.901, -0.879, 1.395), (0.856, -0.946, 1.53), (0.404, -0.946, 1.53)],
    [(0, 1, 2, 3)],
)
path(
    black,
    [(0.359, -0.879, 1.395), (0.404, -0.946, 1.53), (0.856, -0.946, 1.53), (0.901, -0.879, 1.395)],
    0.009,
)
wheel(0.63, -0.984, 0.875)
molded(navy, 0.63, -1.042, 1.353, 0.61, 0.289, 0.114, 0.056, "Hood", -0.29)
molded(black, 0.63, -1.22, 1.372, 0.556, 0.069, 0.163, 0.034, "Instrument panel", -0.36)
for i in (-1, 0, 1):
    x = 0.63 + i * 0.138
    rod(alloy, (x, -1.249, 1.382), (x, -1.266, 1.39), 0.047, 16)
    rod(black, (x, -1.266, 1.39), (x, -1.271, 1.392), 0.038, 16)
    rod(foam, (x, -1.275, 1.392), (x + 0.02 * i, -1.261, 1.426), 0.006)
rod(rubber, (0.63, -1.354, 1.135), (0.63, -1.415, 1.135), 0.054, 16)


box(black, 0, -3.118, 0.41, 0.517, 0.23, 0.248, 0.018, "Transom")
outboard(-3.17, 0.57, 1.118, False)
for s in (-1, 1):
    path(
        black, [(s * 0.111, -3.38, 0.648), (s * 0.19, -3.143, 0.687), (s * 0.293, -3.035, 0.57)], 0.019
    )
rowboat.prepare_wood(parent, root / "data/materials/ash.webp")


bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/Boats.blend"), compress=True)
# Bake individual paint colours and edge shading into a glTF vertex attribute.
# Batch by finish, keeping the sliding seat separate.
finishes = {}
for name, rough, metal in [
    ("Decking", 0.83, 0),
    ("Varnish", 0.43, 0),
    ("Enamel", 0.405, 0.08),
    ("Lacquer", 0.23, 0.14),
    ("Aluminum", 0.38, 0.58),
    ("Hardware", 0.28, 0.45),
    ("Gelcoat", 0.32, 0.085),
    ("Fiberglass", 0.305, 0.068),
    ("Upholstery", 0.47, 0),
    ("Vinyl", 0.39, 0),
    ("Carpet", 1, 0),
    ("Polymer", 0.38, 0),
    ("Matte", 0.81, 0),
    ("Fabric", 1, 0),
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


def finish(kind, name, color):
    if color.startswith("Ash "):
        return "Decking" if kind == "Pontoon" else "Varnish"
    if kind == "Pontoon" and name.startswith(("Flute", "Stripe")):
        return "Fabric"
    if kind == "Pontoon" and name.startswith(
        ("Float", "Bead", "Weld", "Edge", "Extrusion", "Post", "Aft rail")
    ):
        return "Aluminum"
    if color in (silver, brass, alloy):
        return "Hardware"
    if name.startswith("Carpet"):
        return "Carpet"
    if kind in ("Dual", "Pontoon") and (color in (navy, cream) or name.startswith("Cowl")):
        return "Fiberglass"
    if kind in ("Bass", "Dual", "Pontoon"):
        if color in (cream, navy, "aa2232"):
            return "Gelcoat"
        if color in (foam, "c6bba7", "e3d7c0", "b5a992"):
            return "Vinyl" if kind == "Bass" else "Upholstery"
        if (
            color in (black, rubber)
            or name.startswith("Bimini")
            or (kind == "Dual" and name.startswith("Tread"))
        ):
            return "Fabric"
    if kind == "Kayak":
        if name.startswith(("Polyethylene", "Molded", "Channel")):
            return "Polymer"
        if color in (rubber, deck, black) or name.startswith("Binding"):
            return "Fabric"
    if kind == "Canoe" and (color in (rubber, black) or name.startswith("Liner")):
        return "Fabric"
    if color in (rubber, foam, deck, black) and not name.startswith("Sole"):
        return "Matte"
    if color == "497787":
        return "Glass"
    return "Enamel" if kind == "Row" else "Lacquer"


for craft in crafts:
    craft.location.x = 0
    parts = list(craft.children)
    for ob in parts:
        data = ob.data
        base = data.materials[0]
        c = base.name
        data.materials[0] = finishes[finish(craft.name, ob.name, c)]
        tint = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
        data.color_attributes.active_color = tint
        for v in data.vertices:
            if craft.name == "Row":
                shade = rowboat.shade(ob, v)
            else:
                shade = min(1, max(0.32, 0.64 + v.co.z * 1.16)) * (0.9 + 0.1 * v.normal.z)
                if craft.name == "Pontoon":
                    x, y, z = v.co
                    if ob.name.startswith("Floorboard"):
                        seat = min(
                            abs(y + 2.415) - 0.23,
                            abs(y - 1.968) + abs(abs(x) - 0.758) - 0.131,
                            max(abs(x - 0.63) - 0.346, abs(y + 0.984) - 0.21),
                        )
                        shade *= (
                            (0.22 + min(0.85, max(0, seat) * 2.8))
                            * (0.984 - 0.29 * abs(x))
                            * (0.915 + 0.074 * sin(x * 21.3 + 0.3 * y))
                        )
                        if abs(y) < 0.7 and abs(x) > 0.86:
                            shade *= 1.16 + 0.14 * cos(14 * x + 17 * y)
                    if c == alloy:
                        shade *= 0.65 if z > 0.39 else 1.04
                    if ob.name.startswith("Float"):
                        shade *= 1.14 + 0.113 * sin(y * 6.41 + 0.23 * sin(19 * z + y * 4))
                        shade *= (0.56 + min(0.59, max(0, z - 0.019) * 6.5)) * (
                            0.86 + 0.122 * cos(14 * y + 21 * z)
                        )
                    if ob.name.startswith("Bimini"):
                        shade *= 0.66 + 0.42 * v.normal.z + 0.116 * cos(18 * x + 66 * z)
                    if ob.name.startswith("Fence"):
                        shade *= 0.67 + 0.196 * v.normal.z
                if craft.name == "Dual":
                    x, y, z = v.co
                    if ob.name.startswith("Carpet mat"):
                        shade *= 0.72 + min(0.36, abs(y + 1.72), abs(y - 0.693), 2 * abs(x))
                    if ob.name.startswith("Sole"):
                        seat = min(
                            max(abs(y + 1.91) - 0.245, abs(x) - 0.91),
                            max(abs(y - 0.932) - 0.33, abs(abs(x) - 0.62) - 0.413),
                            max(abs(x) - 0.19, abs(y) - 0.165),
                            max(abs(y - 1.705) - 0.394, abs(abs(x) - 0.391) - 0.229),
                        )
                        shade *= (0.18 + min(0.82, max(0, seat) * 2.68)) * (
                            0.93 + 0.037 * sin(x * 8 + y * 6) * cos(y * 11 - x * 5)
                        )
                    if ob.name.startswith(("Vinyl", "Bolster", "Seat shell")):
                        shade *= 0.84 + 0.29 * v.normal.z + 0.098 * sin(28 * x + 7 * y)
                    if ob.name.startswith("Gelcoat"):
                        shade *= 0.79 + 0.23 * sin(y * 7 + x * 22) ** 2
                if craft.name == "Bass":
                    x, y, z = v.co
                    if ob.name.startswith("Carpet"):
                        seat = max(abs(abs(x) - 0.39) - 0.226, abs(y + 1.17) - 0.21)
                        helm = max(abs(x - 0.68) - 0.264, abs(y + 0.475) - 0.21)
                        motor = max(abs(x + 0.26) - 0.11, abs(y - 2.275) - 0.28)
                        shade *= 0.27 + min(0.78, max(0, min(seat, helm, motor)) * 3.6)
                        shade *= 0.92 + 0.09 * cos(y * 11 + x * 9)
                    if ob.name.startswith("Gelcoat"):
                        shade *= (0.65 + 0.34 * sin(y * 7 + x * 22) ** 2) * (0.4 + 1.58 * z)
                    if ob.name.startswith(("Vinyl", "Bolster", "Seat shell")):
                        shade *= 0.84 + 0.29 * v.normal.z + 0.098 * sin(28 * x + 7 * y)
                if craft.name == "Kayak":
                    x, y, z = v.co
                    if ob.name.startswith(("Polyethylene", "Molded")):
                        shade *= 1.08 + 0.114 * cos(y * 27 + x * 84) * sin(36 * z + y * 5)
                        if z < 0.12:
                            shade *= 0.65
                        if abs(x) < 0.255:
                            shade *= 0.23 + min(0.77, abs(y) * 1.76)
                        if abs(x) < 0.21 and 0.4 < abs(y) < 1.28 and v.normal.z > 0.83:
                            shade *= 0.42
                    if c == alloy:
                        shade *= 0.4
                    if ob.name.startswith("Padding"):
                        shade *= (0.98 + 0.28 * cos(x * 22 + y * 7)) * (
                            0.48 + 0.52 * max(0, v.normal.z)
                        )
                    if ob.name.startswith("Binding"):
                        shade *= 0.85 + 0.24 * sin(17 * z + 4 * x)
                    if ob.name.startswith("Traction"):
                        shade *= 0.76 + 0.17 * sin(y * 26)
                if craft.name == "Canoe":
                    x, y, z = v.co
                    if ob.name.startswith(("Liner", "Frame")):
                        seat = min(abs(y), abs(abs(y) - 1.142))
                        shade *= (0.42 + 0.61 * min(1, seat / 0.38)) * (0.67 + z)
                        if ob.name.startswith("Liner") and round(y / 2.24 * 40) % 5 == 0:
                            shade *= 0.58
                        shade *= 0.94 + 0.12 * sin(82 * y + 57 * z) * cos(37 * x + 39 * z)
                    if ob.name.startswith("Canoe skin"):
                        shade *= 0.83 + 0.19 * sin(y * 12 + z * 23) * cos(7 * y - z * 61) + 0.24 * z
                        if z < 0.095:
                            shade *= 0.58
                        if abs(y) > 1.8:
                            shade *= 1.0 + 0.17 * cos(y * 38)
                    if ob.name.startswith("Gunwale"):
                        shade *= 1.16 + 0.21 * sin(37 * y)
                if craft.name == "Utility" and ob.name.startswith("Thwart"):
                    x = abs(v.co.x)
                    shade *= 0.49 if x > 0.52 else 1.13 - 0.66 * max(0, 1 - abs(x - 0.42) / 0.043)
                    if v.co.z < 0.399:
                        shade *= 0.57
                if ob.name.startswith("Rivet"):
                    shade *= 0.28
                if ob.name.startswith("Cowl"):
                    shade *= 0.55 + 0.33 * v.normal.z
                if craft.name == "Utility" and c in (alloy, silver, brass):
                    shade *= 0.58 + 0.026 * sin(14 * v.co.y)
                if craft.name == "Utility" and ob.name.startswith(("Stamped rib", "Sole", "Strake")):
                    seat = min(abs(v.co.y - y) for y in (-1.081, 0, 1.081))
                    if v.co.z < 0.35:
                        shade *= 0.19 + 0.81 * min(1, seat / 0.4)
                    if ob.name.startswith("Sole"):
                        rib = abs(v.co.y / 0.284 - round(v.co.y / 0.284))
                        shade *= 0.54 + min(0.65, 2.2 * rib)
                    if ob.name.startswith("Strake"):
                        shade *= 0.84 + 0.21 * sin(v.co.y * 15) ** 4 + 0.24 * v.co.z
                        if v.normal.x * v.co.x < 0:
                            shade *= 0.61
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
