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
    private const int SchoolSize = 11;
    private readonly Node3D[] tails = new Node3D[SchoolSize];
    private readonly Node3D[] minnows = new Node3D[SchoolSize];
    private readonly Lake lake;
    private readonly LakeView view;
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
        minnows[0] = models[Guest.Minnow];
        for (int i = 1; i < minnows.Length; i++)
        {
            minnows[i] = (Node3D)minnows[0].Duplicate();
            library.AddChild(minnows[i]);
        }
        for (int i = 0; i < minnows.Length; i++)
            tails[i] = minnows[i].GetNode<Node3D>("MinnowTail");
        scene.AddChild(library);
    }

    public void Interrupt()
    {
        visit.Interrupt();
        Hide();
    }

    private void Hide()
    {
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
            case Guest.Chickadee:
                Perch(angler, row, age, exit);
                break;
            case Guest.Raccoon: Raccoon(row, age, exit); break;
            case Guest.Otter: Otter(age, exit); break;
            case Guest.Minnow: School(player, age, exit); break;
            case Guest.Turtle: Turtle(age, exit); break;
        }
    }

    private Node3D Part(string name) => joints[name];

    private void Perch(Angler angler, Rowing row, float t, float exit)
    {
        bool bird = active == Guest.Chickadee, butterfly = active == Guest.Monarch;
        float side = bird ? visit.Side : 1;
        float approach = 1 - SmoothStep(0, 1.6f, t);
        float flight = Max(SmoothStep(0, .12f, approach), SmoothStep(0, .06f, exit));
        float clock = t + visit.Exit;
        if (!departing)
        {
            // Rowboat gunwale at station 20/32, forward of the oar sweep.
            var anchor = bird ? row.Hull.GlobalTransform.TranslatedLocal(new(.488f * side, .488f, -1.3375f))
                : butterfly ? angler.BrimPerch : angler.GuidePerch;
            Vector3 from = bird ? new(2.3f * side, 1.4f, -2.1f) : new(.51f, .36f, -.48f);
            float hover = .5f + .5f * Sin(14 * t);
            var offset = approach * from + flight * new Vector3(.038f * Sin(12 * t), .037f * hover, 0);
            if (bird) offset.Y += .046f * Sin(Pi * Clamp((t - 1.63f) / .32f, 0, 1));
            else if (!butterfly) offset.Y += .065f * (1 - SmoothStep(1.25f, 1.75f, t));
            animal.GlobalTransform = anchor.TranslatedLocal(offset).RotatedLocal(Vector3.Up,
                bird ? side * 2.42f : butterfly ? -.54f : -1.12f);
        }
        else
        {
            var outwards = bird ? new Basis(Vector3.Up, -(float)visit.ShoreYaw) * Vector3.Forward
                : (start.Basis.X - start.Basis.Z * .54f).Normalized();
            float distance = (bird ? 9 : 3) * exit * exit;
            var escape = outwards * distance + Vector3.Up * ((bird ? 2.6f : 1.55f) * exit + .25f * SmoothStep(0, .16f, exit));
            animal.GlobalTransform = takeoff.InterpolateWith(new(Basis.LookingAt(outwards), takeoff.Origin),
                SmoothStep(0, .25f, exit)).Translated(escape);
        }
        string prefix = bird ? "Bird" : active.ToString();
        float flap = bird ? Sin(48 * clock) : butterfly ? Sin(34 * clock) : Sin(76 * clock);
        float spread = butterfly ? 1.37f - 1.23f * Sin(Pi * Clamp((t - 2) / 3.8f, 0, 1)) : .1f;
        float angle = Lerp(spread, .35f + .84f * flap, flight);
        Part(prefix + "Left").Rotation = new(0, bird ? -1.32f * flight : 0, -angle);
        Part(prefix + "Right").Rotation = new(0, bird ? 1.32f * flight : 0, angle);
        if (bird) Part("BirdHead").Rotation = new(.13f * Sin(t * 5), side * .52f * Sin(t * 3), .31f * Sin(t * 4));
        else
        {
            Part(prefix + "LegL").Rotation = new(0, 0, -.74f * flight);
            Part(prefix + "LegR").Rotation = new(0, 0, .74f * flight);
        }
        animal.Scale = Vector3.One * (1 - SmoothStep(.74f, 1, exit));
    }

    private void Ripple(Vector3 point, bool immersed)
    {
        if (wet != immersed) view.Ripple(new(point.X, point.Z));
        wet = immersed;
    }

    private void Otter(float t, float exit)
    {
        float rise = SmoothStep(0, 1.1f, t);
        var point = start * new Vector3(visit.Side * (1.65f + exit * .72f),
            -.45f * (1 - rise) + .039f * rise + .009f * Sin(t * 4) - .86f * exit, -1.93f - .35f * exit);
        var look = (start.Origin - point) with { Y = 0 };
        animal.GlobalTransform = new(Basis.LookingAt(look).Rotated(Vector3.Up, .15f * Sin(t * 2)), point);
        Part("OtterHead").Rotation = new(.13f + .09f * Sin(t * 3) - exit, .23f * Sin(t * 2), .11f * Sin(t * 4));
        Part("OtterTail").Rotation = new(0, .26f * Sin(6 * (t + visit.Exit)), 0);
        Ripple(point, point.Y < -.07f);
        animal.Scale = Vector3.One * (1 - SmoothStep(.75f, 1, exit));
    }

    private void Raccoon(Rowing row, float t, float exit)
    {
        float up = SmoothStep(1.4f, 2.6f, t) * (1 - SmoothStep(0, .25f, exit));
        float retreat = Lerp(1 - SmoothStep(0, 1.5f, t), 1, SmoothStep(.22f, 1, exit));
        float run = 1 - up;
        float stride = Sin((t + visit.Exit) * 24);
        // Stay a head length behind the transom until the nose clears
        // the rail, then take the last step and put both paws on top.
        float clearance = .49f * (1 - up * up);
        var p = start * new Vector3(0, 0, 2.45f + Lerp(clearance, 4, retreat));
        p.Y = (float)lake.Grade(p.X, p.Z) + run * (.143f + .011f * stride);
        float turn = SmoothStep(.14f, .38f, exit);
        var facing = start.Basis * new Basis(Vector3.Up, Pi * turn);
        var rail = row.Hull.ToGlobal(new(0, .536f, 2.12f));
        float height = Lerp(.89f, (rail.Y - p.Y + .024f) / .486f, up);
        animal.GlobalTransform = new(facing * new Basis(Vector3.Right, -run * 1.06f) *
            Basis.FromScale(new(1, height, 1)), p);
        Part("RaccoonHead").Rotation = new(run * 1.06f - .34f * up + .1f * Sin(t * 4), .32f * Sin(t * 2), 0);
        Part("RaccoonTail").Rotation = new(1.14f * run, .24f * Sin((t + visit.Exit) * 3), 0);
        Part("PawL").Rotation = new(-run * (.62f + .38f * stride), 0, 0);
        Part("PawR").Rotation = new(-run * (.62f - .38f * stride), 0, 0);
        Part("FootL").Rotation = new(run * (1.06f - .42f * stride), 0, 0);
        Part("FootR").Rotation = new(run * (1.06f + .42f * stride), 0, 0);
        Part("FootL").Scale = Part("FootR").Scale = new(1, 1 + .7f * run, 1);
        animal.Scale *= SmoothStep(0, .18f, t) * (1 - SmoothStep(.86f, 1, exit));
    }

    private void School(Walker player, float t, float exit)
    {
        for (int i = 0; i < minnows.Length; i++)
        {
            var fish = minnows[i];
            float phase = i * 2.4f, speed = i % 3 == 0 ? -.76f : .63f;
            float arrival = SmoothStep(0, 2.7f, t - i * .09f);
            float angle = phase + t * speed + .16f * Sin(phase + t * 2);
            float radius = .43f + .16f * (1 + Sin(phase + t * 1.95f)) + (1 - arrival) * .25f;
            float scatter = exit * (.93f + .35f * Cos(phase));
            var radial = new Vector3(Cos(angle), 0, Sin(angle));
            var tangent = new Vector3(-radial.Z, 0, radial.X) * Sign(speed);
            var direction = tangent.Lerp(radial, SmoothStep(0, .18f, exit)).Normalized();
            var p = start.Origin + radial * (radius + scatter);
            var boots = new Vector3((float)player.X, 0, (float)player.Z);
            if (p.DistanceTo(boots) < .41f) p = boots + (p - boots).Normalized() * .41f;
            float bed = (float)lake.Grade(p.X, p.Z);
            p.Y = Max(bed + .04f, -.08f + .016f * Sin(phase + t * 3));
            float size = arrival * (1 - SmoothStep(.42f, 1, exit)) * SmoothStep(.04f, .11f, -bed);
            fish.Visible = size > .01f;
            if (!fish.Visible) continue;
            fish.GlobalTransform = new(Basis.LookingAt(direction).Scaled(Vector3.One * size), p);
            tails[i].Rotation = new(0, .45f * Sin(phase + 18 * t + 39 * visit.Exit), 0);
        }
    }

    private void Turtle(float t, float exit)
    {
        var dock = lake.Docks[0];
        float climb = SmoothStep(.2f, 4, t);
        float slide = SmoothStep(0, .29f, exit);
        float along = Lerp(12.94f, 10.65f, climb);
        along = Lerp(along, Max(along, 12.68f), slide) + 4.6f * SmoothStep(.19f, 1, exit);
        var p = dock.Offset(along, Stillness.RampX);
        float ramp = Clamp((along - (float)Stillness.RampTop) / (float)Stillness.RampRun, 0, 1);
        float h = (float)Stillness.Deck - ramp * (float)Stillness.Drop;
        h += .016f * (1 - SmoothStep(0, .16f, Abs(along - (float)Stillness.RampTop)));
        h -= .36f * SmoothStep(12.3f, 15, along);
        float pitch = Atan2((float)Stillness.Drop, (float)Stillness.RampRun) *
            SmoothStep(10.84f, 11.14f, along) * (1 - SmoothStep(12.18f, 12.5f, along));
        float stroke = (1 - SmoothStep(.8f, 1, climb) + slide) * Sin(11 * (t + visit.Exit));
        var point = new Vector3((float)p.X, h + .008f * Abs(stroke), (float)p.Z);
        var basis = new Basis(Vector3.Up, Pi * (1 - SmoothStep(.25f, .4f, exit)) - (float)dock.Yaw) * new Basis(Vector3.Right, pitch);
        animal.GlobalTransform = new(basis, point);
        Part("TurtleHead").Rotation = new(.11f * Sin(2 * t), .3f * Sin(t * 2), 0);
        Part("ForeL").Rotation = Part("HindR").Rotation = new(.26f * stroke, .44f * stroke, 0);
        Part("ForeR").Rotation = Part("HindL").Rotation = new(-.26f * stroke, -.44f * stroke, 0);
        Ripple(point, h < 0);
        animal.Scale = Vector3.One * (1 - SmoothStep(.86f, 1, exit));
    }
}
