"""Small lakebed finds. Metres, front toward -Y (+Z in Godot)."""

from math import cos, sin, tau
from random import Random

from blender_parts import ball, box, group, loft, mesh, path, rod

IVORY = "f3edce"
BLACK = "19202a"
BRASS = "cb9a52"
RED = "ce3022"


def oval(name, color, sections, n=32):
    """Loft (centre x, centre y, elevation, x radius, y radius) rings."""
    return loft(name, color, [
        [(x + w*cos(i*tau/n), y + d*sin(i*tau/n), z) for i in range(n)]
        for x, y, z, w, d in sections
    ], True)


def silt(w, d, y):
    rng = Random(83)
    for i in range(44):
        a = i*tau/44
        r = rng.uniform(.018, .069)
        ball(rng.choice(("746847", "5c5b32", "918560", "525528")),
             w*cos(a), y+d*sin(a), .021, r, r*.83, r*.58, "Mud", 8)


def toilet():
    group("Toilet")
    # Continuous outside, rolled lip and hollow interior. The bass rises
    # through a 320 x 392 mm clear opening centred 90 mm forward of the origin.
    oval("Bowl", IVORY, [
        (0, .036, 0, .164, .25), (0, .036, .043, .164, .25),
        (0, .036, .06, .141, .23), (0, .01, .14, .119, .19),
        (0, -.075, .18, .157, .199), (0, -.09, .24, .189, .22),
        (0, -.09, .335, .214, .25), (0, -.09, .382, .211, .247),
        (0, -.09, .395, .217, .253), (0, -.09, .417, .213, .249),
        (0, -.09, .425, .2, .237), (0, -.09, .425, .173, .211),
        (0, -.09, .414, .16, .196), (0, -.09, .386, .16, .196),
        (0, -.09, .36, .18, .218), (0, -.09, .245, .169, .203),
        (0, -.09, .195, .13, .17), (0, -.09, .181, .116, .156),
    ], 48)
    box("e3dec2", 0, .199, .231, .231, .185, .388, .052, "Trap")
    box(IVORY, 0, .211, .398, .35, .207, .058, .018, "Shelf")
    box(IVORY, 0, .234, .595, .462, .21, .363, .044, "Cistern")
    box("a49e80", 0, .234, .762, .467, .216, .016, .006, "Gasket")
    box(IVORY, 0, .234, .792, .484, .235, .057, .021, "Lid")
    rod("879391", (-.147,.134,.696), (-.147,.103,.696), .026, 18)
    rod("bccacf", (-.147,.099,.696), (-.225,.092,.69), .011)
    for side in (-1, 1):
        ball("bccacf", side*.119, .068, .051, .016, .016, .017, "Bolt")
    silt(.156, .232, .036)


    weeds(.32, .24)


def weeds(w, d):
    rng = Random(137)
    for side in (-1, 1):
        for i in range(7):
            x = side * (w + rng.uniform(0, .17))
            y = d + rng.uniform(-.29, .21)
            h = rng.uniform(.21, .72)
            points = [(x+.043*sin(j*.66+i), y+.032*sin(j*.7), h*j/8) for j in range(9)]
            path("586729", points, .003)
            for j, (u, v, z) in enumerate(points[1:]):
                a = j*2.4 + i
                dx, dy = .05*cos(a), .05*sin(a)
                mesh("Pondweed", rng.choice(("687927", "899632", "46632a")), [
                    (u,v,z), (u+dx*.6-dy*.22,v+dy*.6+dx*.22,z+.022),
                    (u+dx,v+dy,z+.072), (u+dx*.6+dy*.22,v+dy*.6-dx*.22,z+.022),
                ], [(0,1,2),(2,3,0)])


def sign():
    # Raised lettering drawn in a 4 x 6 grid, independent of installed fonts.
    glyphs = {
        "T": ["0646", "2620"], "E": ["46060040", "0333"],
        "L": ["060040"], "P": ["00063645443303"], "H": ["0600", "0343", "4640"],
        "O": ["010516364541301001"], "N": ["00064046"],
    }
    box(IVORY, 0, -.48, 2.122, .767, .031, .171, .007, "Sign")
    for i, letter in enumerate("TELEPHONE"):
        for stroke in glyphs[letter]:
            path(BLACK, [((i*5.6+int(a)-24.4)*.014, -.498, 2.071+int(b)*.017)
                         for a,b in zip(stroke[::2], stroke[1::2])], .0065)
    path(BRASS, [(-.057,-.481,2.322),(-.043,-.481,2.269),(.043,-.481,2.269),(.057,-.481,2.322),
                 (.022,-.481,2.296),(0,-.481,2.335),(-.022,-.481,2.296),(-.057,-.481,2.322)], .007)


def booth():
    group("Booth")
    box("632a20", 0, 0, .065, 1.02, 1.02, .13, .015, "Plinth")
    box(RED, 0, 0, .14, .99, .99, .073, .01, "Sill")
    box("533b2e", 0, 0, .18, .86, .86, .018, .005, "Floor")
    for x in (-.428, .428):
        for y in (-.428, .428):
            box(RED, x, y, 1.09, .104, .104, 1.94, .011, "Post")
        for y in (-.174,.174):
            box(RED, x, y, 1.09, .044, .03, 1.84, .004, "Mullion")
        for i in range(8):
            box(RED, x, 0, .23+.249*i, .05, .824, .028, .004, "Cross rail")
    box("85221c", 0, .44, 1.09, .805, .055, 1.87, .006, "Back")
    for z, w, h in [(1.993,1,.084),(2.125,.958,.213),(2.24,1,.043)]:
        box(RED, 0, 0, z, w, w, h, .01, "Cornice")
    # Shallow domed roof over a square footprint.
    loft("Roof", RED, [[(x*r,y*r,z) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                       for r,z in [(.49,2.25),(.45,2.323),(.32,2.394),(.15,2.428),(.05,2.431)]])
    sign()
    # The door hangs ajar. Leave the panes broken out so the handset reads through them.
    def door(t, z):
        return .39-.448*t, -.432-.64*t, z
    for t in (0,.29,.71,1):
        rod(RED, door(t,.204), door(t,1.96), .026 if t in (0,1) else .016, 8, "Stile")
    for i in range(8):
        rod(RED, door(0,.22+.246*i), door(1,.22+.246*i), .017, 8, "Door rail")
    ball(BRASS, -.085, -1.105, 1.013, .042, .036, .042, "Knob")
    box("481d1b", -.16, .37, 1.29, .43, .12, .67, .015, "Backboard")
    box(BLACK, -.15, .24, 1.32, .33, .19, .56, .027, "Payphone")
    rod(BRASS, (-.086,.151,1.31), (-.086,.119,1.31), .078, 28)
    rod(BLACK, (-.086,.12,1.31), (-.086,.11,1.31), .043, 22)
    for i in range(10):
        a = tau*i/10
        ball(BLACK, -.086+.06*cos(a), .117, 1.31+.06*sin(a), .011,.005,.011)
    box(IVORY, -.085, .14, 1.493, .14, .016, .052, .004, "Number")
    rod("111316", (-.264,.056,1.185), (-.264,.056,1.458), .032, 14, "Handset")
    for z in (1.18,1.464):
        rod("111316", (-.264,.045,z), (-.264,.149,z), .054, 16, "Receiver")
        rod(BRASS, (-.264,.096,z), (-.264,.112,z), .056, 16)
    path(BLACK, [(-.26,.08,1.16),(-.26,.1,.79),(-.24,.11,.726),(-.189,.12,.706),
                 (-.145,.14,.74),(-.13,.154,.82),(-.13,.179,1.06)], .008)
    silt(.5,.5,0)


def face(diving):
    skin, hair = "eea373", "efe1b9"
    ball(skin, 0,-.012,.412,.093,.093,.104,"Cheeks",20)
    ball(hair, 0,-.049,.368,.099,.087,.087,"Whiskers",18)
    for i in range(-4,5):
        x = i*.019
        y = -.116+i*i*.0021
        oval("Beard", hair if i%2 else "dacca2", [
            (x*.71,y-.017,.258+i*i*.004,.003,.004),
            (x*.94,y-.008,.315+i*i*.003,.018,.018),
            (x,y,.37,.022,.02),
        ], 10)
    for s in (-1,1):
        ball(skin, s*.09,0,.414,.021,.016,.029,"Ear")
        ball(IVORY, s*.036,-.095,.426,.022,.012,.017,"Eye")
        ball(BLACK, s*.036,-.105,.423,.009,.005,.01,"Pupil")
        rod(hair,(s*.013,-.104,.452),(s*.064,-.085,.447),.01,10,"Brow")
        oval("Moustache", IVORY, [(s*.077,-.125,.388,.003,.004),
            (s*.043,-.133,.376,.032,.013),(s*.023,-.132,.392,.027,.016),
            (s*.013,-.125,.4,.011,.013)], 12)
    ball(skin, 0,-.112,.407,.029,.033,.024,"Nose",16)
    oval("Stocking cap", RED, [(0,0,.45,.107,.112),(0,0,.471,.109,.115),
        (-.011,.008,.502,.093,.101),(-.031,.022,.569,.065,.071),
        (-.052,.036,.65,.032,.035),(-.064,.025,.685,.014,.018),(-.065,.021,.69,.006,.007)], 24)
    if diving:
        box(BLACK,0,-.105,.43,.193,.049,.085,.023,"Mask")
        for s in (-1,1):
            box("70bebb",s*.043,-.131,.43,.069,.01,.057,.005,"Lens")
            rod(IVORY,(s*.052,-.139,.445),(s*.064,-.139,.428),.003)
        rod(BLACK,(0,-.125,.367),(0,-.157,.367),.035,16)
        rod(BRASS,(0,-.157,.367),(0,-.16,.367),.023,16)
        path(BLACK,[(0,-.14,.361),(.101,-.14,.341),(.161,-.066,.352),
                    (.141,.078,.409),(.046,.115,.416)],.011)
        path("f4bc36",[(-.08,-.066,.424),(-.136,-.034,.426),(-.141,0,.565)],.011)
        rod(RED,(-.141,0,.556),(-.141,0,.59),.014)


def gnome(diving):
    group("Diver" if diving else "Gnome")
    if diving:
        weeds(.234,.088)
        rod("e6af35",(0,.108,.163),(0,.108,.403),.058,18,"Tank")
        for z in (.215,.351):
            rod(BLACK,(0,.108,z),(0,.108,z+.021),.061,18)
    else:
        rng = Random(48)
        loft("Boulder", "827655", [
            [(w*cos(a)*rng.uniform(.91,1.09), d*sin(a)*rng.uniform(.91,1.09), z+rng.uniform(-.011,.011))
             for a in (i*tau/14 for i in range(14))]
            for z,w,d in [(0,.29,.236),(.101,.274,.215),(.163,.236,.177),(.182,.164,.129)]
        ], True)
    coat = "24454c" if diving else "2e6893"
    ball(coat,0,0,.266,.124,.101,.123,"Coat",18)
    oval("Belt", "513320", [(0,0,z,.125,.103) for z in (.234,.262)], 18)
    box(BRASS,0,-.103,.247,.045,.017,.032,.004,"Buckle")
    face(diving)
    for s in (-1,1):
        foot = (s*.078,-.036,.078) if diving else (s*.081,-.177,.2)
        rod("324439", (s*.067,0,.214),foot,.046,12,"Trouser")
        x,y,z = foot
        ball("4e3524",x,y-.025,z,.051,.07,.057,"Boot",14)
        if diving:
            box("ecb440",x,-.117,.046,.116,.283,.03,.013,"Flipper")
            for k in (-1,1):
                rod("87592a",(x+k*.038,-.071,.059),(x+k*.05,-.241,.059),.004)
        else:
            ball("31291e",x,y-.079,z,.049,.018,.061,"Sole")
        elbow = (s*.129,-.063,.289)
        hand = (s*.159,-.128,.243) if diving else (s*.029,-.158,.295+s*.013)
        rod(coat,(s*.075,0,.331),elbow,.04,12,"Sleeve")
        ball(coat,*elbow,.04,.04,.04)
        rod(coat,elbow,hand,.036,12,"Cuff")
        ball("edac79",*hand,.033,.036,.033,"Hand",14)
        ball("edac79",hand[0]-s*.017,hand[1]-.022,hand[2]+.016,.013,.018,.013,"Thumb")
    if not diving:
        tip = (0,-.55,.555)
        path("794627",[(0,-.131,.262),(0,-.257,.403),(0,-.36,.49),
                       (0,-.451,.535),tip], .007)
        for t in (.32,.46):
            ball(BRASS,0,-t,.457 if t==.32 else .536,.01,.01,.01)
        rod("f2deac",tip,(0,-.55,-.04),.0016,6,"Line")


def build():
    toilet()
    booth()
    gnome(False)
    gnome(True)
