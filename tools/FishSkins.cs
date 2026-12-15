// Run from the repository root with .NET 10 and cwebp. Each quadrant is
// one individual. Coordinates are in body lengths, measured from the nose.
using System.Diagnostics;
using System.Numerics;
using static System.MathF;
using static System.Numerics.Vector3;

string[] names = ["trout", "perch", "pickerel", "bass", "crappie", "bluegill"];
// Same normalized landmarks as FishProfile. Keep the generator independent
// of Godot so it can run as a single SDK file on an art workstation.
float[] heights = [51.5f / 501, 55.5f / 511, 37f / 525, 48f / 369, 93f / 492, 89f / 385];
float[] gill = [101f / 501, 133f / 511, 138f / 525, .306f, 132f / 492, 105f / 385];
float[] lip = [-3f / 501, -23f / 511, -11f / 525, -2f / 369, -5f / 492, -4f / 385];
float[] jaw = [49f / 501, 45f / 511, 67f / 525, .15f, 47f / 492, 25f / 385];
Vector2[] eye = [new(39f/501,11f/501), new(48f/511,-9f/511), new(71f/525,2f/525),
    new(43f/369,13f/369), new(50f/492,-1f/492), new(44f/385,4f/385)];
// Dorsal / mid-flank pigments. Seasonal olive, copper, cool and pale forms.
(int Back, int Side)[][] pigments = [
    [(0x344039,0xa7a89d),(0x41402e,0xb5a185),(0x263c43,0x9faeb7),(0x4b5043,0xbec1b7)],
    [(0x423a29,0xbaa052),(0x393826,0xcf9431),(0x2e3929,0x98964e),(0x514f32,0xd8bd73)],
    [(0x43442b,0xa99f51),(0x403828,0xb59855),(0x253531,0x94a773),(0x40462c,0xc0b86b)],
    [(0x343c1f,0x85903b),(0x453a1b,0xaa963d),(0x1b3029,0x657d57),(0x394336,0x9aab85)],
    [(0x112724,0x98a969),(0x343429,0xb7a979),(0x203337,0x94a7a6),(0x475046,0xc3c6af)],
    [(0x1b2624,0x704534),(0x393729,0xa58349),(0x1e2c2e,0x48665a),(0x454b35,0xb1aa63)]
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
        0 => .095f * Pow(h + .07f, 2),
        1 => .079f * Abs(h) + .028f * h * h,
        2 => .075f * Pow(h - .22f, 2),
        4 => .109f * Abs(h + .072f) + .073f * h * h,
        5 => .186f * Pow(h - .06f, 2),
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
            c *= 1 - .46f * flank * Fade(-.71f, .28f, level) * Fade(-.45f, .78f, bars + broken);
            c = Lerp(c, Color(v == 0 ? 0x914a25 : v == 2 ? 0xba5826 : 0xc48639), .88f * Bell((x - .33f) / .26f) * Fade(.06f, -.64f, level));
            c = Lerp(c, Color(0x235771), cheek * Bell((h + .29f) / .21f) * S(.69f + .57f * broken));
            c = Lerp(c, Color(0x13171c), Fade(1, .71f, Pow((x - .296f) / .039f, 2) + Pow((y - .002f) / .035f, 2)));
            break;
    }
    // Staggered scales following the same curved rows as the normal map.
    if (id != 3)
    {
        float density = id == 0 ? 112 : id == 2 ? 105 : id == 1 ? 62 : 48;
        float row = density * (y * 1.17f + .005f * Sin(13 * x) + .36f * y * y);
        float stagger = row - Floor(row) - .5f;
        float line = density * x + Floor(row) * .5f + 1.23f * stagger * stagger;
        float plate = Rand((int)Floor(line) + v * 83, (int)Floor(row));
        float ridge = Bell((line - Floor(line) - .81f) / .105f);
        float glint = Bell(stagger / .32f) * Bell((line - Floor(line) - .54f) / .31f);
        float contrast = id switch { 0 => .12f, 1 => .37f, 2 => .30f, 4 => .62f, _ => .54f };
        c *= 1 + contrast * (.21f + .79f * flank) * (.8f * (plate - .5f) - .58f * ridge + .42f * glint);
        if (id == 4) c = Lerp(c, Color(0xe2d692), .77f * glint * Fade(.24f, .76f, plate) * Fade(.9f, -.15f, h));
        if (id == 5 && v == 0) c *= 1 - .52f * Fade(.2f, -.8f, h);
        if (id == 5)
        {
            float flash = Fade(.27f, .86f, plate) * (.34f + .66f * glint);
            c += new Vector3(26, 58, 56) * flash * flank;
            c = Lerp(c, Color(0x5294a0), .67f * cheek * Fade(.32f, .71f, broken + .32f * glint) * Bell((h + .3f) / .28f));
        }
    }
    // Operculum, preopercle, sensory line, nares and lip seam.
    float d = x - cover;
    float flap = id == 3 ? Fade(-.107f, -.078f, y) * Fade(.078f, .053f, y) : Bell(h / .56f);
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
        0 => .02f - .047f * t,
        1 => -.035f - .034f * t,
        2 => -.012f - .022f * t,
        4 => .018f - .092f * t,
        5 => .025f - .086f * t,
        _ => 0
    };
    if (id == 3)
    {
        seam = .032f - .62f * x;
        c = Lerp(c, Color(0xeee1b6), .87f * Fade(.16f, .134f, x) * Bell((y - seam + .009f) / .006f));
        c *= 1 - .34f * Fade(.15f, .09f, x) * Bell((y + .008f + .49f * x) / .005f);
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
