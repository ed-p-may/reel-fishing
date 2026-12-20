using Godot;

internal sealed class KayakOtterRig
{
    private readonly Node3D model;
    private readonly Skeleton3D rig;
    private readonly ShaderMaterial coat = new();
    private readonly int head, neck, eyes, tail, tip;
    private readonly int[] feet = new int[4], ankles = new int[4];

    internal KayakOtterRig(Node3D animal)
    {
        model = animal;
        var rigs = model.FindChildren("*", "Skeleton3D", true, false);
        if (rigs.Count != 1) throw new System.IO.InvalidDataException("Expected one kayak otter skeleton");
        rig = (Skeleton3D)rigs[0];
        int Bone(string name)
        {
            int index = rig.FindBone(name);
            if (index < 0) throw new System.IO.InvalidDataException($"Rebuild wildlife.glb with otter joint {name}");
            return index;
        }
        neck = Bone("Neck");
        head = Bone("Head");
        eyes = Bone("Detail");
        tail = Bone("Tail");
        tip = Bone("Tip");
        for (int i = 0; i < 4; i++)
        {
            feet[i] = Bone($"Foot{i}");
            ankles[i] = Bone($"Ankle{i}");
        }
        coat.Shader = GD.Load<Shader>("res://Otter.gdshader");
        coat.SetShaderParameter("kayak", true);
        coat.SetShaderParameter("coat", GD.Load<Texture2D>("res://data/coat.png"));
        coat.SetShaderParameter("fur", GD.Load<Texture2D>("res://data/otter-fur.svg"));
        foreach (MeshInstance3D mesh in model.FindChildren("*", "MeshInstance3D", true, false))
        {
            mesh.MaterialOverride = coat;
            mesh.Layers = 2;
        }
    }

    private void Rotate(int bone, Vector3 angles) => rig.SetBonePoseRotation(bone, Quaternion.FromEuler(angles));

    internal Vector3 Pose(Transform3D start, int side, KayakOtterMotion p, float cloud)
    {
        var bow = new Vector3(side * KayakOtterMotion.Side, 0, -KayakOtterMotion.Bow);
        var facing = start.Basis * Basis.LookingAt(-bow);
        var anchor = start * bow + facing * new Vector3(side * p.Drift, p.Height, .269f - p.Advance);
        var pose = Basis.FromEuler(new(p.Pitch, side * p.Turn, p.Roll));
        model.GlobalTransform = new(facing * pose.Scaled(Vector3.One * KayakOtterMotion.Scale), anchor);
        coat.SetShaderParameter("cloud_cover", cloud);
        coat.SetShaderParameter("coverage", p.Coverage);
        Rotate(neck, new(p.Neck, side * .45f * p.Look, .32f * p.Tilt));
        Rotate(head, new(p.Nod, side * .55f * p.Look, .68f * p.Tilt));
        rig.SetBonePoseScale(eyes, new(1, p.Eye, 1));
        Rotate(tail, new(p.Tail, side * p.Sweep, 0));
        Rotate(tip, new(p.Tip, side * p.Curl, 0));
        for (int i = 0; i < feet.Length; i++)
        {
            var paw = p.Paw(i);
            Rotate(feet[i], new(paw.Swing, 0, paw.Fan));
            Rotate(ankles[i], new(paw.Ankle, 0, 0));
        }
        return rig.ToGlobal(rig.GetBoneGlobalPose(head).Origin);
    }
}
