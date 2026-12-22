using Godot;
using System;

// Layer 1 is shared by the main and mirror cameras. The surface, precipitation
// and underwater depth pass live on layer 2 and never render into the mirror.
public sealed class LakeView
{
    private readonly Camera3D camera;
    private readonly WaterMaps maps;
    private readonly Flora flora;
    internal WaterMaps Maps => maps;
    internal SkyShow Sights { get; }
    private readonly SubViewport mirror = new() {
        Disable3D = false, RenderTargetUpdateMode = SubViewport.UpdateMode.Always
    };
    private readonly Camera3D reflected = new() { CullMask = 1 };
    private readonly MeshInstance3D surface, dive, shower;
    private readonly ShaderMaterial ground = Material("Relief"), sky = Material("Sky"),
        water = Material("Water"), below = Material("Dive"), drops = Material("Shower");
    private readonly ShaderMaterial[] lighting;
    private readonly Shoreline shore;
    internal DiveShed Shed => shore.Shed;
    private readonly HiddenPlaces places;
    private int month;
    private DiveWorld? world;
    private Walker diver = null!;
    private MeshInstance3D patch = null!;
    private readonly Vector4[] strokes = new Vector4[16];
    private int ring;
    private double lastStroke = -1;
    private bool raining, contours;
    private double time, age = 99;

    public LakeView(Node3D scene, Camera3D camera, ArrayMesh terrain, Lake lake, Shore paint, System.IO.BinaryReader data)
    {
        this.camera = camera;
        Sights = new SkyShow(scene, camera, lake, sky);
        maps = new WaterMaps(lake);
        flora = new Flora(lake, maps);
        shore = new Shoreline(scene, lake, paint, ground, data);
        places = new HiddenPlaces(scene, lake);
        lighting = [ground, sky, water, below, .. shore.Materials];
        void Add(Mesh mesh, ShaderMaterial shader, uint layer, out MeshInstance3D node)
        {
            node = new MeshInstance3D { Mesh = mesh, MaterialOverride = shader, Layers = layer,
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
            scene.AddChild(node);
        }
        Add(terrain, ground, 1, out _);
        Add(new SphereMesh { Radius = 13000, Height = 26000 }, sky, 1, out _);
        var size = new Vector2(WaterMaps.Width, WaterMaps.Length);
        ground.SetShaderParameter("halfLake", size / 2);
        // The outside row spans the lake. Inside it Water.gdshader keeps a
        // 37.5 cm grid snapped to world coordinates around the camera.
        water.SetShaderParameter("halfLake", size / 2);
        Add(new PlaneMesh { Size = size, SubdivideWidth = 191, SubdivideDepth = 191 }, water, 2, out surface);
        surface.ExtraCullMargin = .2f;
        Add(new QuadMesh { Size = new Vector2(2, 2) }, below, 2, out dive);
        dive.ExtraCullMargin = 16384;
        dive.Visible = false;
        below.RenderPriority = 100;
        Add(ShowerMesh(), drops, 2, out shower);
        drops.RenderPriority = 1;
        shower.Visible = false;

        var grid = Texture(maps.DepthPixels(), WaterMaps.DepthSize, Image.Format.Rg8);
        ground.SetShaderParameter("bathy", grid);
        var noise = NoiseTile();
        ground.SetShaderParameter("noise_map", noise);
        below.SetShaderParameter("noise_map", noise);
        water.SetShaderParameter("bathy", grid);
        water.SetShaderParameter("launch", new Vector4(-489, -728.4f, Mathf.Sin(1.855f), Mathf.Cos(1.855f)));
        water.SetShaderParameter("mouthA", new Vector3(580, -92, 1));
        water.SetShaderParameter("mouthB", new Vector3(-315, -905, .5f));

        var viewport = scene.GetViewport();
        void Resize()
        {
            var logical = viewport.GetVisibleRect().Size;
            Vector2 window = scene.GetWindow().Size;
            if (logical.X <= 0 || logical.Y <= 0 || window.X <= 0 || window.Y <= 0) return;
            float scale = Mathf.Min(window.X / logical.X, window.Y / logical.Y);
            mirror.Size = (Vector2I)(logical * Mathf.Min(.72f * scale, 1100 / logical.X));
        }
        Resize();
        viewport.SizeChanged += Resize;
        scene.TreeExiting += () => viewport.SizeChanged -= Resize;
        mirror.World3D = viewport.World3D;
        scene.AddChild(mirror);
        mirror.AddChild(reflected);
        reflected.SetPerspective(camera.Fov, camera.Near, camera.Far);
        reflected.Current = true;
        water.SetShaderParameter("mirror", mirror.GetTexture());
    }

    private static ShaderMaterial Material(string name) => new() {
        Shader = GD.Load<Shader>($"res://{name}.gdshader")
            ?? throw new InvalidOperationException($"Missing {name} shader.")
    };

    private static ImageTexture Texture(byte[] data, int size, Image.Format format)
    {
        using var image = Image.CreateFromData(size, size, false, format, data);
        return ImageTexture.CreateFromImage(image);
    }

    // Smooth value noise that repeats after 64 cells. The lakebed and dive pass layer it many
    // times per pixel, so sampling a tile is far cheaper than hashing each cell.
    private static ImageTexture NoiseTile()
    {
        const int cells = 64, steps = 8, size = cells * steps;
        var random = new Random(733);
        var lattice = new byte[cells * cells * 4];
        random.NextBytes(lattice);
        var pixels = new byte[size * size * 4];
        for (int y = 0; y < size; y++)
        for (int x = 0; x < size; x++)
        {
            int i = x / steps, j = y / steps;
            float u = Mathf.SmoothStep(0, 1, x % steps / (float)steps), v = Mathf.SmoothStep(0, 1, y % steps / (float)steps);
            for (int k = 0; k < 4; k++)
            {
                float At(int a, int b) => lattice[4 * (b % cells * cells + a % cells) + k];
                pixels[4 * (y * size + x) + k] = (byte)(Mathf.Lerp(Mathf.Lerp(At(i, j), At(i + 1, j), u),
                    Mathf.Lerp(At(i, j + 1), At(i + 1, j + 1), u), v) + .5f);
            }
        }
        using var image = Image.CreateFromData(size, size, false, Image.Format.Rgba8, pixels);
        image.GenerateMipmaps();
        return ImageTexture.CreateFromImage(image);
    }

    private static ArrayMesh ShowerMesh()
    {
        var random = new Random(487);
        float Coord() => random.NextSingle() * 26 - 13;
        var vertices = new Vector3[2460 * 2];
        for (int i = 0; i < vertices.Length; i += 2)
            vertices[i] = vertices[i + 1] = new Vector3(Coord(), Coord(), Coord());
        using var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        arrays[(int)Mesh.ArrayType.Vertex] = vertices;
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Lines, arrays);
        return mesh;
    }

    public void Conditions(SkyState state, WeatherState weather, int easternMonth)
    {
        if (month != easternMonth)
        {
            month = easternMonth;
            water.SetShaderParameter("growth", Texture(maps.GrowthPixels(month), WaterMaps.GrowthSize, Image.Format.R8));
            ground.SetShaderParameter("floor_map", Texture(flora.GroundPixels(month), Flora.GroundSize, Image.Format.Rgba8));
        }
        static Vector3 Direction(SkyVector v) => new((float)v.X, (float)v.Y, (float)v.Z);
        float altitude = (float)state.Sun.Altitude;
        places.Season(month, altitude);
        float wind = Mathf.Clamp(.18f + (float)weather.Wind / 9, .18f, 2.2f);
        foreach (var material in lighting)
        {
            material.SetShaderParameter("sun", Direction(state.Sun.Direction));
            material.SetShaderParameter("moon", Direction(state.Moon.Direction));
            material.SetShaderParameter("sunlight", Mathf.SmoothStep(0, .065f, altitude));
            material.SetShaderParameter("moonlight", (float)state.MoonStrength * Mathf.SmoothStep(0, .12f, -altitude));
            material.SetShaderParameter("day", Mathf.Clamp((altitude + .145f) / .24f, 0, 1));
            material.SetShaderParameter("dusk", Mathf.Clamp(1 - Mathf.Abs(altitude) * 2.65f, 0, 1));
            material.SetShaderParameter("cloud", (float)weather.Cloud);
            material.SetShaderParameter("rain", weather.Rain ? 1f : 0f);
            material.SetShaderParameter("wind", wind);
        }
        sky.SetShaderParameter("sunRadius", (float)state.Sun.Radius);
        sky.SetShaderParameter("moonRadius", (float)state.Moon.Radius);
        sky.SetShaderParameter("moonSun", Direction(state.MoonLight));
        sky.SetShaderParameter("fraction", (float)state.MoonFraction);
        sky.SetShaderParameter("starsRotation", new Basis(Direction(state.StarPole).Normalized(), (float)state.Sidereal));
        shore.Conditions(month, weather.Fog);
        ground.SetShaderParameter("season", month);
        ground.SetShaderParameter("foggy", weather.Fog);
        float runoff = (float)WaterMaps.Runoff(weather.Today, weather.Rate, weather.Temps, weather.Precip);
        water.SetShaderParameter("runoff", runoff);
        below.SetShaderParameter("runoff", runoff);
        raining = weather.Rain || weather.Snow;
        drops.SetShaderParameter("wind", wind);
        drops.SetShaderParameter("snow", weather.Snow);
    }

    public bool Contours => contours;

    public void ToggleContours()
    {
        contours = !contours;
        ground.SetShaderParameter("topo", contours);
        water.SetShaderParameter("topo", contours);
    }

    public void Splash()
    {
        var p = camera.Position - camera.Basis.Z * 4;
        Splash(new(p.X, p.Z));
    }

    public void Wake(Rowing rowing)
    {
        var boat = rowing.Boat;
        var origin = rowing.Hull.Position;
        water.SetShaderParameter("hull", new Vector3(origin.X, origin.Z, Mathf.Min(1, (float)boat.Speed / 5)));
        water.SetShaderParameter("dimensions", new Vector2((float)boat.Spec.Length, (float)boat.Spec.Beam * .42f));
        water.SetShaderParameter("prop_wash", Mathf.Clamp(((float)boat.Speed / 5 - 1) / 2.7f, 0, 1));
        water.SetShaderParameter("course", new Vector2((float)Math.Sin(boat.Yaw), -(float)Math.Cos(boat.Yaw)));
        water.SetShaderParameter("wash_left", rowing.Wash[0]);
        water.SetShaderParameter("wash_right", rowing.Wash[1]);
    }

    public void LineWake(Casting cast, System.Numerics.Vector3? entry)
    {
        if (entry is not { } p || contours)
        {
            water.SetShaderParameter("lineEntry", Vector3.Zero);
            return;
        }
        water.SetShaderParameter("lineEntry", new Vector3(p.X, p.Z, cast.State == CastState.Bite ? 1.47f : cast.Taut ? 1.27f : cast.Reel ? .53f : .18f));
        water.SetShaderParameter("heading", new Vector2((float)Math.Sin(cast.Yaw), -(float)Math.Cos(cast.Yaw)));
        if (cast.Taut && cast.Depth < 3.7 && age >= .42)
            Splash(new((float)cast.Point.X, (float)cast.Point.Z), 1.12f);
        else if (cast.Reel && cast.Depth < .16 && age >= .38)
            Splash(new((float)cast.Point.X, (float)cast.Point.Z), .2f);
    }

    public void SetDiver(Node3D scene, Lake lake, Walker player, Specimens models)
    {
        diver = player;
        world = new DiveWorld(scene, lake, player, maps, flora, models);
        patch = new MeshInstance3D {
            Mesh = new PlaneMesh { Size = new(8, 8), SubdivideWidth = 127, SubdivideDepth = 127 },
            MaterialOverride = water, Layers = 2, Visible = false, ExtraCullMargin = .25f,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
        patch.SetInstanceShaderParameter("fine", true);
        scene.AddChild(patch);
        Rehearse(scene, world.Samples());
    }

    // Draw each underwater material once in a hidden thumbnail while the lake loads.
    // Otherwise the first dive waits for Metal to compile them.
    private void Rehearse(Node3D scene, Node3D samples)
    {
        var stage = new SubViewport { Size = new(64, 64), OwnWorld3D = true, Msaa3D = scene.GetViewport().Msaa3D,
            RenderTargetUpdateMode = SubViewport.UpdateMode.Always };
        stage.AddChild(new Camera3D { CullMask = 3, Position = new(0, -.5f, 1.6f), Current = true });
        stage.AddChild(new WorldEnvironment { Environment = new() });
        stage.AddChild(new DirectionalLight3D { ShadowEnabled = true, DirectionalShadowMaxDistance = 28, RotationDegrees = new(-60, 20, 0) });
        stage.AddChild(samples);
        stage.AddChild(new MeshInstance3D { Mesh = dive.Mesh, MaterialOverride = below, Layers = 2, ExtraCullMargin = 16384 });
        scene.AddChild(stage);
        int frames = 0;
        void Step()
        {
            if (++frames < 8) return;
            scene.GetTree().ProcessFrame -= Step;
            stage.QueueFree();
        }
        scene.GetTree().ProcessFrame += Step;
    }

    public void Stroke(Vector3[] points, bool active)
    {
        var swim = diver.Swim;
        if (!active || !swim.Swimming || swim.Depth > .8 || time - lastStroke < .09) return;
        lastStroke = time;
        foreach (var point in points)
        {
            float strength = (1 - Mathf.SmoothStep(.03f, .54f, Mathf.Abs(point.Y))) * (.35f + .65f * (float)swim.Effort);
            if (strength < .02f) continue;
            strokes[ring++ % strokes.Length] = new(point.X, point.Z, (float)time, strength);
        }
        water.SetShaderParameter("strokes", strokes);
    }

    internal void SnapperContact(Vector3 contact, Vector2 forward)
    {
        world?.PressPlants(contact);
        ground.SetShaderParameter("snapper", new Vector4(contact.X, contact.Z,
            forward.X * contact.Y, forward.Y * contact.Y));
    }

    internal void PrintAt(Vector4 pose) => ground.SetShaderParameter("footprint", pose);
    internal void Swell(Vector4 wave) => water.SetShaderParameter("swell", wave);
    internal void Undertow(Vector4 course, float strength)
    {
        water.SetShaderParameter("passing_body", course);
        water.SetShaderParameter("passing_strength", strength);
    }

    internal void AnimalWakes(Vector2 course,Vector4[] wakes)
    {
        water.SetShaderParameter("animal_course",course);
        water.SetShaderParameter("animal_wakes",wakes);
    }

    internal void OtterContact(Vector3 contact) => water.SetShaderParameter("otter_contact", contact);

    // The fine stroke patch exists only around a swimmer. Keep this ring
    // independent of both that patch and the cast's hit position.
    internal void Ripple(Vector2 point) =>
        water.SetShaderParameter("wildlife_ring", new Vector3(point.X, point.Y, (float)time));

    public void Splash(Vector2 point, float strength = 1)
    {
        water.SetShaderParameter("hit", point);
        water.SetShaderParameter("impact", strength);
        age = 0;
    }

    public void Frame(double delta)
    {
        time += delta;
        age += delta;
        var p = camera.GlobalPosition;
        bool wet = WaterMaps.Submerged(p.X, p.Y, p.Z);
        ground.SetShaderParameter("time", (float)time);
        shore.Frame(p, wet, (float)time);
        places.Frame(p);
        world?.Frame(p, wet, month, (float)delta);
        if (world != null)
        {
            bool local = !wet && diver.Swim.Swimming && diver.Swim.Depth < .95;
            patch.Visible = local;
            if (local) patch.Position = new((float)diver.X, 0, (float)diver.Z);
            water.SetShaderParameter("swimmer", new Vector3((float)diver.X, (float)diver.Z, local ? 1 : 0));
        }
        if (wet != dive.Visible)
        {
            dive.Visible = wet;
            surface.Visible = !wet;
            mirror.RenderTargetUpdateMode = wet ? SubViewport.UpdateMode.Disabled : SubViewport.UpdateMode.Always;
        }
        shower.Visible = raining && !wet;
        if (shower.Visible)
        {
            shower.Position = p;
            drops.SetShaderParameter("time", (float)time);
        }
        if (wet)
        {
            below.SetShaderParameter("time", (float)time);
            below.SetShaderParameter("silt", (float)maps.Turbidity(p.X, p.Z, month));
            return;
        }
        // The normal near plane cuts a dry band through the lake just before
        // immersion. Keep even the closest visible sheet in front of it.
        float near = Mathf.Clamp(Mathf.Abs(p.Y) * .4f, .002f, .075f);
        if (camera.Near != near) camera.Near = reflected.Near = near;
        float sheet = p.Y >= 0 ? Mathf.Min(0, p.Y - .005f) : 0;
        surface.Position = new(0, sheet, 0);
        if (reflected.Fov != camera.Fov) reflected.Fov = camera.Fov;
        reflected.Position = new(p.X, 2 * sheet - p.Y, p.Z);
        var forward = -camera.GlobalBasis.Z;
        reflected.LookAt(reflected.Position + new Vector3(forward.X, -forward.Y, forward.Z), Vector3.Down);
        water.SetShaderParameter("age", (float)age);
        water.SetShaderParameter("time", (float)time);
        sky.SetShaderParameter("time", (float)time);
    }
}
