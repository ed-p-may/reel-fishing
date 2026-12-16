using Godot;
using static Godot.Mathf;

public sealed partial class Fishing
{
    private bool closeView;
    private float autoView;
    private readonly Label reserves = new() { HorizontalAlignment = HorizontalAlignment.Right };
    private readonly ProgressBar air = new() { ShowPercentage = false, MaxValue = 20 };
    private readonly ProgressBar swimPower = new() { ShowPercentage = false, MaxValue = 90 };
    private readonly StyleBoxFlat airFill = new();

    private void SetupDiveHud()
    {
        Place(reserves, Control.LayoutPreset.BottomRight, -268, -110, 244, 80);
        reserves.AddThemeFontSizeOverride("font_size", 15);
        reserves.AddThemeColorOverride("font_outline_color", new Color("10201ecd"));
        reserves.AddThemeConstantOverride("outline_size", 5);
        Place(air, Control.LayoutPreset.BottomRight, -235, -83, 211, 6);
        Place(swimPower, Control.LayoutPreset.BottomRight, -235, -34, 211, 6);
        air.AddThemeStyleboxOverride("fill", airFill);
        swimPower.AddThemeStyleboxOverride("fill", new StyleBoxFlat { BgColor = new Color("9aebbe") });
        air.MouseFilter = swimPower.MouseFilter = reserves.MouseFilter = Control.MouseFilterEnum.Ignore;
    }

    private bool DiveHud()
    {
        var swim = player.Swim;
        air.Visible = swimPower.Visible = reserves.Visible = !swim.Scuba && swim.Swimming && !boat.Transferring;
        if (!swim.Swimming) return false;
        release.Visible = caption.Visible = tackle.Visible = choose.Visible = power.Visible = false;
        air.Value = swim.Breath;
        swimPower.Value = swim.Stamina;
        airFill.BgColor = new Color(swim.Breath < 5 ? "ffbf61" : "73d5ff");
        reserves.Text = $"Breath    {Ceil((float)swim.Breath)} s\n\nSwim stamina    {Ceil((float)swim.Stamina)} s";
        keys.Text = $"Hold W    ↓  Dive    ↑  Surface\nDepth   {swim.Depth / .3048:0.0} ft";
        if (swim.Rising) keys.Text = "Out of air   ·   Surfacing";
        else if (swim.Recovering) keys.Text = "Catching breath   ·   Stay at the surface";
        bool chest = player.Finds.Near(player);
        board.Visible = !boat.Transferring && (chest || boat.Hint.Length > 0);
        board.Text = chest ? "Open chest    E" : boat.Hint + "    E";
        prompt.Visible = !boat.Transferring && (notice > 0 || (swim.Depth >= .57 && autoView == 0));
        prompt.Modulate = Colors.White;
        prompt.Text = notice > 0 ? message : closeView ? "Chase view    X" : "Look closer    X";
        return true;
    }

    private void ToggleView()
    {
        if (!boat.Transferring && player.Swim.Depth >= .57 && autoView == 0)
        {
            closeView = !closeView;
            notice = 0;
        }
    }

    private void WaterTransition(bool wasSwimming, bool jumping, float dt)
    {
        var swim = player.Swim;
        if (swim.Stamina <= 0)
        {
            Interrupt();
            player.Rescue();
            pitch = .15f;
            orbit = 0;
            message = "Swim ended · Back at the ramp";
            notice = 5;
            return;
        }
        if (swim.Rising) pitch = Lerp(pitch, .15f, 1 - Exp(-6 * dt));
        if (swim.Recovering) pitch = .15f;
        if (swim.Depth == 0) { closeView = false; autoView = 0; }
        if ((swim.Swimming && !wasSwimming) || (jumping && !boat.Transferring))
        {
            view.Splash(new((float)player.X, (float)player.Z));
            audio.SwimCue("entry");
            notice = 0;
            pointer = false;
        }
        if (swim.Beat is { } beat && swim.Effort > .3 && !boat.Transferring) audio.SwimCue(beat);
    }

    private void SwimCamera(float dt, float angle, float aspect, float narrow)
    {
        float depth = (float)player.Swim.Depth;
        float follow = SmoothStep(0, .95f, depth), inspect = (1 - SmoothStep(2.25f, 2.95f, zoom)) * follow;
        float radius = Max(2.95f, zoom) + narrow * 1.35f;
        float target = .05f - depth - .19f * follow;
        float offset = player.Swim.Rising ? .22f : .16f;
        float elevation = Sin(pitch + offset) * radius;
        float rise = Lerp(Max(.52f, elevation), Min(depth - .05f, elevation), follow);
        float behind = Sqrt(Max(.5f, radius * radius - rise * rise));
        float shoulder = Min(.94f, Min(aspect * .68f, radius * .3f)) + .13f * inspect;
        float survey = viewLift * (1 - follow);
        var basis = new Basis(Vector3.Up, -angle);
        var center = new Vector3((float)player.X, target, (float)player.Z);
        var eye = center + basis.X * shoulder + basis.Z * (behind + survey * 3);
        // After a jump the chase camera can be on the far side of the
        // hull. Raise the boom until the swimmer clears the transom.
        if (depth < .95f)
        {
            var toBoat = new Vector2((float)(boat.X - player.X), (float)(boat.Z - player.Z));
            float along = toBoat.Dot(new Vector2(basis.Z.X, basis.Z.Z));
            float side = Abs(toBoat.Dot(new Vector2(basis.X.X, basis.X.Z)));
            float clear = (1 - SmoothStep(behind, behind + 1.5f, along)) * SmoothStep(0, 1, along)
                * (1 - SmoothStep(1, (float)boat.Spec.Length * .5f + 1, side));
            rise += 2.6f * clear * (1 - follow);
        }
        eye.Y = Max((float)lake.Height(eye.X, eye.Z) + .36f, target + rise + survey * 5.3f);
        autoView = player.Finds.Obscured(player.X, target, player.Z, eye.X, eye.Y, eye.Z) ? .28f : Max(0, autoView - dt);
        if (depth >= .57f && (closeView || autoView > 0))
        {
            angler.Visible = false;
            camera.Transform = new(basis * new Basis(Vector3.Right, -pitch), new(center.X, -depth, center.Z));
            return;
        }
        camera.Position = eye;
        camera.LookAt(center + basis.X * shoulder - basis.Z * (survey * 3.7f));
        float aim = Clamp(Atan2(eye.Y - target, behind) - pitch, -.12f, offset);
        camera.RotateObjectLocal(Vector3.Right, player.Swim.Rising ? .14f * narrow * follow :
            aim * follow * Max(0, 1 - Abs((float)player.Swim.Tilt - pitch)));
        camera.Fov = RadToDeg(2 * Atan(Tan(DegToRad(27)) / (1 + inspect * .52f)));
    }
}
