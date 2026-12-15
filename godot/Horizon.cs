using Godot;
using System.Collections.Generic;
using static Godot.Mathf;

internal static class Horizon
{
    // Sixteen sewn gores, a narrow throat, suspension lines and wicker basket.
    public static MeshInstance3D Balloon()
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        Color[] fabric = [new("b85d36"), new("f4cb86"), new("304257"), new("e8a94e")];
        (float Y, float Radius)[] profile = [(-15, 1.7f), (-13, 3), (-7, 8), (-3, 10.6f),
            (1, 11.5f), (5, 10.9f), (8, 9.1f), (10.5f, 6), (11.8f, 2), (12, 0)];
        void Face(Vector3 a, Vector3 b, Vector3 c, Color color)
        {
            tool.SetColor(color);
            tool.SetNormal((c - a).Cross(b - a).Normalized());
            tool.AddVertex(a); tool.AddVertex(b); tool.AddVertex(c);
        }
        for (int slice = 0; slice < 96; slice++)
        {
            Vector3 Point(int i, int j)
            {
                var (y, radius) = profile[j];
                float a = i * Tau / 96;
                float r = radius * (1 + .038f * Sin(Pi * (i % 6) / 6));
                return new(r * Cos(a), y, r * Sin(a));
            }
            for (int j = 1; j < profile.Length; j++)
            {
                var paint = j == 1 ? fabric[2] : fabric[slice / 6 % 4];
                var a = Point(slice, j - 1);
                var b = Point(slice + 1, j - 1);
                var c = Point(slice + 1, j);
                var d = Point(slice, j);
                Face(a, b, c, paint);
                if (j < profile.Length - 1) Face(a, c, d, paint);
            }
        }
        var node = new MeshInstance3D
        {
            Mesh = tool.Commit(),
            MaterialOverride = new StandardMaterial3D
            {
                VertexColorUseAsAlbedo = true,
                VertexColorIsSrgb = true,
                Roughness = .89f
            }
        };
        var reed = new StandardMaterial3D { AlbedoColor = new Color("996639") };
        var rope = new StandardMaterial3D { AlbedoColor = new Color("473b30") };
        void Box(Vector3 size, Vector3 at, Material mat) => node.AddChild(new MeshInstance3D
        {
            Mesh = new BoxMesh { Size = size },
            Position = at,
            MaterialOverride = mat
        });
        Box(new(2.4f, 1.6f, 1.9f), new(0, -19.8f, 0), reed);
        Box(new(2.5f, .23f, 2), new(0, -19, 0), rope);
        foreach (int x in new[] { -1, 1 })
            foreach (int z in new[] { -1, 1 })
                Box(new(.105f, 4.2f, .105f), new(x * 1.12f, -17, z * .9f), rope);
        return node;
    }

    public static MultiMeshInstance3D Fireflies(Lake lake)
    {
        // Seed around real rush roots. The lights share one draw and carry
        // their blink period and drift phase in the instance buffer.
        var roots = new List<Vector3>();
        var random = new System.Random(351);
        for (int column = -42; column < -5; column++)
        {
            // Follow the two bends of the southern bank in 8 m shoreline tiles.
            int row = column < -33 ? 124 : column < -25 ? 120 : 122;
            for (int j = row - 1; j <= row + 2; j++)
            {
                var rushes = Shore.Waterline(lake, column, j);
                rushes.RemoveAll(p => !p.Rush);
                for (int i = 0; i < rushes.Count; i += 7)
                {
                    var p = rushes[i];
                    roots.Add(new(p.X, .38f + random.NextSingle() * 1.3f, p.Z));
                }
            }
        }
        var batch = new MultiMesh
        {
            TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
            UseCustomData = true,
            Mesh = new QuadMesh(),
            InstanceCount = roots.Count
        };
        for (int i = 0; i < roots.Count; i++)
        {
            batch.SetInstanceTransform(i, new Transform3D(Basis.Identity, roots[i]));
            batch.SetInstanceCustomData(i, new Color(random.NextSingle(), random.NextSingle(),
                random.NextSingle(), random.NextSingle()));
        }
        return new MultiMeshInstance3D
        {
            Multimesh = batch,
            Layers = 2,
            ExtraCullMargin = 2,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            MaterialOverride = new ShaderMaterial { Shader = GD.Load<Shader>("res://Fireflies.gdshader") }
        };
    }
}
