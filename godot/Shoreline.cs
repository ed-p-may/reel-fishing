using Godot;
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

// The archive keeps the fixed authoring geometry in lake metres. Only the
// near forest and ground cover need fresh instance buffers during travel.
public sealed class Shoreline
{
    private readonly Node3D root = new() { Name = "Shoreline" };
    private readonly Dictionary<(string, int), ShaderMaterial> materials = new();
    private readonly List<ShaderMaterial> waterline = new();
    private readonly List<(ShaderMaterial Mat, Texture2D Summer, Texture2D Winter)> deciduous = new();
    private readonly Grove grove;
    internal DiveShed Shed { get; }
    private int month;
    public IEnumerable<ShaderMaterial> Materials => materials.Values;

    public Shoreline(Node3D scene, Lake lake, Shore paint, ShaderMaterial ground, BinaryReader data)
    {
        scene.AddChild(root);
        grove = new Grove(lake, paint);
        ground.SetShaderParameter("roads", Pixels(paint.Roads, paint.Width, paint.Height));
        ground.SetShaderParameter("road_grid", new Vector4(paint.Left, paint.North, paint.ScaleX, paint.ScaleZ));
        ground.SetShaderParameter("marks", Pixels(paint.Marks, Shore.MarkSize, Shore.MarkSize));
        ground.SetShaderParameter("lawn", Map("grass_ground"));
        ground.SetShaderParameter("pavement", Map("asphalt_02"));
        ground.SetShaderParameter("forest_floor", Map("forest_leaves_02"));
        ground.SetShaderParameter("beach", Map("sandy_gravel"));
        ground.SetShaderParameter("wash_map", Map("river_small_rocks"));

        var textures = new Texture2D[data.ReadInt32()];
        for (int i = 0; i < textures.Length; i++)
        {
            using var img = new Image();
            if (img.LoadWebpFromBuffer(Shore.Block(data, data.ReadInt32())) != Error.Ok)
                throw new InvalidDataException($"Cannot read shoreline texture {i}");
            img.GenerateMipmaps();
            textures[i] = ImageTexture.CreateFromImage(img);
        }
        var meshes = new ArrayMesh[data.ReadInt32()];
        for (int i = 0; i < meshes.Length; i++) meshes[i] = Shape(data);
        int groups = data.ReadInt32();
        var shader = GD.Load<Shader>("res://Shore.gdshader");
        for (int j = 0; j < groups; j++)
        {
            string kind = System.Text.Encoding.ASCII.GetString(Shore.Block(data, data.ReadInt32()));
            int id = data.ReadInt32();
            var mesh = meshes[data.ReadInt32()];
            int tex = data.ReadInt32(), winter = data.ReadInt32(), count = data.ReadInt32();
            if (!materials.TryGetValue((kind, tex), out var mat))
            {
                materials[(kind, tex)] = mat = new ShaderMaterial { Shader = shader };
                mat.SetShaderParameter("style", kind switch {
                    "tree" => 1, "hills" => 2, "branch" or "stem" => 3, "spray" => 4,
                    "leaves" => 5, "herb" => 6, "house" => 7, "rock" => 8,
                    "walk" => 9, "garden" or "bank" => 10, "sign" => 11,
                    "bramble" => 12, "landmark" => 13, _ => 0 });
                mat.SetShaderParameter("mapped", tex >= 0);
                if (tex >= 0) mat.SetShaderParameter("atlas", textures[tex]);
                if (winter >= 0) deciduous.Add((mat, textures[tex], textures[winter]));
                if (kind == "house")
                {
                    mat.SetShaderParameter("slate", Map("roof_slates_02"));
                    mat.SetShaderParameter("stone", Map("old_stone_wall"));
                }
                if (kind == "rock")
                {
                    mat.SetShaderParameter("stone", Map("lichen_rock"));
                    waterline.Add(mat);
                }
                if (kind is "stem" or "branch" or "landmark") mat.SetShaderParameter("bark", Map("bark_brown_02"));
            }
            if (count == 0)
            {
                grove.Register(kind, id, Add(kind, mesh, mat, 0));
                continue;
            }
            var transforms = Read<float>(data, 16 * count);
            if (kind == "tree")
            {
                // Cull once before both the billboard and close grove consume this batch.
                int kept = 0;
                for (int i = 0; i < transforms.Length; i += 16)
                {
                    float x = transforms[i+3], z = transforms[i+11];
                    if (Lake.NearCamp(x, z))
                    {
                        var (u, v) = lake.BunkLocal(x, z);
                        if (u is > -14 and < 5 && v is > -7 and < 6) continue;
                        if (Math.Abs(u) < 3 && v is > -12 and <= -7) continue;
                    }
                    if (kept != i) Array.Copy(transforms, i, transforms, kept, 16);
                    kept += 16;
                }
                if (kept == 0) continue;
                Array.Resize(ref transforms, kept);
                count = kept / 16;
                grove.Plant(id, transforms);
            }
            var node = Add(kind, mesh, mat, count);
            node.Buffer = transforms;
        }
        if (data.BaseStream.ReadByte() != -1) throw new InvalidDataException("Unexpected extra scenery records");
        var shed = new ShaderMaterial { Shader = shader };
        materials.Add(("shed", 0), shed);
        Shed = new DiveShed(root, lake, shed);
        foreach (var (kind, mesh, style) in new[] { ("cobble", Cobble(), 8), ("rush", Rush(), 14) })
        {
            var mat = new ShaderMaterial { Shader = shader };
            mat.SetShaderParameter("style", style);
            mat.SetShaderParameter("waterline", true);
            if (kind == "cobble") mat.SetShaderParameter("stone", Map("lichen_rock"));
            materials.Add((kind, 0), mat);
            waterline.Add(mat);
            grove.Register(kind, 0, Add(kind, mesh, mat, 0));
        }
    }

    // Rounded shoulders, a sloping crown and an embedded base.
    private static ArrayMesh Cobble()
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        Vector3 Point(int i, int ring)
        {
            float a = Mathf.Tau * (i % 8) / 8;
            float r = (ring switch { 0 => .67f, 1 => 1f, 2 => .78f, _ => .39f }) *
                (1 + .105f*Mathf.Sin(3*a) + .06f*Mathf.Cos(5*a));
            float y = ring switch { 0 => -1, 1 => .07f, 2 => .66f, _ => .91f };
            return new(r*Mathf.Cos(a) + .15f*y, y + .12f*Mathf.Sin(a+.45f), .74f*r*Mathf.Sin(a));
        }
        void Face(Vector3 a, Vector3 b, Vector3 c)
        {
            tool.SetNormal((c-a).Cross(b-a).Normalized());
            tool.AddVertex(a); tool.AddVertex(b); tool.AddVertex(c);
        }
        for (int i = 0; i < 8; i++)
        {
            for (int j = 0; j < 3; j++)
            {
                Face(Point(i,j), Point(i+1,j), Point(i,j+1));
                Face(Point(i,j+1), Point(i+1,j), Point(i+1,j+1));
            }
            Face(Point(i,3), Point(i+1,3), new(.13f,.99f,0));
            Face(Point(i+1,0), Point(i,0), Vector3.Down);
        }
        tool.Index();
        return tool.Commit();
    }

    private static ArrayMesh Rush()
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        for (int i = 0; i < 17; i++)
        {
            float a = i*2.4f, reach = .16f + .79f*i/16;
            var outwards = new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
            var side = outwards.Cross(Vector3.Up);
            float h = 1 - .46f*reach + .13f*Mathf.Sin(i*1.7f);
            void Tip(float t, float edge)
            {
                float light = .12f + .76f*t + .082f*edge + .09f*Mathf.Sin(4*a)*t;
                tool.SetColor(new Color(light, light, light*.83f));
                tool.SetUV(new Vector2(i,0));
                tool.SetNormal((outwards + Vector3.Up*t).Normalized());
                tool.AddVertex(outwards*(.07f + reach*t*t) + side*edge*.039f*(1-t*t)
                    + Vector3.Up*(h*t - .09f - .24f*reach*Mathf.Pow(t,4)));
            }
            for (int j = 0; j < 4; j++)
            {
                float t = j*.25f;
                Tip(t,-1); Tip(t,1); Tip(t+.25f,-1);
                if (j < 3) { Tip(t+.25f,-1); Tip(t,1); Tip(t+.25f,1); }
            }
        }
        // One slender stalk and a cinnamon seed head on the taller stands.
        // The shader selects stands by position so every blade shares the same wind.
        foreach (var (bottom, top, radius, tint) in new[] {
            (-.08f, 1.22f, .014f, new Color(.8f,.71f,.48f)),
            (.93f, 1.15f, .043f, new Color(.59f,.21f,.16f)) })
        {
            tool.SetColor(tint);
            tool.SetUV(Vector2.Up);
            void Stem(int i, float y)
            {
                float a = i*Mathf.Tau/5;
                var n = new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
                tool.SetNormal(n);
                tool.AddVertex(n*radius + new Vector3(.17f*y,y,-.06f*y));
            }
            for (int i = 0; i < 5; i++)
            {
                Stem(i,bottom); Stem(i+1,bottom); Stem(i,top);
                Stem(i,top); Stem(i+1,bottom); Stem(i+1,top);
            }
        }
        tool.Index();
        return tool.Commit();
    }

    private static Texture2D Map(string name) => GD.Load<Texture2D>($"res://data/{name}.webp")
        ?? throw new InvalidDataException($"Missing surface {name}");

    private static ImageTexture Pixels(byte[] bytes, int width, int height)
    {
        using var image = Image.CreateFromData(width, height, false, Image.Format.R8, bytes);
        return ImageTexture.CreateFromImage(image);
    }

    private static T[] Read<T>(BinaryReader data, int count) where T : unmanaged
    {
        var result = new T[count];
        data.BaseStream.ReadExactly(MemoryMarshal.AsBytes(result.AsSpan()));
        return result;
    }

    private static ArrayMesh Shape(BinaryReader data)
    {
        int count = data.ReadInt32(), indices = data.ReadInt32();
        using var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        arrays[(int)Mesh.ArrayType.Vertex] = Read<Vector3>(data, count);
        var packed = Read<sbyte>(data, count * 3);
        var normals = new Vector3[count];
        var rgba = Read<byte>(data, count * 4);
        var colors = new Color[count];
        for (int i = 0; i < count; i++)
        {
            int n = i * 3, c = i * 4;
            normals[i] = new Vector3(packed[n], packed[n+1], packed[n+2]).Normalized();
            colors[i] = new(rgba[c] / 255f, rgba[c+1] / 255f, rgba[c+2] / 255f, rgba[c+3] / 255f);
        }
        arrays[(int)Mesh.ArrayType.Normal] = normals;
        arrays[(int)Mesh.ArrayType.Color] = colors;
        arrays[(int)Mesh.ArrayType.TexUV] = Read<Vector2>(data, count);
        if (indices > 0) arrays[(int)Mesh.ArrayType.Index] = Read<int>(data, indices);
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays);
        return mesh;
    }

    private MultiMesh Add(string kind, ArrayMesh mesh, Material mat, int count)
    {
        var batch = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
            UseColors = true, Mesh = mesh, InstanceCount = count };
        var node = new MultiMeshInstance3D { Multimesh = batch, MaterialOverride = mat, Name = kind,
            VisibilityRangeEnd = kind switch {
                "bank" or "bramble" => 145, "garden" or "rock" => 224, "trail" when count > 1 => 315,
                "sign" => 175, "house" => 2030, _ => 0 },
            ExtraCullMargin = kind is "tree" or "hills" ? 38 : 1,
            CastShadow = kind is "site" or "landmark" or "leaves" or "stem" or "spray" or "branch" or "rush" or "cobble"
                ? GeometryInstance3D.ShadowCastingSetting.DoubleSided : GeometryInstance3D.ShadowCastingSetting.Off };
        root.AddChild(node);
        return batch;
    }

    public void Conditions(int current, bool fog)
    {
        if (current != month)
        {
            month = current;
            foreach (var (mat, green, bare) in deciduous)
                mat.SetShaderParameter("atlas", month is < 4 or >= 11 ? bare : green);
        }
        foreach (var mat in Materials)
        {
            mat.SetShaderParameter("season", month);
            mat.SetShaderParameter("foggy", fog);
        }
    }

    public void Frame(Vector3 eye, bool wet, float time)
    {
        root.Visible = !wet || eye.Y > -1.5f;
        if (!root.Visible) return;
        foreach (var mat in waterline) mat.SetShaderParameter("time", time);
        grove.Frame(eye, month);
    }
}
