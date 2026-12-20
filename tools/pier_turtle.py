"""Copperleaf, the basking turtle. Millimetres, +Y toward the head, feet on Z=0."""

from encounter_rigs import BODY, DETAIL, HEAD, SIDES, Character, blend, rgb


def shell(c):
    # The dome uses a plan projection. Keep the lip and underside separate
    # so their narrow silhouette survives below the surface.
    c.loft(
        BODY,
        "806236",
        [
            (0, 0, 41, 110, 150),
            (0, 0, 44, 114, 154),
            (0, 0, 48, 112, 152),
            (0, 0, 60, 102, 139),
            (0, 0, 82, 88, 119),
            (0, 0, 102, 68, 94),
            (0, 0, 115, 43, 60),
            (0, 0, 119, 19, 27),
            (0, 0, 121, 1, 1),
        ],
        axis=1,
        sides=64,
        steps=3,
    )
    for i, face in enumerate(c.faces):
        c.uv[i] = [
            (0.25 + c.points[v].x / 470, 0.75 + c.points[v].y / 634) for v in face
        ]

    start = len(c.faces)
    c.loft(
        BODY,
        "633e22",
        [(0, 0, 31, 96, 134), (0, 0, 39, 112, 151), (0, 0, 44, 114, 154)],
        axis=1,
        sides=48,
    )
    c.loft(
        BODY,
        "e2a343",
        [
            (0, 3, 11, 57, 97),
            (0, 3, 14, 74, 117),
            (0, 0, 25, 93, 133),
            (0, 0, 39, 103, 143),
        ],
        axis=1,
        sides=48,
    )
    for y in (-75, -38, 0, 38, 75):
        c.bead(BODY, "794326", (0, y, 11), (35 - 0.002 * y * y, 18, 1.1), 12)
        c.bead(BODY, "bc6928", (0, y, 10.6), (21 - 0.001 * y * y, 12, 1))
    c.loft(
        BODY,
        "524026",
        [(0, -169, 22, 1, 1), (0, -147, 29, 9, 7), (0, -104, 34, 18, 13)],
    )

    plain(c, start)


def plain(c, start):
    for i in range(start, len(c.faces)):
        c.uv[i] = [(0.75, 0.75)] * len(c.faces[i])


def face(c):
    c.joint(HEAD, (0, 106, 54))
    c.joint(DETAIL, (0, 202, 91), HEAD)
    start = len(c.faces)
    c.loft(
        lambda p: blend(HEAD, (p.y - 85) / 76),
        "77613a",
        [
            (0, 74, 46, 21, 18),
            (0, 103, 46, 34, 24),
            (0, 137, 52, 31, 25),
            (0, 160, 66, 29, 25),
            (0, 182, 78, 32, 27),
            (0, 198, 83, 32, 25),
            (0, 215, 84, 26, 22),
            (0, 227, 85, 14, 16),
            (0, 233, 85, 3, 7),
        ],
        sides=36,
        steps=4,
    )
    # Mirrored drawing travels with the flexible throat and jaw.
    for i in range(start, len(c.faces)):
        c.uv[i] = [
            (0.5 + (240 - c.points[v].y) / 360, c.points[v].z / 256) for v in c.faces[i]
        ]
    start = len(c.faces)
    for s in SIDES:
        for x, y, z, r, a, b, color in [
            (30.7, 201, 91, 3.3, 9.2, 8.8, "3b2b18"),
            (31.5, 201, 91, 3.4, 7.9, 7.6, "b47d33"),
            (32, 201.6, 91.2, 3.8, 6.1, 6.1, "281910"),
            (33, 202, 91, 3.3, 4.6, 4.7, "110f0d"),
            (35.9, 203.7, 93.3, 0.86, 1.32, 1.28, "fff7da"),
        ]:
            c.bead(DETAIL, color, (s * x, y, z), (r, a, b), 16)
        c.bead(HEAD, "281d12", (s * 13, 227, 91), (1.8, 2.4, 1.6))
        c.strand(
            HEAD,
            "937340",
            [
                (s * 31, 190, 97),
                (s * 32, 199, 101),
                (s * 29, 206, 100),
                (s * 23, 214, 97),
            ],
            [0.3, 1.7, 1.4, 0.2],
            sides=8,
        )

    plain(c, start)


def limb(c, i, side, front):
    # Upper, forearm and foot have independent rotations. The joint centres
    # also give the runtime solver its two rest lengths.
    sign = 1 if front else -1
    shoulder = (side * 68, sign * 88, 30)
    elbow = (side * 118, sign * 75, 35)
    wrist = (side * 133, sign * 119, 11)
    arm = c.joint(f"Upper{i}", shoulder)
    fore = c.joint(f"Lower{i}", elbow)
    foot = c.joint(f"Foot{i}", wrist)
    c.loft(
        arm,
        "59432b",
        [
            (side * x, sign * y, z, w, h)
            for x, y, z, w, h in [
                (49, 86, 31, 11, 10),
                (73, 86, 30, 21, 13),
                (96, 80, 31, 21, 15),
                (117, 75, 35, 21, 16),
                (132, 76, 32, 11, 11),
                (136, 76, 32, 1, 1),
            ]
        ],
        axis=2,
        sides=20,
    )
    c.loft(
        fore,
        "846b3c",
        [
            (side * x, sign * y, z, w, h)
            for x, y, z, w, h in [
                (116, 58, 32, 2, 2),
                (119, 68, 32, 16, 14),
                (122, 78, 35, 21, 18),
                (129, 93, 27, 20, 17),
                (132, 109, 17, 17, 13),
                (133, 120, 12, 15, 10),
                (134, 128, 10, 6, 6),
            ]
        ],
        sides=24,
        steps=3,
    )
    start = len(c.faces)
    x, y, _ = wrist
    c.bead(foot, "816639", (x, y + 9, 10), (19, 22, 9.7), 16)
    for j in range(4):
        dx = (j - 1.5) * 9
        end = y + 37 - abs(dx) * 0.45
        xx = x + dx * 1.46
        c.strand(
            foot,
            "876842",
            [
                (x + dx * 0.8, y + 1, 11),
                (x + dx, y + 17, 10),
                (xx, end - 5, 7),
                (xx, end, 5),
            ],
            [6, 6.3, 5.4, 3.8],
            sides=10,
        )
        nail = len(c.points)
        c.strand(
            foot,
            "4a341e",
            [
                (xx, end - 3, 7),
                (xx, end + 2, 6),
                (xx + side, end + 6, 3.5),
                (xx + side * 2, end + 10, 0.05),
            ],
            [3.7, 3, 1.9, 0.22],
            sides=9,
        )
        # Slim, lighter horn on the upper edge of each curved claw.
        for k in range(nail, len(c.points)):
            if c.points[k].z > 8.2:
                c.colors[k] = rgb("b48d4b")

    plain(c, start)


def pier_turtle():
    c = Character("PierTurtleRig")
    shell(c)
    face(c)
    for i, s in enumerate(SIDES * 2):
        limb(c, i, s, i < 2)
    c.points = [p * 0.001 for p in c.points]
    c.bones = {
        name: (tuple(v * 0.001 for v in pivot), parent)
        for name, (pivot, parent) in c.bones.items()
    }
    return c
