using Godot;
using System;

public static class Pier
{
    public static void Build(Node3D parent, Lake lake)
    {
        var pier = new Node3D { Name = "PublicPier" };
        var random = new Random(37);
        using var wood = new SurfaceTool();
        using var hardware = new SurfaceTool();
        using var submerged = new SurfaceTool();
        submerged.Begin(Mesh.PrimitiveType.Triangles);
        wood.Begin(Mesh.PrimitiveType.Triangles);
        hardware.Begin(Mesh.PrimitiveType.Triangles);
        var box = new BoxMesh().GetMeshArrays();
        var vertices = box[(int)Mesh.ArrayType.Vertex].AsVector3Array();
        var normals = box[(int)Mesh.ArrayType.Normal].AsVector3Array();
        var uv = box[(int)Mesh.ArrayType.TexUV].AsVector2Array();
        var indices = box[(int)Mesh.ArrayType.Index].AsInt32Array();
        void Block(float x, float y, float z, float w, float h, float d, string tint, bool metal = false)
        {
            var tool = metal ? hardware : y < 0 ? submerged : wood;
            var color = new Color(tint).SrgbToLinear() * (.78f + .34f * random.NextSingle());
            color.A = 1;
            float row = random.NextSingle();
            foreach (int i in indices)
            {
                tool.SetColor(color.LinearToSrgb());
                tool.SetNormal(normals[i]);
                var st = uv[i];
                tool.SetUV(new Vector2(w > d ? st.X : st.Y, row + .09f * (w > d ? st.Y : st.X)));
                tool.AddVertex(new Vector3(x, y, z) + vertices[i] * new Vector3(w, h, d));
            }
        }
        for (int i = 0; i < 70; i++) Block(0, .44f, i * .2f - 10.9f, 2.7f, .15f, .193f, "967b5b");
        foreach (float x in new[] { -1.27f, 1.27f })
        {
            Block(x, .26f, -4, .14f, .25f, 14, "83664a");
            foreach (float z in new[] { -4.85f, -9.6f })
            {
                foreach (int end in new[] { -1, 1 })
                    Block(x, .565f, z + .059f * end, .047f, .099f, .039f, "605a53", true);
                Block(x, .607f, z, .051f, .045f, .295f, "605a53", true);
                Block(x, .53f, z, .104f, .024f, .213f, "605a53", true);
            }
            foreach (float z in new[] { 1, -2.8f, -6.7f, -10.7f })
            {
                // Below-water lengths are visible to the player but never to the mirror camera.
                Block(x, .5375f, z, .21f, 1.075f, .21f, "896748");
                Block(x, -.8875f, z, .21f, 1.775f, .21f, "654b36");
                Block(x, 1.08f, z, .22f, .04f, .22f, "be9766");
                for (int a = 0; a < 4; a++) Block(x, .84f + a * .035f, z, .222f, .031f, .222f, "ceaf80");
            }
        }
        var grain = new FastNoiseLite { Frequency = .07f, FractalOctaves = 4 };
        var pixels = new byte[512 * 512];
        for (int y = 0; y < 512; y++)
        for (int x = 0; x < 512; x++)
            pixels[y * 512 + x] = (byte)Math.Clamp(231 + 48 * grain.GetNoise2D(x * .24f, y * 4), 0, 255);
        using var image = Image.CreateFromData(512, 512, false, Image.Format.L8, pixels);
        image.GenerateMipmaps();
        var texture = ImageTexture.CreateFromImage(image);
        foreach (var tool in new[] { wood, hardware, submerged })
        {
            tool.SetMaterial(new StandardMaterial3D { VertexColorUseAsAlbedo = true, VertexColorIsSrgb = true,
                Roughness = .82f, AlbedoTexture = tool == hardware ? null : texture });
            pier.AddChild(new MeshInstance3D { Mesh = tool.Commit(), VisibilityRangeEnd = 460, Layers = tool == submerged ? 2u : 1u });
        }

        // Every dock uses the same three meshes, including the submerged piles.
        for (int i = 0; i < lake.Docks.Length; i++)
        {
            var dock = lake.Docks[i];
            var instance = i == 0 ? pier : (Node3D)pier.Duplicate();
            instance.Name = i == 0 ? "PublicPier" : "Pier" + i;
            instance.Position = new((float)dock.X, 0, (float)dock.Z);
            instance.Rotation = new(0, -(float)dock.Yaw, 0);
            parent.AddChild(instance);
        }

        // A narrow weathered plank outside the end of the public pier.
        // Its upper face meets the deck. The lower end stays below the waves.
        float run = (float)Stillness.RampRun, drop = (float)Stillness.Drop;
        var plank = new MeshInstance3D {
            Mesh = new BoxMesh { Size = new(.41f, .046f, Mathf.Sqrt(run * run + drop * drop)) },
            MaterialOverride = new StandardMaterial3D { AlbedoColor = new Color("826345"),
                AlbedoTexture = texture, Roughness = .86f },
            Rotation = new(-Mathf.Atan2(drop, run), 0, 0), Layers = 2 };
        plank.Position = new Vector3((float)Stillness.RampX, (float)Stillness.Deck - drop / 2,
            -(float)Stillness.RampTop - run / 2) - plank.Basis.Y * .023f;
        pier.AddChild(plank);
    }
}
