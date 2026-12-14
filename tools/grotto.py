"""Fractured ledges, glow-worm curtains, moss and pockets of luminous quartz."""

from math import cos, sin, tau
from random import Random
from pathlib import Path
from struct import unpack_from

from mathutils import Vector
from mathutils.bvhtree import BVHTree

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
        r = width * (.034 + (1 - t) ** 1.21)
        rings.append([p + r * (1 + .16 * sin(4 * a + 5 * t)) * (axis * cos(a) + normal * sin(a))
                      for a in (j * tau / 9 for j in range(9))])
    loft("Root", color, rings, True)


def surface(parts, names):
    # Bake a narrow shadow at intersections with ledges in the native mesh.
    vertices, polygons = [], []
    for part in parts:
        if not part.name.startswith(names):
            continue
        offset = len(vertices)
        vertices.extend(v.co.copy() for v in part.data.vertices)
        polygons.extend([offset+i for i in f.vertices] for f in part.data.polygons)
    return BVHTree.FromPolygons(vertices, polygons)


def bark_uv(part):
    """Wrap bark around each ring, measuring distance along the bent root."""
    data = part.data
    n = 36 if part.name.startswith('Snag') else 9
    uv = data.uv_layers.new(name='Bark')
    centers = [sum((v.co for v in data.vertices[i:i+n]), Vector())/n
               for i in range(0,len(data.vertices),n)]
    run = [0.]
    for a,b in zip(centers,centers[1:]):
        run.append(run[-1]+(b-a).length)
    repeats = max(1, round((data.vertices[0].co-centers[0]).length*7))
    for face in data.polygons:
        seam = any(v%n==n-1 for v in face.vertices)
        for j in face.loop_indices:
            i,k = divmod(data.loops[j].vertex_index,n)
            u = 1 if k==0 and seam else k/n
            if part.name.startswith(('Snag', 'Root plate')):
                length = data.vertices[i*n+k].co.z
            else:
                length = run[i]
            uv.data[j].uv = (u*repeats,length*.81)


def hollow(x, y, amber):
    # The broken lip folds back into a hollow with amber fungus on the bark.
    rings = []
    for h, r in [(-.41, .82), (.42, .55), (.97, .42), (1.17, .397), (1.09, .29), (.83, .24)]:
        ring = []
        for j in range(36):
            a = tau * j / 36
            radius = r * (1 + .13 * sin(7 * a + h * .56) + .07 * sin(15 * a))
            lip = .076*sin(5*a) + .06*cos(11*a) if h > 1 else 0
            ring.append((x + radius * cos(a) + .21 * h, y + radius * sin(a), h + lip))
        rings.append(ring)
    loft("Snag", "332417", rings)
    # Ribs of old bark follow the trunk and taper into the broken crown.
    rng = Random(882)
    for j in range(16):
        a = tau*(j+rng.uniform(-.14,.14))/16
        height = 1.51+.29*sin(3*a)+.13*cos(7*a)+rng.uniform(-.15,.18)
        bevel = rng.uniform(-.119,.119)
        end = rng.uniform(.42,.91)
        spine = []
        profile = [(-.15,.68,1.66,0),(.42,.55,1.3,0),(.93,.41,1.,0),
                   (height-.17,.412,.99,.22),(height,.42,end,1.)]
        for h, radius, width, rough in profile:
            bend = a+.038*sin(h*4+j)
            r = radius*(1+.09*sin(7*a+h*.56))
            row = []
            for k in range(9):
                t = k*tau/9
                u = r+.094*width*cos(t)
                v = .105*width*sin(t)
                z = h+rough*(bevel*sin(t)+rng.uniform(-.043,.057))
                row.append((x+u*cos(bend)-v*sin(bend)+.19*h,y+u*sin(bend)+v*cos(bend),z))
            spine.append(row)
        # Extra loops support the short occlusion falloff under fungi.
        spine = [[Vector(a).lerp(Vector(b),f/5) for a,b in zip(low,high)]
                 for low, high in zip(spine,spine[1:]) for f in range(5)]+[spine[-1]]
        loft("Root plate", rng.choice(["56371e","493023","60422b","493922"]), spine)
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
    # A flared bracket has dark pores at the stem, amber gills and a rolled lip.
    for j, (z, a, spread, r) in enumerate([
        (.39, 3.49, .68, .15), (.52, 3.27, .656, .122), (.93, 3.16, .574, .189),
        (1.086, 3.37, .52, .156), (.78, .75, .53, .16), (.93, .82, .49, .19),
        (.48, .25, .63, .16), (1.07, 1.7, .55, .166), (.66, 4.8, .52, .15)
    ]):
        u, v = x+.19*z+spread*cos(a), y+spread*sin(a)
        rings = []
        for h, w, inset in ((-.89,.47,1.07),(-.52,.56,.53),(-.18,.94,.07),
                            (.02,1,0),(.13,.97,0),(.24,.8,.03),(.38,.46,.19),(.42,.14,.29)):
            row = []
            for k in range(48):
                t = k*tau/48
                q = r*w*(1+.052*sin(5*t+j)+.023*cos(9*t))
                gill = .049*(-1)**(k//2) if h<0 else 0
                row.append((u+q*cos(t)-inset*r*cos(a),v+q*sin(t)-inset*r*sin(a),
                            z+r*(h+gill+.059*sin(3*t+j)+.08*cos(t-a))))
            rings.append(row)
        loft("Cap",amber,rings,True)


def crystal_faces(part):
    """U spans one hexagonal face. V climbs from root to point."""
    data = part.data
    uv = data.uv_layers.new(name='Facet')
    for face in data.polygons:
        first = data.loops[face.loop_start].vertex_index % 6
        for index in face.loop_indices:
            n = data.loops[index].vertex_index
            uv.data[index].uv = (float(n%6 != first), (0,.68,.86,1)[n//6])


def scree(seed, site):
    """Seat each stone on the game's two-metre depth grid in Blender Z-up."""
    survey = Path('data/bowl.bin').read_bytes()
    def bed(x,y):
        u, v = (site[0]+x)*.5 + 750, (site[1]-y)*.5 + 750
        i = 2*(int(u) + 1501*int(v))
        a,b = unpack_from('<hh', survey, i)
        c,d = unpack_from('<hh', survey, i+3002)
        s,t = u%1,v%1
        return ((a*(1-s)+b*s)*(1-t)+(c*(1-s)+d*s)*t)*.01
    base = bed(0,0)
    shelf = site == (404,-383)
    rand = Random(seed).uniform
    for sign in (-1,1):
        for j in range(340):
            x = sign*(.29+1.57*rand(0,1)**.44)
            y = rand(-6.72,6.72)
            z = bed(x,y)-base
            r = rand(.043,.185)*min(1,abs(x)*.87)
            if shelf:
                r *= .17+.43*abs(sin(j*12.37))**2
                z -= (.15+.13*sin(7.38*j))*r
            a = rand(-1,1)
            pts = [(x+r*cos(a+t*tau/5), y+.74*r*sin(a+t*tau/5), z+r*rand(.04,.27))
                   for t in range(5)]
            mesh('Talus chip','a69d87' if shelf else '716859',pts+[(x+.13*r,y,r*.61+z),(x,y,z-r*.59)],
                 [(j,(j+1)%5,n) for j in range(5) for n in (5,6)])
        for j in range(145):
            y = rand(-5.85,5.85)
            scale = rand(.055,.36) if j%4 else rand(.26,.57)
            x = sign*(.84+scale*1.32+rand(0,.91)+max(0,abs(y)-3.7)*.45)
            if shelf:
                x += sign*(.81+.39*cos(j))
                scale *= .22+.71*abs(cos(5.91*j))**2
            z = bed(x,y)-base
            a = rand(-1,1)
            sides = [(cos(a+k*tau/6)*rand(.73,1.14),sin(a+k*tau/6)*rand(.74,1.07))
                     for k in range(6)]
            height = scale*rand(.44,.94)
            if shelf:
                z -= height*(.34+.2*sin(j*3.64))
            loft('Talus','978c79' if shelf else '49484a',[[(x+scale*u*r, y+scale*v*r*.77,
                  z+height*(h+.18*u+rand(-.13,.13))) for u,v in sides]
                  for r,h in ((.8,-.94),(1,.19),(.66,.7),(.28,.87))])


def passage(name, seed, hue):
    begin(name)
    rng = Random(seed)
    rand = rng.uniform
    moss = ["394333", "524936", "364336", "484c3d"]
    ice = name == "Icefall"
    marsh = name == "Rootwood"
    sites = {"Grotto": (-419,-729), "Rootwood": (-87,831), "Icefall": (404,-383)}
    scree(seed, sites[name])
    if ice:
        shale = ["383b43", "5b6066", "394754", "3b464f"]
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
        if w > (0.6 if ice else 1.17) and color is None:
            # Narrow recessed ledges, with short offsets along the foliation.
            rows = [rings[0]]
            for j in range(1,5):
                low, high = rings[j-1:j+1]
                if j == 2 or (j==3 and sin(x*y)>.15):
                    shift = .43+.22*sin(x*4+y*2+j)
                    for f, scale in ((shift-.058,1.01),(shift,.936),(shift+.061,.975)):
                        row = []
                        for a,b in zip(low,high):
                            p = Vector(a).lerp(Vector(b),f+.143*sin(a[0]*4+a[1]+.6*j))
                            row.append((x+(p.x-x)*scale,y+(p.y-y)*scale,p.z))
                        rows.append(row)
                rows.append(high)
            rings = rows
        loft("Gneiss", color or rng.choice(shale), rings)

    def geode(x, y, z, size, down=1):
        exposed = name == "Grotto" and abs(y)>4.2 and down>0
        if name == "Grotto" and down < 0:
            # Carry the ceiling cluster back into the cap slabs. Its dark
            # broken foot surrounds the upper third of the existing points.
            loft("Talus pocket", "777e83", [[(x+r*cos(j*tau/9), y+r*sin(j*tau/9),
                 z+h+.071*sin(j*4.7+y)) for j in range(9)]
                 for h,r in [(-.26,.28),(-.199,.58),(-.154,.77),(.15,.94),(.93,.89)]])
            for i in range(7):
                a = i*2.4
                u,v = x+.46*cos(a), y+.46*sin(a)
                loft("Talus grain","8a8d87", [[(u+r*cos(j*tau/6),v+r*sin(j*tau/6),
                    z+h+.048*sin(i+j)) for j in range(6)] for h,r in
                    [(-.276,.083),(-.217,.18),(-.132,.23),(.18,.24)]])
        if ice and down < 0:
            loft("Talus pendant", "464956", [[(x+r*cos(j*tau/8), y+r*sin(j*tau/8),
                 z+h+.057*sin(3*j+x)) for j in range(8)]
                 for h,r in [(-.203,.19),(-.133,.39),(.178,.51),(.78,.45)]])
        if exposed:
            # Pull the cluster onto the apron, clear of the overhanging slab.
            x *= .89
            y *= 1.094
        block(x, y, z, size * .64, size * .55, .29, "3a3d41" if name == "Grotto" else "35465a")
        for i in range(9 if ice else 7):
            a = i * 2.4
            s = size * rand(.42, 1.17) * (1.63 if ice else 1)
            u, v = cos(a) * size, sin(a) * size
            if name == "Grotto" and down < 0:
                # Reveal the fan below its matrix without reaching the swim lane.
                s = min(.79, s+.22)
            if ice and down < 0:
                # Keep hard points above the roof collision limit of 3.01 m.
                s = min(s, z-3.055-.096*(1+sin(a+3*x))-.217*(1+cos(6*x+y)))
                if y > 1.75:
                    # Vary the northern lip independently of the inner pockets.
                    if i == 0 and (x < -1.25 or -.6 < x < -.2 or .84 < x < 1.34):
                        s = z-3.065
                    elif .1 < x < .81 or -1.19 < x < -.74:
                        s *= .69
                if i in (2, 5, 7) or (i%2 and abs(y)<1.7):
                    rng.choice([hue, hue, hue])
                    continue
            rings = []
            if exposed:
                u *= .76
                v *= .76
            for rise, radius in [(0, .133), (.68, .123), (.86, .09), (1, .002)]:
                if ice:
                    # Keep the long sides planar right up to the bevel.
                    radius = .133-.05*rise if rise < .86 else radius
                    if down < 0:
                        radius *= 1.36 if i%2 == 0 else .89
                k = .28 + (.13 if ice else .47) * rise
                rings.append([(x + u * k + s * radius * cos(j * tau / 6),
                               y + v * k + s * radius * sin(j * tau / 6),
                               z + down * rise * s) for j in range(6)])
            if exposed:
                # Small, iron-stained sockets at the foot of each crystal.
                ring = [(cos(j*tau/7),sin(j*tau/7)) for j in range(7)]
                loft("Talus socket", "323938", [[(x+u*(.28+.47*t)+s*r*a,
                     y+v*(.28+.47*t)+s*r*b,z+t*s+.035*sin(j*2+i))
                    for j,(a,b) in enumerate(ring)] for t,r in
                    [(-.12,.23),(.17,.236),(.285,.152)]])
            if ice:
                # Individual fractured sockets bed the points in the slab.
                ring = [(cos(j*tau/7),sin(j*tau/7)) for j in range(7)]
                loft("Talus matrix", "46505b", [[(x+u*(.28+.13*t)+s*r*p,
                     y+v*(.28+.13*t)+s*r*q,z+down*(t*s+.048*sin(j*3+i)))
                    for j,(p,q) in enumerate(ring)] for t,r in
                    [(-.12,.205),(.052,.177),(.122+.027*cos(i),.129)]])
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
            if ice:
                # No paper-thin streamers passing through the crystal fringe.
                rng.choice(moss)
                continue
            if marsh:
                rings = []
                for i in range(8):
                    a,b = points[2*i:2*i+2]
                    t = i/7
                    r = .019*(1-.86*t)
                    center = (Vector(a)+Vector(b))/2
                    rings.append([center+Vector((r*cos(k*tau/4),r*sin(k*tau/4),0))
                                  for k in range(4)])
                loft("Moss streamer", rng.choice(moss), rings, True)
            else:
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
                             4.86 - t * (4.42 + .53 * cos(j)) - .76*t**4)
                        points.append(q)
                        if k in (5, 8, 10, 13):
                            curtain(*q, .79)
                        if k in (7, 11, 14):
                            root("44311d", [(q[0] + .061 * m * sin(j + k) + .08 * sin(m * .76),
                                              q[1] + .16 * sin(m * .58), q[2] - m * .112)
                                             for m in (j/2 for j in range(23))], .052)
                    root("5a3721", points, .26 if j % 3 else .34)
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
        block(0, y, 4.78 if ice else 4.48, 3.72, 1.93, .76)
        block(rand(-1.3, 1.3), y, 4.91, 3.35, 1.55, .63)
        for i in range(6):
            x = rand(-2.8, 2.8)
            block(x, y * 1.79, 4.88 if ice else 4.48, rand(.56, 1.32), 1.04, rand(.61, .97))
            curtain(x, y * 2.02, 4.14, rand(.52, 1.2))
        if ice:
            for i in range(-4, 5):
                u, v = i*.45+.107*sin(i*4.9), y*(2.02+.199*sin(4.62*i))
                geode(u, v, 4.37+.075*sin(i*2.1), rand(.49, .92), -1)
                # Tie each pendant through the underside of a fractured lip.
                loft("Talus lintel","445261", [[(u+r*cos(j*tau/7),v+r*sin(j*tau/7),
                     z+.085*sin(i*2+j)+.14*cos(i*4.1)) for j in range(7)]
                     for z,r in [(3.99,.34),(4.19,.51),(4.49,.72),(4.89,.56)]])
                if abs(i) >= 3:
                    loft("Talus splinter", "535666", [[(
                        u+r*cos(t*tau/6),v+.18*y+r*sin(t*tau/6),
                        z+.14*sin(t*2.9+i)) for t in range(6)]
                        for z,r in [(3.66,.11),(3.91,.38),(4.44,.46)]])
            for i in (-3, 0, 2):
                # Smaller adjoining pockets continue the fringe into the roof.
                v = y*(.75+.36*sin(i*4+y))
                geode(.46*i, v, 4.12+.09*sin(i), .49+.13*cos(i*4), -1)
        elif marsh:
            for i in range(-6, 7):
                curtain(i * .38, 2.25 * y, 4.13, 1.53 + .55 * sin(i))
        else:
            geode(rand(-1.4, 1.4), y, 3.85, .56, -1)


def build():
    passage("Grotto", 731, "79ffdc")
    passage("Rootwood", 819, "ffca57")
    passage("Icefall", 1425, "a3dfff")
