using Godot;
using static Godot.Mathf;

// Metres, facing local -Z. Build just the admitted visitor.
internal sealed class EncounterModel
{
    public readonly Node3D Body = new();
    private readonly ShaderMaterial? shadow;
    private readonly Skeleton3D skeleton = null!;
    private readonly int[] feet = new int[4], wings = new int[2], wrists = new int[2];
    private readonly int head, tail, detail, paddle;
    private readonly ShaderMaterial? beaverCoat;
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

    public EncounterModel(Encounter kind)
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
        if (kind == Encounter.Eagle)
            for (int i = 0; i < 2; i++) { wings[i] = Bone($"Wing{i}"); wrists[i] = Bone($"Wrist{i}"); }
        else if (kind is not (Encounter.Shadow or Encounter.Humps))
            for (int i = 0; i < 4; i++) feet[i] = Bone($"Foot{i}");
        foreach (MeshInstance3D skin in model.FindChildren("*", "MeshInstance3D", true, false))
        {
            if (skin.Skin == null || skin.Mesh.SurfaceGetMaterial(0) is not StandardMaterial3D material)
                throw new System.IO.InvalidDataException($"Missing weighted skin or UV texture on {kind}");
            material.VertexColorUseAsAlbedo = true;
            material.AlbedoColor = Colors.White;
            material.AlbedoTexture = GD.Load<Texture2D>("res://data/coat.png");
            if (material.AlbedoTexture == null) throw new System.IO.InvalidDataException($"Missing coat texture for {kind}");
            if (kind == Encounter.Beaver)
            {
                var shader = GD.Load<Shader>("res://Beaver.gdshader")
                    ?? throw new System.IO.InvalidDataException("Missing beaver shader");
                beaverCoat = new ShaderMaterial { Shader = shader };
                beaverCoat.SetShaderParameter("coat", material.AlbedoTexture);
                var fur = GD.Load<Texture2D>("res://data/beaver-fur.svg")
                    ?? throw new System.IO.InvalidDataException("Include beaver-fur.svg in the game data");
                beaverCoat.SetShaderParameter("fur", fur);
                skin.MaterialOverride = beaverCoat;
            }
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
                if (kind == Encounter.Beaver)
                {
                    var uv = arrays[(int)Mesh.ArrayType.TexUV].AsVector2Array();
                    if (!System.Array.Exists(uv, p => p.Y < .5f && p.X < .5f) ||
                        !System.Array.Exists(uv, p => p.Y < .5f && p.X > .5f))
                        throw new System.IO.InvalidDataException("Rebuild Beaver.glb with coat tile 2 and paddle tile 3");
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

    public void Beaver(BeaverMotion pose, float cloud, bool contours)
    {
        beaverCoat!.SetShaderParameter("cloud_cover", cloud);
        beaverCoat.SetShaderParameter("coverage", contours ? pose.Visibility : 1f);
        Head(new(pose.HeadPitch, pose.HeadYaw, 0));
        Tail(new(pose.TailPitch, pose.TailYaw, 0));
        Rotate(paddle, new(pose.PaddlePitch, 0, 0));
        Paw(0, -1.08f);
        Paw(1, -1.08f);
        Paw(2, pose.LeftKick);
        Paw(3, pose.RightKick);
    }

    public void Wing(int side, float beat, float bend) { Rotate(wings[side], new(0, 0, beat)); Rotate(wrists[side], new(0, 0, bend)); }
    public void Scull(float beat)
    {
        shadow!.SetShaderParameter("beat", beat);
        Tail(new(0, .44f * Sin(beat - .81f), 0));
    }
    public void Paw(int leg, float swing) => Rotate(feet[leg], new(swing, 0, 0));
    public Vector3 FootRest(int leg) => skeleton.GetBoneRest(feet[leg]).Origin;
    public void Step(int leg, Vector3 position) => skeleton.SetBonePosePosition(feet[leg], position);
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
