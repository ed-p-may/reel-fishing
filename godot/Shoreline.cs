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
    private readonly List<(ShaderMaterial Mat, Texture2D Summer, Texture2D Winter)> deciduous = new();
    private readonly Grove grove;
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
                if (kind == "rock") mat.SetShaderParameter("stone", Map("lichen_rock"));
                if (kind is "stem" or "branch" or "landmark") mat.SetShaderParameter("bark", Map("bark_brown_02"));
            }
            if (count == 0)
            {
                grove.Register(kind, id, Add(kind, mesh, mat, 0));
                continue;
            }
            var transforms = Read<float>(data, 16 * count);
            if (kind == "tree") grove.Plant(id, transforms);
            var node = Add(kind, mesh, mat, count);
            node.Buffer = transforms;
        }
        if (data.BaseStream.ReadByte() != -1) throw new InvalidDataException("Unexpected extra scenery records");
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
            CastShadow = kind is "site" or "landmark" or "leaves" or "stem" or "spray" or "branch"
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

    public void Frame(Vector3 eye, bool wet)
    {
        root.Visible = !wet || eye.Y > -1.5f;
        if (root.Visible) grove.Frame(eye, month);
    }
}
