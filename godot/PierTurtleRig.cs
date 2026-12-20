using Godot;
using static Godot.Mathf;

internal sealed class PierTurtleRig
{
    private readonly Node3D model;
    private readonly Skeleton3D rig;
    private readonly ShaderMaterial paint = new();
    private readonly int head, eyes;
    private readonly ShaderMaterial contact = new();
    private readonly MeshInstance3D shadow;
    private readonly Vector3[] prints = new Vector3[4];
    private readonly record struct Leg(int Upper, int Lower, int Foot);
    private readonly Leg[] legs = new Leg[4];

    internal PierTurtleRig(Node3D animal)
    {
        model = animal;
        var skeletons = model.FindChildren("*", "Skeleton3D", true, false);
        if (skeletons.Count != 1) throw new System.IO.InvalidDataException("Expected one pier turtle skeleton");
        rig = (Skeleton3D)skeletons[0];
        int Bone(string name)
        {
            int index = rig.FindBone(name);
            if (index < 0) throw new System.IO.InvalidDataException($"Rebuild wildlife.glb with pier turtle joint {name}");
            return index;
        }
        head = Bone("Head");
        eyes = Bone("Detail");
        for (int i = 0; i < legs.Length; i++) legs[i] = new(Bone($"Upper{i}"), Bone($"Lower{i}"), Bone($"Foot{i}"));
        paint.Shader = GD.Load<Shader>("res://PierTurtle.gdshader");
        paint.SetShaderParameter("cheek", GD.Load<Texture2D>("res://data/pier-turtle.svg"));
        foreach (MeshInstance3D mesh in model.FindChildren("*", "MeshInstance3D", true, false))
            mesh.MaterialOverride = paint;
        // The lake-wide shadow map cannot resolve the gap under a 10 mm toe.
        contact.Shader = GD.Load<Shader>("res://PierContact.gdshader");
        contact.SetShaderParameter("slope", (float)(Stillness.Drop / Stillness.RampRun));
        shadow = new MeshInstance3D {
            Mesh = new PlaneMesh { Size = new(.407f, .54f), SubdivideDepth = 63 },
            MaterialOverride = contact, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            Layers = 2, ExtraCullMargin = .16f, VisibilityRangeEnd = 18 };
        model.AddChild(shadow);
    }

    private Vector3 Rest(int bone) => rig.GetBoneRest(bone).Origin;

    internal Vector3 Pose(Dock dock, PierTurtleMotion pose, float cloud)
    {
        var q = dock.Offset(pose.Along, Stillness.RampX);
        var point = new Vector3((float)q.X, pose.Height, (float)q.Z);
        var facing = new Basis(Vector3.Up, Pi - (float)dock.Yaw);
        var shell = Basis.FromEuler(new(pose.Pitch, pose.Yaw, pose.Roll));
        model.GlobalTransform = new(facing * shell, point);
        paint.SetShaderParameter("cloud_cover", cloud);
        paint.SetShaderParameter("coverage", pose.Coverage);
        rig.SetBonePosePosition(head, Rest(head) + new Vector3(0, -.015f, .073f) * (1 - pose.Reach));
        rig.SetBonePoseRotation(head, Quaternion.FromEuler(new(pose.Raise, pose.Look, 0)));
        rig.SetBonePoseScale(eyes, new(1, pose.Blink, 1));
        for (int i = 0; i < legs.Length; i++) PoseLeg(i, pose, shell.Transposed());
        shadow.Visible = pose.Swim < 1;
        if (shadow.Visible)
        {
            shadow.GlobalTransform = new(facing, new(point.X, (float)Stillness.Deck + .0008f, point.Z));
            contact.SetShaderParameter("crest", (float)Stillness.RampTop - pose.Along);
            contact.SetShaderParameter("strength", 1 - pose.Swim);
            contact.SetShaderParameter("feet", prints);
        }
        return point;
    }

    private void PoseLeg(int i, PierTurtleMotion p, Basis inverse)
    {
        var bones = legs[i];
        var shoulder = Rest(bones.Upper);
        var elbow = Rest(bones.Lower);
        var wrist = Rest(bones.Foot);
        float side = Sign(wrist.X);
        float end = i < 2 ? 1 : -1;
        var step = p.Step(i);
        var surface = new Basis(Vector3.Right, step.Angle);
        var target = new Vector3(wrist.X, PierTurtleMotion.Board(step.Plant) + step.Lift - p.Height,
            PierTurtleMotion.Station(step.Plant) - p.Along) + surface.Y * wrist.Y;
        var foot = inverse * target;
        var toes = surface * new Basis(Vector3.Up, side * (i < 2 ? -.21f : -.72f));
        var center = target - toes.Z * .017f;
        prints[i] = new(center.X, center.Z, (1 - p.Release) * (1 - SmoothStep(0, .024f, step.Lift)));
        var flat = inverse * toes;
        // As the plastron slides, bring the feet alongside it. Alternate
        // broad backward sweeps with a narrow recovery once in open water.
        float phase = p.Stroke + (i is 0 or 3 ? 0 : Pi) + (i < 2 ? 0 : .46f);
        float paddle = Sin(phase);
        float free = Max(p.Swim, p.Release);
        var tucked = new Vector3(side * .112f, .032f, -.116f * end);
        var swimming = new Vector3(side * (.137f + .023f * Cos(phase)), .043f + .014f * Cos(phase),
            -.081f * end + .052f * paddle);
        foot = foot.Lerp(tucked.Lerp(swimming, p.Swim), free);
        var fold = Quaternion.FromEuler(new(.06f - .24f * p.Swim, -side * (.34f + p.Swim * (1.04f + .62f * paddle)), side * .31f));
        rig.SetBonePosePosition(bones.Foot, foot);
        rig.SetBonePoseRotation(bones.Foot, flat.GetRotationQuaternion().Slerp(fold, free));

        // Solve the bent elbow in a plane facing outward, with the foot fixed.
        var axis = (foot - shoulder).Normalized();
        var pole = new Vector3(side, .74f, 1.22f * end).Slide(axis).Normalized();
        float a = shoulder.DistanceTo(elbow), b = elbow.DistanceTo(wrist);
        float d = Clamp(foot.DistanceTo(shoulder), Abs(a - b) + .001f, a + b - .001f);
        float along = (a * a - b * b + d * d) / (2 * d);
        var joint = shoulder + axis * along + pole * Sqrt(Max(0, a * a - along * along));
        var dockJoint = inverse.Transposed() * joint;
        float plank = (float)Stillness.Deck - Max(0, p.Along + dockJoint.Z - (float)Stillness.RampTop)
            * (float)(Stillness.Drop / Stillness.RampRun);
        dockJoint.Y = Max(dockJoint.Y, plank - p.Height + .023f);
        joint = joint.Lerp(inverse * dockJoint, 1 - p.Swim);
        rig.SetBonePoseRotation(bones.Upper, new Quaternion((elbow - shoulder).Normalized(), (joint - shoulder).Normalized()));
        rig.SetBonePosePosition(bones.Lower, joint);
        rig.SetBonePoseRotation(bones.Lower, new Quaternion((wrist - elbow).Normalized(), (foot - joint).Normalized()));
    }
}
