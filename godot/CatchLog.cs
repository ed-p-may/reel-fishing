using Godot;
using static Godot.Mathf;

// A separate world keeps the log camera and studio lights out of the lake mirror.
public sealed class CatchLog
{
    private readonly CatchBook book;
    private readonly Specimens models;
    private readonly ColorRect panel = new() { Color = new Color("102c32") };
    private readonly VBoxContainer rows = new();
    private readonly Label description = new() { AutowrapMode = TextServer.AutowrapMode.WordSmart, HorizontalAlignment = HorizontalAlignment.Center };
    private readonly SubViewport studio = new() { OwnWorld3D = true, TransparentBg = true,
        Size = new(1200, 700), RenderTargetUpdateMode = SubViewport.UpdateMode.Disabled };
    private readonly TextureRect portrait = new() { ExpandMode = TextureRect.ExpandModeEnum.IgnoreSize,
        StretchMode = TextureRect.StretchModeEnum.KeepAspectCentered };
    private readonly Camera3D camera = new() { Fov = 38, Near = .005f };
    private Node3D? model;
    private float distance;
    public bool Visible => panel.Visible;

    public CatchLog(Control parent, CatchBook book, Specimens models)
    {
        this.book = book;
        this.models = models;
        parent.AddChild(panel);
        panel.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.FullRect);
        panel.Visible = false;
        var margin = new MarginContainer();
        panel.AddChild(margin);
        margin.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.FullRect);
        foreach (var edge in new[] { "left", "right", "top", "bottom" }) margin.AddThemeConstantOverride("margin_" + edge, 42);
        var stack = new VBoxContainer();
        margin.AddChild(stack);
        stack.AddThemeConstantOverride("separation", 16);
        var header = new HBoxContainer();
        stack.AddChild(header);
        var title = new Label { Text = "Catch log", SizeFlagsHorizontal = Control.SizeFlags.ExpandFill };
        title.AddThemeFontSizeOverride("font_size", 29);
        header.AddChild(title);
        var close = new Button { Text = "  Back to lake   L  ", FocusMode = Control.FocusModeEnum.All };
        Pages.Style(close, false);
        header.AddChild(close);
        close.Pressed += Hide;
        var split = new HBoxContainer { SizeFlagsVertical = Control.SizeFlags.ExpandFill };
        stack.AddChild(split);
        var scroll = new ScrollContainer { CustomMinimumSize = new(290, 0), HorizontalScrollMode = ScrollContainer.ScrollMode.Disabled };
        scroll.FollowFocus = true;
        split.AddChild(scroll);
        scroll.AddChild(rows);
        rows.SizeFlagsHorizontal = Control.SizeFlags.ExpandFill;
        var display = new VBoxContainer { SizeFlagsHorizontal = Control.SizeFlags.ExpandFill };
        split.AddChild(display);
        portrait.SizeFlagsVertical = Control.SizeFlags.ExpandFill;
        display.AddChild(portrait);
        portrait.AddChild(studio);
        portrait.Texture = studio.GetTexture();
        display.AddChild(description);
        studio.AddChild(camera);
        var sun = new DirectionalLight3D { Rotation = new(-.64f, -.58f, 0), LightEnergy = 1.6f };
        studio.AddChild(sun);
        studio.AddChild(new WorldEnvironment { Environment = new Godot.Environment {
            AmbientLightSource = Godot.Environment.AmbientSource.Color, AmbientLightColor = new Color("ddefff"),
            AmbientLightEnergy = .88f } });
        portrait.GuiInput += Inspect;
    }

    public void Show()
    {
        panel.Visible = true;
        foreach (Node row in rows.GetChildren()) row.QueueFree();
        description.Text = book.Error ?? "No catches yet";
        foreach (var record in book.Records)
        {
            var button = new Button { Text = $"  {record.Name}    {record.Length:0.0}″  ",
                FocusMode = Control.FocusModeEnum.All, CustomMinimumSize = new(0, 48) };
            Pages.Style(button, false);
            rows.AddChild(button);
            button.Pressed += () => Display(record);
        }
        if (book.Records.Count > 0) Display(book.Records[0]);
    }

    private void Display(CatchRecord fish)
    {
        model?.QueueFree();
        model = models.Model(fish.Id, fish.Length, false, fish.Pattern);
        studio.AddChild(model);
        studio.RenderTargetUpdateMode = SubViewport.UpdateMode.Always;
        distance = (float)fish.Length * .0254f;
        camera.Position = Vector3.Back * distance * (fish.Id == 5 ? 1.38f : 1.12f);
        var details = new System.Collections.Generic.List<string>();
        if (fish.Lure != null) details.Add(fish.Lure);
        if (fish.Action != null) details.Add(fish.Action);
        if (fish.Depth is double depth) details.Add($"{depth:0.0} ft");
        description.Text = $"{fish.Name}     {fish.Length:0.0}″ long     {Specimens.Girth(fish.Id, fish.Length):0.0}″ estimated girth\n" +
            string.Join("   ·   ", details) + "\n" + fish.Date + "\n\nDrag to turn    ·    Scroll to zoom";
    }

    private void Inspect(InputEvent input)
    {
        if (model == null) return;
        if (input is InputEventMouseMotion drag && drag.ButtonMask.HasFlag(MouseButtonMask.Left))
        {
            model.RotateY(drag.Relative.X * .009f);
            model.RotateX(drag.Relative.Y * .009f);
        }
        if (input is InputEventMagnifyGesture pinch)
            camera.Position = Vector3.Back * Clamp(camera.Position.Z / pinch.Factor, distance * .46f, distance * 2);
        if (input is InputEventPanGesture pan)
            camera.Position = Vector3.Back * Clamp(camera.Position.Z + pan.Delta.Y * .025f * distance, distance * .46f, distance * 2);
        if (input is InputEventMouseButton { Pressed: true } wheel &&
            wheel.ButtonIndex is MouseButton.WheelUp or MouseButton.WheelDown)
            camera.Position = Vector3.Back * Clamp(camera.Position.Z +
                (wheel.ButtonIndex == MouseButton.WheelUp ? -.08f : .08f) * distance * wheel.Factor, distance * .46f, distance * 2);
    }

    public void Hide()
    {
        model?.QueueFree();
        model = null;
        studio.RenderTargetUpdateMode = SubViewport.UpdateMode.Disabled;
        panel.Visible = false;
    }
}
