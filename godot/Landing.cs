using Godot;
using static Godot.Mathf;

// A single timeline runs forward from the water to Lincoln's hand, holds
// indefinitely for inspection, then reverses on explicit release.
public sealed class Landing
{
    private readonly Vector3 water, releasePoint;
    private readonly bool aboard, atRail;
    private readonly float shoulder, shiftToRail;
    private readonly float railTurn, seatYaw;
    public float SeatTurn { get; private set; }
    public float Heading { get; private set; }
    public Vector3 Shift { get; private set; }
    private readonly Node3D jaw;
    private readonly Vector3 lastFightPoint;
    internal FishMotion? Motion { get; init; }
    internal float Effort => (1 - Lift) * (returning ? 1 : .84f);
    private readonly MultiMesh beads = new() {
        TransformFormat = MultiMesh.TransformFormatEnum.Transform3D, InstanceCount = 16, VisibleInstanceCount = 0,
        Mesh = new SphereMesh { Radius = 1, Height = 2, RadialSegments = 8, Rings = 4,
            Material = new StandardMaterial3D { AlbedoColor = new Color("d0ecfaad"),
                Transparency = BaseMaterial3D.TransparencyEnum.Alpha, Roughness = .1f } }
    };
    private readonly float distance, travel, length, leader;
    private readonly Vector3 lowerLip;
    private readonly MeshInstance3D? bassBody;
    private float walked, time, angle, tilt, zoom = 1;
    private bool returning;
    public bool Ready => !returning && time >= 2.95f;
    public bool LipGrip => leader == 0;
    public bool OnLine => LipGrip ? !returning && Lift < .95f : !returning || time > 1.17f;
    public Vector3? Pinch { get; private set; }
    public float Hold => SmoothStep(0, .93f, time);
    public float Reach => returning ? SmoothStep(.32f, .85f, time) : SmoothStep(.81f, 1.64f, time);
    public float Lift => SmoothStep(1.72f, 2.75f, time);
    public float Lower => returning ? SmoothStep(.19f, .89f, time) * (1 - SmoothStep(1.28f, 2.31f, time)) : 0;
    public float Open => returning ? SmoothStep(0, .39f, 1.24f - time) : Hold * (1 - SmoothStep(1.42f, 1.75f, time));

    public Landing(Lake lake, Casting cast, Walker player, Node3D jaw, Rowboat? boat)
    {
        this.jaw = jaw;
        lastFightPoint = jaw.Position;
        jaw.AddChild(new MultiMeshInstance3D { TopLevel = true, Multimesh = beads, Layers = 2,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });
        var fish = cast.Hooked!;
        length = (float)fish.Length * .0254f;
        leader = Casting.LeaderDrop(fish.Id, fish.Length);
        if (LipGrip)
        {
            var model = jaw.GetChild<Node3D>(0);
            bassBody = model.GetNode<MeshInstance3D>("Part3_0");
            lowerLip = new(-.016f, -.053f * model.Scale.Y, 0);
        }
        Vector3 Offset(float d) => new((float)(player.X + d * System.Math.Sin(cast.Yaw)), 0,
            (float)(player.Z - d * System.Math.Cos(cast.Yaw)));
        distance = (float)cast.Range;
        for (float d = distance; d < cast.Range + 8; d += .25f)
        {
            var point = Offset(d);
            if (!cast.OnDock(point.X, point.Z) && lake.Height(point.X, point.Z) < 0) { distance = d; break; }
        }
        water = Offset(distance);
        releasePoint = water;
        aboard = boat != null;
        shoulder = boat?.Seated == true ? .83f + (float)boat.Spec.SeatRise : 1.62f;
        if (boat?.Gunwale(cast.Yaw) is { } rail)
        {
            atRail = true;
            shiftToRail = boat.Seated ? .055f : (float)boat.Spec.Beam * .5f - .41f;
            releasePoint = new((float)rail.X, 0, (float)rail.Z);
            railTurn = (float)rail.Delta;
            if (boat.Seated && boat.Spec.Kind is "Kayak" or "Canoe")
                seatYaw = AngleDifference((float)boat.Yaw, (float)cast.Yaw + railTurn);
        }
        if (aboard || !cast.OnDock(player.X, player.Z)) return;
        for (float d = .45f; d < Min(4.35f, distance); d += .05f)
        {
            var point = Offset(d);
            if (!cast.OnDock(point.X, point.Z)) break;
            travel = d - .39f;
        }
    }

    public void Release() { if (Ready) returning = true; }
    public void Look(Vector2 movement)
    {
        angle = Clamp(angle + movement.X * .005f, -.68f, .75f);
        tilt = Clamp(tilt + movement.Y * .003f, -.22f, .26f);
    }
    public void Zoom(float change) => zoom = Clamp(zoom + change, .55f, 1.45f);

    public bool Advance(float dt, Walker player, Casting cast, LakeView view, LakeAudio audio)
    {
        float last = time;
        time = Clamp(time + dt * (returning ? time > .65f ? -1.65f : -.72f : 1), 0, 2.95f);
        Motion?.Land(dt, Lift, returning ? 1 - SmoothStep(.23f, .71f, time) : 0);
        float progress = travel * (returning ? 1 : SmoothStep(0, 1.64f, time));
        float turn = returning ? SmoothStep(.015f, .36f, time) : SmoothStep(.81f, 1.6f, time);
        Heading = (float)cast.Yaw + railTurn * turn;
        SeatTurn = seatYaw * turn;
        Shift = new Vector3(Sin(Heading), 0, -Cos(Heading)) * (shiftToRail * turn);
        if (!aboard) player.StepToEdge(cast.Yaw, progress - walked, dt);
        walked = progress;
        if ((!returning && last < .46f && time >= .46f) || (returning && last > .62f && time <= .62f))
        {
            var impact = returning ? releasePoint : water;
            view.Splash(new(impact.X, impact.Z), 1.23f);
            audio.Cue("splash");
        }
        return !returning || time > 0;
    }

    private void Drips(Vector3 point, float yaw)
    {
        int count = 0;
        if (!returning && time > .48f && time < 2.22f)
        for (int i = 0; i < beads.InstanceCount; i++)
        {
            float dt = time - .48f - i * .066f;
            if (dt < 0 || dt > .58f) continue;
            var drop = point;
            drop.Y -= length * (.54f + .44f * Abs(Sin(i))) + dt * dt * 4.9f;
            if (drop.Y < 0) continue;
            drop.X += Sin(18 * i) * .052f - dt * Sin(yaw);
            drop.Z += Cos(18 * i) * .052f + dt * Cos(yaw);
            beads.SetInstanceTransform(count++, new(Basis.Identity.Scaled(new(.005f, .009f + dt * .012f, .005f)), drop));
        }
        beads.VisibleInstanceCount = count;
    }

    public void Show(Vector3 hand, Camera3D camera, Lake lake, Walker player, float t)
    {
        float approach = SmoothStep(.64f, 1.68f, time), close = SmoothStep(1.28f, 2.95f, time);
        float feet = (float)player.Feet, yaw = Heading;
        var root = new Vector3((float)player.X, feet, (float)player.Z) + Shift;
        var facing = new Basis(Vector3.Up, -yaw);
        // Swing about the pinch, not the wrist. Keep the leader taut even
        // while the hand is still lifting and when lowering to the water.
        float pendulum = .08f * Sin(t * 3.1f) + .19f * (1 - Lift) * Sin(t * 5);
        if (Motion != null)
            pendulum = pendulum * (.23f + .77f * (1 - Lift)) + .32f * Motion.Pitch;
        var held = hand + facing * new Vector3(0, -Cos(pendulum), Sin(pendulum)) * leader;
        var point = water;
        point.Y = Lerp(-.09f, Max(length + .13f, feet + 1), SmoothStep(.32f, 1.12f, time));
        if (returning)
        {
            float drop = SmoothStep(0, .63f, 1.17f - time);
            point = held.Lerp(releasePoint - Vector3.Up * .09f, drop);
            point.Y += Max(.035f, atRail ? 0 : distance - walked - 1) * .55f * drop * (1 - drop);
            point -= (facing.Z * .68f + Vector3.Up * .33f) * Max(0, 1 - time / .46f);
        }
        else
        {
            point = point.Lerp(held, approach);
            point.Y += Sin(Pi * approach) * (.12f + length * .28f);
        }
        if (!returning && Motion != null && lastFightPoint != Vector3.Zero)
            point = lastFightPoint.Lerp(point, SmoothStep(0, .35f, time));
        float contact = returning ? SmoothStep(.71f, 1.17f, time) : SmoothStep(1.09f, 1.68f, time);
        Pinch = !LipGrip && contact > 0 ? point.Lerp(hand, contact) : null;
        Drips(point, yaw);
        float turn = returning ? SmoothStep(0, .65f, 1.16f - time) : 1 - SmoothStep(0, .55f, time);
        float swing = (1 - Lift) * .29f + .045f;
        float cant = LipGrip ? .30f * Lift : -.42f * pendulum;
        if (Motion is { } motion)
        {
            // Keep roll local to the spine as it tips from horizontal to
            // vertical. The mouth stays at the end of the leader throughout.
            jaw.RotationOrder = EulerOrder.Yzx;
            float heading = Lerp(.76f, 1.89f, approach) + .026f * Sin(t * 2.7f);
            jaw.Rotation = new(motion.Roll, -yaw + Lerp(heading, returning ? -Pi / 2 : Pi / 2, turn) + motion.Yaw,
                Lerp(-Pi / 2 + cant, returning ? .26f : -.19f, turn) + motion.Pitch);
        }
        else
        {
            jaw.RotationOrder = EulerOrder.Yxz;
            jaw.Rotation = new(swing * Cos(t * 4), -yaw + Lerp(Lerp(.76f, 1.89f, approach) + .13f * Sin(t * 2.7f),
                returning ? -Pi / 2 : Pi / 2, turn), Lerp(-Pi / 2 + cant + swing * Sin(t * 5), returning ? .26f : -.19f, turn));
        }

        jaw.Position = point;
        if (bassBody != null)
        {
            // The lower rim is below the snout in the fish's own frame.
            jaw.Position -= jaw.Basis * lowerLip * contact;
            bassBody.SetInstanceShaderParameter("gape", contact);
        }

        float side = SmoothStep(0, returning ? .34f : 1.08f, time), gap = returning && atRail ? .84f : distance - walked;
        float radius = Lerp(returning ? 2.38f + .65f * (1 - SmoothStep(.26f, .65f, time)) :
            2.17f + Clamp(gap * .51f, 0, 2.4f) * (1 - approach), Max(.565f, length * .90f + .325f + leader * 1.28f) * zoom, close);
        float az = Lerp(returning ? .39f : .24f, (LipGrip ? .38f : .22f) + angle, close);
        float shore = returning ? 1 - SmoothStep(.52f, 1.54f, time) : 0;
        float center = Lerp(-.47f * gap, Lerp(-.84f, -.372f, close), approach) - shore * (gap * .43f + .15f);
        var size = camera.GetViewport().GetVisibleRect().Size;
        float aspect = size.X / size.Y, portrait = SmoothStep(0, .65f, 1.1f - aspect);
        radius *= Max(1, 1.17f / aspect) * (1 + .34f * close * Clamp(1.15f - aspect, 0, 1));
        float y = Max(feet + shoulder - length * .29f - leader * .57f, length * .57f);
        var eye = root + facing * new Vector3(radius * Cos(az),
            Lerp(Max(1.23f, feet + 1.72f) - shore * .93f, y + tilt + (LipGrip ? .025f : -.082f), close) - feet, center - radius * Sin(az));
        eye.Y = Max(Max(.1f, eye.Y), (float)lake.Height(eye.X, eye.Z) + .22f);
        var look = camera.Position - camera.Basis.Z * 3.3f;
        var target = returning ? point : point.Lerp(root, .31f * (1 - approach));
        target.Y = Max(point.Y - length * .34f, .09f + Max(0, feet) * .42f);
        target.Y += (returning ? .68f * (.64f + .36f * approach) : .35f + .08f * approach) * (1 - close);
        float framing = Clamp((.35f - length) * 1.2f, 0, 1) + 1 - Min(1, zoom);
        var face = root + facing * new Vector3(-.055f, y - feet - .08f * portrait, -.368f - .28f * framing + .068f * portrait);
        target = target.Lerp(face, close);
        target.Y += (returning ? 0 : .51f * (1 - approach)) - portrait * .26f * close;
        camera.Position = camera.Position.Lerp(eye, side);
        camera.LookAt(look.Lerp(target, side));
    }
}
