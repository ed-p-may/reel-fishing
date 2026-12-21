using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

// Drives Lincoln's 53-bone MPFB2 rig and BotW cel-shaded materials in body space
// (Forward = -Z, Up = +Y, Left = -X, Right = +X) so rod, crank, oar, paddle and
// fish contact remain exact while preserving the canonical bone hierarchy.
public sealed partial class Angler
{
    private static readonly Vector3 LegacyScale = new(.795f, 1.878f / 1.755f, .895f);
    private static readonly Basis FlipY = Basis.FromEuler(new(0, Pi, 0), EulerOrder.Xyz);
    private static readonly Shader ToonShader = GD.Load<Shader>("res://Angler.gdshader")
        ?? throw new InvalidOperationException("Missing Angler.gdshader");
    private static readonly string[] FingerNames = ["index", "middle", "ring", "pinky"];
    private static readonly string[] FingerSegs = ["01", "02", "03"];
    private static readonly float[] FingerBaseCurl = [.76f, .92f, 1.02f, 1.12f];
    private static readonly float[] FingerSegMult = [.58f, .92f, .68f];
    private static readonly float[] FingerAdduct = [-.06f, 0f, .05f, .11f];

    private readonly Node3D heading = new() { Name = "Lincoln" };
    private readonly Node3D body = new() { Name = "Body" };
    private readonly Node3D model = GD.Load<PackedScene>("res://data/lincoln.glb").Instantiate<Node3D>();
    private readonly Skeleton3D skeleton;
    private readonly Dictionary<string, MeshInstance3D> parts = new();
    private readonly Dictionary<string, int> bones = new();
    private readonly List<ShaderMaterial> materials = new();
    private readonly List<ShaderMaterial> fabric = new();
    private readonly Transform3D[] restGlobal;
    private readonly Transform3D[] restLocal;
    private readonly Transform3D[] poseGlobal;
    private readonly int[] parentIdx;
    private readonly Tackle tackle;

    private readonly float pelvisHeight;
    private readonly float ankleHeight;
    private readonly float upperArmLen;
    private readonly float lowerArmLen;
    private readonly float thighLen;
    private readonly float calfLen;
    private readonly Vector3[] armRestDir = new Vector3[2];
    private readonly Vector3[] foreRestDir = new Vector3[2];
    private readonly Vector3[] armRestOut = new Vector3[2];
    private readonly Vector3[] thighRestDir = new Vector3[2];
    private readonly Vector3[] calfRestDir = new Vector3[2];
    private readonly Vector3[] legRestOut = new Vector3[2];
    private readonly Basis[] handRestBody = new Basis[2];
    private readonly Basis[] footRestBody = new Basis[2];

    private Basis rotation = Basis.Identity;
    private bool hat = true;
    private int month = -1;
    private readonly RodMotion rodMotion = new();
    // Palm-space centres of the curled fingers and their pinky-to-index axes.
    private static readonly Vector3 CrankGrip = new(.025f, -.019f, -.095f);
    private static readonly Vector3 RodGrip = new(-.03f, -.023f, -.095f);
    private static readonly Basis CrankPalm = new(new Quaternion(new Vector3(.61f,.76f,-.25f).Normalized(), Vector3.Right));
    private static readonly Basis RodPalm = new(new Quaternion(new Vector3(-.51f,.68f,-.52f).Normalized(), Vector3.Forward));

    public Angler(Node3D scene, LakeView view, Specimens models)
    {
        scene.AddChild(heading);
        heading.AddChild(body);
        // Keep Lincoln.blend in standard Blender -Y forward; rotate 180 deg in body space so face is -Z.
        model.Rotation = new(0, Pi, 0);
        body.AddChild(model);

        var skels = model.FindChildren("*", "Skeleton3D", true, false);
        if (skels.Count == 0) throw new InvalidOperationException("Missing Skeleton3D in lincoln.glb");
        skeleton = (Skeleton3D)skels[0];

        int count = skeleton.GetBoneCount();
        restGlobal = new Transform3D[count];
        restLocal = new Transform3D[count];
        poseGlobal = new Transform3D[count];
        parentIdx = new int[count];
        for (int i = 0; i < count; i++)
        {
            bones.Add(skeleton.GetBoneName(i), i);
            restGlobal[i] = skeleton.GetBoneGlobalRest(i);
            restLocal[i] = skeleton.GetBoneRest(i);
            poseGlobal[i] = restGlobal[i];
            parentIdx[i] = skeleton.GetBoneParent(i);
        }

        ValidateRig();

        var whiteTex = MakeWhiteTexture();
        foreach (MeshInstance3D mesh in model.FindChildren("*", "MeshInstance3D", true, false))
        {
            parts.Add(mesh.Name, mesh);
            mesh.ExtraCullMargin = 2;
            ValidateSkin(mesh);
            ApplyBotWMaterials(mesh, whiteTex);
        }

        foreach (string part in new[] { "Lincoln_Body", "Eyebrows", "UpperLash", "Teeth", "Braces" })
            Blend(part, "Smile", 0);
        foreach (string part in new[] { "Lincoln_Body", "UpperLash" })
            Blend(part, "Blink", 0);
        Blend("Lincoln_Body", "LookLeft", 0);
        Blend("Lincoln_Body", "LookRight", 0);

        pelvisHeight = restGlobal[bones["pelvis"]].Origin.Y;
        ankleHeight = restGlobal[bones["foot_l"]].Origin.Y;
        upperArmLen = restGlobal[bones["upperarm_l"]].Origin.DistanceTo(restGlobal[bones["lowerarm_l"]].Origin);
        lowerArmLen = restGlobal[bones["lowerarm_l"]].Origin.DistanceTo(restGlobal[bones["hand_l"]].Origin);
        thighLen = restGlobal[bones["thigh_l"]].Origin.DistanceTo(restGlobal[bones["calf_l"]].Origin);
        calfLen = restGlobal[bones["calf_l"]].Origin.DistanceTo(restGlobal[bones["foot_l"]].Origin);

        for (int i = 0; i < 2; i++)
        {
            string sfx = i == 0 ? "l" : "r";
            var sh = restGlobal[bones["upperarm_" + sfx]].Origin;
            var el = restGlobal[bones["lowerarm_" + sfx]].Origin;
            var wr = restGlobal[bones["hand_" + sfx]].Origin;
            armRestDir[i] = (el - sh).Normalized();
            foreRestDir[i] = (wr - el).Normalized();
            var armChord = (wr - sh).Normalized();
            var elOff = (el - sh).Slide(armChord);
            armRestOut[i] = elOff.LengthSquared() > 1e-6f ? elOff.Normalized() : new Vector3(i == 0 ? 1 : -1, 0, -1).Normalized();

            var hp = restGlobal[bones["thigh_" + sfx]].Origin;
            var kn = restGlobal[bones["calf_" + sfx]].Origin;
            var ft = restGlobal[bones["foot_" + sfx]].Origin;
            thighRestDir[i] = (kn - hp).Normalized();
            calfRestDir[i] = (ft - kn).Normalized();
            var legChord = (ft - hp).Normalized();
            var knOff = (kn - hp).Slide(legChord);
            legRestOut[i] = knOff.LengthSquared() > 1e-6f ? knOff.Normalized() : Vector3.Back;

            // Canonical body-space palm frame: -Z along middle finger, +Y toward index/thumb, +X rightward.
            var handBody = ToBody(restGlobal[bones["hand_" + sfx]].Origin);
            var midBody = ToBody(restGlobal[bones["middle_01_" + sfx]].Origin);
            var palmInBody = ToBody(restGlobal[bones["hand_" + sfx]].Basis.Z).Normalized();
            var zHand = -(midBody - handBody).Normalized();
            var xRef = i == 0 ? palmInBody : -palmInBody;
            var yHand = zHand.Cross(xRef).Normalized();
            var xHand = yHand.Cross(zHand).Normalized();
            handRestBody[i] = new Basis(xHand, yHand, zHand);

            // Canonical body-space foot frame: -Z toward toes, +Y up, +X rightward.
            var footBody = ToBody(restGlobal[bones["foot_" + sfx]].Origin);
            var ballBody = ToBody(restGlobal[bones["ball_" + sfx]].Origin);
            var toeFwd = (ballBody - footBody);
            toeFwd.Y = 0;
            var zFoot = toeFwd.LengthSquared() > 1e-6f ? -toeFwd.Normalized() : Vector3.Back;
            var xFoot = Vector3.Up.Cross(zFoot).Normalized();
            footRestBody[i] = new Basis(xFoot, Vector3.Up, zFoot);
        }

        tackle = new Tackle(scene, heading, view, models);
        GD.Print($"Lincoln ready: {count} bones, {parts.Count} skinned parts");
    }

    private void ValidateRig()
    {
        string[] required = [
            "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head",
            "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l",
            "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
            "thigh_l", "calf_l", "foot_l", "ball_l",
            "thigh_r", "calf_r", "foot_r", "ball_r",
        ];
        foreach (string name in required)
            if (!bones.ContainsKey(name)) throw new InvalidOperationException($"Missing bone {name}");
        foreach (string sfx in new[] { "l", "r" })
        {
            foreach (string f in FingerNames)
                foreach (string seg in FingerSegs)
                    if (!bones.ContainsKey($"{f}_{seg}_{sfx}"))
                        throw new InvalidOperationException($"Missing finger bone {f}_{seg}_{sfx}");
            for (int seg = 1; seg <= 3; seg++)
                if (!bones.ContainsKey($"thumb_0{seg}_{sfx}"))
                    throw new InvalidOperationException($"Missing thumb bone thumb_0{seg}_{sfx}");
        }
        float headY = restGlobal[bones["head"]].Origin.Y;
        float pelvY = restGlobal[bones["pelvis"]].Origin.Y;
        if (headY is < 1.50f or > 1.75f || pelvY is < 0.85f or > 1.10f)
            throw new InvalidOperationException($"Unexpected Lincoln proportions: pelvis={pelvY:F3} head={headY:F3}");
    }

    internal static void ValidateSkin(MeshInstance3D mesh)
    {
        if (mesh.Skin == null) throw new InvalidOperationException($"Missing skin on {mesh.Name}");
        int surfaces = mesh.Mesh.GetSurfaceCount();
        if (surfaces == 0) throw new InvalidOperationException($"Empty mesh {mesh.Name}");
        for (int s = 0; s < surfaces; s++)
        {
            using var arrays = mesh.Mesh.SurfaceGetArrays(s);
            var weights = arrays[(int)Mesh.ArrayType.Weights].AsFloat32Array();
            if (weights.Length == 0) throw new InvalidOperationException($"Missing weights on {mesh.Name}[{s}]");
            for (int i = 0; i < weights.Length; i += 4)
            {
                float sum = weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3];
                if (!(Abs(sum - 1) < .002f))
                    throw new InvalidOperationException($"Invalid weights ({sum}) on {mesh.Name}[{s}]");
            }
            var uvs = arrays[(int)Mesh.ArrayType.TexUV].AsVector2Array();
            if (uvs.Length != weights.Length / 4)
                throw new InvalidOperationException($"Missing UVs on {mesh.Name}[{s}]");
        }
        if (mesh.Name == "Lincoln_Body" &&
            mesh.Mesh.SurfaceGetMaterial(0) is not StandardMaterial3D { AlbedoTexture: not null })
            throw new InvalidOperationException("Lincoln skin texture missing");
    }

    private static ImageTexture MakeWhiteTexture()
    {
        using var img = Image.CreateEmpty(4, 4, false, Image.Format.Rgba8);
        img.Fill(Colors.White);
        return ImageTexture.CreateFromImage(img);
    }

    private void ApplyBotWMaterials(MeshInstance3D mesh, Texture2D whiteTex)
    {
        string name = mesh.Name;
        bool isFabric = name is "Hoodie_Winter" or "Hoodie_Summer" or "Pants_Winter" or "Pants_Summer"
            or "Beanie_Winter" or "Cap_Summer" or "Boots";
        int surfaces = mesh.Mesh.GetSurfaceCount();
        for (int s = 0; s < surfaces; s++)
        {
            var src = mesh.Mesh.SurfaceGetMaterial(s) as StandardMaterial3D;
            string mname = src?.ResourceName ?? "";
            if (mname.Contains("Sea glass")) continue; // Preserve the translucent glTF lenses.
            var toon = new ShaderMaterial { Shader = ToonShader };
            Texture2D tex = src?.AlbedoTexture ?? whiteTex;
            Color baseCol = src != null ? new(src.AlbedoColor.R, src.AlbedoColor.G, src.AlbedoColor.B, 1f) : Colors.White;
            toon.SetShaderParameter("albedo_tex", tex);
            toon.SetShaderParameter("albedo_tint", baseCol);

            if (name == "Lincoln_Body" || mname.Contains("Mat_Skin"))
            {
                toon.SetShaderParameter("albedo_tint", new Color(0.95f, 1.06f, 1.18f, 1f));
                toon.SetShaderParameter("shadow_tint", new Color(0.85f, 0.76f, 0.78f, 1f));
                toon.SetShaderParameter("shadow_threshold", 0.22f);
                toon.SetShaderParameter("shadow_softness", 0.065f);
                toon.SetShaderParameter("mid_gradient", 0.045f);
                toon.SetShaderParameter("rim_strength", 0.14f);
                toon.SetShaderParameter("diffuse_gain", 0.33f);
                toon.SetShaderParameter("night_fill", 0.085f);
                toon.SetShaderParameter("rim_threshold", 0.68f);
                toon.SetShaderParameter("rim_softness", 0.09f);
                toon.SetShaderParameter("rim_color", new Color(1.0f, 0.94f, 0.80f, 1f));
                toon.SetShaderParameter("sky_bounce_strength", 0.08f);
            }
            else if (name is "Hair_Full" or "Hair_UnderHat")
            {
                toon.SetShaderParameter("alpha_scissor", 0.44f);
                toon.SetShaderParameter("night_fill", 0.04f);
                toon.SetShaderParameter("albedo_tint", new Color(1.06f, 1.05f, 1.04f, 1f));
                toon.SetShaderParameter("lit_tint", new Color(1.03f, 1.02f, 1.00f, 1f));
                toon.SetShaderParameter("shadow_tint", new Color(0.72f, 0.70f, 0.68f, 1f));
                toon.SetShaderParameter("shadow_threshold", 0.15f);
                toon.SetShaderParameter("shadow_softness", 0.075f);
                toon.SetShaderParameter("rim_strength", 0.06f);
                toon.SetShaderParameter("rim_threshold", 0.78f);
                toon.SetShaderParameter("rim_softness", 0.09f);
                toon.SetShaderParameter("rim_color", new Color(0.98f, 0.94f, 0.86f, 1f));
                toon.SetShaderParameter("spec_strength", 0.04f);
                toon.SetShaderParameter("spec_threshold", 0.92f);
                toon.SetShaderParameter("spec_softness", 0.04f);
            }
            else if (name == "Eyes")
            {
                toon.SetShaderParameter("unshaded_mix", 0.62f);
                toon.SetShaderParameter("shadow_tint", new Color(0.84f, 0.86f, 0.92f, 1f));
                toon.SetShaderParameter("rim_strength", 0.0f);
                toon.SetShaderParameter("spec_strength", 0.16f);
                toon.SetShaderParameter("spec_threshold", 0.95f);
            }
            else if (name == "UpperLash")
            {
                toon.SetShaderParameter("alpha_scissor", 0.0f);
                toon.SetShaderParameter("shadow_tint", new Color(0.65f, 0.52f, 0.45f, 1f));
                toon.SetShaderParameter("rim_strength", 0.0f);
            }
            else if (name == "Eyebrows")
            {
                toon.SetShaderParameter("alpha_scissor", 0.36f);
                toon.SetShaderParameter("night_fill", 0.055f);
                toon.SetShaderParameter("shadow_tint", new Color(0.74f, 0.68f, 0.64f, 1f));
                toon.SetShaderParameter("rim_strength", 0.0f);
            }
            else if (name is "Teeth" or "Tongue")
            {
                toon.SetShaderParameter("unshaded_mix", 0.52f);
                toon.SetShaderParameter("shadow_tint", new Color(0.80f, 0.80f, 0.86f, 1f));
                toon.SetShaderParameter("rim_strength", 0.0f);
            }
            else if (mname.Contains("Braces_Tie"))
            {
                toon.SetShaderParameter("unshaded_mix", 0.35f);
                toon.SetShaderParameter("shadow_tint", new Color(0.55f, 0.70f, 0.82f, 1f));
                toon.SetShaderParameter("spec_strength", 0.35f);
                toon.SetShaderParameter("rim_strength", 0.0f);
            }
            else if (name == "Braces" || mname.Contains("Metal"))
            {
                toon.SetShaderParameter("shadow_tint", new Color(0.55f, 0.60f, 0.70f, 1f));
                toon.SetShaderParameter("spec_strength", 0.85f);
                toon.SetShaderParameter("spec_threshold", 0.86f);
                toon.SetShaderParameter("rim_strength", 0.25f);
            }
            else if (name == "Beanie_Winter" && !mname.Contains("Patch"))
            {
                toon.SetShaderParameter("albedo_tint", new Color(1.0f, 1.28f, 1.0f, 1f));
                toon.SetShaderParameter("diffuse_gain", 0.38f);
                toon.SetShaderParameter("lit_tint", new Color(1.02f, 0.98f, 0.92f, 1f));
                toon.SetShaderParameter("shadow_tint", new Color(0.78f, 0.44f, 0.14f, 1f));
                toon.SetShaderParameter("shadow_threshold", 0.15f);
                toon.SetShaderParameter("shadow_softness", 0.075f);
                toon.SetShaderParameter("rim_strength", 0.12f);
                toon.SetShaderParameter("rim_threshold", 0.74f);
                toon.SetShaderParameter("rim_color", new Color(1.0f, 0.90f, 0.65f, 1f));
                toon.SetShaderParameter("sky_bounce_strength", 0.06f);
            }
            else if (mname.Contains("Patch"))
            {
                toon.SetShaderParameter("shadow_tint", new Color(0.76f, 0.72f, 0.68f, 1f));
                toon.SetShaderParameter("rim_strength", 0.15f);
            }
            else if (name == "Boots")
            {
                toon.SetShaderParameter("shadow_tint", new Color(0.62f, 0.52f, 0.46f, 1f));
                toon.SetShaderParameter("rim_strength", 0.25f);
                toon.SetShaderParameter("rim_threshold", 0.68f);
            }
            else if (name == "Cap_Summer")
            {
                toon.SetShaderParameter("albedo_tint", Colors.White);
                toon.SetShaderParameter("shadow_lift", 0.015f);
                toon.SetShaderParameter("shadow_tint", new Color(0.62f, 0.68f, 0.80f, 1f));
                toon.SetShaderParameter("shadow_threshold", 0.16f);
                toon.SetShaderParameter("shadow_softness", 0.06f);
                toon.SetShaderParameter("rim_strength", 0.08f);
                toon.SetShaderParameter("rim_threshold", 0.80f);
                toon.SetShaderParameter("rim_softness", 0.08f);
                toon.SetShaderParameter("rim_color", new Color(0.72f, 0.80f, 0.95f, 1f));
                toon.SetShaderParameter("sky_bounce_strength", 0.14f);
            }
            else
            {
                bool isLightGray = name == "Pants_Winter";
                if (name is "Hoodie_Winter" or "Pants_Summer")
                {
                    toon.SetShaderParameter("albedo_tint", new Color(1.42f, 1.44f, 1.48f, 1f));
                    toon.SetShaderParameter("shadow_lift", 0.025f);
                }
                else if (name == "Hoodie_Summer")
                {
                    toon.SetShaderParameter("albedo_tint", new Color(1.22f, 1.24f, 1.28f, 1f));
                    toon.SetShaderParameter("shadow_lift", 0.020f);
                }
                toon.SetShaderParameter("shadow_tint", isLightGray
                    ? new Color(0.72f, 0.77f, 0.85f, 1f) : new Color(0.64f, 0.70f, 0.82f, 1f));
                toon.SetShaderParameter("shadow_threshold", 0.16f);
                toon.SetShaderParameter("shadow_softness", isLightGray ? 0.095f : 0.07f);
                toon.SetShaderParameter("rim_strength", 0.28f);
                toon.SetShaderParameter("rim_threshold", 0.65f);
                toon.SetShaderParameter("rim_softness", 0.09f);
                toon.SetShaderParameter("rim_color", new Color(1.0f, 0.95f, 0.82f, 1f));
                toon.SetShaderParameter("sky_bounce_strength", 0.22f);
            }

            if (name.StartsWith("Dive", StringComparison.Ordinal))
            {
                toon.SetShaderParameter("shadow_lift", .027f);
                toon.SetShaderParameter("night_fill", .08f);
                toon.SetShaderParameter("rim_strength", .14f);
                toon.SetShaderParameter("spec_strength", mname.Contains("Stainless") ? .64f :
                    mname.Contains("Marigold") ? .32f : .08f);
            }
            mesh.SetSurfaceOverrideMaterial(s, toon);
            materials.Add(toon);
            if (isFabric && !mname.Contains("Metal")) fabric.Add(toon);
        }
    }

    public void Conditions(float day, float cloud)
    {
        foreach (var mat in materials)
        {
            mat.SetShaderParameter("day_level", day);
            mat.SetShaderParameter("cloud_cover", cloud);
        }
    }

    private static Vector3 ToSkel(Vector3 v) => new(-v.X, v.Y, -v.Z);
    private static Vector3 ToBody(Vector3 v) => new(-v.X, v.Y, -v.Z);
    private static Basis ToSkelBasis(Basis b) => FlipY * b * FlipY;
    private static Vector3 Scaled(float x, float y, float z) => new(x * LegacyScale.X, y * LegacyScale.Y, z * LegacyScale.Z);
    private static Basis Rotate(float x, float y, float z = 0) => Basis.FromEuler(new(x, y, z), EulerOrder.Xyz);

    private void SetGlobalRotation(int idx, Basis targetGlobalBasis)
    {
        var ortho = targetGlobalBasis.Orthonormalized();
        int p = parentIdx[idx];
        Basis parentBasis = p >= 0 ? poseGlobal[p].Basis : Basis.Identity;
        Basis localBasis = (parentBasis.Transposed() * ortho).Orthonormalized();
        skeleton.SetBonePoseRotation(idx, localBasis.GetRotationQuaternion());
        Vector3 origin = p >= 0 ? poseGlobal[p] * restLocal[idx].Origin : restLocal[idx].Origin;
        poseGlobal[idx] = new Transform3D(ortho, origin);
    }

    private void SetGlobalDelta(string name, Basis deltaBody)
    {
        int idx = bones[name];
        SetGlobalRotation(idx, ToSkelBasis(deltaBody) * restGlobal[idx].Basis);
    }

    private void AimBone(int idx, Vector3 targetDirSkel, Vector3 targetRefSkel, Vector3 restDirSkel, Vector3 restRefSkel)
    {
        var rY = restDirSkel.Normalized();
        var rZ = restRefSkel.Slide(rY);
        if (rZ.LengthSquared() < 1e-6f) rZ = Vector3.Back.Slide(rY);
        rZ = rZ.Normalized();
        var rX = rY.Cross(rZ).Normalized();
        var restFrame = new Basis(rX, rY, rZ);

        var tY = targetDirSkel.Normalized();
        var tZ = targetRefSkel.Slide(tY);
        if (tZ.LengthSquared() < 1e-6f) tZ = restRefSkel.Slide(tY);
        if (tZ.LengthSquared() < 1e-6f) tZ = Vector3.Back.Slide(tY);
        tZ = tZ.Normalized();
        var tX = tY.Cross(tZ).Normalized();
        var targetFrame = new Basis(tX, tY, tZ);

        var deltaRot = targetFrame * restFrame.Transposed();
        SetGlobalRotation(idx, deltaRot * restGlobal[idx].Basis);
    }

    private void Blend(string part, string shape, float value)
    {
        int i = parts[part].FindBlendShapeByName(shape);
        if (i < 0) throw new InvalidOperationException($"Missing {part}.{shape}");
        parts[part].SetBlendShapeValue(i, value);
    }

    internal bool CapVisible => parts["Cap_Summer"].IsVisibleInTree();
    internal bool RodVisible => tackle.Rod.IsVisibleInTree();
    internal Transform3D GuidePerch => tackle.GuidePerch;
    internal (Vector3 Ankle, Vector3 Ball) Boot(bool left)
    {
        var world = model.GlobalTransform;
        return (world * poseGlobal[bones[left ? "foot_l" : "foot_r"]].Origin,
            world * poseGlobal[bones[left ? "ball_l" : "ball_r"]].Origin);
    }

    internal Transform3D BrimPerch
    {
        get
        {
            // A top-surface vertex on the right edge of the rigid, head-weighted brim.
            int head = bones["head"];
            var skin = model.GlobalTransform * poseGlobal[head] * restGlobal[head].AffineInverse();
            return skin * new Transform3D(FlipY, new(-.06073635f, 1.7332164f, .25415456f));
        }
    }

    private bool scuba, fins;

    public void ToggleHat() { if (scuba) return; hat = !hat; Dress(month); }

    public void Dress(int currentMonth)
    {
        if (currentMonth < 1) currentMonth = 1;
        month = currentMonth;
        bool winter = currentMonth is <= 3 or >= 11;
        parts["DiveSuit"].Visible = parts["DivePack"].Visible = scuba;
        parts["DiveDry"].Visible = scuba && !fins;
        parts["DiveWet"].Visible = scuba && fins;
        parts["Boots"].Visible = !scuba;
        parts["Hoodie_Winter"].Visible = parts["Pants_Winter"].Visible = !scuba && winter;
        parts["Hoodie_Summer"].Visible = parts["Pants_Summer"].Visible = !scuba && !winter;
        parts["Beanie_Winter"].Visible = !scuba && hat && winter;
        parts["Cap_Summer"].Visible = !scuba && hat && !winter;
        parts["Hair_UnderHat"].Visible = !scuba && hat;
        parts["Hair_Full"].Visible = scuba || !hat;
    }

    public Vector3 Grip { get; private set; }
    public void DrawLine(Casting sim, Walker w, float t, Node3D? jaw, Landing? landing) =>
        tackle.Draw(sim, w, t, jaw?.Position, landing?.OnLine ?? true, landing?.Pinch);

    public void Frame(Walker w, Casting sim, float dt, float t, bool lift, Landing? landing, Rowing rowing, bool duck = false)
    {
        bool swimmingKit = w.Swim.Scuba && (w.Swim.Swimming || rowing.Boat.DeepLanding && rowing.Boat.Progress > .5);
        if (scuba != w.Swim.Scuba || fins != swimmingKit)
        {
            scuba = w.Swim.Scuba;
            fins = swimmingKit;
            Dress(month);
        }
        WetClothing((float)w.Swim.Wet);
        Waterline(w.Swim.Water > .15);
        var boat = rowing.Boat;
        heading.Position = new Vector3((float)w.X, (float)w.Feet, (float)w.Z) + (landing?.Shift ?? Vector3.Zero);
        TransitionPose(w, boat, dt);
        if (boat.Steps is { } steps) StepAboard(w, rowing, steps);
        else if (boat.Jumping || boat.Climbing) Overboard(rowing);
        else if (w.Swim.Swimming) Stroke(w, t);
        else FishingPose(w, sim, dt, t, lift, landing, rowing, duck);
        BlendTransition(w);
        if (w.Swim.Swimming && !boat.Transferring) UpdateStrokePoints();
    }

    private void FishingPose(Walker w, Casting sim, float dt, float t, bool lift, Landing? landing, Rowing rowing, bool duck)
    {
        float reach = landing?.Reach ?? 0, raised = landing?.Lift ?? 0, hold = landing?.Hold ?? 0;
        float lower = landing?.Lower ?? 0;
        float pace = (float)w.Pace, run = (float)w.Run, sprint = (float)w.Sprint, phase = (float)w.Phase;
        float stride = Sin(phase) * pace, still = 1 - pace, carry = sim.State == CastState.Idle ? pace : 0;
        float charge = sim.State == CastState.Charge ? (float)sim.Charge :
            sim.State == CastState.Flight ? (float)sim.Charge * (1 - SmoothStep(0, .22f, (float)sim.Progress)) : 0;
        float follow = sim.State == CastState.Flight ? Sin(Pi * SmoothStep(0, .44f, (float)sim.Progress)) : 0;
        var boat = rowing.Boat;
        if (duck) reach = raised = hold = 1;
        float seat = rowing.Seat, drive = duck ? 0 : rowing.Drive;
        float yaw = landing?.Heading ?? (float)(sim.State is CastState.Idle or CastState.Charge ? w.Yaw : sim.Yaw);
        float turn = (float)w.Facing - yaw + rowing.Turn;
        heading.Basis = Rotate(0, turn) * Rotate(0, 0, boat.Aboard ? rowing.Roll : 0);
        rodMotion.Advance(sim, dt, lift, charge, follow, hold - raised);
        float crank = rodMotion.Retrieve, brace = rodMotion.Brace, raise = rodMotion.Lift;
        float pump = rodMotion.Winding * Sin(rodMotion.Angle), orbit = rodMotion.Winding * Cos(rodMotion.Angle);
        float breath = .77f * Sin(1.68f * t) + .23f * Sin(3.36f * t - .4f);
        float winded = SmoothStep(0, .8f, (float)w.Resting) * (1 - SmoothStep(4.45f, 5, (float)w.Resting));
        float settle = still * (1 - seat) * Sin(.83f * t + .36f * Sin(.65f * t));
        float lean = -winded * (.27f + .035f * Sin(t * 6)) + .29f * charge - .39f * follow -
            run * (.13f + .1f * sprint) - .104f * carry - .089f * crank + .31f * brace - .36f * lower + .085f*raise;
        float twist = -.59f * charge + .34f * follow + stride * (.104f + .041f * run + .055f * sprint) +
            .18f * crank + .024f * settle + .11f * reach - .2f * brace, roll = -.038f * stride + .015f * settle;
        lean = Lerp(lean, rowing.Lean, drive);
        twist = Lerp(twist, rowing.Twist, drive);
        rotation = Rotate(lean, twist, roll);

        float cycle = Cos(2 * phase);
        float hip = Lerp(pelvisHeight - .055f + .042f * cycle,
            pelvisHeight - .015f + .015f * sprint + .045f * Pow((1 - cycle) / 2, 3), run) - .09f * run * (1 - run);
        float y = Lerp(.002f * breath + pelvisHeight * (1 - Cos(lean)) - .05f * charge - .088f * brace - .133f * lower,
            hip - pelvisHeight * Cos(lean), pace);
        var standing = new Vector3(.025f * pace * Cos(phase) + .013f * settle, y,
            .14f * (charge - follow) - .008f * carry - pelvisHeight * Sin(lean));
        var sitting = Vector3.Up * (.135f + (float)boat.Spec.SeatRise) - rotation.Y * pelvisHeight;
        var center = standing.Lerp(sitting, seat);
        body.Transform = new(rotation, center);

        // 1. Root, pelvis & spine chain
        poseGlobal[bones["Root"]] = restGlobal[bones["Root"]];
        var pelvisRot = Rotate(.083f * run * pace - .53f * rowing.Lean * seat * drive, -(.19f + .084f * run) * stride, .06f * stride);
        // In a narrow hull the torso turns to the gunwale while the feet
        // stay forward. Spread that twist from the pelvis up the spine.
        float seatTurn = landing?.SeatTurn ?? 0;
        SetGlobalDelta("pelvis", Rotate(0, .84f * seatTurn) * pelvisRot);
        SetGlobalDelta("spine_01", Rotate(-.02f * breath, .58f * seatTurn));
        SetGlobalDelta("spine_02", Rotate(-.015f * breath, .28f * seatTurn));
        SetGlobalDelta("spine_03", Rotate(-.01f * breath, 0));

        // 2. Smooth split neck + head turn and gaze
        float headPitch = -lean * .79f - .41f * reach * (1 - raised) - .126f * raised - .049f * still -
            .024f * pace * Cos(phase * 2 - .48f) + .022f * breath - .044f * still * (1 + Sin(t * 1.13f));
        float headYaw = .13f * Tanh(1.54f * Sin(.62f * t)) - .19f - twist * .62f - .49f * SmoothStep(.54f, 1, raised);
        float headRoll = -roll * .6f + .059f * raised;
        SetGlobalDelta("neck_01", Rotate(headPitch * .35f, headYaw * .35f, headRoll * .35f));
        SetGlobalDelta("head", Rotate(headPitch, headYaw, headRoll));

        // 3. Facial expressions (Blink, Smile + braces arch shift, LookLeft/LookRight)
        float blink = Exp(-Pow(Sin(.81f * t + .42f + .46f * Sin(.76f * t)) * 18, 2));
        float smile = raised * (.86f + .08f * Sin(2.06f * t));
        float look = (1 - blink) * .31f * Tanh(4 * Sin(1.24f * t + .82f * Sin(t * .59f)));
        foreach (string part in new[] { "Lincoln_Body", "Eyebrows", "UpperLash", "Teeth", "Braces" })
            Blend(part, "Smile", smile);
        foreach (string part in new[] { "Lincoln_Body", "UpperLash" })
            Blend(part, "Blink", Max(.04f, blink));
        Blend("Lincoln_Body", "LookLeft", Max(0f, look));
        Blend("Lincoln_Body", "LookRight", Max(0f, -look));

        // 4. Legs
        float tuck = seat * Pow(Abs(Sin(turn + (float)boat.Yaw + seatTurn)), 3);
        Leg(w, -1, 0, "l", charge, follow, seat, tuck, boat, seatTurn);
        Leg(w, 1, 1, "r", charge, follow, seat, tuck, boat, seatTurn);

        // 5. Rod, crank, rowing & fish-hold hand targets (in unit-scale metric body space)
        var rod = tackle.Rod;
        rod.Visible = !scuba && drive < .25f && !rowing.PickingUpBlades &&
            (transition >= 1 || sim.State != CastState.Idle);
        // Lead with the elbow. The wrist follows an oval, lifting on the
        // forward stroke and passing lower on its way back past the hip.
        float running = carry * run * (.78f + .22f * sprint);
        float swing = Sin(phase - .21f), passing = Cos(phase - .21f);
        float backSwing = Max(0, -swing);
        rod.Position = body.Transform * Scaled(
            .151f + .09f * charge + .21f * carry + .04f * run + .415f * reach - .038f*crank -
                running * (.033f + .048f * swing),
            1.15f + .107f * hold - .348f * reach + .117f * brace + .31f * charge + .044f * still - .22f * winded +
                .052f * carry * stride - .12f * carry + .14f*raise - .009f*orbit +
                running * (.109f + .143f * swing + .058f * passing + .084f * backSwing * backSwing),
            -.413f + .253f * reach - .024f * still * (1 - reach) * (1 - charge) + .067f * crank + .207f * charge +
                .064f*raise + .032f*brace - .008f*pump -
                .235f * follow + .14f * carry - .12f * stride * carry - running * (.13f * swing - .024f));
        float wade = SmoothStep(.7f, 1.33f, (float)w.Swim.Water);
        rod.Position += Vector3.Up * (.38f * wade);
        rod.Rotation = new(.35f + 1.07f * hold + .32f * reach + charge * 2.35f - .27f * follow +
            rodMotion.Pitch + .015f * breath + .012f * pump + carry * (.048f + .047f * stride) +
                running * (.052f * swing - .051f * passing),
            -.34f + .21f * carry + .33f * charge - .14f * crank + .29f * follow - .43f * reach - .15f * brace +
                .04f*raise + .011f*orbit + .23f*rodMotion.Sway + .012f*settle + .074f * running * swing,
            1.13f * reach * (1 - raised) - Clamp(rodMotion.Load * .19f, -.14f, .29f));
        if (landing != null)
        {
            float butt = (rod.Basis * new Vector3(0, 0, Tackle.Butt)).Y;
            var origin = rod.Position;
            origin.Y = Max(origin.Y, .056f - butt);
            rod.Position = origin;
        }
        var handle = rotation.Inverse() * rod.Basis;
        float letGo = Max(carry, SmoothStep(0, .8f, hold));
        float reelingHand = (1 - letGo) * (1-drive);
        // Keep the whole crank orbit inside the left arm's reach. Correct the
        // centre once, so the handle never drags the rod around in circles.
        var local = body.Transform.AffineInverse();
        if (reelingHand > 0)
        {
            var shoulder = ToBody(restGlobal[bones["upperarm_l"]].Origin);
            var span = local * tackle.CrankCenter - handle * (CrankPalm * CrankGrip) - shoulder;
            float excess = Max(0, span.Length() - (upperArmLen + lowerArmLen - .081f));
            rod.Position -= rotation * span.Normalized() * (excess * reelingHand);
        }
        tackle.Wind(sim, rodMotion, running * (.062f * passing - .036f * swing));
        var hand = (handle * Rotate(.16f*orbit - .09f*pump, 0) * CrankPalm).Slerp(Basis.Identity, letGo) *
            Rotate(0, 0, -.2f * reach + .17f * stride * carry) * Rotate(-.38f * reach * (1 - raised), 0);
        bool lip = landing?.LipGrip == true;
        if (landing != null)
            hand *= lip ? Rotate(-.1f * reach, -.1f * reach, .96f * reach)
                        : Rotate(.06f * reach, .08f * reach, -.45f * reach);
        var grip = handle * Rotate(0, 0, -2.52f) * RodPalm;
        var right = local * rod.Position - grip * RodGrip;
        var left = local * tackle.Knob - hand * CrankGrip;
        // Opposite the leading leg. A loose walking elbow folds for the jog.
        Vector3 SwingWrist(int side)
        {
            float forward = side * swing;
            float upper = Lerp(-.05f, -.19f, run) + (.43f + .2f * run + .1f * sprint) * forward;
            float fore = upper + Lerp(.36f, 1.69f, run) + .12f * side * passing;
            var shoulder = ToBody(restGlobal[bones[side < 0 ? "upperarm_l" : "upperarm_r"]].Origin);
            return shoulder + new Vector3(side * (.092f - .045f * run * forward),
                -upperArmLen * Cos(upper) - lowerArmLen * Cos(fore),
                -upperArmLen * Sin(upper) - lowerArmLen * Sin(fore));
        }
        if (!scuba) left = left.Lerp(SwingWrist(-1), carry);
        left = left.Lerp(Scaled(-.204f, 1.03f + .511f * raised + wade * (.6f - .36f * raised) - .082f * lower + .008f * raised * Sin(t * 2.28f),
            -.596f - .084f * lower - .041f * raised), reach);
        if (scuba && !duck)
        {
            var rest = new Vector3(.29f, .94f + .18f * seat, -.12f - .2f * seat);
            left = (rest * new Vector3(-1, 1, 1)).Lerp(SwingWrist(-1), carry);
            right = rest.Lerp(SwingWrist(1), carry);
            hand = grip = Rotate(-1.24f, 0);
        }
        if (drive > 0)
        {
            RowHand(0, rowing, ref left, ref hand);
            RowHand(1, rowing, ref right, ref grip);
        }

        float paddle = boat.Spec.Kind is "Kayak" or "Canoe" ? drive : 0;
        float freeSwing = carry * (1 - reach) * (1 - drive) * (1 - seat);
        Arm(-1, 0, "l", left, hand, .43f * charge + .055f*pump, .006f * breath - .015f * stride - .016f * carry + .008f*orbit, paddle, freeSwing);
        Arm(1, 1, "r", right, grip, .43f * charge + .072f*raise - .09f * running * passing,
            .006f * breath + .015f * stride + .028f*raise + .024f * running * Cos(phase), paddle, scuba ? freeSwing : 0);
        var solvedLeftBody = ToBody(poseGlobal[bones["hand_l"]].Origin);
        // Contact is between the distal thumb and curled index, in palm space.
        var contact = lip ? new Vector3(.050f, -.004f, -.104f) : new Vector3(.046f, -.006f, -.113f);
        Grip = body.ToGlobal(solvedLeftBody + hand * contact);

        float leftOpen = Max(carry * (.55f - .31f * run), (landing?.Open ?? 0) * (.45f + .55f * reach));
        if (drive > .25f) leftOpen = .08f;
        PoseFingers("l", leftOpen, reelingHand, reach * (1 - leftOpen), lip);
        PoseFingers("r", .08f, rod.Visible ? 1-drive : 0);
    }

    private void RowHand(int i, Rowing row, ref Vector3 wrist, ref Basis palm)
    {
        int s = 2 * i - 1;
        var local = body.GlobalTransform.AffineInverse() * row.Hull.GlobalTransform;
        var axis = row.Axes[i];
        Basis grip;
        Vector3 offset;
        if (row.Boat.Spec.Kind is "Canoe" or "Kayak")
        {
            // The upper hand cups the canoe T. Keep the wrist under it.
            // The other hand and both kayak hands wrap the shaft itself.
            bool canoe = row.Boat.Spec.Kind == "Canoe";
            bool top = canoe && s * axis.X < 0;
            var handle = top ? -s * Vector3.Back.Cross(axis).Normalized() : (canoe ? -axis : -s * axis);
            var fingers = new Vector3(-s * .61f, .76f, -.25f).Normalized();
            var wrap = new Basis(new Quaternion(fingers, handle));
            grip = local.Basis * new Basis(handle, s * (top ? -.63f : .23f)) * wrap;
            offset = new(-s * .025f, -.019f, -.095f);
        }
        else
        {
            if (axis.X < 0) axis = -axis;
            var handle = i == 0 ? Vector3.Up : Vector3.Back;
            grip = new Basis(new Quaternion(handle, (local.Basis * axis).Normalized()));
            offset = i == 0 ? new Vector3(0, 0, -.067f) : new Vector3(-.005f, -.003f, -.065f);
        }
        palm = palm.Slerp(Basis.Identity.Slerp(grip, row.Reach), row.Drive);
        var restHand = body.Transform.AffineInverse() * new Vector3(s * .171f, .332f, -.318f);
        var targetGrip = local * row.Grips[i] - palm * offset;
        wrist = wrist.Lerp(restHand.Lerp(targetGrip, row.Reach), row.Drive);
    }

    private static Vector3 Joint(Vector3 axis, Vector3 pole, float span, float upper, float lower)
    {
        float along = (span * span + upper * upper - lower * lower) / (2 * span);
        var ortho = pole.Slide(axis);
        if (ortho.LengthSquared() < 1e-6f) ortho = Vector3.Back.Slide(axis);
        return axis * along + ortho.Normalized() * Sqrt(Max(0, upper * upper - along * along));
    }

    private void Leg(Walker w, int s, int idxSide, string sfx, float charge, float follow,
        float seat, float tuck, Rowboat boat, float seatTurn)
    {
        float pace = (float)w.Pace;
        var path = w.Foot(s < 0);
        float x = s * Lerp(.14f, .112f - .025f * (float)w.Run, pace);
        float z = Lerp(s * (.06f + .16f * charge + .14f * follow), path.Z, pace);
        var world = heading.Transform * new Vector3(x, 0, z);
        float ground = boat.Aboard || seat > 0 ? 0 : Clamp((float)(w.Floor(world.X, world.Z) - w.Feet), -.12f, .18f);
        // The rubber tread extends 18 mm below the rig origin.
        var ankle = new Vector3(x, ankleHeight + (.018f + path.Lift) * pace + ground, z);
        PlaceFoot(idxSide, sfx, ankle, path.Pitch * pace, seat, tuck, boat, seatTurn, path.Flex * pace);
    }

    private void PlaceFoot(int idxSide, string sfx, Vector3 ankle, float pitch, float seat, float tuck, Rowboat boat, float seatTurn = 0, float flex = 0)
    {
        int thighIdx = bones["thigh_" + sfx];
        int calfIdx = bones["calf_" + sfx];
        int footIdx = bones["foot_" + sfx];
        int ballIdx = bones["ball_" + sfx];
        bool kayak = boat.Spec.Kind == "Kayak";
        bool paddle = kayak || boat.Spec.Kind == "Canoe";
        var pole = Vector3.Forward;
        var legFrame = Rotate(0, seatTurn);
        if (paddle && seat > 0)
        {
            // Anchor the heel on the kayak tread or canoe floor. Account
            // for roll about the waterline and fold in for a sideways cast.
            float side = idxSide == 0 ? -1 : 1;
            var brace = kayak ? new Vector3(side * .103f, .425f, -.805f)
                              : new Vector3(side * .142f, .15f, -.59f);
            brace.Z += .26f * tuck;
            brace = legFrame * brace;
            brace -= heading.Basis.Inverse() * Vector3.Up * (float)boat.Spec.Deck;
            ankle = ankle.Lerp(brace, seat);
            var knee = new Vector3(side * (kayak ? .16f : .25f), 1, -1);
            pole = pole.Lerp(rotation.Inverse() * legFrame * knee, seat);
        }

        var footBody = body.Transform.AffineInverse() * ankle;
        var hipSkel = poseGlobal[bones["pelvis"]] * restLocal[thighIdx].Origin;
        var hipBody = ToBody(hipSkel);
        var axis = footBody - hipBody;
        float span = Clamp(axis.Length(), .12f, thighLen + calfLen - .003f);
        var kneeBody = hipBody + Joint(axis.Normalized(), pole, span, thighLen, calfLen);

        if (!paddle && seat > 0)
        {
            var thighSeat = rotation.Inverse() * Rotate(1.56f, 0);
            var bentKnee = hipBody + thighSeat * new Vector3(0, -thighLen, 0);
            var bentFoot = bentKnee + thighSeat * Rotate((boat.Spec.Adjustable ? -1.42f : -.94f) - .72f * tuck, 0) * new Vector3(0, -calfLen, 0);
            kneeBody = kneeBody.Lerp(bentKnee, seat);
            footBody = footBody.Lerp(bentFoot, seat);
        }

        var kneeSkel = ToSkel(kneeBody);
        var footSkel = ToSkel(footBody);
        var thighDir = (kneeSkel - hipSkel).Normalized();
        var calfDir = (footSkel - kneeSkel).Normalized();
        var legChord = (footSkel - hipSkel).Normalized();
        var kneeOut = (kneeSkel - hipSkel).Slide(legChord);
        if (kneeOut.LengthSquared() < 1e-5f) kneeOut = ToSkel(Vector3.Forward);

        AimBone(thighIdx, thighDir, kneeOut, thighRestDir[idxSide], legRestOut[idxSide]);
        AimBone(calfIdx, calfDir, kneeOut, calfRestDir[idxSide], legRestOut[idxSide]);

        float footPitch = Lerp(pitch, kayak ? .91f - .44f * tuck : boat.Spec.Adjustable ? -.47f : .009f, seat);
        var footDeltaBody = rotation.Inverse() * legFrame * Rotate(footPitch, 0) * footRestBody[idxSide].Transposed();
        SetGlobalRotation(footIdx, ToSkelBasis(footDeltaBody) * restGlobal[footIdx].Basis);
        var toeDelta = rotation.Inverse() * legFrame * Rotate(footPitch + flex * (1 - seat), 0) *
            footRestBody[idxSide].Transposed();
        SetGlobalRotation(ballIdx, ToSkelBasis(toeDelta) * restGlobal[ballIdx].Basis);
    }

    private void Arm(int s, int idxSide, string sfx, Vector3 wristBody, Basis palmBody, float sweep, float rise, float paddle = 0, float freeSwing = 0)
    {
        int clavIdx = bones["clavicle_" + sfx];
        int upperIdx = bones["upperarm_" + sfx];
        int lowerIdx = bones["lowerarm_" + sfx];
        int handIdx = bones["hand_" + sfx];
        int spine03 = bones["spine_03"];

        var wristSkel = ToSkel(wristBody);
        var clavOrigin = poseGlobal[spine03] * restLocal[clavIdx].Origin;
        var restShoulder = poseGlobal[spine03] * (restGlobal[spine03].AffineInverse() * restGlobal[upperIdx].Origin);
        var clavArm = restShoulder - clavOrigin;

        // Subtle anatomical clavicle lift & horizontal forward reach protraction (keeps shoulders level).
        var spineDelta = poseGlobal[spine03].Basis * restGlobal[spine03].Basis.Transposed();
        var reachVec = wristSkel - restShoulder;
        float reachDist = reachVec.Length();
        float maxReach = upperArmLen + lowerArmLen;
        float protract = Clamp((reachDist - (maxReach - .06f)) / .14f, 0f, 1f);
        float elev = rise + .028f * SmoothStep(1.36f, 1.88f, wristBody.Y);
        var fwdReach = new Vector3(0f, 0f, Max(0f, reachVec.Z));
        var reachDir = fwdReach.LengthSquared() > 1e-6f ? fwdReach.Normalized() : Vector3.Zero;
        var desiredShoulder = restShoulder + Vector3.Up * elev + reachDir * (.042f * protract);
        var fromClav = clavArm.Normalized();
        var toClav = (desiredShoulder - clavOrigin).Normalized();
        var axisC = fromClav.Cross(toClav);
        float ang = Acos(Clamp(fromClav.Dot(toClav), -1f, 1f));
        var clavRot = axisC.LengthSquared() > 1e-8f && ang > 1e-4f
            ? new Basis(axisC.Normalized(), Min(ang, .26f))
            : Basis.Identity;
        SetGlobalRotation(clavIdx, clavRot * spineDelta * restGlobal[clavIdx].Basis);

        var shoulder = poseGlobal[clavIdx] * restLocal[upperIdx].Origin;
        var axis = wristSkel - shoulder;
        float span = Clamp(axis.Length(), .06f, maxReach - .003f);
        var pole = new Vector3(s * (.42f + sweep), -1f, .64f - sweep * 2.38f);
        // Keep the elbow outside the rib cage as the top hand crosses the bow.
        if (paddle > 0) pole = pole.Lerp(rotation.Inverse() * new Vector3(s * .94f, -.86f, .25f), paddle);
        var poleSkel = ToSkel(pole);
        var elbow = shoulder + Joint(axis.Normalized(), poleSkel, span, upperArmLen, lowerArmLen);
        var solvedWrist = shoulder + axis.Normalized() * span;

        var upperDir = (elbow - shoulder).Normalized();
        var lowerDir = (solvedWrist - elbow).Normalized();
        var armChord = (solvedWrist - shoulder).Normalized();
        var elbowOut = (elbow - shoulder).Slide(armChord);
        if (elbowOut.LengthSquared() < 1e-5f) elbowOut = poleSkel;

        AimBone(upperIdx, upperDir, elbowOut, armRestDir[idxSide], armRestOut[idxSide]);
        AimBone(lowerIdx, lowerDir, elbowOut, foreRestDir[idxSide], armRestOut[idxSide]);

        if (freeSwing > 0)
        {
            // Continue the solved forearm through the wrist, thumb up on the forward swing.
            var direction = ToBody(lowerDir);
            var up = direction.Cross(Vector3.Left).Normalized();
            palmBody = palmBody.Slerp(new Basis(up.Cross(-direction), up, -direction), freeSwing);
        }
        var handDeltaBody = palmBody * handRestBody[idxSide].Transposed();
        SetGlobalRotation(handIdx, ToSkelBasis(handDeltaBody) * restGlobal[handIdx].Basis);
    }

    private void PoseFingers(string sfx, float open, float grasp = 0, float pinch = 0, bool lip = false)
    {
        float sgn = sfx == "l" ? 1f : -1f;
        float curl = Lerp(1f, .06f, Clamp(open, 0f, 1f));
        for (int f = 0; f < FingerNames.Length; f++)
        {
            float baseC = FingerBaseCurl[f] * curl;
            float extraCurl = lip ? (f == 0 ? .41f : .39f) : (f == 0 ? .23f : .15f);
            for (int seg = 0; seg < FingerSegs.Length; seg++)
            {
                int idx = bones[$"{FingerNames[f]}_{FingerSegs[seg]}_{sfx}"];
                float zAdd = seg == 0 ? FingerAdduct[f] * sgn * Lerp(1f, .35f, open) : 0f;
                float close = grasp * (seg == 0 ? .18f : .29f) * (1 - .13f*f);
                close += pinch * extraCurl;
                var local = Basis.FromEuler(new(baseC * FingerSegMult[seg] + close, 0f, zAdd), EulerOrder.Zyx);
                skeleton.SetBonePoseRotation(idx, (restLocal[idx].Basis * local).GetRotationQuaternion());
            }
        }
        int t1 = bones["thumb_01_" + sfx];
        int t2 = bones["thumb_02_" + sfx];
        int t3 = bones["thumb_03_" + sfx];
        var t1Rot = Basis.FromEuler(new(Lerp(.28f, .04f, open), Lerp(.12f, 0f, open) * sgn, Lerp(-.34f, .04f, open) * sgn), EulerOrder.Zyx);
        var t2Rot = Basis.FromEuler(new(Lerp(.24f, .02f, open), 0f, 0f), EulerOrder.Zyx);
        var t3Rot = Basis.FromEuler(new(Lerp(.18f, 0f, open), 0f, 0f), EulerOrder.Zyx);
        if (pinch > 0)
        {
            t2Rot *= Rotate((lip ? .04f : .07f) * pinch, 0);
            t3Rot *= Rotate((lip ? .45f : .17f) * pinch, 0);
        }
        skeleton.SetBonePoseRotation(t1, (restLocal[t1].Basis * t1Rot).GetRotationQuaternion());
        skeleton.SetBonePoseRotation(t2, (restLocal[t2].Basis * t2Rot).GetRotationQuaternion());
        skeleton.SetBonePoseRotation(t3, (restLocal[t3].Basis * t3Rot).GetRotationQuaternion());
    }
}
