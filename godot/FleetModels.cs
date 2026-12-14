using Godot;
using System.Collections.Generic;
using static Godot.Mathf;

// Clone the transforms only. The library meshes, finishes and three types
// of loose gear are shared by all berths, including the active boat.
public sealed class FleetModels
{
    public sealed record Model(Node3D Hull, Node3D Mooring, MeshInstance3D[] Shafts, Node3D? Seat);
    private readonly Dictionary<Boat, Model> boats = new();
    private readonly Dictionary<string, ShaderMaterial> finishes = new();
    public Model this[Boat boat] => boats[boat];

    public FleetModels(Node3D scene, Boat[] fleet)
    {
        var library = GD.Load<PackedScene>("res://data/boats.glb").Instantiate<Node3D>();
        var shader = GD.Load<Shader>("res://Marine.gdshader");
        var ash = GD.Load<Texture2D>("res://data/ash.webp");
        foreach (MeshInstance3D part in library.FindChildren("*", "MeshInstance3D", true, false))
        {
            part.VisibilityRangeEnd = 420;
            for (int i = 0; i < part.Mesh.GetSurfaceCount(); i++)
            {
                var source = (StandardMaterial3D)part.GetActiveMaterial(i);
                string name = source.ResourceName;
                if (name is "Matte" or "Fabric") continue;
                if (name == "Glass")
                {
                    continue; // Keep the GLB's transparent screen.
                }
                if (!finishes.TryGetValue(name, out var material))
                {
                    var (tint, rough) = name switch {
                        "Decking" => (.46f, .36f), "Varnish" => (.19f, .16f),
                        "Enamel" or "Lacquer" => (.36f, .16f), "Polymer" => (.89f, .27f),
                        "Gelcoat" => (.58f, .16f), "Fiberglass" => (.47f, .16f),
                        "Vinyl" => (.56f, .16f), "Upholstery" => (.72f, .29f),
                        "Carpet" => (.52f, .8f), "Aluminum" => (1f, .24f), "Hardware" => (1f, .22f),
                        _ => throw new System.IO.InvalidDataException("Unknown fleet finish " + name)
                    };
                    material = new ShaderMaterial { Shader = shader };
                    material.SetShaderParameter("ash", ash);
                    material.SetShaderParameter("wood", name is "Varnish" or "Decking");
                    material.SetShaderParameter("decking", name == "Decking");
                    material.SetShaderParameter("carpet", name == "Carpet");
                    material.SetShaderParameter("dry_roughness", name switch {
                        "Varnish" => .265f, "Enamel" => .31f, _ => source.Roughness });
                    material.SetShaderParameter("wet_roughness", rough);
                    material.SetShaderParameter("wet_tint", tint);
                    material.SetShaderParameter("metal", source.Metallic);
                    finishes.Add(name, material);
                }
                part.SetSurfaceOverrideMaterial(i, material);
            }
        }
        var oar = Blade("Row");
        var paddle = Blade("Canoe");
        var doubleBlade = Blade("Kayak");
        var polymer = new StandardMaterial3D { VertexColorUseAsAlbedo = true, Roughness = .52f };
        var rope = new StandardMaterial3D { AlbedoColor = new Color("c7a779") };
        foreach (var boat in fleet)
        {
            string kind = boat.Spec.Kind;
            var hull = (Node3D)library.GetNode<Node3D>(kind).Duplicate();
            hull.Name = kind + boats.Count;
            scene.AddChild(hull);
            hull.Position = new((float)boat.X, 0, (float)boat.Z);
            hull.Rotation = new(0, -(float)boat.Yaw, 0);
            int count = kind switch { "Row" or "Utility" => 2, "Kayak" or "Canoe" => 1, _ => 0 };
            var shafts = new MeshInstance3D[count];
            for (int i = 0; i < count; i++)
            {
                var stow = kind switch {
                    "Kayak" => new Vector3(-.345f, .348f, 0),
                    "Canoe" => new Vector3(.254f, .437f, -.87f),
                    _ => new Vector3((i * 2 - 1) * .42f, .426f, -.54f)
                };
                shafts[i] = new MeshInstance3D {
                    Mesh = kind switch { "Kayak" => doubleBlade, "Canoe" => paddle, _ => oar },
                    MaterialOverride = kind == "Kayak" ? polymer : finishes["Varnish"],
                    Position = stow, Rotation = new(Pi / 2, 0, 0), VisibilityRangeEnd = 95 };
                hull.AddChild(shafts[i]);
            }
            boats.Add(boat, new(hull, Tie(hull, kind, boat.Side, rope), shafts, hull.GetNodeOrNull<Node3D>("HelmSeat")));
        }
        library.Free();
    }

    public void Rain(bool wet)
    {
        foreach (var material in finishes.Values) material.SetShaderParameter("wet", wet);
    }

    private static Node3D Tie(Node3D hull, string kind, int side, Material rope)
    {
        var mooring = new Node3D { Name = "Mooring" };
        hull.AddChild(mooring);
        Vector3 tie = new(-1.43f, .57f, -1.6f);
        Vector3[] route = kind switch {
            "Pontoon" => [new(-1.089f,.6f,-2.945f), new(-1.19f,.617f,-3.06f), new(-1.323f,.548f,-2.945f), tie],
            "Dual" => [new(-.97f,.637f,-1.55f), new(-1.12f,.617f,-1.56f), tie],
            "Bass" => [new(-.835f,.52f,-1.55f), new(-1,.525f,-1.56f), tie],
            "Kayak" => [new(0,.35f,-1.49f), new(-.48f,.39f,-1.57f), tie],
            "Canoe" => [new(0,.56f,-1.91f), new(-.48f,.49f,-1.77f), tie],
            _ => [new(0,.54f,kind == "Row" ? -1.87f : -1.8f), new(-.29f,.54f,-1.81f), new(-.83f,.46f,-1.7f), tie]
        };
        for (int i = 0; i < route.Length; i++) route[i].X *= side;
        for (int i = 1; i < route.Length; i++)
        {
            var delta = route[i] - route[i - 1];
            mooring.AddChild(new MeshInstance3D {
                Mesh = new CylinderMesh { Height = delta.Length() + .009f, TopRadius = .013f, BottomRadius = .013f,
                    RadialSegments = 10, Rings = 0, Material = rope }, VisibilityRangeEnd = 95,
                Position = route[i - 1] + delta * .5f, Quaternion = new Quaternion(Vector3.Up, delta.Normalized()) });
        }
        return mooring;
    }

    private static ArrayMesh Blade(string kind)
    {
        using var mesh = new SurfaceTool();
        mesh.Begin(Mesh.PrimitiveType.Triangles);
        void Loft(string tint, params (float Y, float Width, float Depth)[] rings)
        {
            var color = new Color(tint).SrgbToLinear();
            void Vertex(int i, int j)
            {
                var ring = rings[i];
                var angle = Tau * j / 16;
                var p = new Vector3(Cos(angle) * ring.Width, ring.Y, Sin(angle) * ring.Depth);
                mesh.SetUV(new(p.Y / .45f, (p.X + p.Z) / .45f));
                mesh.SetColor(color);
                mesh.AddVertex(p);
            }
            for (int i = 1; i < rings.Length; i++)
            for (int j = 0; j < 16; j++)
            {
                Vertex(i - 1, j); Vertex(i - 1, j + 1); Vertex(i, j);
                Vertex(i, j); Vertex(i - 1, j + 1); Vertex(i, j + 1);
            }
        }
        if (kind == "Kayak")
        {
            Loft("202b35", (-.91f,.017f,.017f), (.91f,.017f,.017f));
            foreach (int end in new[] { -1, 1 })
            {
                (float Y, float Width, float Depth)[] blade = [
                    (.78f,.016f,.012f), (.9f,.061f,.015f), (1.12f,.091f,.012f), (1.24f,.078f,.008f), (1.26f,0,0)];
                if (end < 0) System.Array.Reverse(blade);
                for (int i = 0; i < blade.Length; i++) blade[i].Y *= end;
                Loft("e56c19", blade);
                Loft("dfae45", (end * .622f - .012f,.028f,.028f), (end * .622f + .012f,.028f,.028f));
            }
        }
        else if (kind == "Canoe")
        {
            Loft("fff8ef", (0,.021f,.021f), (1.36f,.015f,.015f));
            Loft("fff1d2", (-.024f,0,0), (0,.067f,.027f), (.024f,.018f,.018f));
            Loft("e4bca3", (1.03f,.016f,.016f), (1.16f,.047f,.016f), (1.32f,.086f,.012f),
                (1.67f,.098f,.008f), (1.72f,.079f,.007f), (1.725f,0,0));
            Loft("283e42", (1.63f,.099f,.011f), (1.663f,.099f,.01f));
        }
        else
        {
            Loft("fff8ef", (-.65f,.021f,.021f), (1.42f,.015f,.015f));
            Loft("e9c8b3", (-.664f,0,0), (-.664f,.023f,.023f), (-.515f,.023f,.023f));
            Loft("4a362b", (-.056f,.027f,.027f), (.106f,.027f,.027f));
            Loft("b18e51", (-.06f,.033f,.033f), (-.037f,.033f,.033f));
            Loft("e4bca3", (1.13f,.016f,.016f), (1.25f,.037f,.016f), (1.42f,.06864f,.012f),
                (1.774f,.078f,.008f), (1.82f,.06318f,.007f), (1.825f,0,0));
            Loft("fff3de", (1.28f,.012f,.017f), (1.46f,.014f,.013f), (1.774f,.014f,.009f), (1.82f,.014f,.008f));
            Loft("283e42", (1.73f,.08f,.011f), (1.763f,.08f,.01f));
        }
        mesh.GenerateNormals();
        mesh.Index();
        return mesh.Commit();
    }
}
