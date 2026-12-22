using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

// Stones, sunken wood, shells and leaves for the lakebed, all built at unit size.
internal static class Debris
{
    private static ArrayMesh Commit(SurfaceTool tool, Material material)
    {
        tool.Index();
        tool.GenerateNormals();
        var mesh = tool.Commit();
        mesh.SurfaceSetMaterial(0, material);
        return mesh;
    }

    // Water-worn, not spherical. Two or three broad facets keep the outline irregular.
    public static ArrayMesh Stone(int seed, Material material)
    {
        const int rings = 12, sides = 18;
        var random = new Random(seed);
        var cuts = new List<(Vector3 Face, float Reach)>();
        for (int i = 0; i < 6; i++)
            cuts.Add((new Vector3(random.NextSingle() - .5f, random.NextSingle() * .8f - .3f, random.NextSingle() - .5f).Normalized(),
                .72f + .2f * random.NextSingle()));
        Vector3 Point(int i, int j)
        {
            float a = Pi * i / rings, b = Tau * (j % sides) / sides;
            var p = new Vector3(Sin(a) * Cos(b), Cos(a), Sin(a) * Sin(b));
            float r = 1;
            foreach (var (face, reach) in cuts)
            {
                float d = p.Dot(face);
                if (d > reach) r = Min(r, Lerp(1, reach / d, .7f));
            }
            return p * r * (.95f + .1f * (float)Flora.Noise(p.X * 2.3 + p.Y * 1.7 + 9, p.Z * 2.3 - p.Y + 9, seed));
        }
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        for (int i = 0; i < rings; i++)
        for (int j = 0; j < sides; j++)
        {
            Vector3 a = Point(i, j), b = Point(i, j + 1), c = Point(i + 1, j), d = Point(i + 1, j + 1);
            if (i > 0) { tool.AddVertex(a); tool.AddVertex(b); tool.AddVertex(c); }
            if (i < rings - 1) { tool.AddVertex(c); tool.AddVertex(b); tool.AddVertex(d); }
        }
        return Commit(tool, material);
    }

    // Along Y, one metre long, with the stubs of broken limbs.
    public static ArrayMesh Log(Material material)
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        var random = new Random(41);
        void Limb(Vector3 from, Vector3 to, float thick, float thin, int steps, float bow)
        {
            const int sides = 8;
            var axis = (to - from).Normalized();
            var u = axis.Cross(Abs(axis.Y) > .8f ? Vector3.Right : Vector3.Up).Normalized();
            var v = axis.Cross(u);
            float phase = random.NextSingle() * Tau;
            Vector3 Point(int i, int j)
            {
                float t = (float)i / steps, a = Tau * (j % sides) / sides;
                float r = Lerp(thick, thin, t) * (1 + .13f * Sin(3 * a + phase + t * 5)) * (i == steps ? .72f : 1);
                return from.Lerp(to, t) + u * (Cos(a) * r + bow * Sin(t * 5 + phase)) + v * (Sin(a) * r);
            }
            for (int i = 0; i < steps; i++)
            for (int j = 0; j < sides; j++)
                foreach (var (p, q) in new[] { (i, j), (i + 1, j), (i, j + 1), (i, j + 1), (i + 1, j), (i + 1, j + 1) })
                {
                    tool.SetUV(new((float)q / sides, (float)p / steps * 3));
                    tool.AddVertex(Point(p, q));
                }
            foreach (int end in new[] { 0, steps })
            for (int j = 0; j < sides; j++)
            foreach (int q in new[] { -1, j, j + 1 })
            {
                tool.SetUV(Vector2.Zero);
                tool.AddVertex(q < 0 ? (end == 0 ? from : to) : Point(end, q));
            }
        }
        // X and Z are scaled to the girth of each log, so stubs lie close along the trunk.
        Limb(new(0, -.5f, 0), new(0, .5f, 0), 1, .55f, 9, .5f);
        Limb(new(0, -.1f, 0), new(4.2f, .12f, 1.6f), .42f, .2f, 4, .1f);
        Limb(new(0, .22f, 0), new(-3.1f, .4f, 1.9f), .34f, .14f, 4, .1f);
        return Commit(tool, material);
    }

    // One valve of a freshwater mussel, open side down.
    public static ArrayMesh Shell(Material material)
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        const int rings = 4, sides = 12;
        Vector3 Point(int i, int j)
        {
            float r = (float)i / rings, a = Tau * j / sides;
            return new(Cos(a) * r * (Cos(a) > 0 ? 1.15f : .85f), .36f * (1 - r * r), Sin(a) * r * .58f);
        }
        for (int i = 0; i < rings; i++)
        for (int j = 0; j < sides; j++)
        foreach (var (p, q) in new[] { (i, j), (i + 1, j), (i + 1, j + 1), (i, j), (i + 1, j + 1), (i, j + 1) })
        {
            float band = p % 2 == 0 ? 1 : .74f;
            tool.SetColor(new(band, band, band));
            tool.AddVertex(Point(p, q));
        }
        return Commit(tool, material);
    }

    // A lobed leaf with a curled edge, close to red maple or oak.
    public static ArrayMesh Leaf(Material material)
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        const int sides = 22;
        Vector3 Point(int j)
        {
            float a = Tau * j / sides, r = .74f + .26f * Cos(a * 5) - .1f * Cos(a);
            return new(Cos(a) * r, .13f * r * r * (1 + Sin(a * 2 + .6f)), Sin(a) * r * .82f);
        }
        for (int j = 0; j < sides; j++)
        {
            tool.SetColor(new(.72f, .72f, .72f));
            tool.AddVertex(Vector3.Zero);
            tool.SetColor(Colors.White);
            tool.AddVertex(Point(j));
            tool.SetColor(Colors.White);
            tool.AddVertex(Point(j + 1));
        }
        return Commit(tool, material);
    }
}
