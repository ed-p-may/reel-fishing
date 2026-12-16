using Godot;
using System;
using static Pages;

public sealed partial class Fishing
{
    private readonly ColorRect desk = new() { Color = new Color("0c242b"), Visible = false };
    private readonly Button[] books = new Button[Advice.Spots.Count];
    private readonly Control dot = new() { MouseFilter = Control.MouseFilterEnum.Ignore };
    private readonly HBoxContainer navigation = new();
    private Button retrieve = null!, liftButton = null!, contours = null!;
    private Button jump = null!, seat = null!;
    private Key pageKey;
    private bool showNotes = true, lifting;
    private string clock = "";
    public bool Paused => desk.Visible || log.Visible;

    private void SetUpDesk()
    {
        Place(navigation, Control.LayoutPreset.TopRight, -612, 20, 592, 40);
        navigation.Alignment = BoxContainer.AlignmentMode.End;
        navigation.AddThemeConstantOverride("separation", 7);
        contours = Link(navigation, "Contours   B", view.ToggleContours);
        Link(navigation, "Guide   G", Guide);
        Link(navigation, "Map   M", Chart);
        Link(navigation, "Log   L", OpenLog);
        audioButton = Link(navigation, "Sound off   N", ToggleAudio);
        Link(navigation, " ? ", Help);
        foreach (Button b in navigation.GetChildren()) b.FocusMode = Control.FocusModeEnum.None;
        jump = ButtonAt("Jump in   J", Control.LayoutPreset.CenterBottom, 120, -122, 130);
        jump.Pressed += Jump;
        seat = ButtonAt("Stand   C", Control.LayoutPreset.CenterBottom, -250, -122, 130);
        seat.Pressed += Seat;
        SetUpMiniMap();
        retrieve = ButtonAt("", Control.LayoutPreset.BottomRight, -268, -70, 244);
        retrieve.Pressed += NextRetrieve;
        liftButton = ButtonAt("Hold to lift   F", Control.LayoutPreset.BottomRight, -268, -122, 244);
        liftButton.ButtonDown += () => lifting = true;
        liftButton.ButtonUp += () => lifting = false;
        Place(dot, Control.LayoutPreset.TopLeft, 0, 0, 12, 12);
        dot.Draw += () => {
            dot.DrawCircle(Vector2.One * 6, 6, new Color("122729"));
            dot.DrawCircle(Vector2.One * 6, 4, Gold);
        };
        for (int i = 0; i < books.Length; i++)
        {
            var spot = Advice.Spots[i];
            var b = books[i] = ButtonAt("", Control.LayoutPreset.TopLeft, 0, 0, 46);
            b.TooltipText = spot.Name;
            b.Pressed += () => Lesson(spot);
            b.Draw += () => BookIcon(b, b.Size / 2);
        }
        panel.AddChild(desk);
        desk.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.FullRect);
    }

    private void DeskHud(bool caught)
    {
        navigation.Visible = !caught;
        bool narrow = panel.Size.X < 1080;
        navigation.OffsetTop = narrow ? 76 : 20;
        navigation.OffsetBottom = navigation.OffsetTop + 40;
        profile.OffsetTop = narrow ? 125 : 77;
        profile.OffsetBottom = profile.OffsetTop + 190;
        UpdateMiniMap(caught);
        contours.Modulate = view.Contours ? Gold : Colors.White;
        bool available = !caught && !boat.Transferring && !player.Swim.Swimming;
        jump.Visible = available && boat.Aboard && cast.State == CastState.Idle;
        seat.Visible = jump.Visible && boat.Spec.Adjustable;
        seat.Text = boat.Seated ? "Stand   C" : "Sit   C";
        bool compact = panel.Size.X < 1010;
        jump.OffsetLeft = compact ? 8 : 120;
        jump.OffsetRight = jump.OffsetLeft + 130;
        seat.OffsetLeft = compact ? -138 : -250;
        seat.OffsetRight = seat.OffsetLeft + 130;
        jump.OffsetTop = seat.OffsetTop = compact ? -172 : -122;
        jump.OffsetBottom = seat.OffsetBottom = jump.OffsetTop + 40;
        retrieve.Visible = available && !player.Swim.Scuba && !cast.Taut;
        retrieve.Text = "R    " + Casting.Actions[cast.Action] + "    ›";
        liftButton.Visible = available && cast.State == CastState.Fish;
        void Mark(Control item, bool show, double x, double y, double z)
        {
            if (!show) { item.Visible = false; return; }
            var world = new Vector3((float)x, (float)y, (float)z);
            if (camera.IsPositionBehind(world)) { item.Visible = false; return; }
            Vector2 pos = camera.UnprojectPosition(world);
            item.Visible = pos.X >= 24 && pos.X <= panel.Size.X - 24 && pos.Y >= (narrow ? 125 : 68)
                && pos.Y <= panel.Size.Y - 25;
            if (item.Visible) item.Position = pos - item.Size / 2;
        }
        Mark(dot, view.Contours && cast.InWater, cast.Point.X, -cast.Depth * .3048, cast.Point.Z);
        for (int i = 0; i < books.Length; i++)
        {
            var spot = Advice.Spots[i];
            Mark(books[i], available && view.Contours && cast.State == CastState.Idle &&
                double.Hypot(player.X - spot.X, player.Z - spot.Z) < 105, spot.X, -.3048 * lake.Depth(spot.X, spot.Z), spot.Z);
        }
    }

    private void Jump()
    {
        if (!boat.Aboard) return;
        message = boat.Jump();
        notice = message.Length > 0 ? 1.6f : 0;
        if (boat.Jumping) StopInput();
    }

    private void Seat()
    {
        if (!boat.ToggleSeat()) return;
        message = boat.Seated ? "Seated cast" : "Standing cast";
        notice = 1.3f;
    }

    private void NextRetrieve() => cast.Action = (cast.Action + 1) % Casting.Actions.Length;

    private void Travel(Key target)
    {
        ClosePage();
        Interrupt();
        wildlife.Interrupt();
        encounters.End();
        boat.LeaveForTravel();
        player.Rescue();
        var start = target == Key.Key1 ? lake.DockStart : target == Key.Key2 ? lake.RampStart : lake.BeachStart;
        player.Ride(start.X, start.Z, start.Feet);
        player.Yaw = start.Yaw;
        player.UpdateWater(0);
        pitch = .15f;
        zoom = 3.32f;
        closeView = false;
        orbit = viewLift = craftView = castView = autoView = notice = 0;
    }

    private void ClosePage()
    {
        desk.Visible = false;
        Clear(desk);
        Interrupt();
    }

    private void PageInput(InputEvent input)
    {
        if (input is not InputEventKey { Pressed: true, Echo: false } key) return;
        bool typing = scene.GetViewport().GuiGetFocusOwner() is LineEdit;
        if (key.Keycode == Key.Escape || (!typing && key.Keycode == pageKey)) ClosePage();
        else if (typing) return;
        else if (key.Keycode == Key.I) Reader();
        else if (key.Keycode == Key.M) Chart();
        else if (key.Keycode == Key.G) Guide();
        else if (pageKey == Key.M && key.Keycode is Key.Key1 or Key.Key2 or Key.Key3) Travel(key.Keycode);
        else return;
        scene.GetViewport().SetInputAsHandled();
    }

    private VBoxContainer Page(Key key, string title)
    {
        Interrupt();
        pageKey = key;
        guide.Visible = desk.Visible = true;
        Clear(desk);
        var margin = Add(desk, new MarginContainer());
        margin.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.FullRect);
        foreach (var edge in new[] { "left", "right", "top", "bottom" })
            margin.AddThemeConstantOverride("margin_" + edge, 26);
        var column = Stack(margin, 18);
        var header = Row(column);
        Copy(header, title, 29);
        Link(header, "Back to lake    Esc", ClosePage);
        return column;
    }

    private void Help()
    {
        var page = Page(Key.Slash, "On the lake");
        var row = Row(page, 30);
        row.SizeFlagsVertical = Fill;
        var left = Scroll(row, 18);
        var right = Scroll(row, 18);
        Copy(left, "Getting around", 23, Gold);
        Copy(left, "W A S D    Walk, swim or steer\nShift    Jog or boost speed\nDouble-tap W    Jog forward\nOption + W    Sprint on land");
        Copy(left, "Drag to aim, right-drag to look around. Use the arrows to turn and tilt. Scroll or pinch to zoom.");
        Copy(left, "E    Board, climb in, step off or open a chest\nC    Sit or stand on the dual-console\nJ    Jump from a boat with your line in\nW + ↓ / ↑    Dive or surface\nX    Switch underwater cameras");
        Copy(left, "V    Toggle hat       N    Sound       H    Hide HUD\nEsc    Restore HUD, close a panel or bring in the line");
        Copy(right, "Your first cast", 23, Gold);
        Copy(right, "Hold Space or the cast button to charge. Release over open water. Let the lure sink, then hold to reel. On a bite, press again to set the hook. Ease off when tension rises.");
        Copy(right, "T    Pick a lure with your line in\nR    Change retrieve       F    Hold to lift the rod\nE    Release a fish after inspecting it");
        Copy(right, "B    Show contours, fishing notes and cast profile\nSolid lines mark 10 ft, dashed lines mark 5 ft. The gold dot tracks your lure. Look for pale fish arches near the line.");
        Link(right, "Field guide    G", Guide);
        Link(right, "Depth chart and travel    M", Chart);
        Link(right, "Lake Ecology    I", () => Reader());
        Link(right, "Catch log    L", () => { ClosePage(); OpenLog(); });
    }
}
