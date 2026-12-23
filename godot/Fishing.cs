using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

public sealed partial class Fishing
{
    private readonly Camera3D camera;
    private readonly Lake lake;
    private readonly LakeView view;
    private readonly Walker player;
    private readonly Rowboat boat;
    private readonly Rowing rowing;
    private readonly Button board;
    private float craftView;
    private readonly Angler angler;
    private readonly Casting cast;
    private readonly LakeAudio audio;
    private readonly Visitors visitors;
    private readonly Wildlife wildlife;
    private readonly EncounterShow encounters;
    private bool sharkSeen;
    private WeatherState? visitorWeather;
    private double altitude;
    private readonly HashSet<Key> held = new();
    private readonly DirectionalLight3D sun = new() { ShadowEnabled = true, DirectionalShadowMaxDistance = 28 };
    private readonly Godot.Environment ambient = new() {
        AmbientLightSource = Godot.Environment.AmbientSource.Color, AmbientLightColor = new Color("d6e5f5") };
    private readonly Control panel = new();
    private Button audioButton = null!;
    private readonly Button prompt;
    private readonly Label tackle;
    private readonly ProgressBar power;
    private readonly Node3D scene;
    private readonly CanvasLayer guide;
    private readonly Specimens models;
    private readonly Population population;
    private EcologyConditions? conditions;
    private readonly CatchBook book = new(ProjectSettings.GlobalizePath("user://catches.json"));
    private readonly CatchLog log;
    private readonly Button release, choose;
    private readonly Label caption, keys, warning;
    private readonly CastProfile profile = new() { Visible = false, MouseFilter = Control.MouseFilterEnum.Ignore };
    private readonly StyleBoxFlat meter = new() { BgColor = new Color("ffd388") };
    private string message = "";
    private Landing? landing;
    private Node3D? jaw;
    private FishMotion? fishMotion;
    private MeshInstance3D[] fishParts = [];
    internal bool SkyAvailable => Active && !Inspecting && !EncounterSeen && !wildlife.Visited && !sharkSeen && cast.State == CastState.Idle;
    internal bool EncounterSeen { get; private set; }
    public bool Inspecting => inspectingDuck || landing != null || Paused;
    private float pitch = .15f, zoom = 3.32f, orbit, viewLift, castView, time, lastForward = -1, notice;
    private bool away, jog, right, pointer;
    public bool Away => away;
    public bool Active => panel.Visible;

    public Fishing(Node3D scene, CanvasLayer guide, Camera3D camera, Lake lake, LakeView view, Shore shore)
    {
        this.scene = scene;
        this.guide = guide;
        this.camera = camera;
        this.lake = lake;
        this.view = view;
        scene.AddChild(new WorldEnvironment { Environment = ambient });
        scene.AddChild(sun);
        Pier.Build(scene, lake);
        models = new Specimens(scene);
        angler = new Angler(scene, view, models);
        population = new Population(lake);
        cast = new Casting(lake, population);
        player = new Walker(lake, cast, shore);
        boat = new Rowboat(lake, cast, player);
        rowing = new Rowing(scene, boat);
        audio = new LakeAudio(scene);
        visitors = new Visitors(scene);
        encounters = new EncounterShow(scene, lake, view, audio, camera);
        wildlife = new Wildlife(scene, lake, view);
        player.Step += (board, speed) => {
            if (player.Swim.Water > 0) audio.SwimCue("wade");
            else audio.Step(board, speed);
        };
        view.SetDiver(scene, lake, player, models);
        cast.Cue += audio.Cue;
        cast.Cue += Transition;
        guide.AddChild(panel);
        panel.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.FullRect);
        panel.MouseFilter = Control.MouseFilterEnum.Ignore;
        choose = ButtonAt("", Control.LayoutPreset.BottomRight, -268, -124, 244);
        choose.Pressed += TackleBox;
        Place(profile, Control.LayoutPreset.TopLeft, 20, 77, 330, 190);
        prompt = ButtonAt("", Control.LayoutPreset.CenterBottom, -145, -73, 290);
        board = ButtonAt("", Control.LayoutPreset.CenterBottom, -112, -122, 224);
        board.Pressed += Transfer;
        prompt.ButtonDown += () => { pointer = true; Press(); };
        prompt.ButtonUp += () => { if (pointer) Release(); pointer = false; };
        power = new ProgressBar { ShowPercentage = false, MouseFilter = Control.MouseFilterEnum.Ignore };
        Place(power, Control.LayoutPreset.CenterBottom, -136, -30, 272, 6);
        power.AddThemeStyleboxOverride("fill", meter);
        tackle = new Label { HorizontalAlignment = HorizontalAlignment.Right };
        Place(tackle, Control.LayoutPreset.BottomRight, -305, -184, 280, 56);
        keys = new Label();
        Place(keys, Control.LayoutPreset.BottomLeft, 24, -85, 340, 60);
        release = ButtonAt("Release fish   E", Control.LayoutPreset.BottomRight, -224, -72, 200);
        release.Pressed += () => landing?.Release();
        caption = new Label();
        Place(caption, Control.LayoutPreset.BottomLeft, 26, -89, 520, 72);
        warning = new Label { HorizontalAlignment = HorizontalAlignment.Center, AutowrapMode = TextServer.AutowrapMode.WordSmart };
        Place(warning, Control.LayoutPreset.CenterTop, -340, 66, 680, 65);
        foreach (var label in new[] { keys, tackle, caption, warning })
        {
            label.AddThemeFontSizeOverride("font_size", 14);
            label.AddThemeConstantOverride("outline_size", 5);
            label.AddThemeColorOverride("font_outline_color", new Color("10201ecd"));
        }
        caption.AddThemeFontSizeOverride("font_size", 20);
        SetupDiveHud();
        SetupGreatWhite();
        SetUpDesk();
        log = new CatchLog(panel, book, models);
        scene.GetWindow().FocusExited += () => { away = true; Interrupt(); };
        scene.GetWindow().FocusEntered += () => away = false;
        Frame(0);
    }

    private void Place(Control item, Control.LayoutPreset anchor, float x, float y, float width, float height)
    {
        panel.AddChild(item);
        item.SetAnchorsPreset(anchor);
        item.OffsetLeft = x;
        item.OffsetRight = x + width;
        item.OffsetTop = y;
        item.OffsetBottom = y + height;
    }

    private Button ButtonAt(string title, Control.LayoutPreset anchor, float x, float y, float width)
    {
        var button = new Button { Text = title, FocusMode = Control.FocusModeEnum.None };
        Place(button, anchor, x, y, width, 40);
        foreach (var state in new[] { "normal", "hover", "pressed" })
        {
            var style = new StyleBoxFlat { BgColor = new Color(state == "normal" ? "122729e3" : "285151f8") };
            style.SetCornerRadiusAll(20);
            button.AddThemeStyleboxOverride(state, style);
        }
        button.AddThemeFontSizeOverride("font_size", 15);
        return button;
    }

    public void StopAudio() => audio.Enabled = false;

    public void CheckAudio()
    {
        audio.Enabled = true;
        if (!audio.Enabled) throw new InvalidOperationException("Cannot load the sound bank");
        audio.Enabled = false;
        GD.Print("Sound bank ready");
    }

    public void CancelPointer()
    {
        if (pointer) Interrupt();
    }

    private void ToggleAudio()
    {
        audio.Enabled = !audio.Enabled;
        audioButton.Text = audio.Enabled ? "Sound on   N" : "Sound off   N";
    }

    public void Conditions(DateTimeOffset now, WeatherState weather, SkyState sky)
    {
        clock = Solar.Clock(now);
        conditions = EcologyConditions.At(now, weather, sky);
        int month = conditions.Value.Month;
        float cloud = (float)weather.Cloud;
        visitorWeather = weather;
        altitude = sky.Sun.Altitude;
        visitors.Conditions(month, altitude, weather);
        angler.Dress(month);
        rowing.Rain(weather.Rain);
        float day = SmoothStep(-.145f, .1f, (float)sky.Sun.Altitude);
        angler.Conditions(day, cloud);
        var d = day > .5f ? sky.Sun.Direction : sky.Moon.Direction;
        sun.LookAt(-new Vector3((float)d.X, Max(.12f, (float)d.Y), (float)d.Z));
        sun.LightColor = new Color("a4bce5").Lerp(new Color("ffeacb"), day);
        sun.LightEnergy = Lerp(.18f, 1.65f - .98f * cloud, day);
        ambient.AmbientLightEnergy = Lerp(.16f, .71f, day);
    }

    private void OpenLog()
    {
        if (landing != null) return;
        Interrupt();
        guide.Visible = true;
        log.Show();
    }

    private const string KitFile = "user://scuba-found";
    private bool foundKit = Godot.FileAccess.FileExists(KitFile);
    private readonly ShedDoor door = new();
    private bool AtKit => !foundKit && !boat.Aboard && Shore.AtDiveShed(player.X, player.Z);
    private bool CanChangeKit => cast.State == CastState.Idle && !boat.Transferring &&
        (boat.Aboard ? boat.Speed < .025 && boat.Turn == 0 : player.Swim.Water == 0);

    private void ChangeKit()
    {
        if (!CanChangeKit || (!foundKit && !(AtKit && door.Open))) return;
        if (!foundKit)
        {
            foundKit = true;
            view.Shed.Show(door.Progress, foundKit);
            using var marker = Godot.FileAccess.Open(KitFile, Godot.FileAccess.ModeFlags.Write);
            if (marker == null)
            {
                message = "Scuba kit available this session only";
                notice = 4;
            }
        }
        player.Swim.Scuba = !player.Swim.Scuba;
        StopInput();
    }

    private void Transfer()
    {
        if (landing != null || boat.Transferring) return;
        if (AtKit && CanChangeKit)
        {
            if (door.Open) ChangeKit();
            else door.Push();
            return;
        }
        if (player.Finds.Open(player))
        {
            message = "Treasure found!";
            notice = 2;
            audio.Cue("return");
            return;
        }
        message = boat.Transfer();
        notice = message.Length > 0 ? 1.6f : 0;
        if (boat.Transferring) StopInput();
    }

    private void Transition(string cue)
    {
        if (cue is "splash" or "bite") view.Splash(new((float)cast.Point.X, (float)cast.Point.Z));
        if (cue is "land" or "snap" or "lost" or "miss")
        {
            notice = 1.8f;
            message = cue switch { "snap" => "Line broke", "lost" => "Fish got away",
                "miss" => "Missed the bite", _ => "Aim over open water" };
        }
        if (cue == "hook")
        {
            var f = cast.Hooked!;
            jaw = models.Model(f.Id, f.Length, true, f.Pattern);
            scene.AddChild(jaw);
            fishMotion = FishMotion.Active(f.Id) ? new FishMotion(f) : null;
            var parts = new List<MeshInstance3D>();
            foreach (MeshInstance3D part in jaw.GetChild(0).GetChildren())
                if (part.MaterialOverride is ShaderMaterial) parts.Add(part);
            fishParts = parts.ToArray();
        }
        if (cue != "catch") return;
        StopInput();
        guide.Visible = true;
        var fish = cast.Hooked!;
        var now = DateTimeOffset.UtcNow;
        string name = CatchRecord.Species[fish.Id];
        book.Land(new(name, fish.Length, Casting.Lures[cast.Lure], cast.StrikeMove, cast.StrikeDepth,
            FormattableString.Invariant($"{Solar.LakeTime(now):M/d/yyyy} · {Solar.Clock(now)}"), fish.Pattern));
        caption.Text = $"{name}\n{fish.Length:0.0}″ long    ·    {Specimens.Girth(fish.Id, fish.Length):0.0}″ estimated girth";
        landing = new Landing(lake, cast, player, jaw!, boat.Aboard ? boat : null) { Motion = fishMotion };
    }

    // A change of activity leaves the lake audible. Only interruptions
    // that suspend or relocate the listener should stop every voice.
    private void StopInput()
    {
        held.Clear();
        lifting = right = pointer = jog = false;
        lastForward = -1;
        player.Stop();
        boat.Stop();
    }

    private void Interrupt()
    {
        StopInput();
        audio.Silence();
    }

    public void ToggleMode()
    {
        Interrupt();
        cast.Reset();
        wildlife.Interrupt();
        encounters.End();
        panel.Visible = !panel.Visible;
        if (Active) Frame(0);
        else
        {
            angler.Visible = true;
            camera.Fov = 54;
        }
    }

    private void Press()
    {
        notice = 0;
        if (player.Swim.Swimming) { if (pointer) ToggleView(); return; }
        if (!player.Swim.Scuba && !boat.Transferring && player.Resting == 0) cast.Press();
    }

    private void Release() => cast.Release(player.X, player.Z, player.Yaw, boat.Aboard ? boat.Spec.Length : 0, boat.Aboard && boat.Seated);

    public void InputEvent(InputEvent input)
    {
        if (inspectingDuck) { DuckInput(input); return; }
        if (desk.Visible) { PageInput(input); return; }
        if (log.Visible)
        {
            if (input is InputEventKey { Echo: false, Pressed: true, Keycode: Key.Escape or Key.L }) log.Hide();
            return;
        }
        if (landing != null)
        {
            if (input is InputEventKey { Echo: false, Pressed: true } action)
            {
                if (action.Keycode == Key.E) landing.Release();
                if (action.Keycode == Key.V) angler.ToggleHat();
                if (action.Keycode == Key.N) ToggleAudio();
            }
            if (input is InputEventPanGesture drag) landing.Zoom(.025f * drag.Delta.Y);
            if (input is InputEventMagnifyGesture scale) landing.Zoom(1 - scale.Factor);
            if (input is InputEventMouseMotion motionOnCatch && motionOnCatch.ButtonMask.HasFlag(MouseButtonMask.Left))
                landing.Look(motionOnCatch.Relative);
            if (input is InputEventMouseButton { Pressed: true } wheel &&
                wheel.ButtonIndex is MouseButton.WheelUp or MouseButton.WheelDown)
                landing.Zoom((wheel.ButtonIndex == MouseButton.WheelUp ? -.08f : .08f) * wheel.Factor);
            return;
        }
        if (input is InputEventMouseButton { Pressed:true, ButtonIndex:MouseButton.Left } mouse &&
            camera.GetViewport().GuiGetHoveredControl() is not Button && LiftDuck(mouse.Position)) return;
        if (input is InputEventKey { Echo: false } key)
        {
            if (!key.Pressed)
            {
                if (held.Remove(key.Keycode) && key.Keycode == Key.Space) Release();
                if (key.Keycode == Key.W) jog = false;
                return;
            }
            if (!held.Add(key.Keycode)) return;
            switch (key.Keycode)
            {
                case Key.W: jog = time - lastForward < .32f; lastForward = time; break;
                case Key.Key1: case Key.Key2: case Key.Key3:
                    Travel(key.Keycode);
                    break;
                case Key.Escape: cast.Reset(); StopInput(); break;
                case Key.Space: Press(); break;
                case Key.E: if (!LiftDuck(null)) Transfer(); break;
                case Key.X: ToggleView(); break;
                case Key.J: Jump(); break;
                case Key.C: Seat(); break;
                case Key.L: OpenLog(); break;
                case Key.T: TackleBox(); break;
                case Key.R: if (!player.Swim.Scuba) NextRetrieve(); break;
                case Key.V: angler.ToggleHat(); break;
                case Key.N: ToggleAudio(); break;
                case Key.M: Chart(); break;
                case Key.G: Guide(); break;
                case Key.Slash: case Key.Question: Help(); break;
                case Key.I: Reader(); break;
            }
        }
        if (input is InputEventPanGesture pan) zoom = Clamp(zoom + pan.Delta.Y * .1f, 2.25f, 6.8f);
        if (input is InputEventMagnifyGesture pinch) zoom = Clamp(zoom / pinch.Factor, 2.25f, 6.8f);
        if (input is InputEventMouseButton button)
        {
            if (button.ButtonIndex == MouseButton.Right) right = button.Pressed;
            if (button.Pressed && button.ButtonIndex is MouseButton.WheelUp or MouseButton.WheelDown)
                zoom = Clamp(zoom + (button.ButtonIndex == MouseButton.WheelUp ? -.28f : .28f) * button.Factor, 2.25f, 6.8f);
        }
        if (input is InputEventMouseMotion motion && !pointer)
        {
            if (right) orbit += motion.Relative.X * .004f;
            else if (motion.ButtonMask.HasFlag(MouseButtonMask.Left)) player.Yaw += motion.Relative.X * .004f;
            else return;
            pitch = Clamp(pitch + motion.Relative.Y * .003f, -1.38f, .85f);
        }
    }

    private int Axis(Key positive, Key negative) => (held.Contains(positive) ? 1 : 0) - (held.Contains(negative) ? 1 : 0);

    public void Scenery(double delta)
    {
        visitors.Frame(delta, camera.Position);
        if (!EncounterSeen && !view.Sights.FormationSeen)
        {
            DeepGlimpse((float)Math.Min(delta, .1));
            sharkSeen |= shark.Visible;
        }
        if (Active && !Paused && visitorWeather != null)
            audio.Environment((float)Math.Min(delta, .1), lake, altitude, visitorWeather,
                new Vector3((float)player.X, (float)player.Feet, (float)player.Z), camera.Basis.X, boat, visitors.NearestGoose, visitors.Boat);
    }

    public void Frame(double delta)
    {
        float dt = (float)Math.Min(delta, .1);
        if (Paused) return;
        time += dt;
        if (door.Tick(dt, Math.Abs(player.X - Shore.ShedX) < 3 && Math.Abs(player.Z - Shore.ShedZ) < 3))
            view.Shed.Show(door.Progress, foundKit);
        notice -= dt;
        player.Yaw += Axis(Key.Right, Key.Left) * dt * 1.52;
        pitch = Clamp(pitch + Axis(Key.Down, Key.Up) * dt * .62f, -1.38f, .85f);
        if (landing == null)
        {
            bool wasSwimming = player.Swim.Swimming, jumping = boat.Jumping;
            int forward = Axis(Key.W, Key.S), turn = Axis(Key.D, Key.A);
            bool boost = held.Contains(Key.Shift);
            if (boat.Aboard || boat.Transferring)
            {
                bool boarding = boat.Transferring && !boat.Leaving;
                boat.Tick(dt, forward, turn, boost, conditions?.Month ?? 0);
                if (boarding && boat.Aboard)
                {
                    message = boat.Spec.Name + (player.Swim.Scuba ? "" : boat.Seated ? " · Seated cast" : " · Standing cast");
                    notice = 1.8f;
                }
            }
            else player.Tick(dt, forward, turn, jog || boost, held.Contains(Key.Alt), pitch, orbit);
            WaterTransition(wasSwimming, jumping, dt);
            if (!boat.Aboard && !boat.Transferring && player.Wake(jumping) is { } wake) population.Disturb(wake);
        }
        if (conditions is { } sky) population.Advance(sky, player.X, player.Z, dt);
        bool lift = (lifting || held.Contains(Key.F)) && cast.State == CastState.Fish;
        cast.Tick(dt, player.X, player.Z, lift);
        if (landing != null && !landing.Advance(dt, player, cast, view, audio))
        {
            landing = null;
            cast.Reset();
        }
        if (jaw != null && cast.Hooked == null)
        {
            jaw.QueueFree();
            jaw = null;
            fishMotion = null;
            fishParts = [];
        }
        rowing.Frame(dt, time, player, cast);
        view.Wake(rowing);
        audio.Boat(dt, rowing);
        audio.Frame(dt, cast);
        angler.Frame(player, cast, dt, time, lift, landing, rowing, inspectingDuck);
        angler.Visible = true;
        camera.Fov = 54;
        if (inspectingDuck) ShowDuck();
        else if (landing == null) Chase(dt);
        view.Stroke(angler.StrokePoints, !boat.Transferring);
        var eye = camera.Position;
        audio.Submerged(WaterMaps.Submerged(eye.X, eye.Y, eye.Z), dt, player, camera.Basis.X);
        if (jaw != null)
        {
            if (landing != null) landing.Show(angler.Grip, camera, lake, player, time);
            else
            {
                float swim = Sin(time * 6.4f);
                jaw.Position = new((float)cast.Point.X, (float)(-.3048 * cast.Depth), (float)cast.Point.Z);
                jaw.RotationOrder = EulerOrder.Yzx;
                fishMotion?.Fight(dt, (float)cast.Tension, cast.Surge, cast.Reel);
                jaw.Rotation = new(fishMotion?.Roll ?? .15f * swim,
                    -(float)cast.Yaw + Pi / 2 + (fishMotion?.Yaw ?? .35f * swim),
                    -.19f + (fishMotion?.Pitch ?? .11f * swim));
            }
            if (fishMotion is { } motion)
            {
                Vector4 stroke = new(motion.Phase, motion.Wave, motion.Bow, motion.Twist);
                foreach (var part in fishParts) part.SetInstanceShaderParameter("stroke", stroke);
            }
            else if (landing != null)
            {
                foreach (var part in fishParts) part.SetInstanceShaderParameter("effort", landing.Effort);
            }
        }
        angler.DrawLine(cast, player, time, jaw, landing);
        if (visitorWeather != null && conditions is { } current && !inspectingDuck)
            VisitorsFrame(dt, current.Month);
        models.Swim(population, player, view.Contours, eye.Y < 0);
        profile.UpdateSection(cast, population, player, view.Contours);
        Hud();
    }

    private void VisitorsFrame(float dt, int month)
    {
        if (encounters.Active && cast.State != CastState.Idle) encounters.End();
        bool clear = !view.Sights.Claimed && !wildlife.Visited && !sharkSeen;
        if (clear && !encounters.Finished && cast.State == CastState.Idle)
        {
            encounters.Frame(dt, player, boat, month, altitude, visitorWeather!);
            EncounterSeen |= encounters.Active;
        }
        if (!EncounterSeen && !view.Sights.FormationSeen && !wildlife.Finished)
        {
            bool moving = held.Contains(Key.W) || held.Contains(Key.A) || held.Contains(Key.S) ||
                held.Contains(Key.D) || held.Contains(Key.Left) || held.Contains(Key.Right);
            wildlife.Frame(dt, player, angler, rowing, cast, month, altitude,
                visitorWeather!, moving || lifting || held.Contains(Key.F) || landing != null);
        }
    }

    private void Chase(float dt)
    {
        if (!right) orbit *= Exp(-8 * dt);
        float angle = (float)player.Yaw + orbit;
        float progress = (float)boat.Progress;
        if (boat.Transferring && (!boat.Leaving || boat.Jumping))
        {
            float targetYaw = (float)(boat.Jumping ? boat.TransferYaw : boat.Yaw);
            angle = LerpAngle((float)player.Yaw, targetYaw, SmoothStep(.04f, 1, progress)) + orbit;
        }
        viewLift = Lerp(viewLift, view.Contours ? 1 : 0, 1 - Exp(-6 * dt));
        float target = cast.State == CastState.Charge ? (float)cast.Charge :
            cast.State == CastState.Flight ? 1 - (float)cast.Progress : 0;
        castView = Lerp(castView, target, 1 - Exp(-8 * dt));
        var size = camera.GetViewport().GetVisibleRect().Size;
        float aspect = size.X / size.Y, narrow = Clamp(1 - aspect, 0, 1);
        if (player.Swim.Swimming && !boat.Transferring)
        {
            SwimCamera(dt, angle, aspect, narrow);
            return;
        }
        float side = Min(1.05f, aspect * .72f + narrow * .87f) * (.15f + .85f * Max(0, Cos(orbit)));
        craftView = Lerp(craftView, boat.Aboard || (boat.Transferring && !boat.Leaving) ? (float)boat.Spec.Length : 0, 1 - Exp(-5 * dt));
        float back = zoom + .43f * craftView + .47f * (float)player.Run + narrow * 5.12f + viewLift * 3 + castView * 1.51f;
        var basis = new Basis(Vector3.Up, -angle);
        var eye = new Vector3((float)player.X, 0, (float)player.Z) + basis.Z * back + basis.X * (side * (1 - .88f * rowing.Seat) + viewLift * .8f);
        float gaze = Max(.44f, (float)player.Feet + 1.475f - (.65f - (float)boat.Spec.SeatRise) * rowing.Seat);
        if (boat.Climbing)
            gaze = Lerp(.44f, gaze, SmoothStep(.23f, .86f, progress));
        if (boat.Jumping && !boat.DeepLanding)
            gaze = Lerp(gaze, Max(.44f, 1.475f - (float)boat.LandingDepth), SmoothStep(.65f, 1, progress));
        eye.Y = Max(Max(.91f, (float)lake.Height(eye.X, eye.Z) + .52f),
            gaze + Tan(Max(-.22f, pitch)) * zoom + .21f * craftView + viewLift * 5.3f);
        var look = eye - basis.Z * (back + viewLift * 3.7f);
        look.Y = gaze - .19f * (float)player.Run + .71f * castView - 1.15f * narrow;
        if (Lake.NearCamp(player.X, player.Z))
        {
            // Keep the camera on Lincoln's side of the walls and below the rafters.
            var focus = new Vector3((float)player.X, gaze, (float)player.Z);
            var (u, v) = lake.BunkLocal(player.X, player.Z);
            if (System.Array.Exists(Lake.CabinOffsets, dx => System.Math.Abs(u - dx) < 3.2) && System.Math.Abs(v) < 3.5)
                eye.Y = Min(eye.Y, (float)Lake.BunkFloor + 2.45f);
            for (float d = .18f; d < back; d += .12f)
            {
                var sample = focus.Lerp(eye, d / back);
                if (!lake.CabinSolid(sample.X, sample.Z)) continue;
                eye = focus.Lerp(eye, (d - .12f) / back);
                break;
            }
        }
        camera.Position = eye;
        camera.LookAt(look);
        if (pitch < -.22f) camera.RotateObjectLocal(Vector3.Right, -.22f - pitch);
        float swimView = boat.DeepLanding ? SmoothStep(.5f, 1, progress) :
            boat.Climbing ? 1 - SmoothStep(.08f, .81f, progress) : 0;
        if (swimView > 0)
        {
            var deckView = camera.Transform;
            SwimCamera(dt, angle, aspect, narrow);
            camera.Transform = deckView.InterpolateWith(camera.Transform, swimView);
        }
    }

    private void Hud()
    {
        bool caught = landing != null;
        DeskHud(caught);
        keys.Visible = tackle.Visible = prompt.Visible = !caught;
        keys.Visible = !caught && panel.Size.X >= 1010;
        if (DiveHud()) return;
        string hint = AtKit && CanChangeKit ? door.Hint : cast.State == CastState.Idle ? boat.Hint : "";
        board.Visible = hint.Length > 0;
        board.Text = hint + "    E";
        prompt.Visible = !caught && !boat.Transferring && (!player.Swim.Scuba || notice > 0);
        keys.Visible = !caught && !boat.Transferring && panel.Size.X >= 1010;
        keys.Text = boat.Aboard
            ? $"W / S  Move    A / D  Steer    J  Jump\n{boat.Spec.Drive}    " +
                (boat.Spec.Adjustable ? (boat.Seated ? "C  Stand" : "C  Sit") : boat.Spec.Kind == "Utility" ? "" : "Shift  Faster")
            : "WASD  Walk     Shift  Jog     Option  Sprint\nDrag  Aim     V  Hat     B  Contours     Tab  Fly";
        if (player.Swim.Scuba && !boat.Aboard)
            keys.Text = "WASD  Walk     Shift  Jog     Option  Sprint\nDrag  Look     T  Scuba kit     B  Contours";
        release.Visible = caption.Visible = landing?.Ready == true;
        warning.Text = book.Error == null ? "" : "Session only. " + book.Error;
        choose.Visible = cast.State == CastState.Idle && !boat.Transferring;
        choose.Text = player.Swim.Scuba ? "T    Scuba kit    ›" : "T    " + Casting.Lures[cast.Lure] + "    ›";
        prompt.Text = cast.State switch {
            CastState.Charge => $"Release to cast    {cast.Charge:P0}",
            CastState.Flight => $"Casting    {cast.Range / Casting.FeetToMetres:0} ft",
            CastState.Bite => "Bite!   Press Space to set hook",
            CastState.Fight when cast.Tension > .75 || cast.Surge => "Ease off    ·    Release Space",
            CastState.Fight => "Fish on    ·    Hold Space to reel",
            _ when notice > 0 => message,
            CastState.Fish => cast.Reel ? "Release to pause     F  Lift" : "Hold Space to reel     F  Lift",
            _ when player.Resting > 0 => $"Catching breath    {Ceil((float)player.Resting)} s",
            _ when boat.Aboard => boat.Seated ? "Hold Space to cast seated" : "Hold Space to cast standing",
            _ => "Hold Space to cast"
        };
        prompt.Modulate = cast.State == CastState.Bite ? new Color("ffcf72") :
            cast.State == CastState.Fight ? new Color("95ffd2") : Colors.White;
        power.Visible = !caught && (cast.Taut || cast.State == CastState.Charge || player.Stamina < 20);
        meter.BgColor = new Color(cast.State == CastState.Fight ? cast.Tension > .74 ? "ff785e" : "95ffd2" : "ffd388");
        power.Value = cast.State switch {
            CastState.Fight => cast.Tension * 100,
            CastState.Bite => 100 * (1 - cast.Elapsed / 3.25),
            CastState.Charge => cast.Charge * 100,
            _ => player.Stamina * 5
        };
        string depth = cast.InWater ? $"{cast.Depth:0.0} ft deep   /   {cast.Bed:0.0} ft bed" : "";
        tackle.Text = cast.State == CastState.Fight
            ? $"Tension   {cast.Tension:P0}\n{cast.Range / .3048:0} ft out"
            : cast.InWater ? $"{depth}\n{Casting.Actions[cast.Action]}     Esc  Line in" : "";
    }
}
