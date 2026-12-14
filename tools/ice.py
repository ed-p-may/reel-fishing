"""Three winter expeditions that ended abruptly. Local +Y is forward, Z=0 is the bed."""

from math import cos, sin, tau
from random import Random

from blender_parts import group as begin, box, rod, loft, path, disc, ball

tire, ink, steel, chrome = '252b34', '101c26', 'bccacf', 'e2e6db'
ivory, glass, orange, yellow, red = 'fff2ce', '255364', 'ef651e', 'ffda28', 'e32b42'
lamp, stop, amber = 'fff5ae', 'ff4233', 'ffac25'
rust, teal = '91412b', '059892'
sides = (-1, 1)


def finish(part, color):
    if part.startswith(('Rack', 'Guard', 'Bash bar', 'Beam', 'Marker frame')):
        return 'Alloy'
    if part.startswith(('Cooler', 'Bobber', 'Float', 'Webbing')):
        return 'Rubber'
    if part.startswith(('Hardtop pillar', 'Bonnet', 'Hood', 'Pressed roof rib', 'Wimbledon white roof')):
        return 'Coachwork'
    if part.startswith(('Drip rail', 'Bumper.', 'Bright grille surround', 'Grille slat', 'Beltline')) or part == 'Bumper':
        return 'Brightwork'
    if part.startswith(('Vanity plate', 'Enamel letter')):
        return 'Badge'
    if part.startswith(('Quarter light', 'Hatch glass')):
        return 'AutoGlass'
    if part.startswith(('Scarf', 'Lucky dice', 'Pleated insert', 'Bucket seat')):
        return None
    if part.startswith('Canary cowl'):
        return 'Cowl'
    if color == glass:
        return 'Glazing'
    if color in (tire, ink):
        return 'Rubber'
    if color in (steel, chrome, '94412b', '776e60', '829487'):
        return 'Alloy'
    if color in (orange, yellow, teal, ivory, red):
        return 'Enamel'
    return None


def panel(c, x, width, outline, name):
    """Side elevation in y,z extruded across the chassis."""
    loft(name, c, [[(x + s * width / 2, y, z) for y, z in outline] for s in sides])


def fairing(c, stations, name, smooth=False):
    # Slab sides below the shoulder, rolled over to the crown.
    if name == 'Canary cowl':
        shoulder = [(1, .62), (.996, .65), (.79, .986), (.77, 1)]
    else:
        shoulder = [(1, .65), (.76, .94)]
    half = [(.75, 0), (1, .24), *shoulder]
    profile = [(-.75, 0)] + half + [(0, 1)] + [(-x, z) for x, z in reversed(half[1:])]
    loft(name, c, [[(x*w, y, low + (high-low)*k) for x, k in profile]
                   for y, w, low, high in stations], smooth)


def weeds(x, y, z, size):
    """Strands of pondweed caught in a fitting and drifting upwards."""
    for j, c in enumerate(['547038', '91a941', '728333', 'a1ac48']):
        rings = []
        for i in range(8):
            t = i / 7
            a = x + size * (0.12 * sin(t * 6 + j) + 0.18 * (j - 1) * t)
            b = y + size * (0.12 * cos(t * 6 + j) + 0.36 * t * t)
            h = z + size * t * (1 - 0.16 * j)
            w = size * (0.005 + 0.052 * sin(t * 3.12))
            rings.append([(a - w, b, h), (a, b + 0.36 * w, h), (a + w, b, h), (a, b - 0.22 * w, h)])
        loft('Pondweed', c, rings)


def scale(x, y, z, size):
    """Streaks of oxide running down an exposed seam."""
    rng = Random(round(y * 100))
    for i in range(9):
        h = size * rng.uniform(0.12, 1)
        a = y + size * rng.uniform(-0.85, 0.85)
        w = size * rng.uniform(0.04, 0.24)
        b = z - rng.random() * size * 0.13
        panel(
            [rust, 'b6592d', '62352c'][i % 3],
            x,
            0.006 + i * 0.001,
            [
                (a - w, b),
                (a + w, b + w * 0.45),
                (a + w * 0.8, b - h * 0.38),
                (a + 0.2 * w, b - h),
                (a - 0.5 * w, b - h * 0.58),
            ],
            'Rust bloom',
        )


def wheel(x, y, z, r, w, s, spare=False, quad=False):
    # Local tyre coordinates also accommodate the tailgate carrier.
    def p(a, radius, depth):
        u, v, d = r * radius * sin(a), r * radius * cos(a), w * s * depth
        return (x + u, y + d, z + v) if spare else (x + d, y + u, z + v)

    def cap(c, radius, lo, hi, n=20):
        rod(c, p(0, 0, lo), p(0, 0, hi), r * radius, n, 'Wheel')

    rings = [(-0.48, 0.57), (-0.5, 0.79), (-0.34, 0.95), (0.34, 0.95), (0.5, 0.79), (0.48, 0.57)]
    loft('Balloon tyre', tire, [[p(i * tau / 28, b, d) for i in range(28)] for d, b in rings], True)
    for j in range(18 if quad else 24):
        a = j * tau / (18 if quad else 24)
        for side in sides:
            loft(
                'Chevron tread',
                ink,
                [
                    [
                        p(a + t + side * 0.05, b, side * d)
                        for t, d in [(-0.07, -0.01), (0.07, -0.01), (0.17, 0.43), (0.02, 0.43)]
                    ]
                    for b in (0.86, 1)
                ],
            )
    cap(ink if quad else ivory, 0.598, 0.45, 0.51)
    cap(steel, 0.493, 0.51, 0.53)
    cap(ink, 0.423, 0.53, 0.54)
    cap(steel if quad else ivory, 0.34, 0.54, 0.56)
    cap(red if quad else chrome, 0.182, 0.56, 0.65)
    for j in range(5):
        a = tau * j / 5
        rod(tire, p(a, 0.25, 0.55), p(a, 0.25, 0.59), r * 0.05, 6, 'Lug')


def lettering(word, y, z, h, c):
    """Raised block letters. Keep the export independent of installed fonts."""
    alphabet = {
        'I': '111010010010111',
        'C': '111100100100111',
        'E': '111100110100111',
    }
    step = h / 5
    direction = 1 if y < 0 else -1
    for j, char in enumerate(word):
        for i, pixel in enumerate(alphabet[char]):
            if pixel == '1':
                x = direction * ((j - (len(word) - 1) / 2) * 4.6 + i % 3 - 1) * step
                box(c, x, y, z + (2 - i // 3) * step, step, 0.009, step, 0, 'Enamel letter')


def bronco():
    begin('Bronco')
    box(ink, 0, 0, 0.52, 1.36, 3.58, 0.29, 0.06, 'Frame')
    box(ink, 0, -0.124, 0.749, 1.47, 3.39, 0.213, 0.021, 'Cab floor')
    box(orange, 0, 1.139, 0.98, 1.58, 1.532, 0.35, 0.033, 'Bonnet')
    box(orange, 0, -1.313, 0.98, 1.58, 1.182, 0.35, 0.033, 'Rear body')
    box(tire, 0, 0.376, 1.068, 1.489, 0.198, 0.201, 0.028, 'Dash')
    for s in sides:
        box(orange, s * 0.792, 0, 0.98, 0.156, 3.81, 0.35, 0.032, 'Shoulder')
    # One stamped lid with a shallow raised centre and a turned-down hem.
    section = [(0, 1.217), (.47, 1.212), (.52, 1.202), (.57, 1.184),
               (.694, 1.18), (.733, 1.17), (.745, 1.144)]
    crown = [(-x, z) for x,z in reversed(section[1:])] + section
    loft('Hood', orange, [[(x, y, z - fall) for x,z in crown] +
         [(.745, y, 1.12), (-.745, y, 1.12)]
         for y, fall in [(.451, .01), (.47, 0), (1.69, .012), (1.843, .023), (1.87, .04)]], True)
    box('292728', 0, -1.31, 1.16, 1.45, .91, .026, .009, 'Cargo liner')
    for j in range(-5, 6):
        box(tire, j*.12, -1.31, 1.176, .04, .82, .014, .005, 'Cargo rib')
    for s in sides:
        path(rust, [(s*.734, .48, 1.172), (s*.734, 1.835, 1.172),
                    (s*.698, 1.865, 1.17)], .008)
        for j in range(8):
            box('513d2d', s*(.113 + .046*j), .567, 1.216, .016, .089, .004, .002, 'Cowl vent')
        for y in (.516, 1.754):
            rod('695849', (s*.667,y,1.194), (s*.667,y,1.211), .019, 8, 'Catch')
        for z in (.715, .927):
            box(orange, s*.885, .457, z, .015, .105, .039, .005, 'Door hinge')
            rod(rust, (s*.902,.457,z-.028), (s*.902,.457,z+.028), .013, 7, 'Hinge pin')
        for y in (-1.736, .208):
            scale(s*.861, y, 1.688, .092)
    box(orange, 0, -1.8, 0.741, 1.73, 0.218, 0.38, 0.034, 'Tailgate')
    box(orange, 0, 1.794, 0.748, 1.72, 0.214, 0.37, 0.034, 'Valance')
    for y in (-1.15, 1.15):
        rod(tire, (-0.82, y, 0.385), (0.82, y, 0.385), 0.074, 12, 'Axle')
        box(steel, 0, (1 if y > 0 else -1) * 1.937, 0.583, 1.86, 0.156, 0.137, 0.038, 'Bumper')
        for s in sides:
            x = s * 0.872
            wheel(s * 0.79, y, 0.385, 0.385, 0.267, s)
            # Folded steel wheel arch and narrow bright trim.
            outline = [
                (y + 0.46 * cos(i * tau / 20), 0.395 + 0.464 * sin(i * tau / 20)) for i in range(1, 10)
            ]
            panel(
                orange,
                s * 0.801,
                0.154,
                outline + [(y - 0.45, 0.98), (y + 0.45, 0.98)],
                'Wheel housing',
            )
            path(ivory, [(x * 1.015, a, b) for a, b in outline], 0.021)
            box(
                '915529' if y > 0 else '813224',
                x * 1.012,
                y * 1.47,
                0.82,
                0.024,
                0.154,
                0.046,
                0.009,
                'Marker',
            )
    for s in sides:
        x = s * 0.87
        box(orange, s * 0.802, 0, 0.728, 0.15, 1.44, 0.442, 0.022, 'Rocker')
        for end in sides:
            box(orange, s * 0.802, end * 1.74, 0.739, 0.15, 0.315, 0.37, 0.02, 'Quarter panel')
        box(steel, x, 0, 1.044, 0.022, 3.764, 0.033, 0.009, 'Beltline')
        box(ivory, x * 1.01, 0, 0.99, 0.013, 3.761, 0.046, 0, 'Ranger stripe')
        box(steel, x * 1.014, 0, 0.546, 0.066, 1.374, 0.056, 0.01, 'Sill')
        path(
            rust,
            [
                (x * 1.011, a, b)
                for a, b in [(-0.597, 1.14), (-0.597, 0.607), (0.452, 0.607), (0.452, 1.14)]
            ],
            0.006,
        )
        box(chrome, x * 1.04, -0.427, 1.081, 0.041, 0.161, 0.031, 0.011, 'Handle')
        for y in (0.407, -0.604, -1.797):
            box(
                ivory,
                s * 0.788,
                y,
                1.426,
                0.078,
                0.089,
                0.576,
                0.014,
                'Hardtop pillar',
                0.307 if y > 0 else 0,
            )
        box(glass, s * 0.788, -1.2, 1.426, 0.043, 1.153, 0.527, 0.017, 'Quarter light')
        box(steel, s * 0.79, -1.337, 1.426, 0.053, 0.026, 0.53, 0, 'Slider rail')
        path(chrome, [(x, 0.34, 1.115), (s * 1.011, 0.34, 1.241), (s * 1.011, 0.34, 1.34)], 0.016)
        box(chrome, s * 1.018, 0.34, 1.372, 0.141, 0.049, 0.126, 0.024, 'Wing mirror')
        box(ink, s * 1.018, 0.311, 1.372, 0.117, 0.011, 0.103, 0.005, 'Mirror glass')
        box('674c37', s * 0.405, -0.066, 0.92, 0.52, 0.473, 0.134, 0.057, 'Bucket seat')
        box('a96637', s * 0.405, -0.347, 1.088, 0.52, 0.134, 0.567, 0.061, 'Saddle vinyl', 0.146)
        box('674c37', s * 0.405, -0.275, 1.11, 0.394, 0.054, 0.426, 0.021, 'Pleated insert', 0.146)
        box('813224', s * 0.784, -1.917, 0.882, 0.105, 0.055, 0.239, 0.019, 'Tail lamp')
        box(chrome, s * 0.784, -1.945, 0.839, 0.106, 0.009, 0.024, 0, 'Divider')
        scale(s * 0.88, -0.48, 0.779, 0.167)
        scale(s * 0.881, 1.72, 0.792, 0.063)

    box(ivory, 0, -0.762, 1.736, 1.715, 2.263, 0.134, 0.062, 'Wimbledon white roof')
    box(steel, 0, -0.762, 1.681, 1.764, 2.299, 0.034, 0.011, 'Drip rail')
    for i in range(-3, 4):
        box(ivory, i * 0.196, -0.776, 1.804, 0.071, 1.857, 0.023, 0.011, 'Pressed roof rib')
    box(glass, 0, -1.798, 1.427, 1.532, 0.05, 0.511, 0.017, 'Hatch glass')
    box(ivory, 0, -1.798, 1.171, 1.642, 0.106, 0.09, 0.016, 'Liftgate')
    box(glass, 0, 0.401, 1.424, 1.55, 0.044, 0.552, 0.014, 'Windshield', 0.307)
    for x in (-0.342, 0.389):
        rod(ink, (x + 0.134, 0.367, 1.626), (x - 0.137, 0.49, 1.259), 0.012)
        rod(tire, (x - 0.344, 0.497, 1.248), (x + 0.076, 0.488, 1.279), 0.014)
    # Dark seals and a branching fracture against the raked glass.
    for sign in sides:
        x = sign*.738
        path(ink, [(x, .508, 1.191), (x, .357, 1.645), (0, .357, 1.645)], .026)
        path(ink, [(x, .508, 1.191), (0, .508, 1.191)], .028)
        path(ink, [(sign*.744,-1.831,1.188), (sign*.744,-1.831,1.663),
                   (0,-1.831,1.663)], .013)
        for end in (-1.747, -.66):
            path(ink, [(sign*.817,end,1.181), (sign*.817,end,1.65)], .023)
        for z in (1.181, 1.65):
            path(ink, [(sign*.817,-1.747,z), (sign*.817,-.66,z)], .023)
    for line in [[(.168,1.674),(.13,1.57),(.17,1.51),(.135,1.443),(.239,1.24)],
                 [(.135,1.443),(.235,1.459),(.288,1.422),(.398,1.417)],
                 [(.17,1.51),(.05,1.53),(-.037,1.48)]]:
        path('c8d7c8', [(x,.429-(z-1.424)*.317,z) for x,z in line], .005)
    path('adbfaf', [(x,-1.83,z) for x,z in [(-.53,1.66),(-.47,1.56),(-.52,1.482),
                                            (-.48,1.4),(-.54,1.35)]], .0045)
    # Open side windows reveal fuzzy dice hanging from the mirror.
    box(tire, 0, 0.291, 1.593, 0.234, 0.055, 0.077, 0.013, 'Rear view mirror')
    for s in sides:
        z = 1.416 + s * 0.031
        rod(ivory, (0, 0.265, 1.584), (s * 0.05, 0.202, z), 0.004, 6)
        box(red, s * 0.05, 0.202, z, 0.084, 0.084, 0.084, 0.014, 'Lucky dice')
        for i in range(-1, 2):
            rod(
                ivory,
                (s * 0.089, 0.202 + i * 0.02, z + i * 0.02),
                (s * 0.095, 0.202 + i * 0.02, z + i * 0.02),
                0.007,
                8,
            )
    rod(tire, (-0.406, 0.386, 1.05), (-0.406, 0.118, 1.186), 0.031)
    path(
        ink,
        [
            (
                -0.406 + sin(i * tau / 16) * 0.164,
                0.118 + 0.081 * cos(i * tau / 16),
                1.186 + 0.134 * cos(i * tau / 16),
            )
            for i in range(17)
        ],
        0.015,
    )
    box(steel, 0, 1.911, 0.912, 1.702, 0.062, 0.409, 0.028, 'Bright grille surround')
    box(ink, 0, 1.948, 0.921, 1.132, 0.03, 0.294, 0.012, 'Radiator')
    for i in range(-3, 4):
        box(chrome, 0, 1.967, 0.922 + 0.043 * i, 1.14, 0.017, 0.018, 0, 'Grille slat')
    for s in sides:
        for c, y, r in [(ink, 1.951, 0.133), (chrome, 1.968, 0.117), ('829487', 1.986, 0.095)]:
            rod(c, (s * 0.703, y - 0.019, 0.952), (s * 0.703, y, 0.952), r, 24, 'Sealed beam')
        for j in range(-4, 5):
            h = (.095**2 - (.02*j)**2)**.5
            x = s*.703 + .02*j
            rod('b0af8f', (x,1.987,.952-h), (x,1.987,.952+h), .003, 6, 'Lens flute')
        box('915529', s * 0.704, 1.96, 0.765, 0.163, 0.039, 0.056, 0.012, 'Indicator')
        box(ink, s * 0.524, 2.014, 0.598, 0.064, 0.054, 0.198, 0.02, 'Bumper guard')
    # Exposed front seam traps rust and a run of water stains.
    for i in range(17):
        x = .783*sin(4.61*i)
        drop = .01 + .063*(.5+.5*cos(i*3.4))
        box(rust, x, 1.98, 1.11-drop/2, .009+.012*(i%3), .006, drop, .002, 'Grille oxide')
    # Rounded cast strokes stand proud of the grille.
    for center, strokes in zip((.248, .085, -.084, -.245), [
        [[(-4,-7),(-4,7),(4,7)], [(-4,1),(2,1)]],
        [[(-2,7),(2,7),(4,5),(4,-5),(2,-7),(-2,-7),(-4,-5),(-4,5),(-2,7)]],
        [[(-4,-7),(-4,7),(2,7),(4,5),(4,2),(2,0),(-4,0)],[(0,0),(4,-7)]],
        [[(-4,-7),(-4,7),(1,7),(4,4),(4,-4),(1,-7),(-4,-7)]],
    ]):
        for stroke in strokes:
            path('ad4928', [(center-x*.011, 1.989, .924+z*.011) for x,z in stroke], .014)
    box(ivory, 0, 2.026, 0.58, 0.32, 0.017, 0.146, 0.006, 'Vanity plate')
    lettering('ICE', 2.039, 0.58, 0.089, teal)
    box(tire, 0.142, -1.968, 1.02, 0.623, 0.13, 0.106, 0.01, 'Swing away carrier')
    wheel(0.148, -2.093, 1.033, 0.385, 0.275, -1, spare=True)
    weeds(-0.687, 1.948, 0.694, 0.33)
    weeds(0.502, -2.07, 1.151, 0.393)
    weeds(-0.957, 0.333, 1.332, 0.357)


def controls(y, z):
    rod(steel, (0, y + 0.105, z - 0.446), (0, y, z - 0.077), 0.032)
    for s in sides:
        path(
            steel,
            [(0, y, z - 0.092), (0.149 * s, y, z - 0.092), (0.226 * s, y, z), (0.346 * s, y - 0.05, z)],
            0.017,
        )
        rod(ink, (0.239 * s, y, z), (0.381 * s, y - 0.066, z), 0.026, 10, 'Grip')
        rod(chrome, (0.236 * s, y, z - 0.024), (0.351 * s, y + 0.03, z - 0.046), 0.009, 8, 'Brake')
    box(tire, 0, y, z - 0.077, 0.236, 0.087, 0.097, 0.028, 'Bar pad')


def spring(a, b, color=red):
    x, y, z = a
    rod(steel, a, b, 0.024)
    path(
        color,
        [
            (
                x + (b[0] - x) * i / 36 + 0.048 * cos(i * tau / 6),
                y + 0.048 * sin(i * tau / 6),
                z + (b[2] - z) * i / 36,
            )
            for i in range(37)
        ],
        0.01,
    )


def sled():
    begin('Sled')
    # Endless track and bogies.
    panel(
        ink,
        0,
        0.396,
        [
            (-1.33, 0.103),
            (-1.239, 0.026),
            (-0.161, 0.026),
            (0.269, 0.208),
            (0.247, 0.335),
            (-1.262, 0.276),
        ],
        'Track',
    )
    for i in range(18):
        box(tire, 0, -1.217 + 0.063 * i, 0.033, 0.416, 0.026, 0.066, 0, 'Cleat')
    box(teal, 0, -0.56, 0.324, 0.477, 1.648, 0.109, 0.029, 'Tunnel')
    box(yellow, 0, -1.274, 0.409, 0.49, 0.341, 0.119, 0.026, 'Ducktail')
    box(ink, 0, -1.448, .418, .287, .034, .083, .015, 'Tail light surround')
    box('842f24', 0, -1.463, .418, .242, .023, .052, .01, 'Tail light')
    fairing(
        tire,
        [
            (-1.196, 0.179, 0.373, 0.611),
            (-1.112, 0.215, 0.355, 0.652),
            (-0.789, 0.214, 0.355, 0.627),
            (-0.505, 0.192, 0.362, 0.572),
            (-0.178, 0.201, 0.337, 0.614),
            (0.086, 0.187, 0.328, 0.724),
        ],
        'Long saddle', True,
    )
    fairing(
        ink,
        [
            (-0.124, 0.26, 0.232, 0.426),
            (0.265, 0.387, 0.203, 0.531),
            (0.919, 0.306, 0.271, 0.532),
            (1.163, 0.133, 0.422, 0.49),
        ],
        'Belly pan',
    )
    fairing(
        yellow,
        [
            (-0.058, 0.273, 0.389, 0.664),
            (0.096, 0.356, 0.37, 0.843),
            (0.334, 0.402, 0.373, 0.838),
            (.64, .391, .368, .758),
            (.791, .379, .441, .71),
            (.965, .309, .475, .635),
            (1.068, .235, .454, .577),
            (1.145, .156, .47, .538),
            (1.204, .093, .483, .511),
        ],
        'Canary cowl', True,
    )
    # A bead follows the stepped belly joint up to the nose.
    for s in sides:
        path('4b392b', [(s*x, y, z) for x, y, z in [
            (.355,.096,.471),(.402,.334,.476),(.391,.64,.46),
            (.379,.791,.502),(.309,.965,.513),(.235,1.068,.494)]], .009)
    # Scuffed paint and a broken racing stripe on each shoulder.
    for side in (-1, 1):
        for j in range(11):
            y = .36 + j * .054
            x = side * (.396 - .045 * (y - .36) - max(0, y - .79) * .38)
            z = .626 - .16 * (y - .36)
            if j not in (4, 9):
                box(teal, x, y, z, .016, .055, .046, .003, 'Faded stripe', -.16)
            ball('87512e', x, y, z - .028 + .038 * sin(j * 2.2), .012,
                 .013 + (j % 3) * .01, .008 + .006 * (j % 2), 'Chip', 6)
    fairing(
        teal,
        [
            (0.189, 0.135, 0.79, 0.859),
            (0.371, 0.149, 0.746, 0.855),
            (0.77, 0.097, 0.665, 0.745),
            (1.068, 0.057, 0.532, 0.633),
            (1.123, 0.035, 0.506, 0.568),
        ],
        'Racing stripe',
    )
    box(ink, 0, 0.633, 0.788, 0.393, 0.222, 0.111, 0.053, 'Light pod', -0.352)
    box('63574c', 0, .739, .753, .333, .048, .088, .022, 'Pitted bezel', -.352)
    box('829487', 0, .752, .749, .292, .03, .057, .014, 'Headlamp', -.352)
    for j in range(-6, 7):
        rod('b8b997', (j*.021, .775, .765), (j*.021, .761, .721), .003, 5, 'Lens flute')
    controls(-0.182, 0.951)
    # Stitched bolsters, a raised piping seam and slack control cables.
    for s in sides:
        path('645347', [(s * x, y, z) for x, y, z in [
            (.14, -1.19, .591), (.165, -1.11, .64), (.166, -.79, .615),
            (.15, -.505, .56), (.154, -.178, .602)]], .008)
        path(ink, [(s * .28, -.17, .944), (s * .29, -.126, .914),
                   (s * .22, -.105, .782), (s * .095, -.079, .704)], .009)
    for y, z in [(-.924, .641), (-.862, .635), (-.8, .629)]:
        rod(ink, (-.151, y, z), (.151, y, z), .007, 6, 'Saddle seam')
    # Split saddle vinyl curled back over a narrow opening in the foam.
    for x, y, z, angle in [(-.068, -.683, .608, .14), (.073, -.993, .646, .083)]:
        for j in range(5):
            u = x + .007 * sin(1.8*j)
            v = y + (j - 2)*.027
            h = z - angle*(v - y) - abs(u)*.062
            ball('251c18', u, v, h, .037, .032, .006, 'Split', 8)
            ball('a47c45', u, v, h+.004, .012+.005*sin(j), .025, .006, 'Foam', 8)
            rod(tire, (u-.027, v-.014, h+.007), (u-.022, v+.014, h+.013), .007, 6, 'Curl')
    # Wraparound windshield.
    screen = []
    for i in range(-10, 11):
        t = i / 10
        screen.append((.33*t, .33 - .286*t*t, 1.147 - .1*t*t - .333*t**10))
    loft(
        'Windshield',
        glass,
        [
            [(x, y, z), (x, y + 0.012, z), (x, base + 0.012, 0.688), (x, base, 0.688)]
            for x, y, z in screen
            for base in (0.445 - 1.19 * x * x,)
        ],
    )
    path(steel, screen, .007)
    # Star fracture in the bent screen. Follow the front face as it curves.
    def crack(points):
        line = []
        for x, z in points:
            t = x / .33
            top = 1.147 - .1*t*t - .333*t**10
            low = .445 - 1.19*x*x
            line.append((x, low + .014 + (.33 - .286*t*t - low)*(z - .688)/(top - .688), z))
        path('a3b9ab', line, .0024)
    crack([(-.205,.819),(-.172,.87),(-.181,.905),(-.143,.976),(-.15,1.03),(-.117,1.13)])
    crack([(-.143,.976),(-.077,.956),(-.041,.967),(.021,.931)])
    crack([(-.143,.976),(-.199,.99),(-.252,1.057)])
    crack([(-.077,.956),(-.088,.921),(-.071,.889)])
    for s in sides:
        path(ink, [(s*.33,.044,.714), (s*.316,.194,.705), (s*.258,.365,.692)], .014)
        for j in range(3):
            x = s * (.15 + .05 * j)
            y = .445 - 1.19 * x*x
            rod(steel, (x,y,.704), (x,y+.024,.704), .012, 8, 'Windshield stud')
    for s in sides:
        for y in (-1.198, -0.902, -0.58, -0.263):
            for c, r, d in [(tire, 0.112, 0.216), (steel, 0.079, 0.224), (ink, 0.041, 0.23)]:
                rod(c, (s * 0.189, y, 0.144), (s * d, y, 0.144), r, 14, 'Bogie')
        box('413b31', s * 0.302, -0.43, 0.282, 0.177, 1.372, 0.055, 0.012, 'Running board')
        for i in range(9):
            box(ink, s * 0.305, -0.86 + i * 0.096, 0.316, 0.157, 0.034, 0.014, 0, 'Grip')
        path(
            '776e60',
            [(s * 0.172, -0.312, 0.516), (s * 0.263, -0.933, 0.551), (s * 0.199, -1.227, 0.418)],
            0.018,
        )
        panel(
            teal,
            s * 0.37,
            0.077,
            [
                (0.094, 0.518),
                (0.537, 0.673),
                (0.466, 0.569),
                (0.774, 0.56),
                (0.281, 0.445),
                (0.367, 0.528),
            ],
            'Lightning bolt',
        )
        panel(
            ivory,
            s * 0.408,
            0.01,
            [
                (0.098, 0.495),
                (0.487, 0.634),
                (0.423, 0.551),
                (0.721, 0.551),
                (0.321, 0.465),
                (0.402, 0.536),
            ],
            'Flash',
        )
        for j in range(4):
            box(
                ink,
                s * (0.386 + j * 0.004),
                0.61 - 0.055 * j,
                0.476,
                0.018,
                0.023,
                0.069,
                0,
                'Louver',
                -0.35,
            )
        x = s * 0.488
        panel(
            ink,
            x,
            0.154,
            [
                (0.115, 0.052),
                (0.21, 0),
                (1.277, 0),
                (1.458, 0.062),
                (1.59, 0.208),
                (1.601, 0.277),
                (1.54, 0.261),
                (1.412, 0.133),
                (1.242, 0.064),
                (0.24, 0.064),
            ],
            'Ski',
        )
        path(ink, [(x, .192, .057), (x, 1.233, .068), (x, 1.419, .135),
                   (x, 1.536, .26)], .026)
        path(yellow, [(x, 1.575, 0.234), (x, 1.359, 0.291), (x, 1.141, 0.059)], 0.023)
        path(teal, [(s * 0.239, 0.348, 0.26), (x, 0.76, 0.111), (s * 0.246, 0.988, 0.331)], 0.027)
        rod(steel, (x, 0.76, 0.046), (x, 0.76, 0.192), 0.039)
        rod(steel, (x-.058, .76, .119), (x+.058, .76, .119), .042, 10, 'Ski pivot')
        for side in sides:
            rod(rust, (x+side*.057,.76,.119), (x+side*.072,.76,.119), .026, 6, 'Pivot nut')
        spring((x, 0.76, 0.145), (0.331 * s, 0.76, 0.471), '94412b')
        scale(s * 0.388, -0.632, 0.304, 0.093)

    # A peppermint scarf snagged on the left handgrip.
    def edge(k):
        x = -0.357 - 0.045 * sin(k * 0.67)
        return [
            (x + a, -0.24 - k * 0.058, 0.952 + 0.058 * sin(k * 0.736) + k * 0.015 + b)
            for a, b in [(-0.047, 0), (0.047, 0), (0.047, 0.012), (-0.047, 0.012)]
        ]

    for i in range(11):
        loft('Scarf', red if i % 2 else ivory, [edge(i), edge(i + 1)])
    weeds(0.49, 1.335, 0.263, 0.247)
    weeds(-0.278, -0.942, 0.537, 0.222)


def quad():
    begin('Quad')
    box(ink, 0, 0, 0.408, 0.596, 1.52, 0.294, 0.068, 'Frame')
    box(steel, 0, 0.049, 0.529, 0.423, 0.532, 0.342, 0.043, 'Engine')
    for j in range(6):
        box(tire, 0, 0.086, 0.496 + 0.027 * j, 0.457, 0.412, 0.014, 0, 'Fin')
    fairing(
        red,
        [
            (-0.88, 0.465, 0.693, 0.804),
            (-0.617, 0.48, 0.567, 0.831),
            (-0.303, 0.282, 0.424, 0.755),
            (0.135, 0.257, 0.427, 0.844),
            (0.524, 0.473, 0.493, 0.871),
            (0.917, 0.446, 0.557, 0.73),
        ],
        'Tank and mudguards', True,
    )
    fairing(
        tire,
        [
            (-0.799, 0.195, 0.761, 0.891),
            (-0.59, 0.244, 0.744, 0.912),
            (-0.182, 0.184, 0.708, 0.829),
            (0.093, 0.151, 0.717, 0.846),
            (0.28, 0.139, 0.727, 0.934),
        ],
        'Saddle', True,
    )
    controls(0.257, 1.142)
    box(red, 0, 0.334, 1.013, 0.417, 0.22, 0.177, 0.065, 'Headlight shroud')
    box(ink, 0, 0.443, 1.014, 0.336, 0.044, 0.127, 0.015, 'Headlight bezel')
    box('9eaa89', 0, 0.47, 1.014, 0.299, 0.031, 0.093, 0.012, 'Beam')
    for i in range(-7,8):
        x = .018*i
        rod('c4c59c', (x,.486,.977), (x,.486,1.052), .0036, 6, 'Beam rib')
    for end in sides:
        y = end * 0.621
        rod(ink, (-0.46, y, 0.298), (0.46, y, 0.298), 0.046, 12, 'Axle')
        for s in sides:
            wheel(s * 0.467, y, 0.297, 0.297, 0.302, s, quad=True)
            spring((s * 0.369, y, 0.293), (s * 0.21, y, 0.652))
            # Sweep a rolled edge along a curved, constant-thickness guard.
            # The pinstripe follows the outer face, clear of the bend.
            section = [(.27, .02), (.279, 0), (.548, 0), (.584, .004),
                       (.598, .014), (.603, .031), (.603, .057), (.594, .072),
                       (.575, .079), (.27, .079)]
            spine = [(.162, .365, 1.14), (.301, .662, 1.05)]
            for i in range(1, 10):
                a = 1.05 * (1 - i/9)
                spine.append((.514 - .246*sin(a), .54 + .246*cos(a), a))
            spine += [(.694,.787,-.035), (.79,.78,-.116), (.874,.764,-.25),
                      (.91,.751,-.46), (.928,.736,-.81)]

            def fold(x, depth, station):
                along, high, angle = station
                return s*x, end*(along+depth*sin(angle)), high-depth*cos(angle)

            loft('Wing', red, [[fold(x, drop, t) for x, drop in section] for t in spine], True)
            loft('Stripe', 'd2bd89', [[fold(x, drop, t) for x, drop in
                 [(.602,.031),(.605,.031),(.605,.047),(.602,.047)]] for t in spine[1:-2]])
            box(ink, s*.452, end*.936, .731, .213, .039, .089, .016, 'Marker frame')
            box(
                '882321' if end < 0 else 'c48225',
                s * 0.452,
                end * 0.95,
                0.737,
                0.187,
                0.032,
                0.068,
                0.013,
                'Marker',
            )
            rod(steel, (s * 0.331, y, 0.784), (s * 0.331, y, 0.911), 0.023)
            scale(s * 0.603, end * 0.713, 0.731, 0.073)
        for i in range(5):
            rod(
                '797b77',
                (-0.472, y - 0.208 + 0.104 * i, 0.908),
                (0.472, y - 0.208 + 0.104 * i, 0.908),
                0.017,
                8,
                'Rack',
            )
        for s in sides:
            rod('797b77', (s*.462, y-.228, .908), (s*.462, y+.228, .908), .02, 12, 'Rack edge')
            for j in (-1, 1):
                rod(steel, (s*.34, y+j*.173, .79), (s*.34, y+j*.173, .899), .013, 8, 'Standoff')
    for s in sides:
        box(ink, s * 0.384, 0, 0.341, 0.344, 0.486, 0.054, 0.018, 'Footwell')
        path(
            steel, [(s * 0.511, -0.219, 0.427), (s * 0.511, 0, 0.383), (s * 0.511, 0.22, 0.437)], 0.024
        )
        rod(ink, (s * 0.267, 0.759, 0.396), (s * 0.267, 0.975, 0.632), 0.031)
    box(ink, 0, 0.924, 0.602, 0.588, 0.11, 0.298, 0.034, 'Brush guard')
    for i in range(4):
        box('90958a', 0, .983, .531 + .049*i, .484, .032, .022, .009, 'Guard')
    rod('777d76', (-.387, .98, .434), (.387, .98, .434), .045, 18, 'Bash bar')
    for sign in sides:
        x = sign*.358
        rod(ink, (x-.015,.98,.434), (x+.015,.98,.434), .049, 16, 'Cap band')
        rod(tire, (sign*.261, .989, .47), (sign*.261, .989, .709), .022, 10, 'Brush guard')
        for y in (-.16,-.08,0,.08,.16):
            box(tire, sign*.39, y, .373, .25, .035, .018, .007, 'Foot grip')
    # Tackle cooler, with one oversize bobber still tied to the rack.
    box(teal, 0, -0.611, 1.052, 0.532, 0.359, 0.264, 0.024, 'Cooler')
    box(ivory, 0, -0.611, 1.186, 0.56, 0.389, 0.064, 0.019, 'Cooler lid')
    for s in sides:
        # Flat canvas ties cinched around the carrier, with metal slides.
        x = s*.194
        box('967346', x, -.611, 1.224, .031, .403, .014, .005, 'Webbing')
        for y in (-.809,-.412):
            box('967346', x, y, 1.068, .031, .014, .318, .004, 'Webbing')
            for z in (1.084,1.122):
                box(steel, x,y,z,.048,.032,.009,.003, 'Buckle')
            for dx in (-.022,.022):
                box(steel,x+dx,y,1.103,.007,.031,.046,.002,'Buckle')
        box(ink,s*.271,-.611,1.09,.017,.135,.083,.007,'Cooler handle')
        rod(steel,(s*.283,-.674,1.11),(s*.283,-.548,1.11),.008)
    box('3b564d',0,-.611,1.151,.543,.37,.013,.005,'Cooler seal')
    box(ink, 0, -0.798, 1.151, 0.077, 0.027, 0.097, 0.01, 'Latch')
    path(ivory, [(0.399, -0.668, 0.921), (0.384, -0.696, 1.118), (0.418, -0.654, 1.204)], 0.004)
    ball(ivory, 0.418, -0.654, 1.228, 0.072, 0.072, 0.071, 'Float')
    ball('d94831', 0.418, -0.654, 1.27, 0.066, 0.066, 0.052, 'Bobber')
    disc(ink, 0.418, -0.654, 1.309, 0.011, 0.043)
    weeds(-0.435, -0.514, 0.908, 0.319)
    weeds(0.272, 0.965, 0.61, 0.241)


def build():
    bronco()
    sled()
    quad()
