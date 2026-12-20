using Godot;
using System.Collections.Generic;
using static Godot.Mathf;

// Seed each 8 m square independently. Adjacent squares stay fixed as the
// camera crosses a seam. The surveyed floor and fishing habitat are read-only.
public sealed class Benthos
{
    private readonly Node3D root = new() { Name = "Lakebed" };
    private readonly Dictionary<Vector2I, Node3D> patches = new();
    private readonly Lake lake;
    private readonly Discoveries sites;
    private readonly WaterMaps maps;
    private readonly Mesh stones, branches, grass, pondweed;
    private readonly ShaderMaterial plants = new() { Shader = GD.Load<Shader>("res://Weeds.gdshader") };
    private Vector2I center;
    private int season;

    public Benthos(Node3D scene, Lake lake, Discoveries sites, WaterMaps maps)
    {
        this.lake = lake;
        this.sites = sites;
        this.maps = maps;
        scene.AddChild(root);
        var matte = new StandardMaterial3D { VertexColorUseAsAlbedo = true, Roughness = .95f };
        stones = new SphereMesh { Radius = 1, Height = 2, Rings = 4, RadialSegments = 8, Material = matte };
        branches = new CylinderMesh { TopRadius = .55f, BottomRadius = 1, Height = 1, Rings = 0, RadialSegments = 7, Material = matte };
        grass = Fronds(false);
        pondweed = Fronds(true);
    }

    internal void Press(Vector3 contact) => plants.SetShaderParameter("snapper", contact);

    private ArrayMesh Fronds(bool leaves)
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        tool.SetMaterial(plants);
        for (int i = 0; i < 7; i++)
        {
            float a = i * 2.4f;
            var along = new Vector3(Cos(a), 0, Sin(a));
            var across = along.Cross(Vector3.Up);
            Vector3 Point(int j, int side)
            {
                float t = j / 7f;
                float width = leaves ? .013f + .052f * (j % 2) : .025f;
                return along * (.037f + .26f * t * t + .06f * Sin(t * 5 + i)) +
                    Vector3.Up * (t * (.78f + .19f * Cos(i * 2)) - .025f) + across * (side * width * (1 - t * t));
            }
            for (int j = 0; j < 7; j++)
            {
                tool.SetColor(new Color(.24f + j * .11f, .32f + j * .095f, .29f + j * .08f));
                var a0 = Point(j, -1); var a1 = Point(j, 1);
                var b0 = Point(j + 1, -1); var b1 = Point(j + 1, 1);
                tool.AddVertex(a0); tool.AddVertex(a1); tool.AddVertex(b0);
                tool.AddVertex(b0); tool.AddVertex(a1); tool.AddVertex(b1);
            }
        }
        tool.GenerateNormals();
        tool.Index();
        return tool.Commit();
    }

    public void Update(Vector3 eye, bool submerged, int month)
    {
        root.Visible = submerged;
        if (!submerged) return;
        var next = new Vector2I(FloorToInt(eye.X / 8), FloorToInt(eye.Z / 8));
        if (next == center && month == season && patches.Count > 0) return;
        center = next;
        foreach (var key in new List<Vector2I>(patches.Keys))
        {
            var delta = key - center;
            if (month == season && Abs(delta.X) <= 4 && Abs(delta.Y) <= 4) continue;
            patches[key].QueueFree();
            patches.Remove(key);
        }
        season = month;
        for (int z = -4; z <= 4; z++)
        for (int x = -4; x <= 4; x++)
        {
            var key = center + new Vector2I(x, z);
            if (!patches.ContainsKey(key)) patches.Add(key, Build(key));
        }
    }

    private Node3D Build(Vector2I key)
    {
        var tile = new Node3D();
        root.AddChild(tile);
        var rng = new System.Random(unchecked(key.X * 73856093 ^ key.Y * 19349663));
        float Rand() => rng.NextSingle();
        var items = new Dictionary<Mesh, List<(Transform3D Pose, Color Tint)>>();
        void Add(Mesh mesh, Basis axes, Vector3 point, Color color)
        {
            if (!items.TryGetValue(mesh, out var batch)) items[mesh] = batch = new();
            batch.Add((new(axes, point), color));
        }
        float Floor(float x, float z) => (float)(Lake.InPatch(x, z) ? Lake.TriangleHeight(x, z, .5, lake.Grade) : lake.Grade(x, z));
        for (int i = 0; i < 128; i++)
        {
            float x = (key.X + Rand()) * 8, z = (key.Y + Rand()) * 8;
            float chance = Rand(), size = Rand(), turn = Rand() * Tau, hue = Rand();
            float y = Floor(x, z);
            if (y > -.15f) continue;
            var point = new Vector3(x, y, z);
            var axis = new Basis(Vector3.Up, turn);
            if (i < 48)
            {
                float r = .031f + .23f * Pow(size, 4) + (i < 2 ? .53f * size : 0);
                if (sites.Occupied(x, z, r)) continue;
                var color = new Color(.087f, .08f, .055f).Lerp(new(.31f, .29f, .23f), hue);
                Add(stones, axis * Basis.FromScale(new(r, r * (.35f + .33f * chance), r * .76f)), point, color);
            }
            else if (i < 51)
            {
                float length = .4f + size * 1.6f;
                if (sites.Occupied(x, z, length)) continue;
                var end = point + axis.X * length;
                end.Y = Floor(end.X, end.Z);
                var delta = end - point;
                Add(branches, new Basis(new Quaternion(Vector3.Up, delta.Normalized())) *
                    Basis.FromScale(new(.049f, delta.Length(), .045f)), (point + end) / 2 + Vector3.Up * .024f, new(.105f,.063f,.025f));
            }
            else
            {
                float density = (float)maps.Plants(x, z, season);
                if (chance > density + .09f * Clamp((10 + y) / 7, 0, 1) || sites.Occupied(x, z, .18)) continue;
                float height = Min(-y * .87f, .14f + (.55f + density * 1.45f) * size);
                var color = new Color(.072f,.156f,.041f).Lerp(new(.32f,.38f,.08f), hue);
                Add(i % 3 == 0 ? pondweed : grass, axis * Basis.FromScale(new(.68f, height, .68f)), point, color);
            }
        }
        foreach (var (mesh, list) in items)
        {
            var batch = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
                UseColors = true, Mesh = mesh, InstanceCount = list.Count };
            for (int i = 0; i < list.Count; i++)
            {
                batch.SetInstanceTransform(i, list[i].Pose);
                batch.SetInstanceColor(i, list[i].Tint);
            }
            tile.AddChild(new MultiMeshInstance3D { Multimesh = batch, Layers = 2, ExtraCullMargin = .6f,
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off, VisibilityRangeEnd = 35 });
        }
        return tile;
    }
}
