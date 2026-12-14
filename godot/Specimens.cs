using Godot;
using System;

// The library contains the original six high-detail catches, separate
// low-poly school meshes and six lures. All longitudinal axes are one unit.
public sealed class Specimens
{
    private readonly Node3D library = GD.Load<PackedScene>("res://data/angling.glb").Instantiate<Node3D>();
    private readonly Shader shader = GD.Load<Shader>("res://Fish.gdshader");
    private readonly MultiMesh[] schools = new MultiMesh[6];
    private readonly Node3D[] lures = new Node3D[6];
    private readonly Node3D[][] hinges = new Node3D[6][];
    private readonly int[] counts = new int[6];
    private static readonly float[] sizes = [.081f, .079f, .116f, .146f, .087f, .064f];
    private static readonly float[] lips = [-.012f, 0, -.011f, .027f, .029f, .01f];
    private static readonly float[] gills = [.207f, .238f, .259f, .271f, .257f, .268f];
    private static readonly double[] heights = [.11, .137, .071, .149, .193, .212];
    private static readonly double[] widths = [.059, .067, .046, .081, .061, .077];
    private static readonly double[] maxLength = [21, 14, 26, 21, 15, 10];

    public Specimens(Node3D scene)
    {
        library.Visible = false;
        scene.AddChild(library);
        for (int i = 0; i < 6; i++)
        {
            var group = library.GetNode<Node3D>("Catch" + i);
            foreach (MeshInstance3D part in group.GetChildren())
            {
                var mat = (StandardMaterial3D)part.GetActiveMaterial(0);
                if (mat.AlbedoTexture != null) part.MaterialOverride = Skin(part, i, false);
                part.Layers = 2;
            }
            var source = library.GetNode<MeshInstance3D>("Shoal" + i);
            var school = schools[i] = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
                UseColors = true, UseCustomData = true, Mesh = source.Mesh, InstanceCount = 768, VisibleInstanceCount = 0 };
            scene.AddChild(new MultiMeshInstance3D { Name = "School" + i, Multimesh = school, Layers = 2,
                MaterialOverride = Skin(source, i, true), CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });
            var bait = lures[i] = library.GetNode<Node3D>("Bait" + i);
            bait.Visible = false;
            bait.Reparent(scene);
            var joints = bait.FindChildren("Hinge*", "", true, false);
            hinges[i] = new Node3D[joints.Count];
            for (int j = 0; j < joints.Count; j++) hinges[i][j] = (Node3D)joints[j];
        }
    }

    private ShaderMaterial Skin(MeshInstance3D source, int id, bool swimming)
    {
        var skin = new ShaderMaterial { Shader = shader };
        var paint = (StandardMaterial3D)source.GetActiveMaterial(0);
        skin.SetShaderParameter("skin", paint.AlbedoTexture);
        skin.SetShaderParameter("gill", gills[id]);
        skin.SetShaderParameter("paired", source.Name.ToString().StartsWith("Paired"));
        skin.SetShaderParameter("swimming", swimming);
        return skin;
    }

    public Node3D BaitModel(int id)
    {
        var model = (Node3D)lures[id].Duplicate();
        model.Transform = Transform3D.Identity;
        model.Visible = true;
        foreach (Node3D hinge in model.FindChildren("Hinge*", "", true, false)) hinge.Rotation = Vector3.Zero;
        return model;
    }

    public void HideBait()
    {
        foreach (var lure in lures) lure.Visible = false;
    }

    public void Bait(Casting cast, CastVisual v, double time)
    {
        int id = cast.Lure;
        for (int i = 0; i < lures.Length; i++) lures[i].Visible = i == id && !cast.Taut && cast.State != CastState.Caught;
        var p = v.Lure;
        lures[id].Transform = new(Basis.FromEuler(new((float)v.Roll, Mathf.Pi / 2 - (float)v.Yaw,
            (float)v.Pitch), EulerOrder.Yzx).Scaled(Vector3.One * (sizes[id] * (float)v.Scale)), new(p.X, p.Y, p.Z));
        for (int j = 0; j < hinges[id].Length; j++)
            hinges[id][j].Rotation = new(0, 0, (float)(id == 5 ? .074 * Math.Sin(time * 7 + j * .84)
                : .16 * Math.Cos(time * 6 + j) - v.Pitch * .82));
    }

    public void Swim(Population pop, Walker player, bool contours, bool diving)
    {
        Array.Clear(counts);
        double radius = contours ? 82 : 26;
        foreach (var f in pop.Fish)
        {
            if (!diving && !contours && f.Depth * (1 + 3 * f.Water.Silt) > 12) continue;
            double dx = f.X - player.X, dz = f.Z - player.Z;
            if (dx * dx + dz * dz > radius * radius) continue;
            int i = f.Id, index = counts[i];
            var school = schools[i];
            if (index >= school.InstanceCount) continue;
            var basis = new Basis(Vector3.Up, -(float)f.Yaw).Scaled(Vector3.One * (float)(f.Length * .0254));
            school.SetInstanceTransform(index, new(basis, new((float)f.X, (float)(-.3048 * f.Depth), (float)f.Z)));
            float dim = contours || diving ? 1 : .27f + .73f * (float)f.Water.Light;
            school.SetInstanceColor(index, new(.85f * dim, dim, dim));
            school.SetInstanceCustomData(index, new((f.Key % 101) * .061f, 0, 0));
            counts[i]++;
        }
        for (int i = 0; i < 6; i++) schools[i].VisibleInstanceCount = counts[i];
    }

    private static (double H, double W) Radii(int id, double inches)
    {
        uint seed = (uint)(Math.Floor(inches * 100 + .5) + id * 701);
        double Next() => (seed = unchecked(1664525 * seed + 1013904223)) / 4294967296d;
        return (heights[id] * (.95 + .1 * Next()), widths[id] * (.89 + .22 * Next()));
    }

    public static double Girth(int id, double inches)
    {
        var (h, w) = Radii(id, inches);
        // Sample the widest span of the original Catmull-Rom sections at
        // hundredths of the body length, then use Ramanujan's ellipse.
        double[] x = [.11, .196, .31, .39, .53, .66];
        double[] height = [.54, .79, .983, 1, id == 2 ? .98 : .91, id >= 4 ? .57 : id == 2 ? .85 : .69];
        double[] breadth = [.81, .94, 1, .98, .84, .57];
        double result = 0;
        for (int i = 1; i <= 3; i++)
        for (int j = (int)Math.Ceiling(100 * x[i]); j <= 100 * x[i + 1]; j++)
        {
            double t = (j / 100d - x[i]) / (x[i + 1] - x[i]);
            double Section(double[] r)
            {
                double v = (r[i + 1] - r[i - 1]) / 2, u = (r[i + 2] - r[i]) / 2, d = r[i + 1] - r[i];
                return r[i] + t * (v + t * (3 * d - 2 * v - u + t * (-2 * d + v + u)));
            }
            double a = h * Section(height), b = w * Section(breadth);
            result = Math.Max(result, Math.PI * inches * (3 * (a + b) - Math.Sqrt((3 * a + b) * (a + 3 * b))));
        }
        return result;
    }

    public Node3D Model(int id, double inches, bool byJaw)
    {
        var fish = (Node3D)library.GetNode<Node3D>("Catch" + id).Duplicate();
        var now = Radii(id, inches);
        var source = Radii(id, maxLength[id]);
        fish.Scale = new(1, (float)(now.H / source.H), (float)(now.W / source.W));
        if (byJaw)
        {
            fish.Position = new(.5f, -lips[id] * fish.Scale.Y, 0);
            foreach (MeshInstance3D part in fish.GetChildren())
                if (part.MaterialOverride is ShaderMaterial) part.SetInstanceShaderParameter("effort", 1f);
        }
        var pivot = new Node3D { Name = "Specimen", Scale = Vector3.One * (float)(inches * .0254) };
        pivot.AddChild(fish);
        return pivot;
    }
}
