using Godot;
using System;
using static System.MathF;

// Both resolutions share the same sections and fin boundaries. The school
// faces +X and combines all surfaces. The detailed fish faces -X and keeps
// separate parts so it can use the library's ray textures and hand contacts.
internal sealed class FishMesh(SurfaceTool surface, FishProfile profile, bool school)
{
    private int count;

    private void Vertex(Vector3 p, Vector2 uv, Vector2 jaw, Color color)
    {
        surface.SetUV(uv);
        surface.SetUV2(jaw);
        surface.SetColor(color);
        float x = (p.X - profile.Nose) / profile.Length - .5f;
        surface.AddVertex(new(school ? -x : x, (profile.Axis - p.Y) / profile.Length, p.Z / profile.Length));
        count++;
    }

    private void Quad(int a, int b, int c, int d)
    {
        if (school) (b, c) = (c, b);
        surface.AddIndex(a); surface.AddIndex(b); surface.AddIndex(c);
        surface.AddIndex(b); surface.AddIndex(d); surface.AddIndex(c);
    }

    private void Body()
    {
        var sections = profile.Sections;
        int sides = school ? 12 : 60;
        void Ring(Func<float, float, Vector3> section, float pull = 0, float throat = 0)
        {
            int start = count;
            for (int i = 0; i < sides; i++)
            {
                float a = Tau * i / sides;
                var p = section(Sin(a), Cos(a));
                // Upper/lower membership follows the ring even where a curled
                // lip crosses the midline. Height alone would fold it inside out.
                Vertex(p, new(0, .5f + .5f * Sin(a)), new(pull, throat), Colors.White);
                if (start == 0) continue;
                int j = (i + 1) % sides;
                Quad(start - sides + i, start - sides + j, start + i, start + j);
            }
        }

        static Vector3 Oval(Vector4 s, float up, float side) =>
            new(s.X, float.Lerp(s.Z, s.Y, .5f + .5f * up), s.W * side);

        if (profile == FishProfile.Bass)
        {
            // Start inside the mouth and turn back around the lip. The rim
            // protrudes farther at the chin than at the top of the muzzle.
            static Vector3 Rim(float up, float side) => up > 0
                ? new(62 - 22 * up, 169 - 19 * up, 14 * side)
                : new(62 + 27 * up, 169 + 15 * up, 14 * side);
            Vector3 throat = new(72, 163, 0);
            Ring((u, z) => throat + new Vector3(0, -.1f * u, .1f * z), 0, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .34f), .54f, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .067f), .94f, .84f);
            Ring(Rim, 1);
            Ring((u, z) => Rim(u, z) + new Vector3(1 + 4 * Min(0, u), (u > 0 ? -2 : -4) * u, 2 * z), .97f);
            Ring((u, z) => Rim(u, z) + new Vector3(3 + 8 * Min(0, u), (u > 0 ? -3 : -8) * u, 3 * z), 1);
            Ring((u, z) => Rim(u, z) + new Vector3(4 + 4 * Min(0, u), (u > 0 ? -4 : -14) * u, 3.5f * z), .71f);
            Ring((u, z) => Rim(u, z).Lerp(Oval(sections[0], u, z), .34f)
                + new Vector3(3, u < 0 ? -13 * u : -3 * u, 2 * z), .35f);
        }
        else if (profile == FishProfile.Trout)
        {
            // The opening ends ahead of the eye. The maxilla continues
            // behind it on the cheek. Keep the lower rim almost level.
            var m = profile.Mouth;
            Vector3 Rim(float u, float z) => u > 0
                ? new(float.Lerp(m.Z, m.X, u), float.Lerp(m.W, m.Y, u) - 4 * u * (1 - u), 13 * z)
                : new(float.Lerp(m.Z, 11.7f, -u), m.W - 6.2f * u * u, 13 * z);
            Vector3 throat = new(53, 171, 0);
            Ring((u, z) => throat + new Vector3(0, -.1f * u, .1f * z), 0, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .32f), 0, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .055f), 0, .88f);
            Ring(Rim);
            // Roll both lips out, then loft the bridge and chin into the orbit.
            Ring((u, z) => Rim(u, z) + new Vector3(u < 0 ? .7f * u : .55f * u, -2.6f * u, 1.3f * z));
            Ring((u, z) => new(40 - (u < 0 ? 27.6f : 24) * Abs(u), 167 - (u < 0 ? .4f : 23) * u, 15 * z));
            Ring((u, z) => new(43 - (u < 0 ? 27 : 23) * Abs(u), 168 - (u < 0 ? 3 : 27) * u, 16 * z));
            Ring((u, z) => new(47 - (u < 0 ? 18 : 15) * Abs(u), 167 - (u < 0 ? 13 : 33) * u, 18.5f * z));
        }
        else if (profile == FishProfile.Bluegill)
        {
            // Upturned, rounded lips and a shallow chin on the 1400 px grid.
            var m = profile.Mouth;
            Vector3 Rim(float u, float z) => u > 0
                ? new(float.Lerp(m.Z, m.X, u), float.Lerp(m.W, m.Y, u), 32 * z)
                : new(float.Lerp(m.Z, profile.Nose + 1, -u), float.Lerp(m.W, profile.LipY - 3, -u), 32 * z);
            Vector3 throat = new(191, 511, 0);
            Ring((u, z) => throat + new Vector3(0, -u, z), 0, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .10f), 0, .91f);
            Ring(Rim);
            Ring((u, z) => Rim(u, z) + new Vector3(u < 0 ? u : 4, u < 0 ? -3 * u : -5 * u, 4 * z));
            Ring((u, z) => Rim(u, z) + new Vector3(u < 0 ? 6 : 11, (u < 0 ? -25 : -15) * u, 6 * z));
            Ring((u, z) => Rim(u, z).Lerp(Oval(sections[0], u, z), .5f) + new Vector3(1, (u < 0 ? -16 : -8) * u, 4 * z));
        }
        else
        {
            // The upper lip, lower lip and mouth corners form a scoop.
            // Turn it outwards into the first cheek section behind the lips.
            var m = profile.Mouth;
            var cheek = sections[0];
            Vector3 Rim(float up, float side)
            {
                float x = up > 0 ? m.X : profile.Nose + 1;
                float y = up > 0 ? m.Y : profile.LipY - 1;
                return new(float.Lerp(m.Z, x, Abs(up)), float.Lerp(m.W, y, Abs(up)), .73f * cheek.W * side);
            }
            Vector3 throat = new(cheek.X + 2, m.W, 0);
            Ring((u, z) => throat + new Vector3(0, -.1f * u, .1f * z), 0, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .45f), 0, 1);
            Ring((u, z) => Rim(u, z).Lerp(throat, .065f), 0, .9f);
            Ring(Rim);
            Ring((u, z) => Rim(u, z) + new Vector3(u < 0 ? u : 1, -u, z));
            Ring((u, z) => Rim(u, z) + new Vector3(u < 0 ? 1 : 2, -5 * u, 1.6f * z));
            Ring((u, z) => Rim(u, z).Lerp(Oval(cheek, u, z), .45f) + new Vector3(1, -3 * u, z));
        }

        int steps = school ? 1 : 6;
        for (int i = 0; i < sections.Length - 1; i++)
            for (int j = 0; j < steps; j++)
            {
                var a = sections[i];
                var b = sections[i + 1];
                var m = (b - sections[Math.Max(0, i - 1)]) * .5f;
                var n = (sections[Math.Min(sections.Length - 1, i + 2)] - a) * .5f;
                float t = (float)j / steps;
                var s = a + t * (m + t * (3 * (b - a) - 2 * m - n + t * (m + n - 2 * (b - a))));
                Ring((u, z) => Oval(s, u, z));
            }
        Ring((u, z) => Oval(sections[^1], u, z));
    }

    // Equally spaced samples along a fin edge. Each ray fans from its
    // own root. Paired rays leave the flank and roll out at their tips.
    private static Vector3 Edge(Vector3[] path, float t)
    {
        float at = t * (path.Length - 1);
        int i = Math.Min((int)at, path.Length - 2);
        return path[i].CubicInterpolate(path[i + 1], path[Math.Max(0, i - 1)], path[Math.Min(path.Length - 1, i + 2)], at - i);
    }

    private void Fan(int index)
    {
        var fins = profile.Fins;
        // The last two fans are paired. Emit the near pair a second time
        // on the other side, preserving the part order in the GLB.
        int side = index >= fins.Length - 2 && index < fins.Length ? -1 : 1;
        int slot = index < fins.Length ? index : index - 2;
        var (rays, root, edge, spines) = fins[slot];
        // UV2 carries a ray coordinate and a constant region for both meshes.
        // 1 tail, 2 dorsal, 3 anal, 4 pelvic, 5 pectoral, 6 adipose.
        int region = slot == 0 ? 1 : slot >= fins.Length - 3 ? slot - fins.Length + 6 :
            profile == FishProfile.Trout && slot == 2 ? 6 : 2;
        int across = rays * (school ? 2 : 6), along = school ? 1 : 6;
        for (int i = 0; i <= across; i++)
        {
            float t = (float)i / across;
            float notch = Abs(Sin(PI * t * rays));
            var a = Edge(root, t);
            var b = Edge(edge, t);
            for (int j = 0; j <= along; j++)
            {
                float r = (float)j / along;
                var p = a.Lerp(b, r * (1 - notch * (spines ? .20f : .027f)));
                p.Z = side * (p.Z + 2.3f * Sin(PI * r) * Sin(PI * t));
                var uv = school ? new Vector2(.92f + .05f * r, .13f + .81f * notch) : new(t, 1 - r);
                // Use actual ray spacing on the bluegill's two distinct dorsal fans.
                float coordinate = profile == FishProfile.Bluegill ? t * rays : t;
                Vertex(p, uv, new(coordinate, region), new(.29f, .25f, .085f));
                if (i == 0 || j == 0) continue;
                int k = count - 1;
                Quad(k - along - 2, k - 1, k - along - 1, k);
            }
        }
    }

    public static ArrayMesh Build(int species, bool school, int slot = 0)
    {
        using var tool = new SurfaceTool();
        var form = FishProfile.All[species];
        var fish = new FishMesh(tool, form, school);
        tool.Begin(Mesh.PrimitiveType.Triangles);
        if (slot == 0) fish.Body();
        else fish.Fan(slot - 9);
        if (school) for (int i = 0; i < form.Fins.Length + 2; i++) fish.Fan(i);
        tool.GenerateNormals();
        return tool.Commit();
    }
}
