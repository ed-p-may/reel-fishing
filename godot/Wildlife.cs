using Godot;
using System.Collections.Generic;
using static Godot.Mathf;

// Visual guests only. World poses are sampled after the angler and hull
// finish moving. None of these nodes participate in physics or fishing.
internal sealed class Wildlife
{
    private readonly Stillness visit = new(new System.Random());
    public bool Visited { get; private set; }
    public bool Finished => visit.Finished;
    private readonly Dictionary<Guest, Node3D> models = [];
    private readonly Dictionary<string, Node3D> joints = [];
    private static readonly StringName Swim = "swim";
    private readonly ShaderMaterial carapace = new();
    private readonly ShaderMaterial membrane = new();
    private readonly ShaderMaterial wings = new();
    private readonly ShaderMaterial scales = new();
    private readonly MeshInstance3D[] bodies = new MeshInstance3D[MinnowMotion.Count];
    private readonly Node3D[] minnows = new Node3D[MinnowMotion.Count];
    private readonly float[] visibleFraction = new float[MinnowMotion.Count];
    private readonly Lake lake;
    private readonly LakeView view;
    private readonly RaccoonRig raccoon;
    private readonly ChickadeeRig chickadee;
    private readonly PierTurtleRig turtle;
    private readonly KayakOtterRig otter;
    private readonly Vector4[] wakes = new Vector4[3];
    private Guest active;
    private Node3D animal = null!;
    private Transform3D start, takeoff;
    private bool departing, wet;

    public Wildlife(Node3D scene, Lake lake, LakeView view)
    {
        this.lake = lake;
        this.view = view;
        var library = GD.Load<PackedScene>("res://data/wildlife.glb").Instantiate<Node3D>();
        var paint = new StandardMaterial3D
        {
            VertexColorUseAsAlbedo = true,
            Roughness = .68f,
            CullMode = BaseMaterial3D.CullModeEnum.Disabled
        };
        foreach (MeshInstance3D part in library.FindChildren("*", "MeshInstance3D", true, false))
        {
            part.MaterialOverride = paint;
            part.Layers = 2;
        }
        foreach (var kind in System.Enum.GetValues<Guest>())
        {
            if (kind == Guest.None) continue;
            var model = library.GetNode<Node3D>(kind.ToString());
            models.Add(kind, model);
            foreach (Node3D part in model.GetChildren())
                if (part is not MeshInstance3D) joints.Add(part.Name, part);
            model.Visible = false;
        }
        raccoon = new RaccoonRig(models[Guest.Raccoon]);
        chickadee = new ChickadeeRig(models[Guest.Chickadee]);
        otter = new KayakOtterRig(models[Guest.Otter]);
        turtle = new PierTurtleRig(models[Guest.Turtle]);
        carapace.Shader = GD.Load<Shader>("res://Dragonfly.gdshader");
        membrane.Shader = GD.Load<Shader>("res://DragonflyWing.gdshader");
        foreach (MeshInstance3D part in models[Guest.Dragonfly].FindChildren("*", "MeshInstance3D", true, false))
        {
            string name = part.GetParent().Name;
            bool wing = name.StartsWith("DragonflyFore") || name.StartsWith("DragonflyHind");
            part.MaterialOverride = wing ? membrane : carapace;
            if (wing) part.CastShadow = GeometryInstance3D.ShadowCastingSetting.Off;
        }
        wings.Shader = GD.Load<Shader>("res://Monarch.gdshader");
        wings.SetShaderParameter("cells", GD.Load<Texture2D>("res://data/monarch.svg"));
        foreach (MeshInstance3D part in models[Guest.Monarch].FindChildren("*", "MeshInstance3D", true, false))
        {
            part.MaterialOverride = wings;
            part.ExtraCullMargin = .012f;
        }
        scales.Shader = GD.Load<Shader>("res://Minnow.gdshader");
        minnows[0] = models[Guest.Minnow];
        for (int i = 1; i < minnows.Length; i++)
        {
            minnows[i] = (Node3D)minnows[0].Duplicate();
            library.AddChild(minnows[i]);
        }
        for (int i = 0; i < minnows.Length; i++)
        {
            bodies[i] = minnows[i].GetNode<MeshInstance3D>("MinnowMesh");
            bodies[i].MaterialOverride = scales;
            bodies[i].ExtraCullMargin = .03f;
        }
        scene.AddChild(library);
    }

    public void Interrupt()
    {
        visit.Interrupt();
        Hide();
    }

    private void Hide()
    {
        if (active == Guest.Otter)
        {
            view.OtterContact(Vector3.Zero);
            view.AnimalWakes(Vector2.Zero, wakes);
        }
        if (active == Guest.Minnow)
            foreach (var fish in minnows) fish.Visible = false;
        else if (active != Guest.None) animal.Visible = false;
        active = Guest.None;
    }

    public void Frame(float dt, Walker player, Angler angler, Rowing row, Casting cast,
        int month, double sun, WeatherState weather, bool input)
    {
        visit.Tick(dt, lake, view.Maps, player, row.Boat, cast, month, sun, weather,
            angler.CapVisible, angler.RodVisible, input);
        if (visit.Kind == Guest.None)
        {
            if (active != Guest.None) Hide();
            return;
        }
        if (active == Guest.None)
        {
            Visited = true;
            active = visit.Kind;
            animal = models[active];
            animal.Visible = true;
            start = active == Guest.Raccoon
                ? new(new Basis(Vector3.Up, -(float)row.Boat.Yaw), row.Hull.Position)
                : new(new Basis(Vector3.Up, -(float)player.Yaw), new((float)player.X, 0, (float)player.Z));
            departing = false;
            wet = true;
        }
        if (visit.Exit > 0 && !departing)
        {
            takeoff = animal.GlobalTransform;
            departing = true;
        }
        float age = visit.Age, exit = visit.Exit / visit.DepartureSeconds;
        switch (active)
        {
            case Guest.Monarch:
                Monarch(angler, age, visit.Exit, (float)weather.Cloud);
                break;
            case Guest.Dragonfly:
                Dragonfly(angler, age, visit.Exit, (float)weather.Cloud);
                break;
            case Guest.Chickadee:
                chickadee.Pose(visit, row.Hull, (float)weather.Cloud);
                break;
            case Guest.Raccoon:
                raccoon.Pose(lake, start, row.Hull, age, visit.Exit, (float)weather.Cloud);
                break;
            case Guest.Otter: Otter(age, visit.Exit, (float)weather.Cloud); break;
            case Guest.Minnow:
                scales.SetShaderParameter("cloud_cover", (float)weather.Cloud);
                School(player, angler, age, visit.Exit);
                break;
            case Guest.Turtle:
                var pose = PierTurtleMotion.At(age, visit.Exit);
                var point = turtle.Pose(lake.Docks[0], pose, (float)weather.Cloud);
                Ripple(point, point.Y < 0);
                break;
        }
    }

    private Node3D Part(string name) => joints[name];

    private void Monarch(Angler angler, float age, float exit, float cloud)
    {
        var pose = MonarchMotion.At(age, exit);
        if (!departing)
        {
            var brim = angler.BrimPerch.RotatedLocal(Vector3.Up, -.54f);
            var offset = new Vector3(pose.Across, pose.Height, -pose.Forward);
            var attitude = Basis.FromEuler(new(pose.Pitch, pose.Yaw, pose.Bank));
            animal.GlobalTransform = brim * new Transform3D(attitude, offset);
        }
        else
        {
            // Retain the last world pose even when the hat is removed in flight.
            var course = start.Basis.Rotated(Vector3.Up, -.54f);
            var lift = course * new Vector3(pose.Across, pose.Height, -pose.Forward);
            var attitude = course * Basis.FromEuler(new(pose.Pitch, pose.Yaw, pose.Bank));
            animal.GlobalTransform = new(takeoff.Basis.Slerp(attitude, SmoothStep(0, .24f, exit)),
                takeoff.Origin + lift);
        }
        Part("MonarchLeft").Rotation = new(0, 0, -pose.Wing);
        Part("MonarchRight").Rotation = new(0, 0, pose.Wing);
        Part("MonarchLegL").Rotation = new(pose.LegPitch, 0, -pose.LegRoll);
        Part("MonarchLegR").Rotation = new(pose.LegPitch, 0, pose.LegRoll);
        Part("MonarchFeelL").Rotation = new(.45f * pose.LeftFeel, pose.LeftFeel, 0);
        Part("MonarchFeelR").Rotation = new(.45f * pose.RightFeel, pose.RightFeel, 0);
        wings.SetShaderParameter("cloud_cover", cloud);
        wings.SetShaderParameter("flex", pose.Flex);
        wings.SetShaderParameter("coverage", pose.Coverage);
    }

    private void Dragonfly(Angler angler, float age, float exit, float cloud)
    {
        var p = DragonflyMotion.At(age, exit);
        var offset = new Vector3(p.Across, p.Height, -p.Forward);
        var attitude = Basis.FromEuler(new(p.Pitch, p.Yaw, p.Bank));
        if (!departing)
        {
            var guide = angler.GuidePerch.RotatedLocal(Vector3.Up, -1.12f);
            animal.GlobalTransform = guide * new Transform3D(attitude, offset);
        }
        else
        {
            // Capture the last heading, including a mid-approach interruption.
            // Lift vertically even if the player whips the rod down or casts.
            var heading = new Basis(Vector3.Up, Atan2(takeoff.Basis.Z.X, takeoff.Basis.Z.Z));
            var turn = takeoff.Basis.Slerp(heading * attitude, SmoothStep(0, .085f, exit));
            animal.GlobalTransform = new(turn, takeoff.Origin + heading * offset);
        }
        Part("DragonflyForeL").Rotation = new(p.Feather, 0, -p.Fore);
        Part("DragonflyForeR").Rotation = new(p.Feather, 0, p.Fore);
        Part("DragonflyHindL").Rotation = new(-p.Feather, 0, -p.Hind);
        Part("DragonflyHindR").Rotation = new(-p.Feather, 0, p.Hind);
        Part("DragonflyLegL").Rotation = Part("DragonflyLegR").Rotation = new(-.38f * p.Tuck, 0, 0);
        Part("DragonflyHead").Rotation = new(-.19f * Abs(p.Look), p.Look, .21f * p.Look);
        Part("DragonflyTail").Rotation = new(p.Tail, 0, 0);
        carapace.SetShaderParameter("cloud_cover", cloud);
        carapace.SetShaderParameter("coverage", p.Coverage);
        membrane.SetShaderParameter("cloud_cover", cloud);
        membrane.SetShaderParameter("flight", p.Flight);
        membrane.SetShaderParameter("coverage", p.Coverage);
    }

    private void Ripple(Vector3 point, bool immersed)
    {
        if (wet != immersed) view.Ripple(new(point.X, point.Z));
        wet = immersed;
    }

    private void Otter(float age, float exit, float cloud)
    {
        var pose = KayakOtterMotion.At(age, exit, visit.OtterEscape);
        var head = otter.Pose(start, visit.Side, pose, cloud);
        Ripple(head, head.Y < -.035f);
        view.OtterContact(new(head.X, head.Z, SmoothStep(-.08f, .012f, head.Y)));
        var course = new Vector2(start.Origin.X - head.X, start.Origin.Z - head.Z).Normalized();
        wakes[0] = new(head.X, head.Z, .53f, pose.Wake);
        view.AnimalWakes(course, wakes);
    }

    private void School(Walker player, Angler angler, float age, float exit)
    {
        var center = new Vector3((float)player.X, 0, (float)player.Z);
        var left = angler.Boot(true);
        var right = angler.Boot(false);
        for (int i = 0; i < minnows.Length; i++)
        {
            var pose = MinnowMotion.At(i, age, exit);
            var p = start.Origin + new Vector3(pose.Offset.X, 0, pose.Offset.Y);
            var forward = new Vector3(pose.Heading.X, 0, pose.Heading.Y);
            float bed = (float)lake.Grade(p.X, p.Z);
            float coverage = pose.Coverage * SmoothStep(.085f, .14f, -bed);
            float distance = center.DistanceTo(p);
            p.Y = Max(bed + .044f, pose.Height);
            if (exit > 0)
            {
                float boot = Min(Min(p.DistanceTo(left.Ankle), p.DistanceTo(left.Ball)),
                    Min(p.DistanceTo(right.Ankle), p.DistanceTo(right.Ball)));
                coverage = Min(coverage, MinnowMotion.DepartingCoverage(visibleFraction[i], distance, boot));
            }
            visibleFraction[i] = coverage;
            var fish = minnows[i];
            fish.Visible = coverage > .001f;
            if (!fish.Visible) continue;
            var tilt = Basis.FromEuler(new Vector3(pose.Pitch, 0, pose.Bank));
            fish.GlobalTransform = new(Basis.LookingAt(forward) * tilt, p);
            bodies[i].SetInstanceShaderParameter(Swim, new Vector4(pose.Phase, pose.Amplitude, pose.Bend, coverage));
        }
    }
}
