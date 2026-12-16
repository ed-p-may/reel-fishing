using Godot;
using static Godot.Mathf;

public sealed partial class Fishing
{
    private bool inspectingDuck, dragged, pressingDuck;
    private Vector2 duckTurn, dragStart;
    private Transform3D chasePose;

    private bool LiftDuck(Vector2? click)
    {
        if (encounters.Duck is not Vector3 duck || player.Swim.Swimming || player.Resting > 0 || boat.Speed > .1 ||
            !Encounters.Reach(double.Hypot(player.X - duck.X, player.Z - duck.Z), player.Feet - duck.Y,
                cast.State == CastState.Idle, boat.Transferring, boat.Hint.Length > 0, click.HasValue) ||
            !camera.IsPositionInFrustum(duck)) return false;
        if (click is Vector2 point)
        {
            var centre = camera.UnprojectPosition(duck + Vector3.Up * .04f);
            float radius = centre.DistanceTo(camera.UnprojectPosition(duck + camera.Basis.X * .09f));
            if (centre.DistanceTo(point) > Max(12, radius)) return false;
            camera.GetViewport().SetInputAsHandled();
        }
        StopInput();
        inspectingDuck = true;
        pressingDuck = false;
        duckTurn = Vector2.Zero;
        chasePose = camera.Transform;
        panel.Modulate = Colors.Transparent;
        return true;
    }

    private void DuckInput(InputEvent input)
    {
        camera.GetViewport().SetInputAsHandled();
        if (input is InputEventKey { Pressed: true, Echo: false, Keycode: Key.N }) ToggleAudio();
        if (input is InputEventMouseMotion motion && pressingDuck)
        {
            dragged |= motion.Position.DistanceTo(dragStart) > 4;
            duckTurn += motion.Relative * .014f;
        }
        if (input is InputEventMouseButton { ButtonIndex: MouseButton.Left, Pressed: true } down)
        {
            pressingDuck = true;
            dragged = false;
            dragStart = down.Position;
        }
        if (input is InputEventKey { Pressed: true, Echo: false, Keycode: Key.E or Key.Escape } ||
            input is InputEventMouseButton { ButtonIndex: MouseButton.Left, Pressed: false } && pressingDuck && !dragged)
        {
            inspectingDuck = false;
            camera.Transform = chasePose;
            camera.Fov = 54;
            panel.Modulate = Colors.White;
            encounters.FloatDuck();
        }
        if (input is InputEventMouseButton { Pressed: false }) pressingDuck = false;
    }

    private void ShowDuck()
    {
        var target = angler.Grip + Vector3.Up * .052f;
        var forward = new Vector3(Sin((float)player.Yaw), 0, -Cos((float)player.Yaw));
        camera.Position = target + forward * .42f + Vector3.Up * .14f;
        camera.LookAt(target);
        camera.Fov = 32;
        encounters.Hold(angler.Grip, duckTurn);
    }
}
