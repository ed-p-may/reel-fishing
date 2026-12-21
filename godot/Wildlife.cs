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
            case Guest.Dragonfly:
                Perch(angler, age, exit);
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

    private void Perch(Angler angler, float t, float exit)
    {
        bool butterfly = active == Guest.Monarch;
        float approach = 1 - SmoothStep(0, 1.6f, t);
        float flight = Max(SmoothStep(0, .12f, approach), SmoothStep(0, .06f, exit));
        float clock = t + visit.Exit;
        if (!departing)
        {
            var anchor = butterfly ? angler.BrimPerch : angler.GuidePerch;
            float hover = .5f + .5f * Sin(14 * t);
            var offset = approach * new Vector3(.51f, .36f, -.48f) + flight * new Vector3(.038f * Sin(12 * t), .037f * hover, 0);
            if (!butterfly) offset.Y += .065f * (1 - SmoothStep(1.25f, 1.75f, t));
            animal.GlobalTransform = anchor.TranslatedLocal(offset).RotatedLocal(Vector3.Up,
                butterfly ? -.54f : -1.12f);
        }
        else
        {
            var outwards = (start.Basis.X - start.Basis.Z * .54f).Normalized();
            float distance = 3 * exit * exit;
            var escape = outwards * distance + Vector3.Up * (1.55f * exit + .25f * SmoothStep(0, .16f, exit));
            animal.GlobalTransform = takeoff.InterpolateWith(new(Basis.LookingAt(outwards), takeoff.Origin),
                SmoothStep(0, .25f, exit)).Translated(escape);
        }
        string prefix = active.ToString();
        float flap = butterfly ? Sin(34 * clock) : Sin(76 * clock);
        float spread = butterfly ? 1.37f - 1.23f * Sin(Pi * Clamp((t - 2) / 3.8f, 0, 1)) : .1f;
        float angle = Lerp(spread, .35f + .84f * flap, flight);
        Part(prefix + "Left").Rotation = new(0, 0, -angle);
        Part(prefix + "Right").Rotation = new(0, 0, angle);
        Part(prefix + "LegL").Rotation = new(0, 0, -.74f * flight);
        Part(prefix + "LegR").Rotation = new(0, 0, .74f * flight);
        animal.Scale = Vector3.One * (1 - SmoothStep(.74f, 1, exit));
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
