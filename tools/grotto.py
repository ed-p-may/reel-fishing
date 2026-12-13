"""Fractured ledges, glow-worm curtains, moss and pockets of luminous quartz."""

from math import cos, sin, tau
from random import Random

from mathutils import Vector

from blender_parts import ball, group as begin, loft, mesh


def root(color, points, width):
    """Taper a fluted, twisting root along its centreline."""
    path = list(map(Vector, points))
    rings = []
    for i, p in enumerate(path):
        t = i / (len(path) - 1)
        tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if not i:
            axis = tangent.orthogonal()
        normal = tangent.cross(axis).normalized()
        axis = normal.cross(tangent)
        r = width * (.026 + (1 - t) ** 1.34)
        rings.append([p + r * (1 + .16 * sin(4 * a + 5 * t)) * (axis * cos(a) + normal * sin(a))
                      for a in (j * tau / 9 for j in range(9))])
    loft("Root", color, rings, True)


def hollow(x, y, amber):
    # The broken lip folds back into a hollow with amber fungus on the bark.
    rings = []
    for h, r in [(-.41, .82), (.42, .55), (1.03, .44), (1.61, .47), (1.61, .31), (1.05, .24)]:
        ring = []
        for j in range(36):
            a = tau * j / 36
            radius = r * (1 + .13 * sin(7 * a + h * .56) + .07 * sin(15 * a))
            lip = .34 * sin(3 * a) + .14 * cos(17 * a) if h > 1.6 else 0
            ring.append((x + radius * cos(a) + .21 * h, y + radius * sin(a), h + lip))
        rings.append(ring)
    loft("Snag", "594128", rings)
    for j in range(16):
        a = j * 2.4
        points = []
        for k in range(15):
            t = k / 14
            r = .34 + 1.38 * t
            bend = a + .21 * sin(7 * t + j)
            points.append((x + r * cos(bend) + .22 * (1 - t), y + r * sin(bend),
                           1.18 * (1 - t) ** 3 + .1 * sin(t * 9 + j) - .06))
        root("593c26" if j % 2 else "49351f", points, .15 + .055 * sin(j))
    for j in range(18):
        z = .37 + .053 * j
        a = 2.62 + 1.12 * sin(j * .74)
        u, v = x + .22 * z + .49 * cos(a), y + .49 * sin(a)
        r = .12 + .076 * sin(j * 1.32)
        ball(amber, u, v, z, r, r, .033, "Honey shelf", 10)
        ball("ab561c", u, v, z + .027, .91 * r, .91 * r, .048, "Cap", 10)


def passage(name, seed, hue):
    begin(name)
    rng = Random(seed)
    rand = rng.uniform
    moss = ["394333", "524936", "364336", "484c3d"]
    ice = name == "Icefall"
    marsh = name == "Rootwood"
    if ice:
        shale = ["49536b", "748093", "516880", "475d75"]
    elif marsh:
        shale = ["61503a", "565238", "4c4838", "716041"]
    else:
        shale = ["32333c", "383640", "433f48", "384247"]

    def block(x, y, z, w, d, h, color=None):
        # Slumped slabs with a common fault direction but different fractures.
        corners = [(cos(i * tau / 10) * rand(.79, 1.11), sin(i * tau / 10) * rand(.8, 1.09))
                   for i in range(10)]
        rings = []
        for level, taper in [(-1, .54), (-.55, .94), (.34, 1), (.85, .68), (1, .43)]:
            rings.append([(x + u * w * taper + level * min(.32, w * .25),
                           y + v * d * taper + rand(-.09, .09) * d,
                           z + level * h + min(.31, h * .4) * u + rand(-.09, .09) * h)
                          for u, v in corners])
        loft("Gneiss", color or rng.choice(shale), rings)

    def geode(x, y, z, size, down=1):
        block(x, y, z, size * .64, size * .55, .29, "35465a")
        for i in range(9 if ice else 7):
            a = i * 2.4
            s = size * rand(.42, 1.17) * (1.63 if ice else 1)
            u, v = cos(a) * size, sin(a) * size
            rings = []
            for rise, radius in [(0, .133), (.68, .123), (.86, .09), (1, .002)]:
                k = .28 + (.13 if ice else .47) * rise
                rings.append([(x + u * k + s * radius * cos(j * tau / 6),
                               y + v * k + s * radius * sin(j * tau / 6),
                               z + down * rise * s) for j in range(6)])
            loft("Quartz", rng.choice([hue, hue, "a3dfff" if ice else "4e818d"]), rings)

    def curtain(x, y, z, length):
        for j in range(7):
            u, v = x + rand(-.31, .31), y + rand(-.12, .12)
            h = rand(.24, 1) * length
            points = []
            for i in range(8):
                t = i / 7
                w = (.042 - .034 * t) * (1 + .37 * sin(i * 2))
                p = u + .074 * sin(t * 5 + j)
                points.extend([(p + s * w, v + .14 * t + w * s * sin(i), z - t * h)
                               for s in (-1, 1)])
            mesh("Moss streamer", rng.choice(moss), points,
                 [(k, k + 1, k + 3, k + 2) for k in range(0, 14, 2)])
            if j % 2 and not marsh:
                ball(hue, *points[-1], .024, .025, .047, "Glow drop", 6)

    for side in (-1, 1):
        for y in (-2.4, .3, 2.45):
            x = side * rand(3.8, 4.12)
            block(x, y, .65, 2.22, 2.4, 1.76)
            block(x, y, 2.22, 2.03, 2.2, rand(1.14, 1.85))
            block(x * .93, y, 3.89, 2.26, 2.14, rand(.91, 1.32))
        for i in range(17):
            block(side * rand(4.1, 6.4), rand(-4.7, 4.7), .23, rand(.7, 1.8),
                  rand(.75, 1.95), rand(.56, 1.54))
        for i in range(12):
            x, y = side * rand(1.86, 2.38), rand(-4.15, 4.15)
            block(x, y, .21, rand(.37, .84), rand(.48, 1), rand(.38, .82))
            if i % 5 == 0 and not marsh:
                geode(x * .9, y, .34, rand(.46, .93))
        for end in (-1, 1):
            # Off-centre buttresses and a squat overhang at each entrance.
            y = end * rand(3.47, 4)
            block(3.7 * side, y, 1.39, 1.58, 1.46, 1.99)
            block(2.7 * side, y * .9, 3.83, 1.44, 1.26, 1.02)
            if ice:
                # Split columns fan outward above a hanging curtain of ice.
                for i in range(6):
                    u = side * (2.5 + i * .53)
                    block(u, y, 1.81, .63, 1.08, rand(2.1, 3.89))
                    geode(u, y * 1.26, .19, rand(.97, 1.86))
            elif marsh:
                # Each main root unravels into crooked feeder roots.
                for j in range(7):
                    u = (1.86 + j * .4) * side
                    points = []
                    for k in range(25):
                        t = k / 24
                        q = (u + .31 * sin(t * 8 + j) + .09 * sin(t * 22 + j),
                             y * (.86 + .39 * sin(t * 2.52)) + .13 * cos(17 * t + j),
                             4.86 - t * (4.42 + .53 * cos(j)))
                        points.append(q)
                        if k in (5, 8, 10, 13):
                            curtain(*q, .79)
                        if k in (7, 11, 14):
                            root("674e32", [(q[0] + .061 * m * sin(j + k) + .08 * sin(m * .76),
                                              q[1] + .16 * sin(m * .58), q[2] - m * .112)
                                             for m in range(12)], .061)
                    root("473323", points, .26 if j % 3 else .34)
                if side == 1:
                    hollow(1.89, y * 1.35, hue)
            else:
                geode(side * 2.45, y * 1.23, .17, 1.47 if side == -1 else .72)
            for i in range(7):
                u = rand(2.06, 4.16) * side
                v = y * rand(1.04, 1.19)
                block(u, v, .28, .77, .67, rand(.32, .83), rng.choice(moss + shale))
            curtain(1.84 * side, y * .91, 3.68, 1.27)
    for y in (-1.4, 1.33):
        block(0, y, 4.48, 3.72, 1.93, .76)
        block(rand(-1.3, 1.3), y, 4.91, 3.35, 1.55, .63)
        for i in range(6):
            x = rand(-2.8, 2.8)
            block(x, y * 1.79, 4.48, rand(.56, 1.32), 1.04, rand(.61, .97))
            curtain(x, y * 2.02, 4.14, rand(.52, 1.2))
        if ice:
            for i in range(-4, 5):
                geode(i * .45, 2.12 * y, 4.2, rand(.49, .92), -1)
        elif marsh:
            for i in range(-6, 7):
                curtain(i * .38, 2.25 * y, 4.13, 1.53 + .55 * sin(i))
        else:
            geode(rand(-1.4, 1.4), y, 3.85, .56, -1)


def build():
    passage("Grotto", 731, "79ffdc")
    passage("Rootwood", 819, "ffca57")
    passage("Icefall", 1425, "a3dfff")
