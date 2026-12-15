// Run from the repository root with .NET 10 and cwebp. Each quadrant is
// one individual. Coordinates are in body lengths, measured from the nose.
using System.Diagnostics;
using System.Numerics;
using static System.MathF;
using static System.Numerics.Vector3;

string[] names = ["trout", "perch", "pickerel", "bass", "crappie", "bluegill"];
// Same normalized landmarks as FishProfile. Keep the generator independent
// of Godot so it can run as a single SDK file on an art workstation.
float[] heights = [51.5f / 501, 55.5f / 511, 37f / 525, 48f / 369, 93f / 492, 241f / 1210];
float[] gill = [101f / 501, 133f / 511, 138f / 525, .306f, 132f / 492, 311f / 1210];
float[] lip = [-3f / 501, -23f / 511, -11f / 525, -2f / 369, -5f / 492, -21f / 1210];
float[] jaw = [49f / 501, 45f / 511, 67f / 525, .15f, 47f / 492, 73f / 1210];
Vector2[] eye = [new(39f/501,11f/501), new(48f/511,-9f/511), new(71f/525,2f/525),
    new(43f/369,13f/369), new(50f/492,-1f/492), new(103f / 1210, 12f / 1210)];
// Dorsal / mid-flank pigments. Seasonal olive, copper, cool and pale forms.
(int Back, int Side)[][] pigments = [
    [(0x344039,0xa7a89d),(0x41402e,0xb5a185),(0x263c43,0x9faeb7),(0x4b5043,0xbec1b7)],
    [(0x423a29,0xbaa052),(0x393826,0xcf9431),(0x2e3929,0x98964e),(0x514f32,0xd8bd73)],
    [(0x43442b,0xa99f51),(0x403828,0xb59855),(0x253531,0x94a773),(0x40462c,0xc0b86b)],
    [(0x343c1f,0x85903b),(0x453a1b,0xaa963d),(0x1b3029,0x657d57),(0x394336,0x9aab85)],
    [(0x112724,0x98a969),(0x343429,0xb7a979),(0x203337,0x94a7a6),(0x475046,0xc3c6af)],
    [(0x192220,0x87733d),(0x313329,0x977138),(0x172624,0x566745),(0x36372a,0x968455)]
];
for (int i = 0; i < names.Length; i++)
{
    Write(names[i], 2048, 1024, (u, v) => Paint(i, u / 1024 + 2 * (v / 512), (u % 1024 + .5f) / 1024, .25f - (v % 512 + .5f) / 1024));
}

// A tile of overlapping scales. RG stores signed slopes, B the reflective lip.
Write("scales", 512, 512, (u, v) =>
{
    float y = (v + .5f) / 64, h = y - Floor(y) - .5f;
    float x = (u + .5f) / 64 + Floor(y) * .5f + 1.23f * h * h;
    float d = x - Floor(x);
    float edge = Exp(-160 * (d - .8f) * (d - .8f));
    float slope = .14f * Cos(MathF.Tau * d) + .52f * edge - .25f * Exp(-260 * (d - .92f) * (d - .92f));
    var n = Normalize(new(slope, 2.46f * h * slope + .16f * h, 1));
    return new(128 + 127 * n.X, 128 + 127 * n.Y, 50 + 170 * edge + 30 * Cos(MathF.Tau * d));
});

static Vector3 Color(int hex) => new(hex >> 16, (hex >> 8) & 255, hex & 255);
static float S(float x) => Math.Clamp(x, 0, 1);
static float Fade(float a, float b, float x) { float t = S((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static float Bell(float x) => Exp(-x * x);
static float Rand(int x, int y)
{
    uint h = unchecked((uint)x * 0x9e3779b9u + (uint)y * 0x85ebca6bu);
    h = unchecked((h ^ (h >> 16)) * 0x7feb352du);
    return (h ^ (h >> 15)) / 4294967296f;
}
static float Noise(float x, float y)
{
    int i = (int)Floor(x), j = (int)Floor(y);
    float a = Fade(0, 1, x - i), b = Fade(0, 1, y - j);
    return float.Lerp(float.Lerp(Rand(i, j), Rand(i + 1, j), a), float.Lerp(Rand(i, j + 1), Rand(i + 1, j + 1), a), b);
}

// Distance to nearest point and cell boundary for freckles and chain links.
static (float Spot, float Edge) Cells(float x, float y)
{
    float first = 9, second = 9;
    for (int i = (int)Floor(x) - 1; i <= (int)Floor(x) + 1; i++)
        for (int j = (int)Floor(y) - 1; j <= (int)Floor(y) + 1; j++)
        {
            float dx = i + .1f + .8f * Rand(i, j) - x, dy = j + .1f + .8f * Rand(j, -i) - y;
            float d = dx * dx + dy * dy;
            if (d < first) { second = first; first = d; }
            else if (d < second) second = d;
        }
    return (Sqrt(first), Sqrt(second) - Sqrt(first));
}

Vector3 Paint(int id, int v, float x, float y)
{
    float h = y / heights[id], u = x + v * 3 + id * 19, w = y + v * 5;
    float cloud = Noise(u * 17, w * 28) - .5f, mottling = Noise(u * 66, w * 88) - .5f;
    float fleck = Noise(u * 196, w * 250) - .5f, grain = Noise(u * 690, w * 730) - .5f;
    float broken = cloud + .62f * mottling + .44f * fleck + .22f * grain;
    float lateral = .013f + .008f * Cos(x * 6) - .012f * x;
    float level = h + .19f * broken;
    var (dark, light) = pigments[id][v];
    var c = Lerp(Color(light), Color(dark), Fade(.03f, .94f, level));
    c = Lerp(c, Color(0xded6bb), Fade(-.07f, -.73f, level));
    float cover = gill[id] - (id switch
    {
        0 => .122f * Pow(h + .07f, 2) + .047f * Pow(Max(0, -h), 2),
        1 => .079f * Abs(h) + .028f * h * h,
        2 => .075f * Pow(h - .22f, 2),
        4 => .109f * Abs(h + .072f) + .073f * h * h,
        5 => .193f * Pow(h - .075f, 2),
        _ => 0
    });
    if (id == 3)
    {
        float dy = y * 369 - 11;
        cover = (113 - (dy > 0 ? dy * (1.2f + .04f * dy) : -dy * (.32f + .00029f * dy * dy))) / 369;
    }
    float flank = Fade(-.013f, .006f, x - cover);
    float cheek = 1 - flank;
    float bars = Cos(MathF.Tau * ((x - .23f) * (10 + v) + .26f * cloud + .067f * mottling + .21f * h * h + .085f * Sin(48 * x + v)));
    switch (id)
    {
        case 0:
            // Silver ventral field and a broken blush through the middle.
            c = Lerp(c, Color(0xbac6cc), .57f * Fade(.08f, -.63f, level));
            c = Lerp(c, Color(v == 1 ? 0xb24c57 : 0xc88078), (.59f + .34f * broken) * Bell((y + .002f) / .028f) * Fade(.04f, .2f, x));
            float spot = Cells(u * 94, w * 90).Spot;
            float size = .19f + .09f * cloud + .11f * fleck + .04f * h;
            c = Lerp(c, Color(0x141921), Fade(size + .065f, .055f, spot) * Fade(-.32f, .43f, level));
            c = Lerp(c, Color(0xd78171), .62f * Bell((x - .157f) / .043f) * Bell((h + .19f) / .41f));
            break;
        case 1:
            float band = Cos(MathF.Tau * ((x - .27f) * (8.6f + v * .54f) + .096f * cloud + .038f * mottling + .10f * h * h - .057f * h));
            c = Lerp(c, Color(0x28231a), .89f * Fade(.16f, .27f, x) * Fade(.1f, 1.18f, band + .55f * level + .35f * broken) * Fade(-.7f, -.16f, level));
            c = Lerp(c, Color(0x51432e), .73f * cheek * Fade(-.87f, -.16f, level));
            break;
        case 2:
            float chain = Cells(u * 21 + cloud * .53f, w * 57 + mottling * .16f + cloud * .43f).Edge;
            c = Lerp(c, Color(0x35382b), .79f * flank * Fade(.26f, .045f, chain + .19f * fleck) * Fade(-.83f, -.26f, level));
            c *= 1 - .78f * Bell((x - eye[id].X + .085f * y) / .006f) * Fade(.009f, -.007f, y) * Fade(-.063f, -.038f, y);
            c *= 1 - .28f * cheek * Bell((y + .013f - .15f * x) / .008f);
            break;
        case 3:
            // The broken row of blotches continues through the tail stock.
            float axis = .028f - x * .041f;
            float stripe = Abs(y - axis) / (.014f + .005f * Sin(x * 74) + .003f * Cos(x * 119));
            c = Lerp(c, Color(0x303d16), flank * Fade(1.53f, .25f, stripe + 1.3f * broken) * S(.78f - .69f * broken));
            c = Lerp(c, Color(0xd3c669), .56f * Fade(.13f, .54f, broken + .45f * fleck) * Bell((h - .39f) / .35f));
            c *= 1 - .42f * flank * Fade(.04f, .51f, broken) * Fade(.88f, .16f, Abs(h));
            c *= 1 - .38f * Bell((x - .817f) / .016f) * Bell(y / .04f);
            c = Lerp(c, Color(0xa39a43), .48f * Fade(.81f, .859f, x));
            break;
        case 4:
            float ink = .85f * (Noise(63 * u, 49 * w) - .5f) + .44f * mottling + .53f * fleck + .14f * cloud;
            c = Lerp(c, Color(0x0c1918), (.65f + .35f * flank) * Fade(-.11f, .21f, ink + .36f * level + .035f));
            c *= 1 - .42f * cheek * Fade(-.65f, -.08f, h);
            c = Lerp(c, Color(0x284b4b), .65f * Fade(.01f, .61f, level) * Fade(.1f, -.28f, ink));
            break;
        case 5:
            // Short olive bars, a copper breast and a paler belly below the tail.
            c *= 1 - .51f * flank * Fade(-.63f, .21f, level) * Fade(-.42f, .84f, bars + broken);
            c = Lerp(c, Color(v == 2 ? 0xba7336 : 0xd97329), .96f * Bell((x - .251f) / .172f) * Fade(-.1f, -.63f, level));
            c = Lerp(c, Color(0xb8846a), .53f * Bell((x - .465f) / .16f) * Fade(-.1f, -.74f, level));
            c = Lerp(c, Color(0x505f36), cheek * Fade(-.44f, -.21f, level) * Fade(.84f, .21f, level));
            c = Lerp(c, Color(0x76928b), .82f * cheek * Bell((h + .12f) / .19f) * Fade(.011f, .127f, x));
            c = Lerp(c, Color(0xe7e1c4), cheek * Fade(-.22f, -.53f, h));
            // Short, flat-topped opercular tab and a silvery crescent below it.
            float tab = Pow(Abs((x - .249f) / .037f), 3) + Pow(Abs((y - .018f) / .026f), 3);
            c = Lerp(c, Color(0x140f13), Fade(1.23f, .76f, tab) * Fade(.202f, .256f, x));
            float rim = x - .161f + .053f * Pow((h + .03f) / .51f, 2);
            c += new Vector3(73, 77, 61) * Bell(rim / .006f) * Bell((h + .23f) / .36f);
            c *= 1 - .41f * Bell((rim - .007f) / .004f) * Bell((h + .14f) / .41f);
            break;
    }
    // Staggered scales following the same curved rows as the normal map.
    if (id != 3)
    {
        float density = id == 0 ? 112 : id == 2 ? 105 : id == 1 ? 62 : 48;
        float row = density * (y * (id == 5 ? .77f : 1.17f) + .005f * Sin(13 * x) + .36f * y * y);
        float stagger = row - Floor(row) - .5f;
        float line = density * x + Floor(row) * .5f + 1.23f * stagger * stagger;
        if (id == 5) line += .36f * mottling + .065f * fleck;
        float plate = Rand((int)Floor(line) + v * 83, (int)Floor(row));
        float ridge = Bell((line - Floor(line) - .81f) / .105f);
        float glint = Bell(stagger / .32f) * Bell((line - Floor(line) - .54f) / .31f);
        float contrast = id switch { 0 => .12f, 1 => .37f, 2 => .30f, 4 => .62f, _ => .26f };
        c *= 1 + contrast * (.21f + .79f * flank) * (.8f * (plate - .5f) - .58f * ridge + .42f * glint);
        if (id == 4) c = Lerp(c, Color(0xe2d692), .77f * glint * Fade(.24f, .76f, plate) * Fade(.9f, -.15f, h));
        if (id == 5)
        {
            // Pale overlapping scale margins, strongest in the middle of the flank.
            float edge = Bell((line - Floor(line) - .8f) / .17f);
            float rays = Sin(429 * y / Max(.25f, 2 * x - .91f));
            c = Lerp(c, Color(0x494631) * (1 + .32f * rays), Fade(.766f, .85f, x));
            c *= 1 - .32f * cheek * Fade(-.68f, -.14f, h);
            c *= 1 - .28f * Bell((y + .078f) / .008f) * Bell((x - .088f) / .058f);
            float sheen = (.18f + .89f * plate) * Fade(.93f, .13f, Abs(h));
            c += new Vector3(66, 79, 74) * sheen * edge * flank * Fade(.28f, .34f, x) * Fade(.89f, .79f, x);
            float canal = y - .099f + .42f * Pow(x - .352f, 2);
            c += new Vector3(39, 41, 30) * Bell(canal / .002f) * Fade(.07f, .22f, x) * Fade(.82f, .61f, x);
        }
    }
    // Operculum, preopercle, sensory line, nares and lip seam.
    float d = x - cover;
    float flap = id == 3 ? Fade(-.107f, -.078f, y) * Fade(.078f, .053f, y) : Bell(h / .56f);
    if (id == 5) flap *= 1 - .81f * Bell((y - .018f) / .029f);
    c = Lerp(c, Color(0x57312c), flap * .62f * Bell((d - .002f) / .005f));
    if (id == 3)
    {
        // Ivory edge around the angular gill cover and the shorter curved
        // preopercle. Three olive streaks radiate out behind the eye.
        float cheekEdge = x - (.232f - .024f * h - .145f * Pow(h + .24f, 2));
        float ray = y + .006f * broken - .026f + .06f * (x - .12f);
        float rays = Bell(ray / .01f) + Bell((ray + .38f * (x - .093f)) / .009f)
            + Bell((ray + .7f * (x - .093f)) / .009f);
        c *= 1 - (.41f + .29f * broken) * S(rays) * Fade(.113f, .152f, x) * Fade(.002f, -.01f, d);
        c *= 1 - .54f * flap * Bell((d - .005f) / .008f);
        c = Lerp(c, Color(0xf0e6bd), (.68f + .33f * broken) * flap * Bell((d + .007f) / .007f));
        float crescent = Fade(.044f, .008f, y) * Fade(-.09f, -.063f, y);
        c *= 1 - .38f * crescent * Bell((cheekEdge - .005f) / .006f);
        c = Lerp(c, Color(0xe9dcb2), (.67f + .26f * broken) * crescent * Bell((cheekEdge + .003f) / .005f));
    }
    else if (id == 0)
    {
        // Two overlapping plates with a pearl lower edge. The rear plate
        // turns forward beneath the cheek, meeting the throat at y=187.
        float extent = Fade(-.55f, -.33f, h) * Fade(.63f, .38f, h);
        float inner = x - .160f + .124f * Pow(h + .067f, 2);
        float baseLine = y + .054f - 1.05f * Pow(x - .138f, 2);
        float edgeTint = Bell((x - .191f) / .032f) * Bell((y + .016f) / .037f);
        c = Lerp(c, Color(0xcd7362), .59f * edgeTint * S(.85f + broken));
        c = Lerp(c, Color(0x85946b), .52f * cheek * Bell((h - .41f) / .24f));
        c = Lerp(c, Color(0xd5c59f), .58f * cheek * Fade(-.27f, -.64f, h));
        c = Lerp(c, Color(0xabcac1), cheek * .59f * Bell((h - .07f) / .27f) * Fade(.04f, .11f, x));
        c *= 1 + cheek * .21f * broken * Bell((x - .154f) / .052f);
        c *= 1 - extent * (.45f * Bell(d / .0025f) + .32f * Bell(inner / .0024f));
        c += new Vector3(46, 40, 30) * extent * (Bell((inner + .004f) / .004f) + Bell((d + .004f) / .003f));
        float fold = Fade(.043f, .125f, x) * Fade(.194f, .154f, x);
        c *= 1 - .29f * fold * Bell(baseLine / .003f);
        c += new Vector3(31, 30, 26) * fold * Bell((baseLine + .009f) / .005f);
    }
    else c *= 1 + flap * (-.49f * Bell(d / .0026f) + .28f * Bell((d + .006f) / .004f) - .23f * Bell((d + .042f + .03f * h) / .003f));
    float orbit = (new Vector2(x, y) - eye[id]).Length();
    c *= 1 - .34f * Bell(orbit / .021f) + .09f * Bell((orbit - .026f) / .005f);
    c *= 1 + cheek * (.16f * Bell((h + .34f) / .14f) - .14f * Bell((h + .21f) / .12f));
    if (id == 5)
        c *= 1 - cheek * .38f * Bell((y - eye[id].Y + .34f * (x - eye[id].X)) / .009f) * Fade(eye[id].X, .24f, x);
    c *= 1 - .19f * Bell((y + .034f) / .011f) * Fade(.18f, .33f, x) * Fade(.57f, .31f, x);
    c *= 1 - .13f * flank * Bell((y - lateral) / .0015f);
    c *= 1 - .56f * Bell((x - eye[id].X * .46f) / .0035f) * Bell((y - float.Lerp(lip[id], eye[id].Y, .69f)) / .0025f);
    float t = x / jaw[id];
    float seam = id switch
    {
        0 => .022f - .056f * t + .005f * t * t,
        1 => -.035f - .034f * t,
        2 => -.012f - .022f * t,
        4 => .018f - .092f * t,
        5 => .003f - .063f * t,
        _ => 0
    };
    if (id == 3)
    {
        seam = .032f - .62f * x;
        c = Lerp(c, Color(0xeee1b6), .87f * Fade(.16f, .134f, x) * Bell((y - seam + .009f) / .006f));
        c *= 1 - .34f * Fade(.15f, .09f, x) * Bell((y + .008f + .49f * x) / .005f);
    }
    if (id == 0)
    {
        // The end of the upper jaw forms a small rounded paddle below
        // the eye. Use the actual jaw margin for the raised seam.
        float height = .005f + .012f * Bell((t - .81f) / .25f);
        float tip = Pow((t - .88f) / .14f, 2) + Pow((y - seam - .007f) / .008f, 2);
        float paddle = Max(Fade(.93f, .85f, t) * Fade(-.002f, .001f, y - seam) * Fade(.003f, 0, y - seam - height), Fade(1.3f, .7f, tip));
        c = Lerp(c, Color(0x4e4a37), .61f * Bell((y - seam - height) / .0036f) * Fade(.98f, .88f, t));
        c = Lerp(c, Color(0xb5b59b), paddle * .86f);
        c += new Vector3(48, 45, 36) * paddle * Bell((y - seam - .004f) / .003f);
        c *= 1 - .39f * Bell((tip - 1) / .32f) * Fade(.85f, .98f, t);
        float chin = y + .006f + .58f * x - 2.18f * x * x;
        c *= 1 - .28f * Bell(chin / .003f) * Fade(.105f, .052f, x);
    }
    float mouth = Fade(1.03f, .91f, x / jaw[id]);
    c = Lerp(c, Color(0x725445), mouth * .62f * Bell((y - seam) / .008f));
    c = Lerp(c, Color(0x271c15), mouth * Bell((y - seam) / .0026f));
    c *= 1 - .23f * Bell((t - .95f) / .08f) * Bell((y - seam) / .01f);
    c += new Vector3(21 * mouth * Bell((y - seam + .005f) / .003f));
    return c * (1 + .19f * cloud + .13f * mottling + .14f * fleck + .15f * grain);
}

static void Write(string name, int width, int height, Func<int, int, Vector3> pixel)
{
    var bytes = new byte[width * height * 3];
    Parallel.For(0, height, y =>
    {
        for (int x = 0; x < width; x++)
        {
            var color = Clamp(pixel(x, y) + new Vector3(.5f), Zero, new Vector3(255));
            int i = (y * width + x) * 3;
            bytes[i] = (byte)color.X; bytes[i + 1] = (byte)color.Y; bytes[i + 2] = (byte)color.Z;
        }
    });
    string tmp = Path.Combine(Path.GetTempPath(), Path.GetRandomFileName() + ".ppm");
    try
    {
        using (var file = File.Create(tmp))
        {
            file.Write(System.Text.Encoding.ASCII.GetBytes($"P6\n{width} {height}\n255\n"));
            file.Write(bytes);
        }
        using var encoder = Process.Start("cwebp", ["-quiet", "-q", name == "scales" ? "97" : "89", tmp, "-o", $"data/fish/{name}.webp"])!;
        encoder.WaitForExit();
        if (encoder.ExitCode != 0) throw new IOException("Failed encoding " + name);
    }
    finally { File.Delete(tmp); }
}
