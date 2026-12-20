using Godot;
using static Godot.Mathf;

internal sealed class ChickadeeRig
{
    private readonly Node3D bird;
    private readonly Skeleton3D rig;
    private readonly ShaderMaterial feathers = new();
    private readonly int breast, head, eyes, tail;
    private readonly record struct Side(int Wing, int Wrist, int Fan, int Foot, int Leg);
    private readonly Side[] sides = new Side[2];
    private readonly int[,] primaries = new int[2, 5];
    private Transform3D launch;

    internal ChickadeeRig(Node3D model)
    {
        bird = model;
        var skeletons = model.FindChildren("*", "Skeleton3D", true, false);
        if (skeletons.Count != 1) throw new System.IO.InvalidDataException("Expected one chickadee skeleton");
        rig = (Skeleton3D)skeletons[0];
        int Bone(string name)
        {
            int index = rig.FindBone(name);
            if (index < 0) throw new System.IO.InvalidDataException($"Rebuild wildlife.glb with chickadee joint {name}");
            return index;
        }
        breast = Bone("Breast");
        head = Bone("Head");
        eyes = Bone("Detail");
        tail = Bone("Tail");
        for (int i = 0; i < 2; i++)
        {
            for (int j = 0; j < 5; j++) primaries[i, j] = Bone($"Primary{i}_{j}");
            sides[i] = new(Bone($"Wing{i}"), Bone($"Wrist{i}"), Bone($"Fan{i}"), Bone($"Foot{i}"), Bone($"Leg{i}"));
        }
        feathers.Shader = GD.Load<Shader>("res://Chickadee.gdshader");
        feathers.SetShaderParameter("markings", GD.Load<Texture2D>("res://data/chickadee.svg"));
        foreach (MeshInstance3D mesh in model.FindChildren("*", "MeshInstance3D", true, false))
            mesh.MaterialOverride = feathers;
    }

    private void Rotate(int bone, Vector3 euler) => rig.SetBonePoseRotation(bone, Quaternion.FromEuler(euler));

    internal void Pose(Stillness visit, Node3D hull, float cloud)
    {
        var p = ChickadeeMotion.At(visit.Age, visit.Exit);
        float side = visit.Side;
        if (p.Flight == 0)
        {
            // Rowboat gunwale at station 20/32, forward of the oar sweep.
            var perch = hull.GlobalTransform.TranslatedLocal(new(.488f * side, .488f, -1.3375f));
            var offset = new Vector3(2.3f * side * p.Approach, p.Height, -2.1f * p.Approach);
            launch = perch.TranslatedLocal(offset).RotatedLocal(Vector3.Up, side * 2.42f);
            bird.GlobalTransform = launch;
        }
        else
        {
            var heading = new Basis(Vector3.Up, -(float)visit.ShoreYaw);
            float u = p.Flight;
            var rise = Vector3.Up * (2.6f * u + .19f * SmoothStep(0, .16f, u));
            var distance = 9 * u * (.28f + .72f * u);
            bird.GlobalTransform = new(launch.Basis.Slerp(heading, SmoothStep(0, .21f, u)),
                launch.Origin + rise - heading.Z * distance);
        }
        feathers.SetShaderParameter("coverage", p.Coverage);
        feathers.SetShaderParameter("cloud_cover", cloud);
        var chest = rig.GetBoneRest(breast).Origin - Vector3.Up * p.Compression;
        rig.SetBonePosePosition(breast, chest);
        Rotate(breast, new(p.Pitch, 0, 0));
        Rotate(head, new(p.Nod, p.Look * side, p.Tilt * side));
        rig.SetBonePoseScale(eyes, new(1, p.Blink, 1));
        Rotate(tail, new(p.Tail, 0, 0));
        for (int i = 0; i < 2; i++)
        {
            float s = i == 0 ? -1 : 1;
            var b = sides[i];
            // Sweep the folded vanes out, turn their broad faces up, then beat and flex.
            float sweep = p.Open * (2 - p.Open);
            float roll = p.Open * p.Open;
            var wing = new Basis(Vector3.Back, s * p.Stroke * p.Open)
                * new Basis(Vector3.Right, 1.30f * roll) * new Basis(Vector3.Up, s * 1.46f * sweep);
            rig.SetBonePoseRotation(b.Wing, wing.GetRotationQuaternion());
            Rotate(b.Wrist, new((.23f + p.Wrist) * roll, s * .25f * p.Open, 0));
            for (int j = 0; j < 5; j++)
                Rotate(primaries[i, j], new((1.5f - j) * .145f * p.Open, 0, 0));
            Rotate(b.Fan, new(0, s * .29f * p.Fan, 0));

            var rest = rig.GetBoneRest(b.Foot).Origin;
            // Stagger the two feet along the curved rail. Its rise is 47 mm per metre.
            var foot = rest + new Vector3(0, 0, .47f * side * rest.X);
            foot.Y -= .047f * (foot.Z * Cos(2.42f) - foot.X * side * Sin(2.42f));
            foot = foot.Lerp(rest + new Vector3(0, .029f, .028f), p.Tuck);
            rig.SetBonePosePosition(b.Foot, foot);
            Rotate(b.Foot, new(-.036f - .95f * p.Tuck, -.12f * s, .031f * side));
            var shin = rig.GetBoneRest(b.Leg).Origin;
            var upper = new Vector3(rest.X, .027f, .014f);
            var knee = chest + new Basis(Vector3.Right, p.Pitch) * (upper - rig.GetBoneRest(breast).Origin);
            rig.SetBonePosePosition(b.Leg, foot);
            rig.SetBonePoseRotation(b.Leg, new Quaternion((upper - shin).Normalized(), (knee - foot).Normalized()));
        }
    }
}
