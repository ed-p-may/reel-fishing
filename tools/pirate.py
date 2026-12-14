"""The Laughing Minnow. Blender metres, Z up, bow toward +Y.
The coffer and its hinged lid use independent local frames for animation.
"""

from math import atan2, cos, sin, tau
from random import Random

from mathutils import Vector

from blender_parts import group as begin, box, mesh, rod, loft, path, disc, ball


oak = ('86462d', 'a45c38', '763d2b', '995637', '82432b', 'ae6b42')
pitch, tar, sea, brass, rope = '412b28', '202233', '216461', 'e3a342', 'b49764'
bone, ink, ruby, ghost, amber = 'ebdbad', '332c41', 'ce293b', '63ffec', 'ffca57'
gold, honey = 'ffdb48', 'ffa823'
jewels = ('ff235d', '20ffbc', '56bfff')
both = (-1, 1)


def block(c, x, y, z, w, d, h, name='Board'):
    box(c, x, y, z, w, d, h, 0, name)


def grain(part, index):
    """Map the shared 450 mm ash tile along each member in its local frame."""
    data = part.data
    uv = data.uv_layers.new(name='Grain')
    if part.name.startswith('Curved lid'):
        for loop in data.loops:
            x,y,z = data.vertices[loop.vertex_index].co
            arc = .41*atan2(z/.94,y+.42)
            uv.data[loop.index].uv = (x/.45+index*.37 % 2,arc/.45+index*.61 % 2)
        return
    axis = max(range(3), key=lambda i: part.dimensions[i])
    if part.name.startswith(('Barrel', 'Stanchion', 'Mast')):
        axis = 2
    for face in data.polygons:
        # Project end grain across the cut and carry the long grain round
        # corners. Each face uses its two least foreshortened axes.
        normal = max(range(3), key=lambda i: abs(face.normal[i]))
        u, v = sorted((i for i in range(3) if i != normal), key=lambda i: i != axis)
        for j in face.loop_indices:
            pos = data.vertices[data.loops[j].vertex_index].co
            uv.data[j].uv = (pos[u]/.45 + index*.37 % 2, pos[v]/.45 + index*.61 % 2)


def ship_finish(part, color):
    if part.startswith('Sediment'):
        return 'Sediment'
    if part.startswith('Lamp'):
        return 'Lamplight'
    if part.startswith(('Shredded canvas', 'Fly', 'Hoist', 'Jolly Roger', 'Fray')):
        return 'Canvas'
    if part.startswith(('Stanchion', 'Keel', 'Deck', 'Mast', 'Barrel', 'Yard',
                        'Broken strake', 'Bowsprit', 'Stringer', 'Crow nest')):
        return 'Timber'
    if part.startswith(('Board', 'Rail')) and color in (*oak, pitch, sea):
        return 'Timber'
    if color == brass or part.startswith(('Hoop', 'Roof', 'Lantern', 'Tack')):
        return 'Bronze'
    if color == '47908e':
        return 'CabinGlass'
    return None


def revolve(name, c, x, y, levels, n=12):
    loft(name, c, [[(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z)
                    for i in range(n)] for z, r in levels])


def width(y):
    return 2.45 - (0.67 if y < 0 else 2.38) * (y / 6.4) ** 2


def shell(s, y, z, extra=0):
    # Rising keel fore and aft, full cheeks and a small tumblehome.
    t = z / 2.5
    beam = width(y) * (0.09 + 0.91 * sin(1.88 * t))
    rise = (y / 6.4) ** 4 * (0.8 if y < 0 else 1.8)
    return s * (beam + extra), y, z + rise * (1 - t)


def hull(rng):
    rod(pitch, (0, -5.5, 0.18), (0, 5, 0.2), 0.31, 7, 'Keel')
    for s in both:
        # Each strake has its own scarf joints. A bite out of the planks
        # amidships reveals the frames behind long, irregular splinters.
        for i in range(13):
            z = 2.5 * i / 13
            gap = (4 <= i <= 9 and s == -1) or (5 <= i <= 8 and s == 1)
            y0 = s * 1.25
            a = y0 - rng.uniform(0.3, 1.15) if gap else y0
            b = y0 + rng.uniform(0.15, 0.88) if gap else y0
            for start, end in ((-6.4, a), (b, 6.4)):
                stations = [start + (end - start) * j / 9 for j in range(10)]
                rings = []
                for y in stations:
                    tip = rng.uniform(0.16, 0.68) if gap and y in (a, b) else 0
                    h = z + rng.uniform(0, 0.014)
                    rings.append([shell(s, y + shift, h + dz, dx) for dx, dz, shift in (
                        (-0.09, 0, 0), (0, 0, 0), (0, 0.19, tip if y == a else -tip),
                        (-0.09, 0.19, tip if y == a else -tip))])
                loft('Broken strake', rng.choice(oak) if i != 10 else sea, rings)
        for y in (-5.8, -4.7, -3.5, -2.5, -1.55, -0.7, 0.5, 1.42, 2.3, 3.5, 4.5, 5.5):
            path(pitch, [shell(s, y, 0.25 * i, -0.105) for i in (1, 3, 5, 7, 9, 10)], 0.105)
        for z, r, c in ((1.82, 0.078, pitch), (2.17, 0.055, brass), (2.47, 0.105, pitch)):
            path(c, [shell(s, j * 0.4, z, 0.02) for j in range(-16, 17)], r)
        for y in (-5.5, -4.4, -3.1, -1.85, -0.6, 0.7, 1.95, 3.2, 4.42):
            x, _, z = shell(s, y, 2, 0.04)
            for c, r, d in ((brass, 0.155, 0.06), (tar, 0.112, 0.076)):
                rod(c, (x - s * 0.1, y, z), (x + s * d, y, z), r, 12, 'Scuttle')
        for j in range(9):
            y = rng.uniform(-5.5, 5.5)
            for k in range(rng.randrange(4, 9)):
                x, v, z = shell(s, y + rng.uniform(-0.28, 0.28), rng.uniform(1.5, 1.86))
                ball(rng.choice(('625a3c', '534e42', '74654e')), x, v, z,
                     .046, .067, .036, 'Mussel', 7)

    for i in range(12):
        z = 0.8 + i * 0.14
        block(rng.choice(oak), 0, -6.4, z + 0.07, 2 * shell(1, -6.4, z)[0], 0.12, 0.14)
    for i in range(52):
        y = -6.4 + (i + 0.5) * 12.8 / 52
        box(rng.choice(oak[1::2]), 0, y, 2.43, width(y)*1.93, .232, .14, .012, 'Deck')
        for sign in both:
            x = sign*(width(y)*.91-.052)
            rod(pitch, (x,y,2.481), (x,y,2.504), .021, 6, 'Treenail')
    for s in both:
        for ya, yb, h in ((-6.36, -3.7, 3.8), (-3.5, -1.0, 2.5), (2.36, 6.36, 2.5)):
            posts = []
            for i in range(6):
                y = ya + (yb - ya) * i / 5
                x = s * (width(y) * 0.95 - 0.08)
                p = (x, y, h + (0.58 if y < 3 else 0.58 + (y - 3) * 0.19))
                rod(pitch, (x, y, h - 0.04), p, 0.068, 6, 'Stanchion')
                posts.append(p)
            path(oak[2], posts, 0.085)
            path(brass, [(x, y, z + 0.069) for x, y, z in posts], 0.031)
    path(pitch, [(0, 5.2, 0.81), (0, 6.36, 1.9), (0, 6.52, 3.98)], 0.18)
    rod(oak[3], (0, 5, 2.5), (0, 8.66, 4.47), 0.123, 8, 'Bowsprit')
    for s in both:
        path(brass, [(s * 0.17, 6.43, 2.42), (s * 0.17, 6.91, 2.95),
                     (s * 0.17, 7.02, 3.33), (s * 0.17, 6.9, 3.57)], 0.065)
    ball(brass, 0, 7, 3.29, 0.24, 0.39, 0.25, 'Minnow', 10)
    for s in both:
        ball(tar, s * 0.21, 7.12, 3.35, 0.06, 0.063, 0.063, 'Eye', 6)
        rod(brass, (0, 6.75, 3.28), (0, 6.46, 3.28 + s * 0.2), 0.105, 6)


def lantern(x, y, z):
    revolve('Lamp', amber, x, y, [(z, 0.12), (z + 0.34, 0.17)], 6)
    revolve('Roof', brass, x, y, [(z + 0.33, 0.2), (z + 0.5, 0.055)], 6)
    revolve('Lantern foot', pitch, x, y, [(z-.135,.088), (z-.064,.16), (z,.16)], 6)
    for dz, r in ((0,.153), (.331,.20), (.471,.09)):
        rod(brass, (x,y,z+dz-.019), (x,y,z+dz+.011), r, 6, 'Lantern rim')
    ball(brass, x,y,z+.52,.046,.046,.06,'Lantern finial',6)
    for i in range(6):
        dx, dy = cos(i * tau / 6), sin(i * tau / 6)
        rod(tar, (x + dx * 0.12, y + dy * 0.12, z), (x + dx * 0.17, y + dy * 0.17, z + 0.34), 0.019, 4)


def stern(rng):
    for i in range(12):
        y = -6.45 + 0.24 * i
        box(rng.choice(oak), 0, y, 3.72, width(y)*1.97, .223, .16, .012, 'Board')
        block(sea if i % 4 else pitch, 0, y, 3.06, width(y) * 1.85, 0.24, 1.15)
    for y, z, h, c in ((-6.6, 3.07, 1.18, sea), (-6.68, 2.55, 0.12, brass),
                       (-6.68, 3.67, 0.15, brass), (-6.5, 4.4, 0.13, pitch)):
        block(c, 0, y, z, 3.58, 0.16, h)
    for x in (-1.4, -0.7, 0, 0.7, 1.4):
        block(pitch, x, -6.48, 4.1, 0.105, 0.12, 0.7)
        block(brass, x, -6.71, 3.12, 0.62, 0.1, 0.87)
        block(tar, x, -6.77, 3.12, 0.54, 0.08, 0.78)
        for s in both:
            for t in both:
                block(amber if x == 0 else '47908e', x + s * 0.122, -6.82,
                      3.12 + 0.18 * t, 0.196, 0.04, 0.304)
    block(pitch, 0, -3.68, 3.09, 1.04, 0.125, 1.19)
    for i in range(-2, 3):
        block(oak[2 + i], i * 0.164, -3.595, 3.036, 0.153, 0.064, 1.072)
    for h in (2.69, 3.43):
        block(tar, 0, -3.549, h, 0.84, 0.042, 0.073)
    for r, c in ((0.155, brass), (0.11, amber)):
        rod(c, (0, -3.568, 3.178), (0, -3.458 - r * 0.2, 3.178), r, 10, 'Cabin')
    ball(brass, -0.283, -3.517, 2.91, 0.058, 0.062, 0.058, 'Knob', 6)
    for s in both:
        lantern(s * 1.4, -6.5, 4.56)
        for dx in (-.32, .32):
            box(pitch, s * 1.28 + dx, -2.99, 3.014, .115, 2.05, .18, .012, 'Stringer', -.713)
        for j in range(7):
            block(oak[j % 3], s * 1.28, -2.34 - j * 0.207, 2.64 + j * 0.179, 0.88, 0.245, 0.13)
        rod(pitch, (s * 1.61, -2.16, 2.5), (s * 1.61, -3.88, 3.67), 0.09, 6)
        for y in (-5.97, -5.35, -4.73, -4.11):
            x = s * width(y) * 0.97
            block(pitch, x, y, 3.1, 0.15, 0.57, 0.87)
            block('47908e', x + s * 0.08, y, 3.1, 0.05, 0.48, 0.76)
            block(brass, x + s * 0.11, y, 3.1, 0.03, 0.07, 0.77)
            block(brass, x + s * 0.11, y, 3.1, 0.03, 0.51, 0.06)
    block(pitch, 0, -4.44, 4.23, 0.18, 0.26, 0.92)
    ring = []
    for j in range(16):
        a = j * tau / 16
        ring.append((0.52 * cos(a), -4.27, 4.6 + 0.52 * sin(a)))
        if j % 2 == 0:
            rod(oak[1], (0, -4.27, 4.6), (0.71 * cos(a), -4.27, 4.6 + 0.71 * sin(a)), 0.042, 6)
    path(oak[2], ring + ring[:1], 0.074)
    rod(brass, (0, -4.5, 4.6), (0, -4.14, 4.6), 0.15, 10, 'Helm')


def patina(rng):
    # Ribbons of pondweed bend in the same current as the torn sails.
    for s in both:
        for y in (-5.78, -4.86, -3.31, -2.86, -1.11, 1.97, 2.86, 4.18, 5.13):
            for _ in range(rng.randint(5, 9)):
                x, t, z = shell(s, y + rng.uniform(-0.25, 0.25), 1.79, 0.03)
                length, drift = rng.uniform(0.28, 1.17), rng.uniform(-0.12, 0.19)
                # Curl round the upper wale, tapering to a twisting tip.
                leaf, faces = [], []
                for j in range(13):
                    v = j/12
                    sway = .07*sin(5*v+t)*v + .15*sin(v*2.19)
                    twist = v*4.6 + t*2
                    span = .032*(1-v**3)
                    for edge in (-1, 0, 1):
                        leaf.append((x+s*(sway+span*edge*sin(twist)+.009*(1-abs(edge))),
                                     t+v*drift+.097*sin(6*v+9*y)*v+span*edge*cos(twist),
                                     z-length*v))
                    if j:
                        for k in (0,1):
                            a = 3*(j-1)+k
                            faces.append((a,a+1,a+4,a+3))
                mesh('Pondweed', rng.choice(('394b32', '637743', '324544', '596f42')),
                     leaf, faces, smooth=True)
        for _ in range(58):
            y, z = rng.uniform(-5.85, 5.85), rng.uniform(0.83, 1.71)
            if abs(y - s * 1.25) > 1.55:
                mesh('Scuff', rng.choice((pitch, 'bf885a')),
                     [shell(s, y + u, z + v, 0.026) for u, v in
                      ((-0.18, 0), (0.16, 0.024), (rng.uniform(0.19, 0.61), 0.035), (0.05, -0.012))],
                     [(0, 1, 2, 3)])
    # Rounded barnacles nestle into the top wale beneath the missing rail.
    for y in (-2.5, -0.85, 2.24, 3.15):
        for _ in range(6):
            x, t, z = shell(1, y + rng.uniform(-0.22, 0.22), 2.47, rng.uniform(-0.02, 0.087))
            r = rng.uniform(0.042, 0.108)
            revolve('Barnacle', rng.choice(('abab75', 'dfc996', '96a386')), x, t,
                    [(z + 0.032, r), (z + 0.099, 0.78 * r), (z + 0.14, 0.41 * r)], 6)
            rod(pitch, (x, t, z + 0.13), (x, t, z + 0.144), r * 0.28, 6)


def sediment():
    # The survey varies by 3 cm along the wreck. Find the intersection
    # of the listed hull and the bottom, and feather each berm into it.
    def elevation(x,y,z):
        return (z*cos(.195)-x*sin(.195))*cos(.051) + y*sin(.051)

    for side in both:
        verts, faces = [], []
        for i in range(201):
            y = -6.16 + i*.061
            lower, upper = 0, 2.3
            for _ in range(12):
                h = (lower+upper)/2
                if elevation(*shell(side,y,h)) < .73:
                    lower = h
                else:
                    upper = h
            x, _, z = shell(side,y,h)
            height = .173+.049*sin(3*y)+.019*cos(8*y)+.011*sin(19*y)
            width = .91+.23*sin(2.17*y)+.115*sin(7*y)
            fade = min(1,i/26,(200-i)/24)
            width *= .13 + .87*fade
            height += .074*max(0,abs(y)-4.3)
            for j,(offset, rise) in enumerate(((-.37,.47),(.12,1),(.32,.88),(.62,.44),(1,-.1))):
                u = x+side*offset*width
                level = .688+fade*(rise*height+.008*cos(i*2+j*11))
                verts.append((u,y,z+(level-elevation(u,y,z))/(cos(.195)*cos(.051))))
                if j and i:
                    n = len(verts)-1
                    faces.append((n-6,n-5,n,n-1))
        mesh('Sediment', 'ffffff', verts, faces, smooth=True)


def cargo():
    for x, y, z in ((-1.21, 0.24, 2.5), (-1.8, 0.89, 2.5), (-1.05, 1.24, 2.5),
                    (0.9, -5.67, 3.8), (1.14, 3.85, 2.5)):
        revolve('Barrel', oak[3], x, y, [(z + dz, r) for dz, r in (
            (0, 0.295), (0.36, 0.36), (0.51, 0.36), (0.87, 0.295))])
        # Recessed head and seams between twelve bowed oak staves.
        for i in range(12):
            a = tau*i/12
            path(pitch, [(x+r*cos(a), y+r*sin(a), z+h)
                         for r,h in [(.296,0),(.362,.36),(.362,.51),(.296,.87)]], .008)
        for d in (-.154,0,.154):
            length = (.275**2-d*d)**.5
            rod(pitch,(x+d,y-length,z+.871),(x+d,y+length,z+.871),.007,5,'Seam')
        for dz, r in ((0.052, 0.327), (0.39, 0.37), (0.76, 0.33)):
            rod(tar, (x, y, z + dz), (x, y, z + dz + 0.07), r + 0.014, 12, 'Hoop')
    lantern(-1.05, 1.24, 3.46)
    for s in both:
        for y in (-1.68, 2.86):
            # Painted cartoon broadside ornaments.
            x = width(y)
            block(oak[1], s * (x - 0.53), y, 2.68, 0.91, 0.57, 0.32)
            rod(tar, (s * (x - 0.95), y, 2.94), (s * (x + 0.3), y, 3.19), 0.203, 10, 'Cannon')
            rod(brass, (s * (x + 0.21), y, 3.17), (s * (x + 0.32), y, 3.194), 0.234, 10)
            rod(ink, (s * (x + 0.31), y, 3.19), (s * (x + 0.33), y, 3.196), 0.156, 10)
            for side in both:
                block(sea, s * (x - 0.53), y + 0.281 * side, 2.74, 0.91, 0.056, 0.139)
                for dx in (0.23, 0.82):
                    a = Vector((s * (x - dx), y + side * 0.29, 2.648))
                    for r, length, c in ((0.15, 0.074, pitch), (0.112, 0.081, oak[1]), (0.047, 0.093, brass)):
                        rod(c, a, a + Vector((0, length * side, 0)), r, 10, 'Cartwheel')
            for t in (0.14, 0.32, 0.85):
                a = Vector((s * (x - 0.95 + 1.25 * t), y, 2.94 + 0.25 * t))
                rod('af7c39', a, a + Vector((s * 0.05, 0, 0.01)), 0.216, 12, 'Gilt')

    # One of the crew has left a message and a leaky bucket by the rail.
    revolve('Pail', sea, 1.67, -0.88, [(2.5, 0.123), (2.784, 0.184),
            (2.784, 0.162), (2.545, 0.111)])
    rod(brass, (1.67, -0.88, 2.74), (1.67, -0.88, 2.771), 0.185, 12, 'Trim')
    for i in range(3):
        x, y = 1.59 + i * 0.079, -0.96 + 0.061 * i
        ball(bone, x, y, 2.794, 0.07, 0.061, 0.073, 'Pearl', 7)
    for x, y in ((1.9, -0.667), (1.6, 2.16)):
        revolve('Bottle', '287d68', x, y, [(2.51, 0.082), (2.73, 0.082), (2.79, 0.036),
                                           (2.89, 0.036), (2.92, 0.045)], 9)
        rod(rope, (x, y, 2.919), (x, y, 2.962), 0.026, 8, 'Cork')
        rod(bone, (x, y, 2.563), (x, y, 2.668), 0.086, 9, 'Label')
        ball(ruby, x + 0.085, y, 2.617, 0.012, 0.031, 0.031, 'Seal', 6)


def jolly_roger():
    def flag(u, v, depth=0):
        return (depth + 0.19 * max(0, u - 1.48) * sin(5 * u + v), -2.01 + u, 9.86 - v - 0.07 * u)

    # Anchor the emblem to a planar panel. Only the free edge ripples.
    mesh('Hoist', ink, [flag(0, 0), flag(1.48, 0), flag(1.48, 1.34), flag(0, 1.34)], [(0, 1, 2, 3)])
    hem = [(2.58, 0), (2.44, 0.16), (2.02, 0.32), (1.86, 0.49), (2.23, 0.58),
           (2.32, 0.72), (1.77, 0.89), (2.04, 1.07), (2.41, 1.2), (2.34, 1.34)]
    verts = [flag(1.48 + (u - 1.48) * i / 6, v) for u, v in hem for i in range(7)]
    mesh('Fly', ink, verts, [(j, j + 1, j + 8, j + 7) for j in range(len(verts) - 7) if j % 7 < 6],
         smooth=True)
    for s in both:
        def stencil(c, pts, d=0.012):
            mesh('Jolly Roger', c, [flag(0.84 + x, y, s * d) for x, y in pts],
                 [tuple(range(len(pts)))])

        def spot(c, x, y, r):
            stencil(c, [(x + r * cos(i * tau / 18), y + r * sin(i * tau / 18)) for i in range(18)],
                    0.034 if c == ink else 0.017)

        for t in both:
            stencil(bone, [(-0.48 * t, 0.76), (0.48 * t, 1.14),
                           (0.48 * t, 1.24), (-0.48 * t, 0.86)], 0.008 + 0.002 * t)
            for y in (0.8, 1.19):
                for dz in both:
                    spot(bone, 0.48 * t, y + dz * 0.04, 0.07)
        spot(bone, 0, 0.421, 0.352)
        stencil(bone, [(-0.21, 0.58), (0.21, 0.58), (0.17, 0.82), (-0.17, 0.82)])
        for t in both:
            spot(ink, t * 0.156, 0.47, 0.112)
            x = 0.063 * t
            stencil(ink, [(x - 0.013, 0.83), (x, 0.741), (x + 0.013, 0.83)], 0.027)
        stencil(ink, [(-0.055, 0.68), (0, 0.56), (0.055, 0.68)], 0.024)


def line(a, b, radius, sag):
    a, b = Vector(a), Vector(b)
    u = (b - a).cross(Vector((0, 0, 1))).normalized()
    v = (b - a).normalized().cross(u)
    loft('Hemp', rope, [[a.lerp(b, t) - Vector((0, 0, 4 * t * (1 - t) * sag)) +
                         radius * (cos(i * tau / 6) * u + sin(i * tau / 6) * v)
                         for i in range(6)] for t in (j / 12 for j in range(13))], True)


def rigging(rng):
    for main in (True, False):
        base, h, rise, span, drop = (-1.3, 9.95, 7.77, 2.46, 3.44) if main else (4.2, 6.71, 6.25, 1.96, 2.62)

        def mast(z):
            return Vector((0, base - 0.095 * (z - 2.5), z))

        rod(oak[2], mast(2.45), mast(h), 0.142 if main else 0.114, 10, 'Mast')
        for z in (2.52, 2.87, rise - 0.19, rise + 0.09, h - 0.17):
            rod(rope, mast(z), mast(z + 0.091), 0.17, 9, 'Lashing')
        for s in both:
            foot = Vector((s * (width(base) - 0.17), base, 2.5))
            top = mast(rise - 0.23)
            for k in (-1, 0, 1):
                rod(pitch, foot + Vector((0, 0.63 * k, 0)), top, 0.026, 5, 'Shroud')
            for i in range(1, 14 if main else 10):
                t = i * 0.31 / (rise - 2.73)
                p = foot.lerp(top, t)
                d = Vector((0, 0.63 * (1 - t), 0))
                rod(rope, p - d, p + d, 0.018, 5, 'Ratline')
            if main:
                rod(pitch, mast(8.73), (s * 1.52, -6.41, 4.38), 0.031, 6)
        if main:
            revolve('Crow nest', oak[1], 0, mast(8.3).y, [(8.04, 0.34), (8.56, 0.63)])
            for z, r in ((8.08, 0.41), (8.51, 0.66)):
                disc(brass, 0, mast(8.3).y, z, r, 0.055)

        def cloth(u, v):
            return mast(rise) + Vector((u * span * (1 - 0.06 * v),
                0.16 + (0.74 if main else -0.46) * u + 0.57 * sin(v * 2.8) + .12*cos(15*u+2*v)*v
                + .079*cos(29*u + 2.3*sin(4*v+u))*(.42+v),
                (0.22 if main else -0.77) * u - drop*v - .24*sin(3*u+1.2)*sin(v*3.14)))

        rod(oak[3], cloth(-1.08, 0), cloth(1.08, 0), 0.092, 8, 'Yard')
        for s in both:
            line(mast(8.36 if main else h - 0.24), cloth(s, 0), 0.027, 0.19)
            end = (s * 1.61, -3.55, 3.5) if main else (s * 1.98, 2.53, 2.5)
            line(cloth(s, 0), end, 0.021, 0.28)
        hem = [.76 + .17 * sin(i * .42) + .07 * cos(i * 1.24) + rng.uniform(-.042, .042)
               for i in range(35)]
        # Wind-torn edges part around surviving cross threads. Keep shared
        # vertices coincident across strips including the sag at the foot.
        def node(col, row):
            f = col/3
            index = min(33, int(f))
            height = hem[index] + (hem[index+1]-hem[index]) * (f-index)
            u = -1 + f/17
            v = height*row/27
            v += (.016*sin(13*col+row*5) + .009*cos(row*7-col)) * row/27
            u += .078*v*sin(6*v+4*u) + .061*sin(4*u+8*v)*v + .009*sin(5*row+col*7)*v
            return cloth(u,v)

        for i in range(34):
            verts = [node(i*3+k, j) for j in range(28) for k in range(4)]
            faces = []
            for j in range(27):
                for k in range(3):
                    x = i*3+k
                    ragged = .65*sin(5*j+2*x) + .43*cos(3*j-x)
                    hole = ((x-24)/6)**2 + ((j-13)/3.6)**2 < 1 + .32*ragged
                    tear = abs(x-76+.21*(j-16)) < (j-12)*.41 + ragged
                    if hole or tear or (not main and 42+ragged < x < 54 and j>8+ragged):
                        continue
                    a = 4*j+k
                    faces.append((a,a+1,a+5,a+4))
            colors = ('e5c18d', 'efce9c', 'dfbf94') if main else ('a33838', 'b44139', 'a13c36')
            mesh('Shredded canvas', rng.choice(colors), verts, faces, smooth=True)
            if i % 7 == 0:
                for a, _, _, b in faces:
                    if a%4 == 0:
                        rod('b09873', verts[a], verts[b], .007, 5, 'Fray')
                tie = verts[0]
                rod(rope, tie-Vector((.016,0,0)), tie+Vector((.016,0,0)), .106, 9, 'Tie')
            # Torn yarns start at exposed lower edges, including the hole.
            solid = {a for a, _, _, _ in faces}
            for _, _, b, a in faces:
                if a in solid or (i+a)%3 == 0:
                    continue
                start = verts[a].lerp(verts[b], .46)
                rod('ac9676', start, start+Vector((.029,-.028,-.11-.086*sin(5*i+a))),
                    .008, 4, 'Fray')
    line((0, -1.84, 8.09), (0, 3.83, 6.59), 0.032, 0.56)
    line((0, 3.83, 6.59), (0, 8.65, 4.45), 0.032, 0.41)
    jolly_roger()


def sailor(x, y, z, angle, role):
    def p(a, b, h):
        return (x + a * cos(angle) - b * sin(angle), y + a * sin(angle) + b * cos(angle), z + h)

    def orb(c, a, b, h, w, length, height, n=7):
        ball(c, *p(a, b, h), w, length, height, 'Crew', n)

    def limb(a, b, r=0.042, c=bone):
        a, b = Vector(p(*a)), Vector(p(*b))
        if c != bone or r < 0.03:
            rod(c, a, b, r, 6, 'Crew')
            return
        axis = (b - a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        loft('Bone', c, [[a.lerp(b, t) + r * scale * (u * cos(i * tau / 7) + v * sin(i * tau / 7))
                          for i in range(7)] for t, scale in ((0, 1.07), (0.1, 1.23),
                          (0.37, 0.69), (0.79, 0.76), (0.93, 1.18), (1, 0.99))], True)

    captain = role == 'captain'
    for s in both:
        knee = (s * 0.21, -0.13, 0.41)
        limb((s * 0.17, 0, 0.08), knee, 0.051)
        limb(knee, (s * 0.117, 0, 0.69), 0.063)
        orb(bone, *knee, 0.083, 0.075, 0.068)
        limb((s * 0.17, 0, 0.082), (s * 0.19, -0.15, 0.073), 0.085, tar)
        if role == 'pilot':
            elbow, hand = (0.34 * s, -0.22, 0.8), (0.42 * s, -0.48, 1.1)
        elif s > 0:
            elbow, hand = (0.47, 0, 1.31), (0.47, -0.12, 1.71)
        else:
            elbow, hand = (-0.43, 0, 0.85), (-0.23, -0.15, 0.73)
        limb((s * 0.19, 0, 1.16), elbow, 0.051)
        orb('d5bc89', *elbow, 0.056, 0.057, 0.056)
        limb(elbow, hand)
        orb(bone, *hand, 0.077, 0.067, 0.075)
        if s > 0 and role != 'pilot':
            for i, h in enumerate((1.885, 1.921, 1.903, 1.854)):
                k = i - 1.5
                knuckle = (0.47 + 0.058 * k, -0.13, h - 0.056)
                tip = (0.47 + 0.079 * k, -0.15, h)
                limb((0.47 + 0.035 * k, -0.126, 1.732), knuckle, 0.019)
                orb('d5bc89', *knuckle, 0.023, 0.023, 0.025, 6)
                limb(knuckle, tip, 0.016)
                orb(bone, *tip, 0.018, 0.018, 0.018, 6)
            limb(hand, (0.369, -0.15, 1.75), 0.026)
            limb((0.369, -0.15, 1.75), (0.332, -0.18, 1.792), 0.021)
        else:
            for i in (-1, 0, 1, 2):
                d = (i - 0.5) * 0.033
                limb((hand[0] + d, hand[1] - 0.035, hand[2] + 0.03),
                     (hand[0] + d, hand[1] - 0.081, hand[2] - 0.039), 0.016)
    limb((0, 0, 0.68), (0, 0.02, 1.37), 0.062)
    limb((0, -0.145, 0.893), (0, -0.151, 1.152), 0.04)
    for j in range(4):
        h = 0.88 + j * 0.088
        w = (0.156, 0.203, 0.228, 0.203)[j]
        loft('Rib', bone, [[p((w + 0.021 * cos(b)) * cos(a),
            -0.031 + (0.124 + 0.021 * cos(b)) * sin(a),
            h + 0.031 * sin(a) + 0.029 * sin(b)) for b in (i * tau / 6 for i in range(6))]
            for a in (k * tau / 18 for k in range(19))], True)
    orb(ruby if captain else sea, 0, 0, 0.71, 0.22, 0.21, 0.121)
    orb(brass, 0, -0.196, 0.71, 0.068, 0.068, 0.068)
    loft('Skull', bone, [[p(w * cos(i * tau / 20), offset + d * sin(i * tau / 20), h)
                          for i in range(20)] for h, w, offset, d in (
                          (1.335, 0.131, -0.145, 0.102), (1.388, 0.163, -0.103, 0.161),
                          (1.431, 0.251, -0.035, 0.216), (1.48, 0.271, 0, 0.253),
                          (1.569, 0.286, 0.008, 0.265), (1.639, 0.277, 0, 0.259),
                          (1.71, 0.202, 0, 0.217), (1.753, 0.117, 0, 0.11))], True)
    path('d9bf8d', [p(-0.185, -0.132, 1.407), p(-0.136, -0.189, 1.281),
                    p(0, -0.21, 1.258), p(0.136, -0.189, 1.281), p(0.185, -0.132, 1.407)], 0.036)
    for i in range(-3, 4):
        h = 1.28 + i * i * 0.004
        limb((i * 0.044, -0.245 + i * i * 0.004, h), (i * 0.044, -0.25 + i * i * 0.004, h + 0.066),
             0.02, gold if i == 1 else 'fff1ce')
    for s in both:
        patch = s < 0 and captain
        orb('d1ae76', s * 0.123, -0.179, 1.537, 0.128, 0.118, 0.129, 10)
        orb(tar if patch else ink, s * 0.123, -0.224, 1.537, 0.112, 0.099, 0.114, 12)
        if not patch:
            orb(ghost, s * 0.112, -0.329, 1.547, 0.039, 0.039, 0.047)
    for s in both:
        limb((0.006 * s, -0.256, 1.449), (0.028 * s, -0.26, 1.401), 0.018, ink)
    orb(ruby if role != 'pilot' else 'f28122', 0, 0, 1.698, 0.285, 0.285, 0.121, 10)
    orb(ruby, -0.28, 0.04, 1.646, 0.093, 0.093, 0.088)
    limb((-0.28, 0.06, 1.646), (-0.42, 0.02, 1.5), 0.052, ruby)
    if captain:
        limb((-0.24, -0.132, 1.513), (-0.19, -0.239, 1.545), 0.037, tar)
        limb((-0.19, -0.239, 1.545), (0.06, -0.24, 1.706), 0.034, tar)
        orb(tar, 0, 0, 1.819, 0.278, 0.278, 0.193, 10)
        brim = [(-0.44, -0.157, 1.98), (0, -0.31, 1.75), (0.44, -0.157, 1.98), (0, 0.38, 1.92)]
        loft('Tricorn', tar, [[p(a * scale, b * scale, 1.74 if scale < 1 else h)
                               for a, b, h in brim] for scale in (0.62, 1)])
        path(brass, [p(*v) for v in brim + brim[:1]], 0.028)
        orb(bone, 0, -0.282, 1.892, 0.068, 0.052, 0.071)
        for s in both:
            orb(ink, s * 0.027, -0.331, 1.897, 0.018, 0.018, 0.022, 5)
        path(brass, [p(-0.269 + 0.062 * cos(i * tau / 10), -0.05,
                       1.405 + 0.076 * sin(i * tau / 10)) for i in range(11)], 0.016)
        plume = [(-0.14, 0, 1.85), (-0.17, 0, 2.08), (-0.33, 0, 2.26), (-0.55, 0, 2.27),
                 (-0.64, 0, 2.17), (-0.43, 0, 2.17), (-0.51, 0, 2.14), (-0.34, 0, 2.09),
                 (-0.38, 0, 2.08), (-0.23, 0, 1.97)]
        mesh('Plume', ruby, [p(*v) for v in plume], [tuple(range(len(plume)))])
        path(brass, [p(-0.14, -0.007, 1.89), p(-0.29, -0.007, 2.14), p(-0.49, -0.007, 2.221)], 0.012)


def hoard(rng):
    def mound(x, y):
        crest = max(0, 1 - abs(x + 0.151) / 0.55 - abs(y - 0.039) / 0.36)
        return 0.553 + 0.181 * crest + 0.021 * sin(11 * x + 6 * y)

    block('a8611d', 0, 0, 0.49, 1.2, 0.66, 0.075, 'Hoard')
    # The lower tier packs the space under the loose doubloons.
    for j in range(6):
        for i in range(11):
            x, y = (i - 5) * 0.102 + (-1) ** j * 0.015, (j - 2.5) * 0.101
            revolve('Coin stack', rng.choice(('d48529', 'ecad3e', 'ffc04e')), x, y,
                    [(0.516, 0.073), (mound(x, y), 0.073)], 10)
    for i in range(108):
        x, y = rng.uniform(-0.51, 0.51), rng.uniform(-0.253, 0.253)
        center = Vector((x, y, mound(x, y) + rng.uniform(-0.008, 0.023)))
        r = rng.uniform(0.047, 0.081)
        normal = Vector((rng.uniform(-0.59, 0.59), rng.uniform(-0.61, 0.38), 1)).normalized()
        u = normal.orthogonal().normalized()
        v = normal.cross(u)

        def relief(a, scale, h):
            return center + r * scale * (u * cos(a) + v * sin(a)) + h * normal

        c = rng.choice((gold, honey, 'ffcb45', 'f9ad28', 'f8d878', 'd79d41'))
        loft('Doubloon', c, [[relief(k * tau / 11, scale, h) for k in range(11)]
                             for scale, h in ((1, -0.013), (1, 0.008), (0.84, 0.014))])
        if i % 2:
            mesh('Sun stamp', 'b77321' if c != honey else gold,
                 [relief(k * tau / 10, 0.27 if k % 2 else 0.73, 0.015) for k in range(10)],
                 [tuple(range(10))])
    # Tilt each stone differently, with darker pavilions, a bright table
    # and a few catching facets to break up the glow.
    for x, y, size, tilt, n, dark, light in (
        (-0.444, -0.035, 0.083, -0.34, 7, '087b69', jewels[1]),
        (-0.146, 0.049, 0.113, 0.18, 8, '9e1546', jewels[0]),
        (0.179, -0.069, 0.093, 0.54, 6, '1741a9', jewels[2]),
        (-0.058, -0.207, 0.057, -0.37, 5, '76459f', 'cc9bff'),
        (0.049, 0.176, 0.056, -0.5, 8, '127465', jewels[1]),
    ):
        def facets(r, h, phase=0):
            ring = []
            for i in range(n):
                a = tau * (i + phase) / n
                dx, dy = r * cos(a), r * sin(a)
                ring.append((x + size * (dx * cos(tilt) - h * sin(tilt)),
                             y + size * (dy + 0.32 * h),
                             min(0.683, mound(x, y) + 0.016) +
                             size * (dx * sin(tilt) + h * cos(tilt) - 0.32 * dy)))
            return ring

        edge, table = facets(1, 0.36), facets(0.57, 0.78, 0.5)
        mesh('Gem', dark, edge + table + facets(0.13, -0.54),
             [(i, i + n, (i - 1) % n + n) for i in range(n)] +
             [(i, (i + 1) % n, (i + 1) % n + 2 * n, i + 2 * n) for i in range(n)])
        mesh('Fire', light, edge + table, [tuple(range(n, n * 2))] +
             [(i, (i + 1) % n, i + n) for i in range(n)])

    revolve('Chalice', 'e59424', 0.406, 0.096, [(0.516, 0.095), (0.556, 0.095),
            (0.573, 0.027), (0.637, 0.029), (0.653, 0.057), (0.667, 0.073),
            (0.711, 0.103), (0.788, 0.113), (0.785, 0.094), (0.695, 0.052)])
    rim = [(0.771, 0.114), (0.794, 0.119), (0.799, 0.097), (0.772, 0.09)]
    loft('Gilded lip', gold, [[(0.406 + r * cos(a), 0.096 + r * sin(a), z) for z, r in rim]
                              for a in (i * tau / 12 for i in range(13))])
    for j in range(8):
        a = j * tau / 8
        ball(jewels[j % 3], 0.406 + 0.106 * cos(a), 0.096 + 0.106 * sin(a),
             0.739, 0.019, 0.019, 0.022, 'Cabochon', 6)
    for j in range(24):
        t = -0.33 + 0.037 * j
        x, y = t - 0.019, -0.223 + 0.115 * cos(6 * t + 1.41)
        z = mound(x, y) + 0.049
        slope = -0.69 * sin(6 * t + 1.41)
        turn = 0.41 if j % 2 else 1.78
        u = Vector((1, slope, 0))
        v = Vector((-slope * cos(turn), cos(turn), sin(turn))).normalized()
        normal = u.cross(v).normalized()
        rings = []
        for k in range(9):
            a = k * tau / 8
            center = Vector((x, y, z)) + 0.032 * cos(a) * u + 0.021 * sin(a) * v
            offset = (cos(a) * u + sin(a) * v).normalized()
            rings.append([center + 0.0075 * (offset * cos(b) + normal * sin(b))
                          for b in (i * tau / 5 for i in range(5))])
        loft('Chain link', gold if j % 2 else 'f3961b', rings, True)


def chest_finish(part, color):
    if part.startswith(('Coffer', 'Board', 'Curved lid', 'End cap', 'Seam')):
        return 'Lacquer'
    if part.startswith(('Doubloon', 'Sun stamp', 'Coin stack', 'Hoard', 'Chalice',
                        'Chain link', 'Gilded lip')):
        return 'Doubloons'
    if part.startswith(('Ruby', 'Fire', 'Gem', 'Cabochon')):
        return 'Jewel'
    if color in (brass, honey):
        return 'Gilt'
    if color == ink:
        return 'Shadow'
    return None


def treasure(rng):
    begin('Treasure')
    lacquer = ('7c3c2a', '89402b', '733626')
    block(pitch, 0, 0, 0.244, 1.26, 0.76, 0.47, 'Coffer')
    for s in both:
        for i in range(3):
            box(lacquer[i], 0, s*.37, .122+i*.175, 1.318, .082, .164, .009, 'Board')
            box(lacquer[i], s*.618, 0, .122+i*.175,.082,.72,.164,.009,'Board')
        for h in (0.056, 0.552):
            box(brass, 0, s * 0.379, h, 1.36, 0.092, 0.071, .008, 'Edging')
            box(brass, s * 0.639, 0, h, 0.082, 0.84, 0.071, .008, 'Edging')
        for x in (-0.512, 0.512):
            box(brass, x, s * 0.41, 0.293, 0.105, 0.058, 0.55, .009, 'Strap')
            for h in (0.12, 0.31, 0.486):
                rod(ink, (x,s*.436,h), (x,s*.443,h), .026, 10, 'Seat')
                ball(honey,x,s*.444,h,.022,.015,.022,'Stud',9)
        rod(brass, (s * 0.654, 0, 0.37), (s * 0.706, 0, 0.37), 0.074, 8)
        path(brass, [(s * 0.71, 0.116 * cos(i * tau / 10), 0.269 + 0.116 * sin(i * tau / 10))
                     for i in range(11)], 0.023)
        # Hinge barrels lie on the lid axis.
        rod(brass, (s*.441,.42,.59), (s*.586,.42,.59), .031, 12, 'Hinge')
        rod(ink, (s*.441,.42,.59), (s*.437,.42,.59), .018, 10, 'Pin')
        for t in both:
            box(pitch,s*.507,t*.317,.01,.192,.151,.036,.008,'Foot')

    # Scalloped escutcheon, inset keyway and four peened fixings.
    for radius, y, c in ((.158,-.451,ink),(.151,-.463,brass),(.126,-.469,'925727')):
        loft('Lock', c, [[(r*cos(t),d,.414+r*sin(t)) for t,r in
              ((i*tau/32,radius*(1+.082*cos(i*tau/8))) for i in range(32))]
              for d in (y+.048,y)])
    for s in both:
        for t in both:
            ball(honey,s*.088,-.474,.414+t*.088,.012,.01,.012,'Pin',7)
    # A rolled rim picks up light on both sides of the recessed lock face.
    rim = []
    for i in range(41):
        t = i*tau/40
        r = .144*(1+.074*cos(t*8))
        rim.append((r*cos(t),-.474,.414+r*sin(t)))
    path(honey,rim,.008)
    rod(brass,(0,-.468,.445),(0,-.476,.445),.048,16,'Keyway')
    rod(ink,(0,-.468,.445),(0,-.479,.445),.039,16,'Keyhole')
    mesh('Keyhole',ink,[(-.016,-.48,.431),(.016,-.48,.431),(.029,-.48,.351),
                        (-.029,-.48,.351)],[(0,1,2,3)])
    hoard(rng)
    begin('Lid')

    def arch(c, name, x, w, r, stations, smooth=False):
        loft(name, c, [[(x+s*w/2, -.42+radius*cos(a), .94*radius*sin(a))
                        for s,radius in ((-1,r-drop), (1,r-drop), (1,r-.037), (-1,r-.037))]
                       for a,drop in stations], smooth)

    for i in range(12):
        a, b = i*tau/24, (i+1)*tau/24
        arch(lacquer[i%3], 'Curved lid', 0, 1.31, .41,
             [(a+.004,.007), (a+.02,0), (b-.02,0), (b-.004,.007)])
        if i<11:
            arch(pitch, 'Seam', 0, 1.30, .399, [(b-.012,0),(b+.012,0)])
    for s in both:
        # Continuous rolled stock bends across all twelve staves.
        bend = [(i*tau/120,0) for i in range(61)]
        arch(brass,'Edging',s*.647,.062,.424,bend,True)
        arch(brass,'Strap',s*.512,.108,.431,bend,True)
        for i in range(6):
            angle = (i+.5)*tau/12
            for color,r,rad in ((ink,.428,.024),(honey,.438,.018)):
                ball(color,.512*s,-.42+r*cos(angle),.94*r*sin(angle),rad,rad,rad,'Stud',8)
        loft('End cap', lacquer[0], [[(x * s, -0.42 + 0.396 * cos(i * tau / 24),
                                       0.374 * sin(i * tau / 24)) for i in range(13)]
                                     for x in (0.599, 0.65)])
    box(brass, 0, -0.821, 0.035, 1.34, 0.051, 0.075, .007, 'Lip')
    box(brass, 0, -0.849, 0.049, 0.096, 0.044, 0.176, .008, 'Hasp')
    rod(ink,(0,-.861,.06),(0,-.879,.06),.064,12,'Bezel')
    rod(honey,(0,-.879,.06),(0,-.887,.06),.055,12,'Bezel')
    rod(ink,(0,-.885,.06),(0,-.893,.06),.047,12,'Setting')
    loft('Ruby','ba1928',[[(r*cos(i*tau/8+a),y,.06+r*sin(i*tau/8+a))
                           for i in range(8)] for r,y,a in
                          [(.043,-.892,0),(.044,-.899,0),(.026,-.916,.27)]])


def build():
    rng = Random(1732)
    begin('Wreck')
    hull(rng)
    sediment()
    stern(rng)
    cargo()
    rigging(rng)
    sailor(0, -4.75, 3.8, tau / 2, 'pilot')
    sailor(0.65, 1.99, 2.5, 1.54, 'captain')
    sailor(-0.68, 4.64, 2.5, -1.39, 'lookout')
    patina(rng)
    treasure(rng)
