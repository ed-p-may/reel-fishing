"""Clinker-built rowing boat. Metres, bow along +Y. Stations run from -1 to 1."""

from math import cos, pi, sin

import bpy

from blender_parts import box, disc, loft, path, rod

HALF = 2.14
SEATS = (-1.0914, 0, 1.0914)
STATIONS = [i / 32 for i in range(-32, 33)]
# Wood colours multiply the ash map. Keep the lighter boards on the thwarts.
ASH, HONEY, WALNUT = "fff8f2", "e4c5b4", "bf9281"
WOOD = (ASH, HONEY, WALNUT)
BRASS = "eebb65"


def breadth(t):
    return 0.75 * (1 - 0.36 * t * t - 0.61 * max(t, 0) ** 2.5 - 0.18 * max(-t, 0) ** 3)


def sheer(t):
    return 0.086 * abs(t) ** 3


def build(cleat):
    def band(name, color, side, section):
        return loft(
            name,
            color,
            [
                [(side * breadth(t) * scale, HALF * t, z + sheer(t)) for scale, z in section]
                for t in STATIONS
            ],
        )

    loft(
        "Bottom",
        "16232c",
        [
            [
                (s * breadth(t) * scale, HALF * t, z + sheer(t))
                for s, scale, z in [
                    (-1, 0.49, -0.16),
                    (1, 0.49, -0.16),
                    (1, 0.74, 0.032),
                    (-1, 0.74, 0.032),
                ]
            ]
            for t in STATIONS
        ],
    )
    levels = [
        (0.74, 0.032),
        (0.826, 0.108),
        (0.89, 0.184),
        (0.938, 0.257),
        (0.972, 0.327),
        (0.99, 0.391),
        (1, 0.45),
    ]
    greens = ["103533", "164e40", "17523e", "1b5a48", "1d5945", "195840"]
    for side in (-1, 1):
        for i, ((a, low), (b, high)) in enumerate(zip(levels, levels[1:])):
            # Proud lower lip on each painted lap. Recess the seam on the timber lining.
            band(
                "Lap",
                greens[i],
                side,
                [
                    (a + 0.014, low),
                    (a + 0.014, low + 0.004),
                    (b, high - 0.005),
                    (b, high),
                    (b - 0.022, high),
                    (a - 0.022, low),
                ],
            )
            band(
                "Plank",
                HONEY if i % 3 else WALNUT,
                side,
                [
                    (a - 0.021, low),
                    (b - 0.021, high),
                    (b - 0.04, high),
                    (b - 0.047, high - 0.004),
                    (a - 0.047, low + 0.004),
                    (a - 0.04, low),
                ],
            )
        band(
            "Pinstripe", "f7dfaa", side, [(1.003, 0.369), (1.001, 0.383), (0.983, 0.383), (0.983, 0.369)]
        )
        band(
            "Gunwale",
            HONEY,
            side,
            [(0.951, 0.432), (1.009, 0.432), (1.014, 0.46), (1.008, 0.467), (0.951, 0.467)],
        )
        band(
            "Inwale",
            ASH,
            side,
            [(0.878, 0.432), (0.91, 0.432), (0.91, 0.46), (0.905, 0.464), (0.881, 0.464)],
        )
        band("Seat riser", WALNUT, side, [(0.851, 0.317), (0.93, 0.317), (0.934, 0.358), (0.858, 0.358)])
        for i in range(-7, 7):
            t = i / 8
            rib = [(scale - 0.045, h) for scale, h in levels]
            loft(
                "Frame",
                HONEY,
                [
                    [
                        (
                            side * breadth(t + dy / HALF) * (k - d),
                            HALF * t + dy,
                            h + sheer(t + dy / HALF),
                        )
                        for d, dy in [(0, -0.017), (0.048, -0.017), (0.048, 0.017), (0, 0.017)]
                    ]
                    for k, h in rib
                ],
            )
            rod(
                BRASS,
                (side * breadth(t) * 0.975, HALF * t, 0.463 + sheer(t)),
                (side * breadth(t) * 0.975, HALF * t, 0.468 + sheer(t)),
                0.005,
                8,
                "Bung",
            )
        # Short knees between thwart and inwale on either side of each seat.
        for y in SEATS:
            t = y / HALF
            loft(
                "Knee",
                HONEY,
                [
                    [
                        (side * breadth(t) * x, y + dy, z)
                        for x, z in [
                            (0.78, 0.398),
                            (0.90, 0.398),
                            (0.90, 0.455 + sheer(t)),
                            (0.873, 0.455 + sheer(t)),
                            (0.78, 0.415),
                        ]
                    ]
                    for dy in (-0.028, 0.028)
                ],
            )
        # Blender (+/- .713, -.34, .59) maps to (+/- .713, .59, .34) in Rowing.cs.
        x = side * 0.713
        box(BRASS, x, -0.34, 0.47, 0.068, 0.158, 0.012, 0.005, "Socket plate")
        for y in (-0.398, -0.282):
            disc(BRASS, x, y, 0.476, 0.006, 0.003)
        disc(BRASS, x, -0.34, 0.475, 0.026, 0.031)
        disc(BRASS, x, -0.34, 0.505, 0.014, 0.049)
        path(
            BRASS,
            [
                (x + dx, -0.34, h)
                for dx, h in [
                    (-0.049, 0.634),
                    (-0.041, 0.58),
                    (-0.03, 0.561),
                    (0, 0.552),
                    (0.03, 0.561),
                    (0.041, 0.58),
                    (0.049, 0.634),
                ]
            ],
            0.007,
        )

    for end in (-1, 1):
        # Close the stem and transom. The breast hook and stern shelf carry the cleats.
        loft(
            "Transom",
            WALNUT,
            [
                [
                    (s * breadth(t) * k * 0.96, HALF * t, z + sheer(t))
                    for s in (-1, 1)
                    for k, z in (levels if s == -1 else reversed(levels))
                ]
                for t in (end, end * 0.985)
            ],
        )
        stations = [i / 32 for i in range(26, 33)] if end > 0 else [-0.925, -0.875, -0.825]
        loft(
            "End deck",
            WALNUT,
            [
                [
                    (s * breadth(t) * 0.948, HALF * t, z + sheer(t))
                    for s, z in [(-1, 0.431), (1, 0.431), (1, 0.46), (-1, 0.46)]
                ]
                for t in stations
            ],
        )
        surface = 0.46 + sheer(0.875)
        y = end * 0.875 * HALF
        box("bccacf", 0, y, surface, 0.051, 0.146, 0.008, 0.003, "Cleat foot")
        for offset in (-0.056, 0.056):
            disc(BRASS, 0, y + offset, surface + 0.004, 0.006, 0.002)
        cleat(0, y, surface + 0.004)
        if end < 0:
            for side in (-1, 1):
                loft(
                    "Quarter knee",
                    HONEY,
                    [
                        [
                            (side * breadth(t) * k, t * HALF, z + sheer(t))
                            for k, t in [(0.94, -1), (0.50, -1), (0.84, -0.94), (0.94, -0.84)]
                        ]
                        for z in (0.433, 0.46)
                    ],
                )

    for y in SEATS:
        for i in (-1, 0, 1):
            center = y + 0.104 * i
            # Follow the narrowing ends of the hull instead of poking through them.
            loft(
                "Thwart",
                HONEY if i else ASH,
                [
                    [
                        (breadth((center + d) / HALF) * scale, center + d, z)
                        for d, z in [
                            (-0.05, 0.35),
                            (0.05, 0.35),
                            (0.05, 0.395),
                            (0.045, 0.4),
                            (-0.045, 0.4),
                            (-0.05, 0.395),
                        ]
                    ]
                    for scale in (-0.897, -0.79, -0.73, -0.66, -0.61, -0.55, -0.3, 0,
                                  0.3, 0.55, 0.61, 0.66, 0.73, 0.79, 0.897)
                ],
            )
            for side in (-1, 1):
                disc(BRASS, side * breadth(center / HALF) * 0.833, center, 0.399, 0.0065, 0.002)

    for i in range(-5, 6):
        t = i / 8
        low = 0.032 + sheer(t)
        box(
            WALNUT,
            0,
            t * HALF,
            (low + 0.08) / 2,
            min(0.8, breadth(t) * 1.28),
            0.036,
            0.08 - low,
            0.002,
            "Floor bearer",
        )
    # Fit each floorboard to the inside of the frames at its own offset.
    for i in range(-4, 5):
        x = i * 0.089
        fits = [t for t in STATIONS if abs(x) + 0.045 < breadth(t) * 0.65 and sheer(t) < 0.04]
        loft(
            "Floorboard",
            HONEY if i % 2 else WALNUT,
            [
                [
                    (x + dx, HALF * t, z)
                    for dx, z in [
                        (-0.042, 0.079),
                        (0.042, 0.079),
                        (0.042, 0.105),
                        (0.038, 0.109),
                        (-0.038, 0.109),
                        (-0.042, 0.105),
                    ]
                ]
                for t in fits
            ],
        )


def prepare_wood(boat, texture):
    """Pack the editable material. Runtime uses the same UVs with one shared WebP."""
    image = bpy.data.images.load(str(texture), check_existing=True)
    if not image.packed_file:
        image.pack()
    materials = {}
    for i, ob in enumerate(sorted(boat.children, key=lambda obj: obj.name)):
        data = ob.data
        base = data.materials[0]
        if base.name not in WOOD:
            continue
        if base.name not in materials:
            mat = materials[base.name] = base.copy()
            mat.name = "Ash " + base.name
            nodes = mat.node_tree.nodes
            tex = nodes.new("ShaderNodeTexImage")
            tex.image = image
            tex.extension = "MIRROR"
            tex.location = (-720, 340)
            mix = nodes.new("ShaderNodeMixRGB")
            mix.location = (-370, 340)
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 1
            mix.inputs[1].default_value = base.diffuse_color
            mat.node_tree.links.new(tex.outputs[0], mix.inputs[2])
            mat.node_tree.links.new(mix.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
        data.materials[0] = materials[base.name]
        uv = data.uv_layers.new()
        for loop in data.loops:
            x, y, z = data.vertices[loop.vertex_index].co
            if ob.name.startswith(("Thwart", "Transom", "End deck", "Floor bearer", "Knee")):
                u, v = x, y + z
            elif ob.name.startswith("Frame"):
                u, v = abs(x) + z, y
            else:
                u, v = y, abs(x) + z if not ob.name.startswith("Floorboard") else x + z
            uv.data[loop.index].uv = (u / 0.45 + (i * 0.37) % 2, v / 0.45 + (i * 0.61) % 2)


def shade(ob, v):
    """Soft occlusion underneath seats and gunwales, stable through the rocking cycle."""
    x, y, z = v.co
    light = 0.81 + 0.19 * v.normal.z
    if ob.name.startswith(("Gunwale", "Inwale")):
        # Lighter worn edges on the narrow upper arris.
        light *= 0.98 + 0.15 * sin(22 * y) + 0.075 * cos(71 * y)
        if v.index % 5 == 3:
            light *= 2.15
    if ob.name.startswith("Floorboard"):
        # Heel wear along the open run between thwarts.
        light *= 1.08 + 0.52 * cos(3.5 * x) ** 2 + 0.09 * sin(24 * y + 8 * x)
    if ob.name.startswith("Thwart"):
        # Slightly polished middle, worn edges, dark joints and oar rests.
        light *= 0.24 if z < 0.398 else 0.84 + 0.28 * cos(6 * x) ** 2
        light *= 1 - 0.62 * max(0, 1 - abs(abs(x) - 0.42) / 0.055)
        if abs(x) > 0.78 * breadth(y / HALF):
            light *= 0.54
    if ob.data.materials[0].name == "Hardware":
        light *= 0.42 + 0.24 * v.normal.z
    if ob.name.startswith("Plank"):
        # Frames land on every fourth hull station. Darken the inner seam and its returns.
        if round(y / HALF * 32) % 4 == 0:
            light *= 0.39
        if abs(v.normal.z) > 0.45:
            light *= 0.4
    if ob.name.startswith(("Plank", "Frame", "Floorboard", "Transom")):
        light *= min(1, 0.36 + z * 1.14)
        distance = min(abs(y - seat) for seat in SEATS)
        if distance < 0.36 and z < 0.37:
            light *= 0.58 - 0.34 * cos(pi * distance / 0.36)
    if ob.name.startswith("Lap"):
        light *= min(1, 0.38 + z * 3.5)
        # The previous lap shades a narrow strip just under its exposed lower edge.
        if v.index % 6 in (2, 3):
            light *= 0.62 if v.index % 6 == 2 else 0.27
        # Local rubbing at the dock and a damp lower edge.
        if z > 0.29:
            light *= 1 + (0.35 + 0.24 * sin(y * 36)) * sin(y * 7) ** 6
        elif z < 0.09:
            light *= 0.55
    return light
