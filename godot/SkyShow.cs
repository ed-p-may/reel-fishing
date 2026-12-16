using Godot;
using static Godot.Mathf;

// The sky and its planar reflection see the same world-space event.
internal sealed class SkyShow(Node3D scene, Camera3D camera, Lake lake, ShaderMaterial sky)
{
    private readonly SkyEvents events = new(new System.Random(), ProjectSettings.GlobalizePath("user://last-sighting.txt"));
    public bool FormationSeen { get; private set; }
    public bool Claimed { get; private set; }
    private Sighting active;
    private Vector3 radiant, across, flight, center;
    private MeshInstance3D? balloon;
    private MultiMeshInstance3D? swarm;
    private float horizon, entry, exit;

    public void Observe(System.DateTimeOffset now, SkyState state, WeatherState weather) =>
        events.Observe(now, state, weather);

    public void Frame(double dt, bool playing)
    {
        if (events.Finished) return;
        bool open = false, marsh = false;
        if (playing && events.Checking(dt))
        {
            var eye = camera.GlobalPosition;
            playing = eye.Y > 0;
            var ray = SkyRay();
            open = ray.Y is > .145f and < .95f && Clear(eye, ray);
            marsh = eye.X is > -382 and < 12 && eye.Z is > 930 and < 1040;
        }
        events.Tick(dt, playing, open, marsh);
        if (active != events.Kind)
        {
            active = events.Kind;
            Claimed = true;
            switch (active)
            {
                case Sighting.Balloon:
                    balloon = Horizon.Balloon();
                    scene.AddChild(balloon);
                    PlotFlight(camera.GlobalPosition);
                    break;
                case Sighting.Fireflies:
                    swarm = Horizon.Fireflies(lake);
                    scene.AddChild(swarm);
                    break;
                case Sighting.Triangle:
                    FormationSeen = true;
                    radiant = SkyRay();
                    across = radiant.Cross(Vector3.Up).Normalized();
                    break;
                case Sighting.Star:
                case Sighting.Shower:
                    radiant = SkyRay();
                    across = camera.Basis.X;
                    break;
                case Sighting.None:
                    sky.SetShaderParameter("formation", Vector4.Zero);
                    sky.SetShaderParameter("veil", 0f);
                    sky.SetShaderParameter("bow", 0f);
                    sky.SetShaderParameter("meteor", Vector4.Zero);
                    balloon?.QueueFree();
                    swarm?.QueueFree();
                    balloon = null;
                    swarm = null;
                    return;
            }
        }
        float strength = events.Strength;
        float age = (float)events.Age;
        switch (active)
        {
            case Sighting.Triangle:
                float slide = .21f * SmoothStep(2, 4.6f, age) - .095f;
                float climb = Max(0, age - 5.74f);
                var direction = (radiant + across * slide).Normalized()
                    .Rotated(across, 1.22f * climb * climb);
                sky.SetShaderParameter("formation", new Vector4(direction.X, direction.Y, direction.Z, strength));
                break;
            case Sighting.Aurora: sky.SetShaderParameter("veil", strength); break;
            case Sighting.Rainbow: sky.SetShaderParameter("bow", strength); break;
            case Sighting.Star:
            case Sighting.Shower:
                Streak(strength);
                break;
            case Sighting.Balloon:
                float t = age / (float)events.Duration;
                float h = Lerp(entry, exit, t) - 31;
                h = Lerp(h, horizon + 149, Sin(Pi * t)) + 4 * Sin(age * .083f);
                balloon!.Position = center + flight * (2 * t - 1) + Vector3.Up * h;
                balloon.Rotation = new(.018f * Sin(age * .15f), age * .003f, .012f * Cos(age * .13f));
                if (balloon.Transparency != 1 - strength)
                {
                    balloon.Transparency = 1 - strength;
                    foreach (MeshInstance3D part in balloon.GetChildren()) part.Transparency = 1 - strength;
                }
                break;
            case Sighting.Fireflies:
                var mat = (ShaderMaterial)swarm!.MaterialOverride;
                mat.SetShaderParameter("swarm", new Vector2(age, strength));
                break;
        }
    }

    // Only choose the upper part of the current view once. The trail remains
    // fixed against the sky when Lincoln turns or moves the boat.
    private Vector3 SkyRay() =>
        (-camera.Basis.Z + camera.Basis.Y * (.67f * Tan(DegToRad(camera.Fov) * .5f))).Normalized();

    private bool Clear(Vector3 eye, Vector3 ray)
    {
        for (float d = 8; d < 4000; d *= 1.25f)
        {
            var p = eye + ray * d;
            if (p.Y <= lake.HillHeight(p.X, p.Z)) return false;
        }
        return true;
    }

    private void Streak(float strength)
    {
        for (int i = 0; i < events.Trails.Length; i++)
        {
            float t = (float)(events.Age - events.Trails[i]);
            if (t < 0 || t >= .87f || strength == 0) continue;
            // Each great circle leads back to the same radiant.
            float a = active == Sighting.Star ? .41f : .32f + PosMod(i * 1.74f, 2.45f);
            var tangent = across * Cos(a) - across.Cross(radiant) * Sin(a);
            float angle = active == Sighting.Star ? -.125f : .04f + i % 3 * .05f;
            angle += (.245f + .024f * (i % 3)) * Min(1, t / .66f);
            var head = radiant * Cos(angle) + tangent * Sin(angle);
            var along = tangent * Cos(angle) - radiant * Sin(angle);
            float light = SmoothStep(0, .08f, t) * (1 - SmoothStep(.52f, .87f, t));
            sky.SetShaderParameter("meteor", new Vector4(head.X, head.Y, head.Z, light));
            sky.SetShaderParameter("trail", new Vector4(along.X, along.Y, along.Z, Min(.146f, t * .38f)));
            return;
        }
        sky.SetShaderParameter("meteor", Vector4.Zero);
    }

    private void PlotFlight(Vector3 eye)
    {
        var forward = (-camera.Basis.Z) with { Y = 0 };
        if (forward.LengthSquared() < .01f) forward = Vector3.Forward;
        forward = forward.Normalized();
        // Weather reports where wind comes FROM, clockwise from true north.
        float bearing = DegToRad((float)events.WindFrom + 1.2212f);
        flight = new Vector3(-Sin(bearing), 0, Cos(bearing)) * events.Drift * (float)events.Duration * .5f;
        center = (eye with { Y = 0 }) + forward * 1920;
        entry = Ridge(center - flight);
        exit = Ridge(center + flight);
        horizon = Max(Ridge(center), Max(entry, exit));

        // Project intervening terrain to the flight plane. The full envelope
        // begins and ends below the skyline, independently at each end.
        float Ridge(Vector3 point)
        {
            float y = 0;
            for (int i = 4; i <= 100; i++)
            {
                float t = i / 100f;
                var p = eye.Lerp(point, t);
                y = Max(y, eye.Y + (float)(lake.HillHeight(p.X, p.Z) - eye.Y) / t);
            }
            return y;
        }
    }
}
