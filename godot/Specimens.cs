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
    private static readonly string[] skins = ["trout", "perch", "pickerel", "bass", "crappie", "bluegill"];
    private static readonly float[] sizes = [.081f, .079f, .116f, .146f, .087f, .064f];

    public Specimens(Node3D scene)
    {
        library.Visible = false;
        scene.AddChild(library);
        for (int i = 0; i < 6; i++)
        {
            var profile = FishProfile.All[i];
            var group = library.GetNode<Node3D>("Catch" + i);
            foreach (MeshInstance3D part in group.GetChildren())
            {
                // Keep one shallow cornea per side. Replace the nested iris,
                // pupil and fixed white catchlight with a single wet surface.
                bool eye = ((StandardMaterial3D)part.GetActiveMaterial(0)).AlbedoTexture == null;
                if (eye)
                {
                    if (part.Name != $"Part{i}_1" && part.Name != $"Part{i}_5")
                    {
                        group.RemoveChild(part);
                        part.QueueFree();
                        continue;
                    }
                    part.Scale = new Vector3(1, 1, .44f) * profile.Eye.Z;
                    part.Position = new(profile.Eye.X - .5f, profile.Eye.Y,
                        Mathf.Sign(part.Position.Z) * profile.EyeDepth);
                }
                part.MaterialOverride = Skin(part, i, false, eye);
                if (!eye) part.Mesh = FishMesh.Build(i, false, int.Parse(part.Name.ToString().Split('_')[1]));
                part.Layers = 2;
            }
            var source = library.GetNode<MeshInstance3D>("Shoal" + i);
            var school = schools[i] = new MultiMesh
            {
                TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
                UseColors = true,
                UseCustomData = true,
                Mesh = FishMesh.Build(i, true),
                InstanceCount = 768,
                VisibleInstanceCount = 0
            };
            scene.AddChild(new MultiMeshInstance3D
            {
                Name = "School" + i,
                Multimesh = school,
                Layers = 2,
                MaterialOverride = Skin(source, i, true),
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off
            });
            var bait = lures[i] = library.GetNode<Node3D>("Bait" + i);
            bait.Visible = false;
            bait.Reparent(scene);
            var joints = bait.FindChildren("Hinge*", "", true, false);
            hinges[i] = new Node3D[joints.Count];
            for (int j = 0; j < joints.Count; j++) hinges[i][j] = (Node3D)joints[j];
        }
    }

    private ShaderMaterial Skin(MeshInstance3D source, int id, bool swimming, bool eye = false)
    {
        var skin = new ShaderMaterial { Shader = shader };
        var paint = (StandardMaterial3D)source.GetActiveMaterial(0);
        skin.SetShaderParameter("skin", GD.Load<Texture2D>($"res://data/{skins[id]}.webp"));
        skin.SetShaderParameter("relief", GD.Load<Texture2D>("res://data/scales.webp"));
        if (!swimming && !eye) skin.SetShaderParameter("webbing", paint.AlbedoTexture);
        skin.SetShaderParameter("species", id);
        skin.SetShaderParameter("eye", FishProfile.All[id].Eye);
        skin.SetShaderParameter("cornea", eye);
        skin.SetShaderParameter("fin", !swimming && !eye && source.Name != $"Part{id}_0");
        skin.SetShaderParameter("head", FishProfile.All[id].Head);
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
            school.SetInstanceColor(index, new(.85f, 1, 1, dim));
            float phase = FishMotion.Active(i) ? f.Stroke : (f.Key % 101) * .061f;
            school.SetInstanceCustomData(index, new(phase, f.Pattern, f.Drive, f.Turn));
            counts[i]++;
        }
        for (int i = 0; i < 6; i++) schools[i].VisibleInstanceCount = counts[i];
    }

    private static (double H, double W) Condition(int id, double inches)
    {
        uint seed = (uint)(Math.Floor(inches * 100 + .5) + id * 701);
        double Next() => (seed = unchecked(1664525 * seed + 1013904223)) / 4294967296d;
        return (.95 + .1 * Next(), .89 + .22 * Next());
    }

    public static double Girth(int id, double inches)
    {
        var scale = Condition(id, inches);
        var profile = FishProfile.All[id];
        // Ramanujan's ellipse on the actual cross sections, excluding fins.
        double widest = 0;
        foreach (var section in profile.Sections)
        {
            double h = (section.Z - section.Y) * .5 * scale.H;
            double w = section.W * scale.W;
            widest = Math.Max(widest, 3 * (h + w) - Math.Sqrt((3 * h + w) * (h + 3 * w)));
        }
        return Math.PI * inches * widest / profile.Length;
    }

    public Node3D Model(int id, double inches, bool byJaw, int? pattern = null)
    {
        var fish = (Node3D)library.GetNode<Node3D>("Catch" + id).Duplicate();
        var scale = Condition(id, inches);
        fish.Scale = new(1, (float)scale.H, (float)scale.W);
        if (byJaw) fish.Position = new(.5f, -FishProfile.All[id].Head.Z * fish.Scale.Y, 0);
        foreach (MeshInstance3D part in fish.GetChildren())
        {
            part.SetInstanceShaderParameter("pattern", (float)(pattern ?? 0));
            if (byJaw) part.SetInstanceShaderParameter("effort", 1f);
        }
        var pivot = new Node3D { Name = "Specimen", Scale = Vector3.One * (float)(inches * .0254) };
        pivot.AddChild(fish);
        return pivot;
    }
}
