using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

// The GLB supplies bind transforms, weights and expressions. The game drives
// each joint in body space so that both grips follow the moving tackle.
public sealed partial class Angler
{
    private static readonly Vector3 Shape = new(.795f, 1.878f / 1.755f, .895f);
    private readonly Node3D heading = new() { Name = "Lincoln" };
    private readonly Node3D body = GD.Load<PackedScene>("res://data/lincoln.glb").Instantiate<Node3D>();
    private readonly Skeleton3D skeleton;
    private readonly Dictionary<string, MeshInstance3D> parts = new();
    private readonly Dictionary<string, ArrayMesh> winterCloth = new();
    private readonly Dictionary<string, int> bones = new();
    private readonly Transform3D[] rest;
    private readonly Tackle tackle;
    private Basis rotation;
    private bool hat = true;
    private int month;
    private float crank, load;

    public Angler(Node3D scene, LakeView view, Specimens models)
    {
        scene.AddChild(heading);
        heading.AddChild(body);
        skeleton = (Skeleton3D)body.FindChildren("*", "Skeleton3D", true, false)[0];
        rest = new Transform3D[skeleton.GetBoneCount()];
        for (int i = 0; i < rest.Length; i++)
        {
            bones.Add(skeleton.GetBoneName(i), i);
            rest[i] = skeleton.GetBoneGlobalRest(i);
        }
        foreach (MeshInstance3D mesh in body.FindChildren("*", "MeshInstance3D", true, false))
        {
            parts.Add(mesh.Name, mesh);
            mesh.ExtraCullMargin = 2;
            ValidateSkin(mesh);
            if (mesh.Name.ToString() is "SleeveL" or "SleeveR" or "JoggerL" or "JoggerR" or "Fleece" or "Beanie" or "LakeCap")
            {
                var cloth = (StandardMaterial3D)mesh.GetActiveMaterial(0).Duplicate();
                mesh.MaterialOverride = cloth;
                fabric.Add((cloth, cloth.AlbedoColor, cloth.Roughness));
            }
            if (mesh.Name.ToString() is "SleeveL" or "SleeveR" or "JoggerL" or "JoggerR")
                winterCloth.Add(mesh.Name, (ArrayMesh)mesh.Mesh);
        }
        foreach (int s in new[] { -1, 1 })
        {
            string side = s < 0 ? "L" : "R";
            Check("Upper" + side, new(.209f * s, 1.342f, 0));
            Check("Fore" + side, new(.209f * s, .966f, 0));
            Check("Wrist" + side, new(.209f * s, .666f, 0));
            Check("Thigh" + side, new(.104f * s, .88f, 0));
            Check("Shin" + side, new(.104f * s, .47f, -.022f));
            Check("Boot" + side, new(.104f * s, .097f, 0));
        }
        Check("Head", new(0, 1.585f, -.019f));
        Check("Spine", new(0, .88f, 0));
        Check("Pelvis", new(0, .88f, 0));
        foreach (string part in new[] { "Eyes", "SmileDetail", "Complexion" }) Blend(part, "Smile", 0);
        // Flatten the pose hierarchy once, retaining the original inverse binds.
        for (int i = rest.Length - 1; i >= 0; i--)
        {
            skeleton.UnparentBoneAndRest(i);
            skeleton.SetBonePose(i, rest[i]);
        }
        tackle = new Tackle(scene, heading, view, models);
        GD.Print($"Lincoln ready: {rest.Length} bones, {parts.Count} skinned parts");
    }

    private static void ValidateSkin(MeshInstance3D mesh)
    {
        using var arrays = mesh.Mesh.SurfaceGetArrays(0);
        var weights = arrays[(int)Mesh.ArrayType.Weights].AsFloat32Array();
        if (mesh.Skin == null || weights.Length == 0) throw new InvalidOperationException($"Missing skin on {mesh.Name}");
        for (int i = 0; i < weights.Length; i += 4)
        {
            float sum = weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3];
            if (!(Abs(sum - 1) < .001f)) throw new InvalidOperationException($"Invalid weights on {mesh.Name}");
        }
        if (mesh.Name.ToString() is "Fringe" or "Nape" or "Complexion" &&
            arrays[(int)Mesh.ArrayType.TexUV].AsVector2Array().Length != weights.Length / 4)
            throw new InvalidOperationException($"Missing UVs on {mesh.Name}");
        if (mesh.Name == "Complexion" && mesh.GetActiveMaterial(0) is not StandardMaterial3D { AlbedoTexture: not null })
            throw new InvalidOperationException("Lincoln skin texture missing");
    }

    private Vector3 Pivot(string name) => rest[bones[name]].Origin;
    private void Check(string name, Vector3 at)
    {
        if (Pivot(name).DistanceTo(at) > .001f) throw new InvalidOperationException($"Unexpected {name} pivot");
    }

    private void Pose(string name, Vector3 at, Basis turn)
    {
        int i = bones[name];
        skeleton.SetBonePose(i, new(turn * rest[i].Basis, at));
    }

    private void Blend(string part, string shape, float value)
    {
        int i = parts[part].FindBlendShapeByName(shape);
        if (i < 0) throw new InvalidOperationException($"Missing {part}.{shape}");
        parts[part].SetBlendShapeValue(i, value);
    }

    public void ToggleHat() { hat = !hat; Dress(month); }

    public void Dress(int currentMonth)
    {
        bool winter = currentMonth is <= 3 or >= 11;
        if (month != currentMonth)
        {
            foreach (var (name, original) in winterCloth)
                parts[name].Mesh = winter ? original : Summer(original, name.StartsWith("Sleeve"));
            month = currentMonth;
        }
        parts["Beanie"].Visible = hat && winter;
        parts["LakeCap"].Visible = hat && !winter;
        parts["Fringe"].Visible = !hat;
        parts["Zip"].Visible = winter;
    }

    // Recolor in the rest pose. The cuff boundary must follow the elbow
    // through a cast, so a shader cutoff at world height would slide.
    private static ArrayMesh Summer(ArrayMesh original, bool sleeve)
    {
        using var arrays = original.SurfaceGetArrays(0);
        var colors = arrays[(int)Mesh.ArrayType.Color].AsColorArray();
        var vertices = arrays[(int)Mesh.ArrayType.Vertex].AsVector3Array();
        for (int i = 0; i < colors.Length; i++)
        {
            if (!sleeve) colors[i] *= new Color(.09f, .15f, .23f);
            else if (vertices[i].Y < 1.12f) colors[i] *= new Color(.53f, 8.4f, 1.44f);
        }
        arrays[(int)Mesh.ArrayType.Color] = colors;
        var summer = new ArrayMesh { BlendShapeMode = original.BlendShapeMode };
        for (int i = 0; i < original.GetBlendShapeCount(); i++) summer.AddBlendShape(original.GetBlendShapeName(i));
        summer.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays, original.SurfaceGetBlendShapeArrays(0));
        summer.SurfaceSetMaterial(0, original.SurfaceGetMaterial(0));
        return summer;
    }

    private static Basis Rotate(float x, float y, float z = 0) => Basis.FromEuler(new(x, y, z), EulerOrder.Xyz);

    public Vector3 Grip { get; private set; }
    public void DrawLine(Casting sim, Walker w, float t, Node3D? jaw, Landing? landing) =>
        tackle.Draw(sim, w, t, jaw?.Position, landing?.OnLine ?? true);

    public void Frame(Walker w, Casting sim, float dt, float t, bool lift, Landing? landing, Rowing rowing)
    {
        WetClothing((float)w.Swim.Wet);
        Waterline(w.Swim.Water > .15);
        float reach = landing?.Reach ?? 0, raised = landing?.Lift ?? 0, hold = landing?.Hold ?? 0;
        float lower = landing?.Lower ?? 0;
        float brace = sim.State == CastState.Fight ? .45f + .32f * (float)sim.Tension : 0;
        float pace = (float)w.Pace, run = (float)w.Run, sprint = (float)w.Sprint, phase = (float)w.Phase;
        float stride = Sin(phase) * pace, still = 1 - pace, carry = sim.State == CastState.Idle ? pace : 0;
        float charge = sim.State == CastState.Charge ? (float)sim.Charge :
            sim.State == CastState.Flight ? (float)sim.Charge * Max(0, 1 - 5 * (float)sim.Progress) : 0;
        float follow = sim.State == CastState.Flight ? Sin(Pi * SmoothStep(0, .44f, (float)sim.Progress)) : 0;
        var boat = rowing.Boat;
        float seat = rowing.Seat, drive = rowing.Drive;
        float vault = boat.Transferring ? Sin(Pi * (float)boat.Progress) : 0;
        float yaw = landing?.Heading ?? (float)(sim.State is CastState.Idle or CastState.Charge ? w.Yaw : sim.Yaw);
        float turn = (float)w.Facing - yaw + rowing.Turn;
        if (boat.Transferring)
        {
            float progress = (float)boat.Progress;
            turn = LerpAngle(-yaw, -(float)boat.TransferYaw, SmoothStep(0, .24f, progress));
            turn = LerpAngle(turn, boat.Leaving ? -yaw : -(float)boat.Yaw,
                SmoothStep(boat.Leaving ? .74f : .67f, 1, progress));
        }
        heading.Position = new Vector3((float)w.X, (float)w.Feet, (float)w.Z) + (landing?.Shift ?? Vector3.Zero);
        if (w.Swim.Swimming && !boat.Transferring)
        {
            Stroke(w, t);
            return;
        }
        heading.Basis = Rotate(0, turn) * Rotate(0, 0, boat.Aboard ? rowing.Roll : 0);
        crank = Lerp(crank, sim.Reel && !sim.Taut ? 1 : 0, 1 - Exp(-14 * dt));
        float flex = sim.State switch {
            CastState.Fight => .67f + .8f * (float)sim.Tension + (sim.Surge ? .33f : 0) + .1f * Sin(t * 11),
            CastState.Bite => .8f + .52f * Exp(-6 * (float)sim.Elapsed) + .17f * Sin(t * 21),
            CastState.Caught => .27f * (hold - raised),
            _ => 1.17f * charge - .98f * follow + .21f * crank
        };
        load = Lerp(load, flex, 1 - Exp(-18 * dt));
        float pump = crank * .47f * Sin(5 * t), breath = .77f * Sin(1.68f * t) + .23f * Sin(3.36f * t - .4f);
        float winded = SmoothStep(0, .8f, (float)w.Resting) * (1 - SmoothStep(4.45f, 5, (float)w.Resting));
        float settle = still * (1 - seat) * (1 - vault) * Sin(.83f * t + .36f * Sin(.65f * t));
        float lean = -winded * (.27f + .035f * Sin(t * 6)) + .29f * charge - .39f * follow -
            run * (.13f + .1f * sprint) - .104f * carry - .089f * crank + .31f * brace - .36f * lower;
        float twist = -.59f * charge + .34f * follow + stride * (.104f + .041f * run + .055f * sprint) +
            .18f * crank + .024f * settle + .11f * reach - .2f * brace, roll = -.038f * stride + .015f * settle;
        lean = Lerp(lean, rowing.Lean, drive) - vault * (boat.Leaving ? .11f : .38f);
        twist = Lerp(twist, rowing.Twist, drive);
        rotation = Rotate(lean, twist, roll);
        float cycle = Cos(2 * phase), hip = Lerp(.85f + .048f * cycle,
            .895f + .015f * sprint + .049f * Pow((1 - cycle) / 2, 3), run) - .13f * run * (1 - run);
        float y = Lerp(.002f * breath + .86f * (1 - Cos(lean)) - .05f * charge - .088f * brace - .133f * lower,
            hip - .88f * Shape.Y * Cos(lean), pace);
        var standing = new Vector3(.025f * pace * Cos(phase) + .013f * settle, y - .16f * vault,
            .156f * (charge - follow) - .008f * carry - .88f * Shape.Y * Sin(lean));
        // Keep the sit bones over the centre thwart through the pull and the cast.
        var sitting = Vector3.Up * (.135f + (float)boat.Spec.SeatRise) - rotation.Y * (.88f * Shape.Y);
        var center = standing.Lerp(sitting, seat);
        if (boat.Transferring && w.Swim.Swimming)
        {
            // Push up from the water to the gunwale before planting the boots.
            float climb = SmoothStep(.05f, .78f, (float)boat.Progress);
            center.Y -= 1.34f * (1 - climb);
        }
        body.Transform = new(rotation * Basis.FromScale(Shape), center);
        Pose("Head", new(0, 1.578f, -.034f), Rotate(-lean * .79f - .41f * reach * (1 - raised) - .126f * raised - .049f * still - .024f * pace * Cos(phase * 2 - .48f)
            + .022f * breath - .044f * still * (1 + Sin(t * 1.13f)), .13f * Tanh(1.54f * Sin(.62f * t)) - .19f -
            twist * .62f - .49f * SmoothStep(.54f, 1, raised), -roll * .6f + .059f * raised) * Basis.FromScale(new(1.075f, .995f, 1)));
        float blink = Exp(-Pow(Sin(.81f * t + .42f + .46f * Sin(.76f * t)) * 18, 2));
        float smile = raised * (.86f + .08f * Sin(2.06f * t));
        Blend("Complexion", "Smile", smile);
        Blend("SmileDetail", "Smile", smile);
        Blend("Eyes", "Smile", smile * (1 - blink));
        Blend("Eyes", "Blink", Max(.04f, blink));
        Blend("Eyes", "Look", (1 - blink) * .31f * Tanh(4 * Sin(1.24f * t + .82f * Sin(t * .59f))));
        var pelvis = Rotate(.083f * run * pace - .53f * rowing.Lean * seat * drive, -(.19f + .084f * run) * stride, .06f * stride);
        Pose("Pelvis", Pivot("Pelvis"), pelvis);
        // Tuck the boots under the knees when turning across the narrow beam.
        float tuck = seat * Pow(Abs(Sin(turn + (float)boat.Yaw)), 3);
        Leg(w, -1, "L", pelvis, charge, follow, seat, vault, tuck, boat);
        Leg(w, 1, "R", pelvis, charge, follow, seat, vault, tuck, boat);

        var rod = tackle.Rod;
        rod.Visible = !boat.Transferring && drive < .25f;
        rod.Position = body.Transform * new Vector3(.171f + .07f * charge + .21f * carry + .04f * run + .395f * reach,
            1.15f + .107f * hold - .348f * reach + .117f * brace + .31f * charge + .044f * still - .22f * winded + .052f * carry * stride -
            .12f * carry - .031f * crank + .086f * pump,
            -.413f + .253f * reach - .098f * still * (1 - reach) * (1 - charge) + .098f * crank + .207f * charge - .235f * follow +
            .14f * carry - .12f * stride * carry);
        float wade = !boat.Transferring ? SmoothStep(.7f, 1.33f, (float)w.Swim.Water) : 0;
        rod.Position += Vector3.Up * (.38f * wade);
        rod.Rotation = new(.35f + 1.07f * hold + .32f * reach + .66f * brace + charge * 2.35f - .27f * follow + (lift ? .5f : (float)sim.Lift) + .015f * breath -
            .226f * crank + .068f * pump + carry * (.048f + .047f * stride),
            -.34f + .21f * carry + .33f * charge - .31f * crank + .29f * follow - .43f * reach - .23f * brace, 1.13f * reach * (1 - raised) - Min(.53f, load * .46f));
        if (landing != null)
        {
            float butt = (rod.Basis * new Vector3(0, 0, .35f)).Y;
            var origin = rod.Position;
            origin.Y = Max(origin.Y, .056f - butt);
            rod.Position = origin;
        }
        tackle.Wind(sim, dt, load);
        var grip = rotation.Inverse() * rod.Basis;
        var hand = (grip * Rotate(0, 0, -Pi / 2)).Slerp(Basis.Identity, Max(carry, SmoothStep(0, .8f, hold))) *
            Rotate(0, 0, -.2f * reach + .17f * stride * carry) * Rotate(-.38f * reach * (1 - raised), 0);
        var local = body.Transform.AffineInverse();
        var right = local * rod.Position + grip * new Vector3(.005f, .003f, .065f);
        var left = local * tackle.Knob + hand * new Vector3(0, .003f, .052f);
        left = left.Lerp(new(-.31f, .754f + .194f * run + .038f * stride * stride - (.147f + .065f * sprint) * stride * run,
            -.127f - .152f * run + (.383f - .136f * run + .084f * sprint) * stride), carry);
        left = left.Lerp(new(-.204f, 1.03f + .511f * raised + wade * (.6f - .36f * raised) - .082f * lower + .008f * raised * Sin(t * 2.28f),
            -.596f - .084f * lower - .041f * raised), reach);
        if (drive > 0 || boat.Transferring)
        {
            RowHand(0, rowing, vault, ref left, ref hand);
            RowHand(1, rowing, vault, ref right, ref grip);
        }
        Grip = body.ToGlobal(left + hand * new Vector3(.018f, .012f, -.079f));
        Arm(-1, "L", left, hand, .43f * charge, .006f * breath - .015f * stride - .016f * carry);
        Arm(1, "R", right, grip, .43f * charge, .006f * breath + .015f * stride);
        Fingers(left, hand, Max(carry * .28f, (landing?.Open ?? 0) * (.37f + .63f * reach)));
    }

    private void RowHand(int i, Rowing row, float vault, ref Vector3 wrist, ref Basis palm)
    {
        int s = 2 * i - 1;
        var boat = row.Boat;
        if (boat.Transferring)
        {
            var target = boat.Leaving ? new Vector3(s * .47f, 1.34f - s * .26f, .53f * s)
                : new Vector3(s * .32f, .91f, -.454f);
            var contact = new Vector3(s * .233f, row.Hull.Position.Y + (float)boat.Spec.Deck + .114f - heading.Position.Y,
                row.Rail + .058f);
            wrist = wrist.Lerp(target, vault).Lerp(body.Transform.AffineInverse() * contact, row.Contact);
            palm = palm.Slerp(Basis.Identity, vault);
            return;
        }

        // Work in the actual scaled body frame, including the hull's roll.
        var local = body.GlobalTransform.AffineInverse() * row.Hull.GlobalTransform;
        var axis = (local.Basis * row.Axes[i]).Normalized();
        if (row.Axes[i].X < 0) axis = -axis;
        var handle = i == 0 ? Vector3.Up : Vector3.Back;
        var grip = new Basis(new Quaternion(handle, axis));
        palm = palm.Slerp(Basis.Identity.Slerp(grip, row.Reach), row.Drive);
        var restHand = body.Transform.AffineInverse() * new Vector3(s * .171f, .332f, -.318f);
        var offset = i == 0 ? new Vector3(0, 0, -.067f) : new Vector3(-.005f, -.003f, -.065f);
        var targetGrip = local * row.Grips[i] - palm * offset;
        wrist = wrist.Lerp(restHand.Lerp(targetGrip, row.Reach), row.Drive);
    }

    private static Vector3 Joint(Vector3 axis, Vector3 pole, float span, float upper, float lower)
    {
        float along = (span * span + upper * upper - lower * lower) / (2 * span);
        return axis * along + pole.Slide(axis).Normalized() * Sqrt(Max(0, upper * upper - along * along));
    }

    private void Leg(Walker w, int s, string side, Basis pelvis, float charge, float follow, float seat, float vault, float tuck, Rowboat boat)
    {
        float pace = (float)w.Pace;
        var path = w.Foot(s < 0);
        float x = s * Lerp(.155f, .118f - .035f * (float)w.Run, pace);
        float z = Lerp(s * (.06f + .16f * charge + .14f * follow), path.Z, pace);
        var world = heading.Transform * new Vector3(x, 0, z);
        float ground = boat.Aboard || seat > 0 || vault > 0 ? 0 : Clamp((float)(w.Floor(world.X, world.Z) - w.Feet), -.12f, .18f);
        var foot = body.Transform.AffineInverse() * new Vector3(x, .101f + path.Lift * pace + ground + vault * (.17f + .09f * s), z - s * vault * .21f);
        var hip = Pivot("Pelvis") + pelvis * new Vector3(s * .104f, 0, 0);
        var axis = foot - hip;
        var knee = hip + Joint(axis.Normalized(), Vector3.Forward, axis.Length(), .41059f, .37365f);
        bool kayak = boat.Spec.Kind == "Kayak";
        var thigh = rotation.Inverse() * Rotate(kayak ? 1.79f : 1.607f, 0);
        var bent = hip + thigh * new Vector3(0, -.41f, -.022f);
        knee = knee.Lerp(bent, seat);
        foot = foot.Lerp(bent + thigh * Rotate((kayak ? -.55f : boat.Spec.Adjustable ? -1.42f : -.94f) - .72f * tuck, 0) * new Vector3(0, -.373f, .022f), seat);
        Bone("Thigh" + side, hip, knee, new(0, -.41f, -.022f));
        Bone("Shin" + side, knee, foot, new(0, -.373f, .022f));
        Pose("Boot" + side, foot, rotation.Inverse() * Rotate(Lerp(path.Pitch * pace, kayak ? .16f : boat.Spec.Adjustable ? -.47f : .009f, seat), 0));
    }

    private void Bone(string name, Vector3 a, Vector3 b, Vector3 bind)
    {
        var delta = b - a;
        var turn = new Basis(new Quaternion(bind.Normalized(), delta.Normalized()));
        int i = bones[name];
        skeleton.SetBonePose(i, new(turn * rest[i].Basis * Basis.FromScale(new(1, delta.Length() / bind.Length(), 1)), a));
    }

    private void Arm(int s, string side, Vector3 wrist, Basis palm, float sweep, float rise)
    {
        var a = new Vector3(s * .209f, 1.342f + rise + .067f * SmoothStep(1.24f, 1.86f, wrist.Y),
            -.064f * SmoothStep(.27f, .67f, -wrist.Z));
        var vector = (wrist - a) * Shape;
        float distance = vector.Length(), follow = Clamp(distance - .59f, 0, .085f);
        var axis = vector.Normalized();
        a += axis * follow / Shape;
        float span = Max(.002f, distance - follow);
        var elbow = a + Joint(axis, new(s * (.42f + sweep), -1, .64f - sweep * 2.38f), span, .301f, .299f) / Shape;
        Blend("Sleeve" + side, "Flex", 1 - SmoothStep(.29f, .6f, span));
        Bone("Upper" + side, a, elbow, Vector3.Down * .376f);
        Bone("Fore" + side, elbow, wrist, Vector3.Down * .3f);
        Pose("Wrist" + side, wrist, palm);
    }

    private void Fingers(Vector3 wrist, Basis hand, float open)
    {
        var origin = Pivot("WristL");
        for (int i = 0; i < 4; i++)
        {
            string finger = "Base" + i, tip = "Tip" + i;
            float f = SmoothStep(.026f * i, .85f + .05f * i, open);
            var start = wrist + hand * (Pivot(finger) - origin);
            var curl = hand * Rotate((1.5f - i) * f * .071f, -1.14f - .026f * i + f * (1.01f + .075f * i));
            Pose(finger, start, curl);
            Pose(tip, start + curl * (Pivot(tip) - Pivot(finger)), curl * Rotate(0, -1.16f - .057f * i + f * (1.04f + .057f * i)));
        }
        Pose("Thumb", wrist + hand * (Pivot("Thumb") - origin), hand * Rotate(.37f * (1 - open), .26f - .85f * open));
    }
}
