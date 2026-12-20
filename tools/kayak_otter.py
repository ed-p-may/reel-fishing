"""Silver Throat at the kayak. Share the dock swimmer's body, weights and coat UVs."""

from encounter_rigs import DETAIL, HEAD, SIDES, otter_body


def kayak_otter():
    c = otter_body()
    # The swimmer looks up into the camera. Articulate both lids together
    # and give the nose and whisker pads a readable three-quarter silhouette.
    c.joint(DETAIL, (0, 0.325, 0.115), HEAD)
    # A little more volume over the shoulders keeps a continuous waterline.
    for v in c.points:
        if v.z > 0:
            v.z += (
                0.019
                * max(0, 1 - ((v.y - 0.036) / 0.164) ** 2) ** 2
                * min(1, v.z / 0.095)
            )
        if 0.20 < v.y < 0.36:
            v.x *= 1 + 0.09 * max(0, 1 - abs(v.y - 0.303) / 0.057)

    c.name = "KayakOtterRig"
    c.bead(HEAD, "a78763", (0, 0.336, 0.055), (0.053, 0.041, 0.024), 24)
    c.loft(
        HEAD,
        "463431",
        [
            (0, 0.363, 0.103, 0.014, 0.006),
            (0, 0.374, 0.101, 0.026, 0.013),
            (0, 0.386, 0.098, 0.024, 0.014),
            (0, 0.393, 0.097, 0.017, 0.010),
            (0, 0.396, 0.095, 0.002, 0.003),
        ],
        sides=24,
        steps=3,
    )
    for s in SIDES:
        # Low, almond-shaped lids with the glint attached to the moving eye.
        c.bead(HEAD, "49291c", (s * 0.051, 0.323, 0.115), (0.010, 0.011, 0.0076), 16)
        c.bead(DETAIL, "120f09", (s * 0.054, 0.328, 0.115), (0.009, 0.0094, 0.0066), 20)
        c.bead(DETAIL, "fff6db", (s * 0.060, 0.334, 0.117), (0.0017,) * 3, 12)
        c.strand(
            HEAD,
            "2e1912",
            [
                (s * 0.045, 0.338, 0.114),
                (s * 0.054, 0.333, 0.121),
                (s * 0.061, 0.324, 0.121),
                (s * 0.066, 0.313, 0.116),
                (s * 0.070, 0.302, 0.114),
            ],
            [0.00025, 0.0014, 0.002, 0.0016, 0.00015],
        )
        c.strand(
            HEAD,
            "4e2a1e",
            [
                (s * 0.041, 0.336, 0.119),
                (s * 0.054, 0.323, 0.123),
                (s * 0.066, 0.305, 0.119),
                (s * 0.072, 0.291, 0.113),
            ],
            [0.0003, 0.0028, 0.0017, 0.0001],
        )
        c.bead(HEAD, "100d0d", (s * 0.014, 0.392, 0.099), (0.0053, 0.0038, 0.0043), 14)
        c.bead(HEAD, "593426", (s * 0.075, 0.24, 0.115), (0.018, 0.021, 0.020), 16)
        c.bead(HEAD, "352018", (s * 0.084, 0.248, 0.113), (0.012, 0.015, 0.014), 16)
        c.bead(HEAD, "573020", (s * 0.087, 0.256, 0.104), (0.006, 0.009, 0.006))
        c.bead(HEAD, "c69f77", (s * 0.022, 0.355, 0.077), (0.034, 0.033, 0.018), 24)
        c.strand(
            HEAD,
            "513325",
            [
                (0, 0.388, 0.087),
                (0, 0.382, 0.069),
                (s * 0.009, 0.381, 0.065),
                (s * 0.018, 0.380, 0.062),
                (s * 0.026, 0.375, 0.060),
                (s * 0.034, 0.368, 0.059),
                (s * 0.041, 0.362, 0.060),
                (s * 0.046, 0.357, 0.062),
            ],
            [0.0006, 0.001, 0.00094, 0.001, 0.00095, 0.0008, 0.00046, 0.0001],
        )
        for j in range(5):
            # A fine, tapering fan. The outer whiskers trail towards the ear.
            points = []
            for k in range(9):
                u = k / 8
                points.append(
                    (
                        s * (0.048 - 0.003 * j + (0.105 - 0.004 * j) * u),
                        0.365 + 0.004 * j - (0.009 - 0.002 * j) * u,
                        0.080 - 0.002 * j + 0.013 * u - (0.005 + 0.016 * j) * u * u,
                    )
                )
            c.strand(
                HEAD,
                "e4c89e",
                points,
                [0.00068 - 0.00059 * (k / 8) ** 2 for k in range(9)],
                sides=6,
            )
    return c
