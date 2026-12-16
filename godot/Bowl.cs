using Godot;
using System;

public partial class Bowl : Node3D
{
    private readonly Camera3D camera = new() { Fov = 54, Near = 0.075f, Far = 26000 };
    private readonly CanvasLayer guide = new();
    private Fishing fishing = null!;
    private Label flightGuide = null!;
    private LakeView view = null!;
    private Weather weather = null!;
    private Label conditions = null!;
    private DateTimeOffset nextFetch;
    private long lastSecond = -1;
    private Lake lake = null!;
    private System.Numerics.Vector3[] strip = null!;

    public override void _Ready()
    {
        bool headless = DisplayServer.GetName() == "headless";
        try
        {
            lake = new Lake(name => FileAccess.GetFileAsBytes("res://data/" + name));
            var terrain = new Terrain(lake);
            strip = terrain.JoinTriangles();
            AddChild(camera);
            Visit(lake.DockStart);
            using var shoreData = Shore.Open(FileAccess.GetFileAsBytes("res://data/shore.bin"));
            var shore = new Shore(shoreData, lake);
            view = new LakeView(this, camera, Relief(terrain, shore), lake, shore, shoreData);
            AddChild(guide);
            conditions = AddGuide("", 20, 15, 15);
            conditions.MouseFilter = Control.MouseFilterEnum.Stop;
            conditions.MouseDefaultCursorShape = Control.CursorShape.PointingHand;
            conditions.GuiInput += e => {
                if (fishing.Active && e is InputEventMouseButton { Pressed: true, ButtonIndex: MouseButton.Left })
                    fishing.Guide();
            };
            GetWindow().SizeChanged += ResizeHud;
            ResizeHud();
            flightGuide = AddGuide("Drag to look    WASD  Fly    Q / E  Down / up    Shift  Faster    " +
                "0  Overview    1  Dock    2  Ramp    3  Beach    B  Contours    Space  Ripple    H  Hide    Tab  Return",
                20, -56, 14);
            flightGuide.Visible = false;
            fishing = new Fishing(this, guide, camera, lake, view, shore);
            weather = new Weather(ProjectSettings.GlobalizePath("user://weather-v1.json"));
            var now = DateTimeOffset.UtcNow;
            UpdateConditions(now);
            view.Frame(0);
            GD.Print($"Terrain ready: {terrain.Indices.Count / 3} triangles, " +
                $"Eastern {Solar.LakeTime(now):s}, sun {Solar.Position(now)}");
            if (!headless)
            {
                GetTree().AutoAcceptQuit = false;
                GetWindow().CloseRequested += CloseGame;
            }
            else
            {
                fishing.CheckAudio();
                fishing.CheckGuide();
                EncounterModel.CheckRigs();
                SetProcess(false);
                GetTree().Quit();
            }
        }
        catch (Exception error)
        {
            GD.PushError(error.ToString());
            SetProcess(false);
            SetProcessInput(false);
            if (headless) GetTree().Quit(1);
            else AddChild(new Label { Text = "Cannot load Stockbridge Bowl\n" + error.Message,
                Position = new Vector2(20, 20) });
        }
    }

    private void CloseGame()
    {
        // Give the audio mixer time to retire active playbacks
        // before Godot tears down the scene and its audio server.
        GetWindow().CloseRequested -= CloseGame;
        SetProcess(false);
        SetProcessInput(false);
        fishing.StopAudio();
        var tree = GetTree();
        tree.CreateTimer(.1).Timeout += () => tree.Quit();
    }

    private static ArrayMesh Relief(Terrain terrain, Shore shore)
    {
        var points = new Vector3[terrain.Points.Count];
        var normals = new Vector3[points.Length];
        for (int i = 0; i < points.Length; i++)
        {
            var p = terrain.Points[i];
            var n = terrain.Normals[i];
            points[i] = new(p.X, p.Y, p.Z);
            normals[i] = new(n.X, n.Y, n.Z);
        }
        using var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        var colors = new Color[points.Length];
        var cover = new Vector2[points.Length];
        for (int i = 0; i < points.Length; i++)
        {
            int k = 8 * i;
            var s = shore.Surface;
            if (k < s.Length)
            {
                colors[i] = new(s[k] / 255f, s[k+1] / 255f, s[k+2] / 255f, s[k+3] / 255f);
                cover[i] = new(s[k+4] / 255f - s[k+5] / 255f, s[k+6] / 85f - 1);
            }
            else
            {
                colors[i] = new(.12f, .17f, .066f, 1);
                cover[i] = new(.7f, -1);
            }
        }
        arrays[(int)Mesh.ArrayType.Color] = colors;
        arrays[(int)Mesh.ArrayType.TexUV] = cover;
        arrays[(int)Mesh.ArrayType.Vertex] = points;
        arrays[(int)Mesh.ArrayType.Normal] = normals;
        arrays[(int)Mesh.ArrayType.Index] = terrain.Indices.ToArray();
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays);
        return mesh;
    }

    private void ResizeHud()
    {
        var window = GetWindow();
        int width = Mathf.Clamp((int)(720f * window.Size.X / Math.Max(1, window.Size.Y)), 820, 1280);
        conditions.AddThemeFontSizeOverride("font_size", width < 1070 ? 13 : 15);
        if (window.ContentScaleSize.X != width) window.ContentScaleSize = new(width, 720);
    }

    private void UpdateConditions(DateTimeOffset now)
    {
        lastSecond = now.ToUnixTimeSeconds();
        var reading = weather.At(now);
        var sky = Solar.At(now);
        fishing.Conditions(now, reading, sky);
        view.Conditions(sky, reading, Solar.LakeTime(now).Month);
        view.Sights.Observe(now, sky, reading);
        string detail = reading.Temp.HasValue ? $"   {reading.Temp}°F    Wind {reading.Wind} mph" : "";
        conditions.Text = $"Stockbridge Bowl     {Solar.Clock(now)} ET\n{reading.Summary}{detail}   ·   {reading.Status}";
    }

    private Label AddGuide(string text, int x, int y, int size)
    {
        var label = new Label { Text = text };
        label.AddThemeFontSizeOverride("font_size", size);
        label.AddThemeStyleboxOverride("normal", new StyleBoxFlat {
            BgColor = new Color("122729d9"), ContentMarginLeft = 14, ContentMarginRight = 14,
            ContentMarginTop = 7, ContentMarginBottom = 7 });
        guide.AddChild(label);
        if (y < 0) label.SetAnchorsPreset(Control.LayoutPreset.BottomLeft);
        label.Position = new Vector2(x, y < 0 ? GetViewport().GetVisibleRect().Size.Y + y : y);
        return label;
    }

    private void Overview()
    {
        camera.Position = new(-1600, 1500, 850);
        camera.LookAt(new(-50, -10, 0));
    }

    private void Visit((double X, double Z, double Yaw, double Feet) start)
    {
        camera.Position = new((float)start.X, (float)start.Feet + 1.65f, (float)start.Z);
        camera.Rotation = new(-0.16f, -(float)start.Yaw, 0);
    }

    public override void _Input(InputEvent input)
    {
        if (fishing.Active && fishing.Inspecting)
        {
            fishing.InputEvent(input);
            return;
        }
        if (input is InputEventKey { Pressed: true, Echo: false } global)
        {
            switch (global.Keycode)
            {
                case Key.Tab:
                    fishing.ToggleMode();
                    flightGuide.Visible = !fishing.Active;
                    return;
                case Key.B: view.ToggleContours(); return;
                case Key.H:
                    fishing.CancelPointer();
                    guide.Visible = !guide.Visible;
                    return;
                case Key.Escape when !guide.Visible:
                    guide.Visible = true;
                    return;
            }
        }
        if (fishing.Active)
        {
            fishing.InputEvent(input);
            return;
        }
        if (input is InputEventKey { Pressed: true, Echo: false } key)
        {
            switch (key.Keycode)
            {
                case Key.Key0: Overview(); break;
                case Key.Key1: Visit(lake.DockStart); break;
                case Key.Key2: Visit(lake.RampStart); break;
                case Key.Key3: Visit(lake.BeachStart); break;
                case Key.Space: view.Splash(); break;
                case Key.Escape: CloseGame(); break;
            }
        }
        if (input is InputEventMouseMotion motion && motion.ButtonMask.HasFlag(MouseButtonMask.Left))
        {
            var r = camera.Rotation;
            camera.Rotation = new(Mathf.Clamp(r.X - motion.Relative.Y * 0.004f, -1.56f, 1.56f),
                r.Y - motion.Relative.X * 0.004f, 0);
        }
        if (input is InputEventMouseButton { Pressed: true } button &&
            button.ButtonIndex is MouseButton.WheelUp or MouseButton.WheelDown)
            Fly(-camera.Basis.Z * (button.ButtonIndex == MouseButton.WheelUp ? 1 : -1) * button.Factor * 0.12f);
    }

    private static int Axis(Key positive, Key negative) =>
        (Input.IsKeyPressed(positive) ? 1 : 0) - (Input.IsKeyPressed(negative) ? 1 : 0);

    public override void _Process(double delta)
    {
        conditions.Visible = !fishing.Inspecting;
        if (fishing.Paused || fishing.Away) return;
        var now = DateTimeOffset.UtcNow;
        if (now >= nextFetch || nextFetch - now > TimeSpan.FromMinutes(15))
        {
            nextFetch = now.AddMinutes(15);
            _ = weather.RefreshAsync();
        }
        if (now.ToUnixTimeSeconds() != lastSecond) UpdateConditions(now);
        if (fishing.Active) fishing.Frame(delta);
        else FlyFrame(delta);
        fishing.Scenery(delta);
        view.Sights.Frame(delta, !fishing.EncounterSeen && fishing.Active && !fishing.Inspecting);
        view.Frame(delta);
    }

    private void FlyFrame(double delta)
    {
        var direction = camera.Basis * new Vector3(Axis(Key.D, Key.A), 0, Axis(Key.S, Key.W))
            + Vector3.Up * Axis(Key.E, Key.Q);
        if (direction != Vector3.Zero)
            Fly(direction.Normalized() * (float)delta * (Input.IsKeyPressed(Key.Shift) ? 5 : 1));
    }

    private void Fly(Vector3 movement)
    {
        var p = camera.Position;
        float clearance = p.Y - (float)Terrain.Floor(lake, strip, p.X, p.Z);
        float speed = Mathf.Clamp(clearance * 0.7f, 6, 950);
        p += movement * speed;
        p.X = Mathf.Clamp(p.X, -7900, 7900);
        p.Z = Mathf.Clamp(p.Z, -7900, 7900);
        p.Y = Mathf.Clamp(p.Y, (float)Terrain.Floor(lake, strip, p.X, p.Z) + 0.8f, 5000);
        camera.Position = p;
    }
}
