using Godot;
using static Godot.Mathf;

// The body stays in shore coordinates. Each hand targets the moving transom in that frame.
internal sealed class RaccoonRig
{
    private readonly Node3D body;
    private readonly Skeleton3D rig;
    private readonly ShaderMaterial coat = new();
    private readonly int hip, chest, head, eyes, tail, tip;
    private readonly record struct Side(int Arm, int Elbow, int Paw, int Digits, int Foot, int Knee, int Ear);
    private readonly Side[] sides = new Side[2];

    internal RaccoonRig(Node3D model)
    {
        body = model;
        var rigs = model.FindChildren("*", "Skeleton3D", true, false);
        if (rigs.Count != 1) throw new System.IO.InvalidDataException("Rebuild wildlife.glb with the raccoon armature");
        rig = (Skeleton3D)rigs[0];
        int Bone(string name)
        {
            int index = rig.FindBone(name);
            if (index < 0) throw new System.IO.InvalidDataException($"Raccoon rig needs {name}");
            return index;
        }
        hip = Bone("Hip");
        chest = Bone("Chest");
        head = Bone("Head");
        eyes = Bone("Detail");
        tail = Bone("Tail");
        tip = Bone("Tip");
        for (int i = 0; i < 2; i++)
            sides[i] = new(Bone($"Arm{i}"), Bone($"Elbow{i}"), Bone($"Paw{i}"), Bone($"Digits{i}"),
                Bone($"Foot{i}"), Bone($"Knee{i}"), Bone($"Ear{i}"));
        coat.Shader = GD.Load<Shader>("res://Raccoon.gdshader");
        coat.SetShaderParameter("markings", GD.Load<Texture2D>("res://data/raccoon.svg"));
        foreach (MeshInstance3D mesh in model.FindChildren("*", "MeshInstance3D", true, false))
            mesh.MaterialOverride = coat;
    }

    private Vector3 Rest(int index) => rig.GetBoneRest(index).Origin;
    private void Rotate(int index, Vector3 euler) => rig.SetBonePoseRotation(index, Quaternion.FromEuler(euler));

    internal void Pose(Lake lake, Transform3D start, Node3D hull, float age, float exit, float cloud)
    {
        var p = RaccoonMotion.At(age, exit);
        float t = age + exit;
        var basePoint = start * new Vector3(0, 0, RaccoonMotion.Bank + p.Back);
        basePoint.Y = (float)lake.Grade(basePoint.X, basePoint.Z);
        var facing = start.Basis * new Basis(Vector3.Up, p.Turn);
        body.GlobalTransform = new(facing, basePoint);
        var local = body.GlobalTransform.AffineInverse() * hull.GlobalTransform;
        float Ground(float x, float z)
        {
            var at = basePoint + facing * new Vector3(x, 0, z);
            return (float)lake.Grade(at.X, at.Z) - basePoint.Y;
        }
        // Match both directions of the bank slope under a planted sole.
        Basis Sole(float x, float z)
        {
            float pitch = Atan2(Ground(x, z - .09f) - Ground(x, z + .03f), .12f);
            float roll = Atan2((Ground(x + .04f, z) - Ground(x - .04f, z)) * Cos(pitch), .08f);
            return new Basis(Vector3.Right, pitch) * new Basis(Vector3.Back, roll);
        }
        coat.SetShaderParameter("coverage", p.Visibility);
        coat.SetShaderParameter("cloud_cover", cloud);

        float low = 1 - p.Rise;
        float beat = Tau * p.Cycle;
        float bob = -.013f * Cos(beat * 2) * p.Speed;
        float grade = Atan2(Ground(0, -.33f), .33f);
        var pelvis = new Vector3(.012f * p.Sway, .18f + low * .061f + bob, .009f * p.Rise);
        rig.SetBonePosePosition(hip, pelvis);
        var trunk = Basis.FromEuler(new(-low * (1.125f - grade), .043f * p.Sway, .042f * p.Sway));
        var support = local * new Vector3(0, RaccoonMotion.Top, RaccoonMotion.Rail);
        float breath = p.Rise * (.005f * Sin(t * 3.7f) - .011f * p.Sniff);
        var pivot = pelvis + Vector3.Up * (breath + p.Rise * .53f * (support.Y - .5f));
        rig.SetBonePosePosition(chest, pivot);
        rig.SetBonePoseRotation(chest, trunk.GetRotationQuaternion());
        Vector3 Follow(int bone) => pivot + trunk * (Rest(bone) - Rest(chest));

        // Lead the wrists with the chin, even at the high point of the hull's bob.
        var neck = Follow(head) + new Vector3(0, .015f * p.Rise + .046f * low, -.018f * p.Sniff);
        float clearance = support.Y + .103f - .006f * p.Sniff;
        neck.Y += SmoothStep(.38f, .71f, p.Rise) * Max(0, clearance - neck.Y);
        rig.SetBonePosePosition(head, neck);
        Rotate(head, new(-.122f - .041f * p.Sniff + .021f * Sin(t * 4) + low * (grade + .072f),
            p.Look, .054f * p.Look + .024f * p.Sway));
        rig.SetBonePoseScale(eyes, new(1, p.Blink, 1));
        for (int i = 0; i < 2; i++)
        {
            var side = sides[i];
            float sign = i == 0 ? -1 : 1;
            Rotate(side.Ear, new(-.12f * p.Flick, sign * p.Flick * .33f, sign * p.Flick * .18f));
            var step = p.Step(i, false);
            float x = step.X;
            float z = step.Back;
            var sole = Sole(x, z);
            var foot = new Vector3(x, Ground(x, z) + .022f / sole.Y.Y + step.Lift * .079f, z);
            rig.SetBonePosePosition(side.Foot, foot);
            rig.SetBonePoseRotation(side.Foot, (sole * Basis.FromEuler(new(-step.Lift * .35f, step.Yaw - sign * .13f, 0))).GetRotationQuaternion());
            rig.SetBonePosePosition(side.Knee, Rest(side.Knee) + (pelvis - Rest(hip)) * .57f
                + (foot - Rest(side.Foot)) * .43f + new Vector3(0, 0, -.033f * (low + step.Lift)));

            var stride = p.Step(i, true);
            float reach = p.Reach(i);
            float grip = p.Grip(i, t);
            float padZ = -.34f + stride.Back;
            var palm = Sole(stride.X, padZ);
            var pad = new Vector3(stride.X, Ground(stride.X, padZ) + .022f / palm.Y.Y + stride.Lift * .082f, padZ);
            var rail = local * new Vector3(sign * .126f, RaccoonMotion.Top + .023f, RaccoonMotion.Rail);
            // Clear the rim before extending the wrists. Release in the opposite order.
            var paw = pad.Lerp(rail, reach);
            float landing = Pow(reach, 8);
            paw.Y += .146f * Sin(Pi * reach) + .20f * landing * (1 - landing);
            paw.Z += .155f * Sin(Pi * reach);
            var shoulder = Follow(side.Arm);
            var elbow = shoulder.Lerp(paw, .425f) + new Vector3(sign * .016f, -.083f * reach, .053f * (1 - reach));
            void Segment(int a, int b, Vector3 from, Vector3 to)
            {
                rig.SetBonePosePosition(a, from);
                rig.SetBonePoseRotation(a, new Quaternion((Rest(b) - Rest(a)).Normalized(), (to - from).Normalized()));
            }
            Segment(side.Arm, side.Elbow, shoulder, elbow);
            Segment(side.Elbow, side.Paw, elbow, paw);
            rig.SetBonePosePosition(side.Paw, paw);
            rig.SetBonePoseRotation(side.Paw, (palm * Basis.FromEuler(new(-.24f * stride.Lift, stride.Yaw, 0))).GetRotationQuaternion()
                .Slerp(local.Basis.GetRotationQuaternion(), reach));
            Rotate(side.Digits, new(.51f * (1 - grip), 0, 0));
        }
        // Sweep the brush around the haunch and follow the slope along its curved path.
        float wave = -.99f * p.Rise + .09f * Sin(t * 2.16f) + .13f * p.Sway - .48f * Sin(p.Turn);
        float curl = wave - .80f * p.Rise + .19f * Sin(t * 2.16f - 1.25f);
        var root = Rest(tail) + pelvis - Rest(hip);
        var end = root + new Vector3(.24f * Sin(wave), 0, .24f * Cos(wave));
        end.Y = Ground(end.X, end.Z) + .087f + low * .061f;
        rig.SetBonePosePosition(tail, root);
        rig.SetBonePosePosition(tip, end);
        Rotate(tail, new(Atan2(root.Y - end.Y, .24f) - .356f, wave, 0));
        float ground = Ground(end.X + .29f * Sin(curl), end.Z + .29f * Cos(curl));
        Rotate(tip, new(Atan2(end.Y - ground - .053f - low * .054f, .29f) - .10f, curl, 0));
    }
}
