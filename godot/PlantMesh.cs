using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

// Clumps are built one metre tall around a set of stems. Each vertex stores its point on
// the stem in CUSTOM0. Weeds.gdshader stretches and bends the stems to the height of each
// plant and carries the leaves along at their real size. Colour channels hold a random value
// per leaf, height on the plant, the part (0 leaf, .5 stem, 1 flower) and reach along the leaf.
internal sealed class PlantMesh
{
    private readonly List<Vector3> points = [], normals = [];
    private readonly List<Vector2> uvs = [];
    private readonly List<Color> colors = [];
    private readonly List<float> anchors = [];
    private readonly List<int> indices = [];
    private readonly Random random;
    private readonly bool far;

    private PlantMesh(int seed, bool far) { random = new(seed); this.far = far; }

    private float Rand(float low = 0, float high = 1) => low + (high - low) * random.NextSingle();
    private static Vector3 Flat(float angle) => new(Cos(angle), 0, Sin(angle));

    private int Vertex(Vector3 anchor, Vector3 offset, Vector3 normal, Vector2 uv, float tone, float part, float reach)
    {
        points.Add(anchor + offset);
        normals.Add(normal);
        uvs.Add(uv);
        colors.Add(new(tone, Clamp(anchor.Y, 0, 1), part, reach));
        anchors.AddRange([anchor.X, anchor.Y, anchor.Z, 0]);
        return points.Count - 1;
    }

    private void Quad(int a, int b, int c, int d) => indices.AddRange([a, b, c, c, b, d]);

    // A gently curved path from the root. The lean is horizontal travel at the tip.
    private static Vector3 Path(Vector3 root, Vector3 lean, Vector3 curl, float t) =>
        root + lean * (t * t * .6f + t * .4f) + curl * Sin(t * 4.1f) * t + Vector3.Up * t;

    private void Stem(Func<float, Vector3> path, float radius, int steps, float top = 1)
    {
        float tone = Rand();
        int sides = far ? 2 : 3, first = points.Count;
        for (int i = 0; i <= steps; i++)
        for (int j = 0; j < sides; j++)
        {
            float t = top * i / steps;
            var side = Flat(j * Tau / sides);
            Vertex(path(t), side * radius * (1 - .55f * t), side, new((float)j / sides, t), tone, .5f, 0);
        }
        for (int i = 0; i < steps; i++)
        for (int j = 0; j < (far ? 1 : sides); j++)
        {
            int a = first + i * sides + j, b = first + i * sides + (j + 1) % sides;
            Quad(a, b, a + sides, b + sides);
        }
    }

    // Along points away from the stem. Fold lifts both edges into a shallow V.
    private void Leaf(Vector3 anchor, Vector3 along, float length, float width, int steps, float droop,
        float fold = 0, float ruffle = 0, float blunt = .75f, float part = 0)
    {
        along = along.Normalized();
        var across = along.Cross(Vector3.Up);
        across = across.LengthSquared() < .001f ? Vector3.Right : across.Normalized();
        var face = across.Cross(along).Normalized();
        float tone = Rand(), wave = Rand(0, Tau);
        int columns = fold != 0 && !far ? 3 : 2, first = points.Count;
        for (int i = 0; i <= steps; i++)
        {
            float t = (float)i / steps;
            var spine = along * (length * t) - Vector3.Up * (droop * length * t * t);
            float half = steps == 1 ? width / 2 : width / 2 * Pow(Max(0, Sin(Pi * Pow(.045f + .945f * t, blunt))), .72f);
            for (int j = 0; j < columns; j++)
            {
                float u = 2f * j / (columns - 1) - 1;
                var edge = across * (half * u) + face * (Abs(u) * fold * half + ruffle * width * Sin(t * 19 + wave + u * 1.9f) * Abs(u));
                var normal = (face + along * (2 * droop * t) - across * (u * fold * .7f) + across * (ruffle * Cos(t * 19 + wave) * u)).Normalized();
                Vertex(anchor, spine + edge, normal, new(u * .5f + .5f, t), tone, part, t);
            }
        }
        for (int i = 0; i < steps; i++)
        for (int j = 0; j < columns - 1; j++)
        {
            int a = first + i * columns + j;
            Quad(a, a + 1, a + columns, a + columns + 1);
        }
    }

    // One tapered triangle, for the hair-fine branches of stoneworts, naiad and coontail.
    private void Bristle(Vector3 anchor, Vector3 along, float length, float width, float bend)
    {
        along = along.Normalized();
        var across = along.Cross(Vector3.Up).Normalized() * width / 2;
        var face = across.Cross(along).Normalized();
        float tone = Rand();
        int a = Vertex(anchor, -across, face, new(0, 0), tone, 0, 0);
        int b = Vertex(anchor, across, face, new(1, 0), tone, 0, 0);
        int c = Vertex(anchor, along * length + Vector3.Up * bend * length, face, new(.5f, 1), tone, 0, 1);
        indices.AddRange([a, b, c]);
    }

    // Two crossed strips, cut into whorls by the shader. Used beyond about 9 m.
    private void Plume(Func<float, Vector3> path, float radius, int steps, float start = 0)
    {
        float tone = Rand(), turn = Rand(0, Pi);
        for (int plane = 0; plane < 2; plane++)
        {
            var side = Flat(turn + plane * Pi / 2);
            int first = points.Count;
            for (int i = 0; i <= steps; i++)
            {
                float t = start + (1 - start) * i / steps;
                for (int j = -1; j <= 1; j += 2)
                    Vertex(path(t), side * (j * radius * (1 - .5f * Pow(t, 5))) + Vector3.Up * .02f, side.Cross(Vector3.Up),
                        new(j * .5f + .5f, t), tone, .25f, .5f);
            }
            for (int i = 0; i < steps; i++) Quad(first + 2 * i, first + 2 * i + 1, first + 2 * i + 2, first + 2 * i + 3);
        }
    }

    // A strip whose own centre line is the anchor, so it bends along its full length.
    private void Blade(Func<float, Vector3> path, float width, int steps, float turn, float twist, float part = 0)
    {
        float tone = Rand();
        int first = points.Count;
        for (int i = 0; i <= steps; i++)
        {
            float t = (float)i / steps;
            var side = Flat(turn + twist * t);
            float half = width / 2 * (part == 1 ? 1 : (.7f + .3f * SmoothStep(0, .2f, t)) * (1 - Pow(t, 7) * .85f));
            for (int j = -1; j <= 1; j += 2)
                Vertex(path(t), side * (j * half), side.Cross(Vector3.Up), new(j * .5f + .5f, t), tone, part, .15f);
        }
        for (int i = 0; i < steps; i++) Quad(first + 2 * i, first + 2 * i + 1, first + 2 * i + 2, first + 2 * i + 3);
    }

    // A floating leaf with the notch of a water lily, slightly dished.
    private void Pad(Vector3 anchor, float turn, float radius, float stretch, float notch)
    {
        int steps = far ? 11 : 34;
        float tone = Rand();
        var ahead = Flat(turn);
        var side = Flat(turn + Pi / 2);
        int centre = Vertex(anchor, Vector3.Zero, Vector3.Up, new(.5f, .5f), tone, .75f, 0);
        for (int i = 0; i <= steps; i++)
        {
            float a = notch + (Tau - 2 * notch) * i / steps + Pi;
            float r = radius * (1 + .03f * Sin(a * 5 + tone * 9));
            Vertex(anchor, ahead * (-Cos(a) * r * stretch * -1) + side * (Sin(a) * r) + Vector3.Up * (.004f * Sin(a * 3)),
                Vector3.Up, new(.5f - .5f * Cos(a), .5f + .5f * Sin(a)), tone, .75f, 1);
            if (i > 0) indices.AddRange([centre, centre + i, centre + i + 1]);
        }
    }

    private void Flower(Vector3 anchor, int petals, float length, float width)
    {
        for (int ring = 0; ring < (far ? 1 : 3); ring++)
        for (int i = 0; i < petals; i++)
        {
            var along = Flat(Tau * (i + ring * .5f) / petals) + Vector3.Up * (.12f + ring * .62f);
            Leaf(anchor, along, length * (1 - .16f * ring), width, 2, -.18f, part: 1, blunt: .85f);
        }
    }

    // Stems start over a small patch and spread as they rise.
    private Func<float, Vector3> Shoot(float spread, float lean, float curl, float height)
    {
        float angle = Rand(0, Tau), r = spread * Sqrt(Rand());
        var root = Flat(angle) * r;
        var tilt = Flat(angle + Rand(-.9f, .9f)) * (lean * Rand(.35f, 1));
        var wave = Flat(Rand(0, Tau)) * (curl * Rand(.3f, 1));
        return t => Path(root, tilt, wave, t * height) - Vector3.Up * .012f;
    }

    private void Grow(Plant plant, int variant, bool tall)
    {
        switch (plant)
        {
            case Plant.Muskgrass:
            case Plant.Stonewort:
            {
                bool nitella = plant == Plant.Stonewort;
                for (int i = 0; i < (far ? 11 : nitella ? 16 : 19); i++)
                {
                    var path = Shoot(.2f, .35f, .06f, Rand(.5f, 1));
                    if (far) { Plume(path, nitella ? .028f : .031f, 2); continue; }
                    Blade(path, nitella ? .0026f : .0036f, 3, Rand(0, Tau), 1.2f, .5f);
                    int nodes = nitella ? 6 : 8;
                    for (int j = 1; j <= nodes; j++)
                    for (int k = 0; k < 6; k++)
                    {
                        float a = k * Tau / 6 + j * .7f;
                        Bristle(path((float)j / nodes), Flat(a) * .72f + Vector3.Up * (nitella ? .8f : .62f + .5f * j / nodes),
                            (nitella ? .05f : .038f) * (1.2f - .5f * j / nodes) * Rand(.8f, 1.15f), nitella ? .0026f : .0036f, .22f);
                    }
                }
                break;
            }
            case Plant.FernPondweed:
                for (int i = 0; i < (far ? 7 : 12); i++)
                {
                    float turn = Rand(0, Tau), height = Rand(.55f, 1);
                    var path = Shoot(.19f, .75f, .05f, height);
                    // Two stiff ranks of leaves make each frond a flat feather.
                    int steps = far ? 3 : 6;
                    float tone = Rand();
                    var side = Flat(turn);
                    int first = points.Count;
                    for (int s = 0; s <= steps; s++)
                    for (int j = -1; j <= 1; j++)
                    {
                        float t = (float)s / steps;
                        Vertex(path(t), side * (j * .05f * (1 - .55f * t * t * t)) + Vector3.Up * (Abs(j) * .03f), (side.Cross(Vector3.Up) + side * j * .4f).Normalized(),
                            new(j * .5f + .5f, t), tone, 0, Abs(j) * .4f);
                    }
                    for (int s = 0; s < steps; s++)
                    for (int j = 0; j < 2; j++) Quad(first + 3 * s + j, first + 3 * s + j + 1, first + 3 * s + j + 3, first + 3 * s + j + 4);
                }
                break;
            case Plant.Naiad:
                for (int i = 0; i < (far ? 7 : 10); i++)
                {
                    var path = Shoot(.12f, .5f, .07f, Rand(.55f, 1));
                    if (far) { Plume(path, .028f, 2); continue; }
                    Blade(path, .004f, 4, Rand(0, Tau), 1, .5f);
                    for (int j = 1; j <= 13; j++)
                    for (int k = 0; k < 4; k++)
                        Bristle(path(j / 13f), Flat(j * 2.4f + k * Pi / 2) + Vector3.Up * .85f, Rand(.026f, .04f), .0042f, -.2f);
                }
                break;
            case Plant.Eelgrass:
                for (int i = 0; i < (far ? 6 : 10); i++)
                {
                    float height = Rand(.45f, 1);
                    Blade(Shoot(.055f, .3f, .1f, height), far ? .025f : Rand(.013f, .021f), far ? 5 : 12, Rand(0, Tau), Rand(-2.4f, 2.4f));
                }
                if (!far && variant == 0)
                {
                    // The fruit stalk coils like a spring once the flower is pollinated.
                    var root = Flat(Rand(0, Tau)) * .03f;
                    Blade(t => root + new Vector3(Cos(t * 38) * .021f * (.4f + t), t * .72f, Sin(t * 38) * .021f * (.4f + t)), .003f, 96, 0, 38, 1);
                }
                break;
            case Plant.LargeLeaf:
                for (int i = 0; i < 3; i++)
                {
                    var path = Shoot(.13f, tall ? .16f : .3f, .05f, i == 0 ? 1 : Rand(.62f, .96f));
                    Stem(path, .0042f, far ? 3 : 8);
                    int leaves = far ? 9 : tall ? 15 : 10;
                    float turn = Rand(0, Tau);
                    for (int j = 0; j < leaves; j++)
                    {
                        float t = Pow((j + 1f) / leaves, .72f), age = 1 - t;
                        float length = Rand(.13f, .2f) * (1 - .3f * age) * (t > .97f ? .7f : 1);
                        Leaf(path(t), Flat(turn + j * 2.6f + Rand(-.35f, .35f)) + Vector3.Up * Rand(.25f, 1.1f), length, length * Rand(.36f, .48f),
                            far ? 2 : 5, Rand(.12f, .42f), far ? 0 : .42f, far ? 0 : .045f);
                    }
                }
                break;
            case Plant.Milfoil:
                for (int i = 0; i < 3; i++)
                {
                    float height = i == 0 ? 1 : Rand(.6f, .97f);
                    var path = Shoot(.13f, tall ? .13f : .26f, .045f, height);
                    if (far) { Plume(path, .05f, tall ? 7 : 3, .1f); continue; }
                    Stem(path, .0024f, tall ? 9 : 5);
                    int whorls = tall ? 42 : 22;
                    for (int j = 1; j <= whorls; j++)
                    {
                        // Shade strips the lower stem. Leaves crowd toward the growing tip.
                        float t = Pow((float)j / whorls, .8f);
                        if (tall && t < .3f && Rand() < .5f) continue;
                        float length = .061f * (1.06f - .55f * Pow(t, 6)) * Rand(.85f, 1.1f);
                        for (int k = 0; k < 4; k++)
                            Leaf(path(t), Flat(j * .8f + k * Pi / 2) + Vector3.Up * (.5f + 1.1f * Pow(t, 4)), length, length * .84f, 1, -.1f, blunt: .8f);
                    }
                }
                break;
            case Plant.Coontail:
                for (int i = 0; i < 3; i++)
                {
                    var path = Shoot(.15f, .75f, .14f, Rand(.55f, 1));
                    if (far) { Plume(path, .04f, 4); continue; }
                    Stem(path, .0019f, 6);
                    int whorls = tall ? 50 : 30;
                    for (int j = 1; j <= whorls; j++)
                    {
                        float t = Pow((float)j / whorls, .72f);
                        for (int k = 0; k < 7; k++)
                            Bristle(path(t), Flat(j * .5f + k * Tau / 7) + Vector3.Up * (.35f + .8f * Pow(t, 5)), .031f * (1.08f - .4f * Pow(t, 6)) * Rand(.8f, 1.15f), .0031f, .45f);
                    }
                }
                break;
            case Plant.Waterweed:
                for (int i = 0; i < (far ? 5 : 6); i++)
                {
                    var path = Shoot(.13f, .42f, .08f, Rand(.5f, 1));
                    if (far) { Plume(path, .023f, 3); continue; }
                    Blade(path, .0027f, 5, Rand(0, Tau), 1, .5f);
                    int nodes = tall ? 96 : 48;
                    for (int j = 1; j <= nodes; j++)
                    for (int k = 0; k < 3; k++)
                        Bristle(path(Pow((float)j / nodes, .8f)), Flat(j * 1.05f + k * Tau / 3) + Vector3.Up * .45f, .0155f * Rand(.85f, 1.15f), .0078f, -.3f);
                }
                break;
            case Plant.CurlyLeaf:
                for (int i = 0; i < 3; i++)
                {
                    var path = Shoot(.11f, .3f, .08f, i == 0 ? 1 : Rand(.6f, .95f));
                    Stem(path, .003f, far ? 2 : 6);
                    int leaves = far ? 9 : 16;
                    for (int j = 1; j <= leaves; j++)
                        Leaf(path((float)j / leaves), Flat(j * Pi + Rand(-.5f, .5f) + i) + Vector3.Up * Rand(.4f, .9f), Rand(.068f, .092f),
                            .017f, far ? 2 : 6, .3f, ruffle: far ? 0 : .21f, blunt: .62f);
                }
                break;
            case Plant.WaterLily:
            case Plant.SpatterDock:
            {
                bool dock = plant == Plant.SpatterDock;
                int pads = far ? 4 : 6;
                for (int i = 0; i < pads; i++)
                {
                    // Petioles fan out from the rhizome so the pads share the surface.
                    float turn = i * 2.4f + Rand(-.3f, .3f), reach = Rand(.12f, .52f);
                    var root = Flat(turn) * .05f;
                    var tilt = Flat(turn) * reach;
                    var curl = Flat(turn + 1.4f) * Rand(-.05f, .05f);
                    Func<float, Vector3> path = t => Path(root, tilt, curl, t);
                    Stem(path, dock ? .0055f : .0032f, far ? 3 : 9);
                    bool bloom = i == 0;
                    if (bloom) Flower(path(1), dock ? 5 : 9, dock ? .034f : .068f, dock ? .036f : .024f);
                    else if (dock) Pad(path(1), turn, Rand(.075f, .105f), 1.42f, .3f);
                    else Pad(path(1), turn + Rand(-.7f, .7f), Rand(.075f, .135f), 1, .13f);
                }
                // Broad, limp leaves that stay underwater.
                for (int i = 0; dock && i < 5; i++)
                {
                    float turn = i * 1.26f + Rand(-.3f, .3f);
                    var tip = Flat(turn) * .07f + Vector3.Up * .07f;
                    Leaf(tip, Flat(turn) + Vector3.Up * Rand(.55f, 1.3f), Rand(.2f, .3f), Rand(.14f, .2f), far ? 2 : 7, .5f, far ? 0 : .25f, far ? 0 : .09f, .9f);
                }
                break;
            }
        }
    }

    public static ArrayMesh Build(Plant plant, int variant, bool tall, bool far)
    {
        var work = new PlantMesh(7919 * (int)plant + 101 * variant + (tall ? 31 : 0), far);
        work.Grow(plant, variant, tall);
        using var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        arrays[(int)Mesh.ArrayType.Vertex] = work.points.ToArray();
        arrays[(int)Mesh.ArrayType.Normal] = work.normals.ToArray();
        arrays[(int)Mesh.ArrayType.TexUV] = work.uvs.ToArray();
        arrays[(int)Mesh.ArrayType.Color] = work.colors.ToArray();
        arrays[(int)Mesh.ArrayType.Custom0] = work.anchors.ToArray();
        arrays[(int)Mesh.ArrayType.Index] = work.indices.ToArray();
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays,
            flags: (Mesh.ArrayFormat)((int)Mesh.ArrayCustomFormat.RgbaFloat << (int)Mesh.ArrayFormat.FormatCustom0Shift));
        return mesh;
    }
}
