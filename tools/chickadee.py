"""Birch, in millimetres. Forward is +Y, origin between the feet on the gunwale."""

from encounter_rigs import DETAIL, HEAD, SIDES, TAIL, Character, rgb

BREAST = "Breast"


def plumage(c):
    c.joint(BREAST, (0, -6, 42))
    c.joint(HEAD, (0, 24, 72), BREAST)
    c.joint(DETAIL, (0, 43, 84), HEAD)

    def neck(p):
        t = min(1, max(0, (p.z - 55 + 0.16 * p.y) / 26))
        t = t * t * (3 - 2 * t)
        return {HEAD: t, BREAST: 1 - t}

    # One skin from belly to crown. Project the side drawing onto both flanks
    # in rest space so the cheek and bib follow the neck through a glance.
    c.loft(
        neck,
        "eacea0",
        [
            (0, -6, 16, 2, 4),
            (0, -7, 18, 12, 21),
            (0, -10, 24, 23, 38),
            (0, -8, 34, 31, 49),
            (0, -8, 45, 34, 58),
            (0, -4, 55, 34, 58),
            (0, 1, 65, 32, 55),
            (0, 13, 74, 30, 44),
            (0, 21, 83, 28, 36),
            (0, 25, 92, 24, 29),
            (0, 26, 101, 18, 21),
            (0, 26, 105, 11, 13),
            (0, 26, 107, 1, 1),
        ],
        sides=48,
        steps=4,
        axis=1,
    )
    for i, face in enumerate(c.faces):
        c.uv[i] = [((c.points[v].y + 100) / 180, c.points[v].z / 120) for v in face]

    drawn = len(c.uv)
    for s in SIDES:
        c.bead(DETAIL, "3b3030", (s * 21.2, 43, 85.5), (3.2, 4.45, 4.4), 16)
        c.bead(DETAIL, "171419", (s * 21.8, 43.4, 85.7), (3.3, 4, 4), 18)
        c.bead(DETAIL, "fff4d8", (s * 24.67, 44.4, 87.2), (0.68, 0.72, 0.72))
    # Short tapered upper and lower mandibles and their dark meeting line.
    for color, z, h, end in [
        ("24212a", 80.3, 3.1, 72),
        ("17141a", 82, 0.85, 74),
        ("433d41", 83.5, 3.1, 74),
    ]:
        c.loft(
            HEAD,
            color,
            [
                (0, 51, z, 6, h),
                (0, 57, z, 6.3, h),
                (0, 65, 82 + (z - 82) * 0.65, 4, h * 0.71),
                (0, end, 82, 0.25, 0.16),
            ],
        )
    return drawn


def wing(c, i, s):
    root = c.joint(f"Wing{i}", (s * 26, 13, 63), BREAST)
    wrist = c.joint(f"Wrist{i}", (s * 34, -19, 57), root)

    # Flattened, overlapping vanes. A narrow light edge survives at fishing distance.
    def feather(bone, color, rows, edge=False):
        def shade(tint, f, u, v):
            if edge and v < -0.39 and f < 0.83:
                return rgb("ffe2be")
            return tint * (0.92 + 0.08 * v)

        c.loft(
            bone,
            color,
            [(s * x, y, z, w, h) for x, y, z, w, h in rows],
            sides=16,
            steps=3,
            shade=shade,
        )

    for j in range(5):
        tip = -76 + j * 5
        feather(
            c.joint(f"Primary{i}_{j}", (s * 34, -17, 55 + j * 2), wrist),
            ("594f50", "746965", "615557", "6e6564", "665b59")[j],
            [
                (23 + j, tip, 31 + j * 5, 0.25, 0.35),
                (30 + j, tip + 17, 36 + j * 4.5, 2, 3.9),
                (36 + j * 0.73, -29, 44 + j * 4.45, 2.4, 5.3),
                (35 + j * 0.65, -12, 50 + j * 4, 1.8, 4.5),
                (29, 4, 58, 0.3, 0.3),
            ],
            j in (1, 3),
        )
    feather(
        root,
        "857c79",
        [
            (27, -43, 59, 0.4, 0.6),
            (32, -29, 64, 6, 7),
            (33, -14, 65, 9, 12),
            (31, 5, 65, 8, 11),
            (26, 20, 64, 5, 7),
            (23, 25, 64, 0.4, 0.6),
        ],
    )
    for j in range(3):
        y = -29 + j * 10
        feather(
            root,
            ("918481", "897d7a", "827674")[j],
            [
                (38.5, y, 60 - j * 1.6, 0.2, 0.4),
                (41.5, y + 10, 62 - j * 1.6, 1.5, 4.8),
                (40, y + 22, 65 - j, 2, 5.8),
                (30, y + 34, 67, 0.5, 1),
            ],
        )


def leg(c, i, s):
    x = s * 12
    foot = c.joint(f"Foot{i}", (x, -4, 1.3))
    # The heel follows the foot. The upper end disappears inside the breast.
    leg = c.joint(f"Leg{i}", (x, -4, 1.3))
    c.strand(
        leg,
        "4d413a",
        [(x, -4, 1.3), (x, -8, 8), (x, -17, 22), (x, -14, 28)],
        [1.35, 1.32, 1.7, 1.55],
        sides=10,
    )
    for spread, length in [(-4, 10), (0, 13), (4, 10), (1, -10)]:
        d = 1 if length > 0 else -1
        end = length - 4
        c.strand(
            foot,
            "54473c",
            [
                (x, -4, 1.25),
                (x + spread * 0.6, -4 + length * 0.58, 1.35),
                (x + spread, end, 1.1),
                (x + spread, end + d, 0.82),
            ],
            [1.14, 0.87, 0.98, 0.63],
            sides=8,
        )
        c.strand(
            foot,
            "2f2928",
            [
                (x + spread, end, 1.28),
                (x + spread, end + d * 1.7, 1),
                (x + spread, end + d * 2.7, -0.18),
            ],
            [0.65, 0.48, 0.09],
        )


def chickadee():
    c = Character("ChickadeeRig")
    drawn = plumage(c)
    c.joint(TAIL, (0, -48, 48), BREAST)
    for i, s in enumerate(SIDES):
        wing(c, i, s)
        leg(c, i, s)
        fan = c.joint(f"Fan{i}", (0, -51, 48), TAIL)
        for j in range(2):
            x = s * (3 + 5 * j)
            c.loft(
                fan if j else TAIL,
                "534e50" if j else "474349",
                [
                    (x, -132 + j * 5, 25 - j, 1.9, 0.6),
                    (x, -128 + j * 5, 27 - j, 4.2, 2.6),
                    (x, -103, 33 - j, 5.3, 3.6),
                    (x * 0.7, -65, 46 - j, 5.7, 3),
                    (x * 0.5, -41, 49, 3, 1.8),
                ],
                steps=3,
            )
    for i in range(drawn, len(c.uv)):
        c.uv[i] = [(0, 0)] * len(c.uv[i])
    c.points = [p * 0.001 for p in c.points]
    c.bones = {
        name: (tuple(v * 0.001 for v in pivot), parent)
        for name, (pivot, parent) in c.bones.items()
    }
    return c
