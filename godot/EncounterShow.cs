using Godot;
using static Godot.Mathf;

internal sealed class EncounterShow(Node3D scene, Lake lake, LakeView view, LakeAudio audio, Camera3D camera)
{
    private readonly Encounters visits = new(new System.Random(), ProjectSettings.GlobalizePath("user://last-encounter.txt"));
    private EncounterModel[] family = [];
    private EncounterModel Animal => family[0];
    private readonly Vector4[] wakes = new Vector4[3];
    private Node3D? spray;
    private readonly CoatShader eagle = new(Encounter.Eagle);
    private readonly CoatShader snapper = new(Encounter.Snapper);
    private readonly CoatShader bears = new(Encounter.Bears);
    private readonly CoatShader otter = new(Encounter.Otter);
    private float age, splashAge, retreat, otterBed;
    public bool Finished => visits.Finished;
    public bool Active => family.Length > 0;
    public Vector3? Duck => visits.Kind == Encounter.Duck ? Animal.Body.Position : null;

    public void End()
    {
        foreach (var model in family) model.Body.QueueFree();
        family = [];
        spray?.QueueFree();
        spray = null;
        if (visits.Kind is Encounter.Beaver or Encounter.Bears or Encounter.Humps or Encounter.Otter) view.AnimalWakes(Vector2.Zero, wakes);
        if (visits.Kind == Encounter.Snapper) view.SnapperContact(Vector3.Zero, Vector2.Zero);
        if (visits.Kind == Encounter.Humps) view.Swell(Vector4.Zero);
        if (visits.Kind == Encounter.Shadow) view.Undertow(Vector4.Zero, 0);
        if (visits.Kind == Encounter.Footprint) view.PrintAt(Vector4.Zero);
        visits.End();
    }

    private Vector3 Point(float along, float height = 0, float side = 0)
    {
        var (x, z) = visits.Route.Offset(along, side);
        return new((float)x, height, (float)z);
    }

    // Start compilation during the ordinary ticket's initial wait. Only the
    // selected animal needs to wait if its shader is still loading.
    private sealed class CoatShader(Encounter kind)
    {
        private readonly string path = $"res://{kind}.gdshader";
        private ResourceLoader.ThreadLoadStatus status;
        public Shader? Loaded { get; private set; }

        public void Prepare(Encounter selected)
        {
            if (status == ResourceLoader.ThreadLoadStatus.InvalidResource)
                status = ResourceLoader.LoadThreadedRequest(path) == Error.Ok
                    ? ResourceLoader.ThreadLoadStatus.InProgress : ResourceLoader.ThreadLoadStatus.Failed;
            if (status != ResourceLoader.ThreadLoadStatus.InProgress) return;
            status = ResourceLoader.LoadThreadedGetStatus(path);
            if (status == ResourceLoader.ThreadLoadStatus.InProgress && selected != kind) return;
            Loaded = ResourceLoader.LoadThreadedGet(path) as Shader;
            status = Loaded == null ? ResourceLoader.ThreadLoadStatus.Failed : ResourceLoader.ThreadLoadStatus.Loaded;
        }
    }

    public void Frame(float dt, Walker player, Rowboat boat, int month, double sun, WeatherState weather)
    {
        if (Finished) return;
        if (!Active)
        {
            var forward = -camera.Basis.Z;
            visits.Tick(dt, lake, view.Maps, player, boat, Atan2(forward.X, -forward.Z), month, sun, weather,
                System.DateTimeOffset.UtcNow.ToUnixTimeSeconds(), camera.Position.Y < 0, view.Contours);
        }
        if (visits.OrdinaryVisit)
        {
            eagle.Prepare(visits.Kind);
            otter.Prepare(visits.Kind);
            bears.Prepare(visits.Kind);
            snapper.Prepare(visits.Kind);
        }
        if (!Active)
        {
            if (visits.Kind == Encounter.None) return;
            if (visits.Kind == Encounter.Otter) otterBed = OtterMotion.Bed(lake, visits.Route);
            var shader = visits.Kind switch
            {
                Encounter.Eagle => eagle.Loaded,
                Encounter.Otter => otter.Loaded,
                Encounter.Bears => bears.Loaded,
                Encounter.Snapper => snapper.Loaded,
                _ => null
            };
            family = new EncounterModel[visits.Kind == Encounter.Bears ? 3 : 1];
            for (int i = 0; i < family.Length; i++)
            {
                var model = family[i] = new EncounterModel(visits.Kind, shader);
                scene.AddChild(model.Body);
                model.Body.Rotation = new(0, -(float)visits.Route.Yaw, 0);
            }
        }
        float previous = age, coverage = 1;
        if (visits.Kind == Encounter.Otter)
        {
            var end = visits.Route;
            double distance = double.Hypot(end.X - player.X, end.Z - player.Z);
            coverage = SmoothStep(OtterMotion.Close, 2.7f, (float)distance);
            age = OtterMotion.Advance(age, dt, Encounters.FreeEnd(end, player, boat), distance, ref retreat);
        }
        else age += dt;
        var body = Animal.Body;
        float t = age;
        // Keep submerged skins in the opaque pass throughout the fade.
        if (visits.Kind is not (Encounter.Bears or Encounter.Beaver or Encounter.Moose or Encounter.Otter or Encounter.Snapper)) Animal.Fade(t, visits.Kind switch
        {
            Encounter.Sasquatch => 3.24f,
            Encounter.Shadow => 6,
            Encounter.Duck => 37.5f,
            Encounter.Eagle => EagleMotion.Duration,
            _ => 100
        });
        switch (visits.Kind)
        {
            case Encounter.Sasquatch:
                Sasquatch(t, player);
                break;
            case Encounter.Footprint:
                var mark = Point(0);
                view.PrintAt(new(mark.X, mark.Z, Sin((float)visits.Route.Yaw), -Cos((float)visits.Route.Yaw)));
                if (t > 55 || !Near(player, mark, 24)) End();
                break;
            case Encounter.Humps:
                Humps(t, player);
                break;
            case Encounter.Shadow:
                Shadow(t, player, boat);
                break;
            case Encounter.Duck:
                FloatDuck();
                if (t >= 37.5f) End();
                break;
            case Encounter.Eagle:
                var flight = EagleMotion.At(t);
                body.Position = Point(flight.Along, flight.Height);
                body.Rotation = new(flight.Pitch, -(float)visits.Route.Yaw, flight.Roll);
                Animal.Eagle(flight, (float)weather.Cloud);
                if (flight.Carrying && spray == null)
                {
                    Splash(Point(EagleMotion.SplashAlong), false);
                    spray!.Rotation = new(0, -(float)visits.Route.Yaw, 0);
                }
                if (t > EagleMotion.Duration) End();
                break;
            case Encounter.Bears:
                for (int i = 0; i < 3; i++)
                {
                    var crossing = BearMotion.At(lake, t, i);
                    var bear = family[i];
                    wakes[i] = Vector4.Zero;
                    bear.Body.Visible = crossing.Visibility > 0;
                    if (!bear.Body.Visible) continue;
                    bear.Body.Position = Point(crossing.Along, crossing.Height, crossing.Side);
                    bear.Body.Rotation = new(crossing.Pitch, -(float)visits.Route.Yaw, crossing.Roll);
                    bear.Body.Scale = Vector3.One * crossing.Scale;
                    var bow = bear.Bear(lake, crossing, (float)weather.Cloud);
                    wakes[i] = new(bow.X, bow.Z, crossing.Scale, crossing.Wake);
                    if (Near(player, bear.Body.Position, 6)) { End(); return; }
                }
                if (t > 42) End();
                break;
            case Encounter.Moose:
                Moose(t, (float)weather.Cloud);
                if (t > 26 || Near(player, body.Position, 9)) End();
                break;
            case Encounter.Snapper:
                var crawl = SnapperMotion.At(lake, visits.Route, t);
                body.Position = Point(crawl.Along, crawl.Height);
                body.Rotation = new(crawl.Pitch, -(float)visits.Route.Yaw, crawl.Roll);
                Animal.Snapper(lake, visits.Route, crawl, (float)weather.Cloud);
                view.SnapperContact(Point(crawl.Along - .16f, crawl.Visibility),
                    new(Sin((float)visits.Route.Yaw), -Cos((float)visits.Route.Yaw)));
                if (t > SnapperMotion.Start) Silt(crawl);
                if (t > SnapperMotion.Duration) End();
                break;
            case Encounter.Beaver:
                if (!boat.Aboard || boat.Speed > .12 || Abs(boat.Turn) > .12 || boat.Transferring) { End(); return; }
                var pose = BeaverMotion.At(t);
                body.Position = Point(pose.Along, pose.Height);
                body.Rotation = new(pose.Pitch, -(float)visits.Route.Yaw, pose.Roll);
                Animal.Beaver(pose, (float)weather.Cloud, view.Contours);
                wakes[0] = Wake(Animal, .84f, pose.Wake);
                if (t >= BeaverMotion.Impact && spray == null) Splash(Point(BeaverMotion.SplashAlong), true);
                body.Visible = t < 6.6f;
                if (t > 7) End();
                break;
            case Encounter.Otter:
                Otter(previous, t, coverage, (float)weather.Cloud);
                break;
        }
        if (visits.Kind is Encounter.Beaver or Encounter.Bears or Encounter.Humps)
            view.AnimalWakes(new(Sin((float)visits.Route.Yaw), -Cos((float)visits.Route.Yaw)), wakes);
        if (spray != null && visits.Kind == Encounter.Beaver)
            SlapSpray(spray, t - BeaverMotion.Impact);
        else if (spray != null && visits.Kind == Encounter.Eagle)
            EagleSpray(spray, t - EagleMotion.Pickup);
        else if (spray != null && visits.Kind != Encounter.Snapper)
        {
            splashAge += dt;
            for (int i = 0; i < spray.GetChildCount(); i++)
            {
                float r = splashAge * (.45f + .08f * i);
                spray.GetChild<Node3D>(i).Position = new(r * Sin(i * 2.4f), splashAge * (1.4f + i % 5 * .43f - 4.9f * splashAge), r * Cos(i * 2.4f));
            }
            spray.Visible = splashAge < .65f;
        }
    }

    private static Vector4 Wake(EncounterModel model, float scale, float strength = 1) =>
        new(model.HeadPosition.X, model.HeadPosition.Z, scale, strength);

    private static bool Near(Walker p, Vector3 v, float limit) => double.Hypot(p.X - v.X, p.Z - v.Z) < limit;

    private int skips;

    private void Sasquatch(float t, Walker player)
    {
        var origin = Point(0);
        if (t >= 3.24f || Near(player, origin, 24) || camera.Position.DistanceTo(origin) < 21)
        {
            End();
            return;
        }
        float stride = SmoothStep(1.68f, 3.14f, t);
        var at = Point(2.12f * stride, 0, -.18f * stride);
        at.Y = (float)lake.Grade(at.X, at.Z) + .08f * Sin(Pi * stride);
        Animal.Body.Position = at;
        float swing = SmoothStep(1.13f, 1.82f, t) - SmoothStep(1.82f, 2.58f, t);
        Animal.Body.Rotation = new(-.1f, -1.04f * (1 - stride) + .28f * swing, 0);
        Animal.Head(new(-.09f, -.36f * (1 - stride), 0));
        Animal.Paw(0, -.52f + 1.85f * swing);
        Animal.Paw(1, .24f - .64f * swing);
        // The leading foot clears the roots as the weight shifts to the bank.
        float reach = .53f * Cos(Pi * stride);
        Animal.Paw(2, -reach);
        Animal.Paw(3, reach);
        Animal.Step(2, Animal.FootRest(2) + Vector3.Up * (.19f * Sin(Pi * stride)));
        if (skips < 3 && t >= .34f + .61f * skips)
        {
            spray?.QueueFree();
            Splash(Point(-1 - 1.24f * skips, 0, 8 + 3.4f * skips), false);
            spray!.Scale = Vector3.One * (1.65f - skips * .18f);
            splashAge = 0;
            skips++;
        }
    }

    private void Humps(float t, Walker player)
    {
        var centre = Point(9);
        if (t > 23 || camera.Position.Y < .08f || player.Swim.Swimming || Near(player, centre, 13))
        {
            End();
            return;
        }
        float lift = SmoothStep(.25f, 2, t) - SmoothStep(4.5f, 6.35f, t);
        var at = Point(4.8f + 1.3f * t, -.87f + .68f * lift);
        Animal.Body.Position = at;
        Animal.Body.Visible = t < 6.35f;
        Animal.Body.Rotation = new(.075f * Cos(.49f * t), -(float)visits.Route.Yaw, 0);
        Animal.Head(new(.09f * Sin(2 * t), 0, 0));
        Animal.Tail(new(.09f * Sin(2 * t - 2), 0, 0));
        if (t >= 5)
            view.Swell(new(centre.X, centre.Z, (t - 5) * 4, SmoothStep(5, 6, t) * (1 - SmoothStep(21, 23, t))));
        for (int i = 0; i < 3; i++)
        {
            var crest = Point(4.8f + 1.3f * t + (1 - i) * 3);
            wakes[i] = new(crest.X, crest.Z, lift * .86f, 1);
        }
    }

    private void Shadow(float t, Walker player, Rowboat boat)
    {
        if (t >= 6 || camera.Position.Y < .12f || !boat.Aboard || boat.Transferring ||
            player.Swim.Swimming || view.Contours)
        {
            End();
            return;
        }
        float beat = 4.3f * t;
        var at = Point(2.7f * t, -.69f - .11f * Cos(t), .16f * Sin(beat));
        Animal.Body.Position = at;
        Animal.Body.Rotation = new(.02f, -(float)visits.Route.Yaw + .07f * Sin(beat), 1.32f);
        Animal.Scull(beat);
        view.Undertow(new(at.X, at.Z, Sin((float)visits.Route.Yaw), -Cos((float)visits.Route.Yaw)),
            SmoothStep(0, 1, t) * (1 - SmoothStep(5, 6, t)));
    }

    private bool muzzleWet;

    private void Moose(float t, float cloud)
    {
        var pose = MooseMotion.At(t);
        var body = Animal.Body;
        var p = Point(pose.Along);
        // Follow the grade between the shoulders and hips on the way out.
        // Keep the resting shelf pose level during feeding.
        float Bed(Vector3 at) => MooseMotion.Bed(lake, at.X, at.Z);
        float climbing = SmoothStep(14, 16, t);
        float front = Bed(Point(pose.Along - .59f)), rear = Bed(Point(pose.Along + .925f));
        float pitch = climbing * Clamp(Atan2(front - rear, 1.515f), -.16f, .33f);
        p.Y = Lerp(Bed(p), (front + rear) * .5f, climbing) + 1.22f + pose.Bob;
        body.Position = p;
        body.Rotation = new(pitch, pose.Turn - Pi / 2, pose.Roll);
        for (int i = 0; i < 4; i++)
        {
            var hip = Animal.FootRest(i);
            var step = MooseMotion.Hoof(i, t, hip.X, hip.Z);
            var plant = Point(step.Along, 0, step.Side);
            plant.Y = Bed(plant) + step.Lift;
            Animal.MooseStep(i, body.ToLocal(plant) + Vector3.Up * 1.22f, step.Lift);
        }
        var lip = Animal.Moose(pose, pitch, cloud, SmoothStep(0, .8f, Min(t, 26 - t)));
        if (muzzleWet != (lip.Y < 0))
        {
            muzzleWet = lip.Y < 0;
            view.Ripple(new(lip.X, lip.Z));
        }
    }

    private void Otter(float previous, float t, float coverage, float cloud)
    {
        if (t < 0 || t >= OtterMotion.Duration) { End(); return; }
        var pose = OtterMotion.At(t, otterBed);
        pose = pose with { Visibility = pose.Visibility * coverage, Wake = pose.Wake * coverage };
        float yaw = (float)visits.Route.Yaw;
        Animal.Body.Position = Point(pose.Along, pose.Height, pose.Side);
        Animal.Body.Rotation = new(pose.Pitch, -yaw + Pi * (1 - pose.Turn), pose.Roll);
        Animal.Otter(pose, cloud);
        var bow = Animal.Body.ToGlobal(new Vector3(0, .08f, -.24f));
        wakes[0] = new(bow.X, bow.Z, .54f, pose.Wake);
        var course = new Vector2(Sin(yaw), -Cos(yaw));
        view.AnimalWakes(pose.Wake <= 0 ? Vector2.Zero : t < OtterMotion.Impact && retreat >= 0 ? -course : course, wakes);
        if (OtterMotion.Splash(previous, t))
            Splash(Point(pose.Along + .33f, 0, pose.Side), false);
    }

    private void Splash(Vector3 at, bool slap)
    {
        view.Ripple(new(at.X, at.Z));
        if (slap) audio.Slap((at - camera.Position).Normalized().Dot(camera.Basis.X));
        spray = slap ? Particles(24, .01f, new Color("c1e6efa8")) : Particles(14, .016f, new Color("badce2"));
        spray.Position = at;
        if (slap) spray.Rotation = new(0, -(float)visits.Route.Yaw, 0);
    }

    // The feet rake forward through the surface. Most of the spray falls
    // back into the ring before the first full downstroke.
    private static void EagleSpray(Node3D group, float t)
    {
        for (int i = 0; i < group.GetChildCount(); i++)
        {
            var drop = group.GetChild<Node3D>(i);
            float dt = t - .013f * (i % 7);
            float up = .67f + (i * 5 % 9) * .115f;
            float y = dt * (up - 4.905f * dt);
            drop.Visible = y > 0;
            if (!drop.Visible) continue;
            float side = i % 2 == 0 ? -1 : 1;
            drop.Position = new(side * (.044f + (.22f + .065f * (i % 5)) * dt), y,
                -(5 * (t - dt) + (.75f + .4f * (i % 4)) * dt));
            float size = .28f + .08f * (i % 4);
            drop.Scale = new(size, size * 1.9f, size);
            drop.Rotation = new(-.83f - dt * 4.8f, 0, -side * .34f);
        }
    }

    // A short fan thrown from both edges of the blade. Release each drop
    // when it re-enters the lake, even if the camera can see below the surface.
    private static void SlapSpray(Node3D group, float t)
    {
        for (int i = 0; i < group.GetChildCount(); i++)
        {
            var drop = group.GetChild<Node3D>(i);
            float side = i % 2 == 0 ? -1 : 1;
            float up = 1.15f + (i * 7 % 13) * .14f;
            float y = t * (up - 4.9f * t);
            drop.Visible = y >= 0;
            if (!drop.Visible) continue;
            drop.Position = new(side * (.078f + t * (.42f + .075f * (i % 9))), y,
                (.11f + .72f * t) * Sin(i * 2.4f));
            float size = (.42f + .13f * (i % 4)) * (1 - .65f * SmoothStep(.05f, .3f, t));
            drop.Scale = new(size, size * (1 + 2.5f * (1 - SmoothStep(0, .19f, t))), size);
            drop.Rotation = new(0, 0, -side * .37f);
        }
    }

    private Node3D Particles(int count, float radius, Color color)
    {
        var group = new Node3D();
        scene.AddChild(group);
        var mesh = new SphereMesh
        {
            Radius = radius,
            Height = radius * 2,
            Rings = 4,
            RadialSegments = 7,
            Material = new StandardMaterial3D { AlbedoColor = color, Transparency = BaseMaterial3D.TransparencyEnum.Alpha }
        };
        for (int i = 0; i < count; i++) group.AddChild(new MeshInstance3D { Mesh = mesh, Layers = 2 });
        return group;
    }

    private void Silt(SnapperMotion crawl)
    {
        spray ??= Particles(12, .14f, new Color(.52f, .43f, .28f, .18f));
        for (int i = 0; i < 12; i++)
        {
            // Release a puff at each rear push-off and let it hang over the print.
            float cycles = crawl.Cycles(2 + i % 2);
            float f = cycles - Floor(cycles);
            float along = crawl.Along + SnapperMotion.RearPad - (f + SnapperMotion.StanceHalf) * SnapperMotion.Stride;
            float side = (i % 2 == 0 ? -1 : 1) * (.56f + .08f * Sin(i * 2));
            var cloud = spray.GetChild<Node3D>(i);
            float bed = SnapperMotion.Bed(lake, visits.Route, along, side);
            cloud.Position = Point(along + .064f * Cos(i) - .14f * f, bed + (.19f + .07f * Sin(i)) * f, side);
            float size = cycles < 1 ? 0 : Sin(Pi * Sqrt(f)) * crawl.Visibility;
            cloud.Scale = Vector3.One * Max(.001f, size);
        }
    }

    public void FloatDuck()
    {
        var body = Animal.Body;
        body.Position = Point(age * .16f, .006f + .009f * Sin(age * 2.8f));
        body.Rotation = new(.085f * Sin(age * 3), -(float)visits.Route.Yaw + .39f * Sin(age), .09f * Cos(age * 2));
    }

    public void Hold(Vector3 grip, Vector2 turn)
    {
        Animal.Body.Position = grip + Vector3.Up * .052f;
        Animal.Body.Basis = camera.Basis * new Basis(Vector3.Right, -turn.X) * new Basis(Vector3.Up, Pi + .6f + turn.Y);
    }
}
