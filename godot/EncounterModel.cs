using Godot;
using static Godot.Mathf;

// Metres, facing local -Z. Build just the admitted visitor.
internal sealed class EncounterModel
{
    public readonly Node3D Body = new();
    private readonly ShaderMaterial? shadow;
    private readonly Skeleton3D skeleton = null!;
    private readonly int[] feet = new int[4], wings = new int[2], wrists = new int[2];
    private readonly int head, tail, detail, paddle, neck, jaw, leftEar, rightEar;
    private readonly int legs, grip, tip;
    private readonly int[] ankles = [];
    private readonly int[] stifles = [], hocks = [];
    private readonly ShaderMaterial? coat;
    private static readonly SphereMesh Sphere = new() { RadialSegments = 16, Rings = 9 };
    private readonly System.Collections.Generic.Dictionary<string, StandardMaterial3D> paints = new();
    private const string Dark = "211a16", Cream = "f6edd9";
    private static readonly int[] Sides = [-1, 1];

    private static Node3D Joint(Node3D parent, float x, float y, float z)
    {
        var part = new Node3D { Position = new(x, y, z) };
        parent.AddChild(part);
        return part;
    }

    private MeshInstance3D Oval(Node3D parent, string color, float x, float y, float z,
        float a, float b, float c, float pitch = 0)
    {
        if (!paints.TryGetValue(color, out var paint))
            paints[color] = paint = new StandardMaterial3D { AlbedoColor = new Color(color), Roughness = .48f };
        var shape = new MeshInstance3D
        {
            Mesh = Sphere,
            Position = new(x, y, z),
            Scale = new(2 * a, 2 * b, 2 * c),
            Rotation = new(pitch, 0, 0),
            MaterialOverride = paint
        };
        parent.AddChild(shape);
        parts.Add(shape);
        return shape;
    }

    public EncounterModel(Encounter kind, Shader? preparedShader = null)
    {
        if (kind == Encounter.Footprint) return;
        if (kind == Encounter.Duck)
        {
            Duck();
            return;
        }
        var model = GD.Load<PackedScene>($"res://data/{kind}.glb").Instantiate<Node3D>();
        Body.AddChild(model);
        var rigs = model.FindChildren("*", "Skeleton3D", true, false);
        if (rigs.Count != 1) throw new System.IO.InvalidDataException($"Expected a single skeleton for {kind}");
        skeleton = (Skeleton3D)rigs[0];
        int Bone(string name)
        {
            int index = skeleton.FindBone(name);
            if (index < 0) throw new System.IO.InvalidDataException($"{kind} is missing {name}");
            return index;
        }
        if (kind != Encounter.Shadow) head = Bone("Head");
        if (kind is Encounter.Beaver or Encounter.Otter or Encounter.Snapper or Encounter.Humps or Encounter.Shadow) tail = Bone("Tail");
        if (kind == Encounter.Beaver)
        {
            paddle = Bone("Paddle");
            if (skeleton.GetBoneParent(paddle) != tail)
                throw new System.IO.InvalidDataException("Beaver paddle must follow the tail");
        }
        if (kind is Encounter.Moose or Encounter.Eagle or Encounter.Snapper) detail = Bone("Detail");
        if (kind == Encounter.Snapper)
        {
            neck = Bone("Neck");
            tip = Bone("Tip");
            if (skeleton.GetBoneParent(head) != neck || skeleton.GetBoneParent(detail) != head ||
                skeleton.GetBoneParent(tip) != tail)
                throw new System.IO.InvalidDataException("Rebuild Snapper.glb with Neck → Head → Detail and Tail → Tip");
            stifles = [Bone("Bend0"), Bone("Bend1"), Bone("Bend2"), Bone("Bend3")];
        }
        if (kind == Encounter.Moose)
        {
            neck = Bone("Neck");
            jaw = Bone("Jaw");
            leftEar = Bone("Ear0");
            rightEar = Bone("Ear1");
            stifles = [Bone("Stifle2"), Bone("Stifle3")];
            hocks = [Bone("Hock2"), Bone("Hock3")];
            if (skeleton.GetBoneParent(head) != neck || skeleton.GetBoneParent(jaw) != head ||
                skeleton.GetBoneParent(detail) != jaw)
                throw new System.IO.InvalidDataException("Rebuild Moose.glb with Neck → Head → Jaw → Detail");
        }
        if (kind == Encounter.Eagle)
        {
            tail = Bone("Tail");
            legs = Bone("Legs");
            grip = Bone("Grip");
            if (skeleton.GetBoneParent(grip) != legs || skeleton.GetBoneParent(detail) != legs)
                throw new System.IO.InvalidDataException("Rebuild Eagle.glb with grip and catch parented to Legs");
            for (int i = 0; i < 2; i++)
            {
                wings[i] = Bone($"Wing{i}");
                wrists[i] = Bone($"Wrist{i}");
                if (skeleton.GetBoneParent(wrists[i]) != wings[i])
                    throw new System.IO.InvalidDataException($"Rebuild Eagle.glb with Wrist{i} parented to Wing{i}");
            }
        }
        else if (kind is not (Encounter.Shadow or Encounter.Humps))
            for (int i = 0; i < 4; i++) feet[i] = Bone($"Foot{i}");
        if (kind == Encounter.Bears)
        {
            neck = Bone("Neck");
            leftEar = Bone("Ear0");
            rightEar = Bone("Ear1");
            if (skeleton.GetBoneParent(head) != neck || skeleton.GetBoneParent(leftEar) != head ||
                skeleton.GetBoneParent(rightEar) != head)
                throw new System.IO.InvalidDataException("Rebuild Bears.glb with Neck → Head → ears");
            stifles = [Bone("Knee0"), Bone("Knee1"), Bone("Knee2"), Bone("Knee3")];
            hocks = [Bone("Hock0"), Bone("Hock1"), Bone("Hock2"), Bone("Hock3")];
        }
        if (kind == Encounter.Otter)
        {
            neck = Bone("Neck");
            tip = Bone("Tip");
            if (skeleton.GetBoneParent(head) != neck || skeleton.GetBoneParent(tip) != tail)
                throw new System.IO.InvalidDataException("Rebuild Otter.glb with Neck → Head and Tail → Tip");
            ankles = new int[4];
            for (int i = 0; i < 4; i++)
            {
                ankles[i] = Bone($"Ankle{i}");
                if (skeleton.GetBoneParent(ankles[i]) != feet[i])
                    throw new System.IO.InvalidDataException($"Rebuild Otter.glb with Ankle{i} parented to Foot{i}");
            }
        }
        foreach (MeshInstance3D skin in model.FindChildren("*", "MeshInstance3D", true, false))
        {
            if (skin.Skin == null || skin.Mesh.SurfaceGetMaterial(0) is not StandardMaterial3D material)
                throw new System.IO.InvalidDataException($"Missing weighted skin or UV texture on {kind}");
            material.VertexColorUseAsAlbedo = true;
            material.AlbedoColor = Colors.White;
            material.AlbedoTexture = GD.Load<Texture2D>("res://data/coat.png");
            if (material.AlbedoTexture == null) throw new System.IO.InvalidDataException($"Missing coat texture for {kind}");
            if (kind is Encounter.Beaver or Encounter.Moose or Encounter.Eagle or Encounter.Otter or Encounter.Bears or Encounter.Snapper)
            {
                var shader = preparedShader ?? GD.Load<Shader>($"res://{kind}.gdshader")
                    ?? throw new System.IO.InvalidDataException($"Missing {kind} shader");
                coat = new ShaderMaterial { Shader = shader };
                coat.SetShaderParameter("coat", material.AlbedoTexture);
                if (kind is not (Encounter.Eagle or Encounter.Snapper))
                {
                    var mask = kind.ToString().ToLowerInvariant() + "-fur.svg";
                    var fur = GD.Load<Texture2D>($"res://data/{mask}")
                        ?? throw new System.IO.InvalidDataException($"Include {mask} in the game data");
                    coat.SetShaderParameter("fur", fur);
                }
                skin.MaterialOverride = coat;
            }
            if (kind == Encounter.Snapper) skin.Layers = 2;
            if (kind == Encounter.Shadow)
            {
                skin.Layers = 2;
                skin.CastShadow = GeometryInstance3D.ShadowCastingSetting.Off;
                shadow = new ShaderMaterial { Shader = GD.Load<Shader>("res://BassShadow.gdshader"), RenderPriority = 1 };
                skin.MaterialOverride = shadow;
            }
            if (kind == Encounter.Humps)
            {
                var crest = new ShaderMaterial { Shader = GD.Load<Shader>("res://Crests.gdshader") };
                crest.SetShaderParameter("coat", material.AlbedoTexture);
                skin.MaterialOverride = crest;
            }
            parts.Add(skin);
        }
    }

    // Exercise all imported characters in the headless export gate. Normal play
    // only instantiates the one admitted encounter.
    public static void CheckRigs()
    {
        foreach (var kind in System.Enum.GetValues<Encounter>())
        {
            if (kind is Encounter.None or Encounter.Duck or Encounter.Footprint) continue;
            var model = new EncounterModel(kind);
            try
            {
                if (model.parts.Count != 1) throw new System.IO.InvalidDataException($"Expected one skin for {kind}");
                var skin = model.parts[0];
                Angler.ValidateSkin(skin);
                using var arrays = skin.Mesh.SurfaceGetArrays(0);
                if (arrays[(int)Mesh.ArrayType.Color].AsColorArray().Length != arrays[(int)Mesh.ArrayType.Vertex].AsVector3Array().Length)
                    throw new System.IO.InvalidDataException($"Missing coat pigment on {kind}");
                if (kind is Encounter.Beaver or Encounter.Moose or Encounter.Eagle or Encounter.Otter or Encounter.Bears or Encounter.Snapper)
                {
                    var uv = arrays[(int)Mesh.ArrayType.TexUV].AsVector2Array();
                    if (!System.Array.Exists(uv, p => p.Y < .5f && p.X < .5f))
                        throw new System.IO.InvalidDataException($"Rebuild {kind}.glb with coat tile 2");
                    if (kind != Encounter.Eagle && !System.Array.Exists(uv, p => p.Y < .5f && p.X > .5f))
                        throw new System.IO.InvalidDataException($"Rebuild {kind}.glb with detail tile 3");
                }
                for (int i = 0; i < model.skeleton.GetBoneCount(); i++)
                    if (!model.skeleton.GetBoneRest(i).Basis.IsEqualApprox(Basis.Identity))
                        throw new System.IO.InvalidDataException($"Unexpected rest axes on {kind} bone {i}");
            }
            finally { model.Body.Free(); }
        }
        GD.Print("Encounter rigs ready");
    }

    // The exporter aligns each rest bone with +Y, with no object scale.
    private void Rotate(int index, Vector3 euler) => skeleton.SetBonePoseRotation(index, Quaternion.FromEuler(euler));
    public Vector3 HeadPosition => Body.ToGlobal(skeleton.GetBoneRest(head).Origin);
    public void Head(Vector3 angles) => Rotate(head, angles);
    public void Tail(Vector3 angles) => Rotate(tail, angles);

    public void Snapper(Lake lake, Dock route, SnapperMotion pose, float cloud)
    {
        coat!.SetShaderParameter("cloud_cover", cloud);
        coat.SetShaderParameter("coverage", pose.Visibility);
        Rotate(neck, new(pose.Neck, .57f * pose.Look, -.55f * pose.Roll));
        Head(new(pose.Nod, .43f * pose.Look, -.45f * pose.Roll));
        skeleton.SetBonePoseScale(detail, new(1, pose.Eye, 1));
        Tail(new(pose.TailPitch, pose.Sweep, 0));
        Rotate(tip, new(pose.TipPitch, pose.Curl, 0));
        var level = Basis.FromEuler(new Vector3(pose.Pitch, 0, pose.Roll)).Transposed();
        for (int i = 0; i < feet.Length; i++)
        {
            var pad = pose.Step(lake, route, i);
            var target = level * new Vector3(pad.Side, pad.Height - pose.Height, pose.Along - pad.Along);
            Step(i, target);
            var sole = new Basis(Vector3.Right, pad.Pitch) * new Basis(Vector3.Back, pad.Bank);
            skeleton.SetBonePoseRotation(feet[i], (level * sole).GetRotationQuaternion());
            var delta = target - FootRest(i);
            int bend = stifles[i];
            skeleton.SetBonePosePosition(bend, skeleton.GetBoneRest(bend).Origin +
                new Vector3(.54f * delta.X, .52f * delta.Y, .62f * delta.Z + (i < 2 ? .037f : -.043f) * pad.Lift));
        }
    }

    public Vector3 Bear(Lake lake, BearMotion pose, float cloud)
    {
        coat!.SetShaderParameter("cloud_cover", cloud);
        coat.SetShaderParameter("coverage", pose.Visibility);
        float cub = (1 - pose.Scale) * 2;
        skeleton.SetBonePoseScale(head, new(1 + .14f * cub, 1 + .15f * cub, 1 - .13f * cub));
        Rotate(neck, new(pose.Neck, .46f * pose.Look, -.6f * pose.Roll));
        Head(new(pose.Nod, .54f * pose.Look, -.4f * pose.Roll));
        Rotate(leftEar, new(0, .34f + pose.Ear, .16f));
        Rotate(rightEar, new(0, -.34f - .5f * pose.Ear, -.16f));
        var level = Basis.FromEuler(new Vector3(pose.Pitch, 0, pose.Roll)).Transposed();
        for (int i = 0; i < feet.Length; i++)
        {
            var paw = pose.Step(lake, i);
            var rest = FootRest(i);
            var target = level * new Vector3(rest.X, paw.Up, rest.Z + paw.Aft);
            Step(i, target);
            var sole = new Basis(Vector3.Right, paw.Angle) * new Basis(Vector3.Back, paw.Bank);
            skeleton.SetBonePoseRotation(feet[i], (level * sole).GetRotationQuaternion());
            var delta = target - rest;
            float bend = Min(.105f, Max(0, delta.Y) * .42f + .03f * paw.Bend);
            int knee = stifles[i], heel = hocks[i];
            skeleton.SetBonePosePosition(knee, skeleton.GetBoneRest(knee).Origin +
                new Vector3(.46f * delta.X, .42f * delta.Y, .46f * delta.Z + (i < 2 ? bend : -bend)));
            skeleton.SetBonePosePosition(heel, skeleton.GetBoneRest(heel).Origin +
                new Vector3(.85f * delta.X, .86f * delta.Y, .86f * delta.Z + .23f * bend));
        }
        return skeleton.ToGlobal(skeleton.GetBoneGlobalPose(head).Origin);
    }

    public void Otter(OtterMotion pose, float cloud)
    {
        coat!.SetShaderParameter("cloud_cover", cloud);
        coat.SetShaderParameter("coverage", pose.Visibility);
        Rotate(neck, new(pose.Neck, .55f * pose.Look, .62f * pose.Twist));
        Head(new(pose.Nod, .45f * pose.Look, .38f * pose.Twist));
        Tail(new(pose.Tail, pose.Sweep, -.6f * pose.Twist));
        Rotate(tip, new(pose.Tip, pose.Curl, 0));
        for (int i = 0; i < feet.Length; i++)
        {
            var paw = pose.Paw(i);
            Step(i, FootRest(i) + new Vector3(paw.Lateral, paw.Lift, -paw.Forward));
            Paw(i, paw.Swing);
            Rotate(ankles[i], new(paw.Ankle, 0, 0));
        }
    }

    public void Beaver(BeaverMotion pose, float cloud, bool contours)
    {
        coat!.SetShaderParameter("cloud_cover", cloud);
        coat.SetShaderParameter("coverage", contours ? pose.Visibility : 1f);
        Head(new(pose.HeadPitch, pose.HeadYaw, 0));
        Tail(new(pose.TailPitch, pose.TailYaw, 0));
        Rotate(paddle, new(pose.PaddlePitch, 0, 0));
        Paw(0, -1.08f);
        Paw(1, -1.08f);
        Paw(2, pose.LeftKick);
        Paw(3, pose.RightKick);
    }

    public Vector3 Moose(MooseMotion pose, float pitch, float cloud, float visibility)
    {
        coat!.SetShaderParameter("cloud_cover", cloud);
        coat.SetShaderParameter("coverage", visibility);
        Rotate(neck, new(pose.Neck - pitch * .75f, pose.Look * .55f, 0));
        Head(new(pose.Nod, pose.Look * .45f, 0));
        Rotate(leftEar, new(0, pose.LeftEar, -.07f * pose.LeftEar));
        Rotate(rightEar, new(0, -pose.RightEar, .12f * pose.RightEar));
        float bite = -.114f * pose.Chew;
        Rotate(jaw, new(bite, .032f * pose.Chew, 0));
        Rotate(detail, new(pose.Sway - pose.Neck - pose.Nod - bite, 0, -.31f * pose.Look));
        skeleton.SetBonePoseScale(detail, Vector3.One * Max(.0001f, pose.Browse));
        return skeleton.ToGlobal(skeleton.GetBoneGlobalPose(detail).Origin);
    }

    public void Eagle(EagleMotion pose, float cloud)
    {
        coat!.SetShaderParameter("cloud_cover", cloud);
        Head(new(pose.HeadPitch, 0, 0));
        Tail(new(pose.TailPitch, 0, 0));
        skeleton.SetBonePoseScale(tail, new(pose.Fan, 1, 1));
        Rotate(legs, new(pose.Legs, 0, 0));
        Rotate(grip, new(pose.Open, 0, 0));
        Detail(pose.Carrying, pose.FishPitch);
        for (int i = 0; i < 2; i++)
        {
            int sign = Sides[i];
            Rotate(wings[i], new(0, 0, sign * pose.Shoulder));
            Rotate(wrists[i], new(0, -sign * pose.Sweep, sign * pose.Wrist));
        }
    }

    public void Scull(float beat)
    {
        shadow!.SetShaderParameter("beat", beat);
        Tail(new(0, .44f * Sin(beat - .81f), 0));
    }
    public void Paw(int leg, float swing) => Rotate(feet[leg], new(swing, 0, 0));
    public Vector3 FootRest(int leg) => skeleton.GetBoneRest(feet[leg]).Origin;
    public void Step(int leg, Vector3 position) => skeleton.SetBonePosePosition(feet[leg], position);

    public void MooseStep(int leg, Vector3 position, float lift)
    {
        Step(leg, position);
        if (leg < 2) return;
        var delta = position - FootRest(leg);
        var bend = MooseMotion.HindLeg(delta.Y, delta.Z, lift);
        int knee = stifles[leg - 2], hock = hocks[leg - 2];
        skeleton.SetBonePosePosition(knee, skeleton.GetBoneRest(knee).Origin +
            new Vector3(delta.X * .32f, bend.KneeUp, bend.KneeAft));
        skeleton.SetBonePosePosition(hock, skeleton.GetBoneRest(hock).Origin +
            new Vector3(delta.X * .8f, bend.HockUp, bend.HockAft));
    }
    public void Detail(bool visible, float pitch = 0)
    {
        skeleton.SetBonePoseScale(detail, Vector3.One * (visible ? 1 : .0001f));
        Rotate(detail, new(pitch, 0, 0));
    }

    private readonly System.Collections.Generic.List<MeshInstance3D> parts = [];
    private float fade;
    public void Fade(float age, float duration)
    {
        float next = 1 - SmoothStep(0, .8f, Min(age, duration - age));
        if (next == fade) return;
        fade = next;
        foreach (var part in parts)
            part.Transparency = fade;
    }

    private void Eyes(float x, float y, float z, float r)
    {
        foreach (int s in Sides)
        {
            Oval(Body, "100e0c", s * x, y, z, r, r, r);
            Oval(Body, Cream, s * (x + .44f * r), y + .39f * r, z - .8f * r, r * .21f, r * .21f, r * .21f);
        }
    }

    private void Duck()
    {
        const string yellow = "ffca19";
        Oval(Body, yellow, 0, .013f, 0, .053f, .041f, .071f);
        Oval(Body, yellow, 0, .037f, .055f, .028f, .018f, .031f, -.48f);
        foreach (int s in Sides)
            Oval(Body, "ffb719", s * .044f, .019f, .009f, .014f, .021f, .038f, -.24f);
        Oval(Body, yellow, 0, .061f, -.029f, .042f, .043f, .042f);
        Oval(Body, "ce4813", 0, .053f, -.071f, .028f, .008f, .023f);
        Oval(Body, "ff7315", 0, .058f, -.071f, .029f, .007f, .024f);
        Eyes(.028f, .071f, -.059f, .0054f);
        Oval(Body, "ffe694", -.015f, -.026f, 0, .011f, .003f, .011f);
        Oval(Body, Dark, -.015f, -.029f, 0, .003f, .001f, .003f);
        // Five ink strokes tangent to the curved underside.
        var ink = Joint(Body, .015f, -.0272f, 0);
        ink.RotateZ(.23f);
        for (int i = 0; i < 5; i++)
        {
            float a = i * Tau / 5 + .13f;
            Oval(ink, "2159ad", .004f * Sin(a), 0, .004f * Cos(a), .0014f, .001f, .013f + i * .0003f)
                .RotateY(a + Pi / 2);
        }
    }
}
