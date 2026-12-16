using Godot;
using static Godot.Mathf;

public sealed partial class Angler
{
    private float wetness = -1f;
    private bool immersed;

    private void Waterline(bool wet)
    {
        if (immersed == wet) return;
        immersed = wet;
        // The mirror camera looks up from below. Submerged limbs should
        // show through the water once, without an inverted second body.
        foreach (var part in parts.Values) part.Layers = wet ? 2u : 1u;
    }

    public bool Visible { set => heading.Visible = value; }
    public Vector3[] StrokePoints { get; } = new Vector3[4];

    private void WetClothing(float wet)
    {
        if (wet == wetness) return;
        wetness = wet;
        foreach (var cloth in fabric) cloth.SetShaderParameter("wet_amount", wet);
    }

    // The hips are the pivot. Body +Y becomes forward at full extension.
    // Pass the posed wrists and ankles to the water in world metres.
    private void Stroke(Walker w, float time)
    {
        var swim = w.Swim;
        tackle.Rod.Visible = false;
        heading.Basis = Rotate(0, -(float)w.SwimHeading);
        float phase = (float)swim.Phase, effort = (float)swim.Effort;
        float below = SmoothStep(0, .65f, (float)swim.Depth);
        float Pulse(float a, float b, float c, float d) =>
            SmoothStep(a, b, phase) - SmoothStep(c, d, phase);
        float sweep = Pulse(0, .22f, .23f, .42f), gather = Pulse(.09f, .34f, .4f, .63f);
        if (swim.Scuba)
        {
            // Rest the arms in front of the chest and let the fins do the work.
            sweep *= .16f;
            gather = .64f + .06f * Sin(phase * Tau);
        }
        float inhale = Pulse(.1f, .36f, .38f, .64f) * (1 - .82f * below);
        float tuck = Pulse(.31f, .54f, .54f, .72f), whip = Pulse(.43f, .6f, .6f, .78f);
        if (swim.Scuba) inhale = tuck = whip = 0;
        float scull = Sin(phase * Tau), churn = Cos(phase * Tau);
        float tread = (1 - effort) * (1 - below);
        float incline = -Pi / 2 + .114f + .29f * inhale - (float)swim.Tilt * below;
        rotation = Rotate(Lerp(incline, -.42f + .04f * scull, tread), 0);
        float hip = Lerp(-.167f - .133f * tuck + .022f * inhale, -.5f + .036f * scull, tread);
        body.Transform = new(rotation, Vector3.Up * hip - rotation.Y * pelvisHeight);

        poseGlobal[bones["Root"]] = restGlobal[bones["Root"]];
        SetGlobalDelta("pelvis", Basis.Identity);
        SetGlobalDelta("spine_01", Basis.Identity);
        SetGlobalDelta("spine_02", Basis.Identity);
        SetGlobalDelta("spine_03", Basis.Identity);

        float headPitch = Lerp(.48f + .69f * inhale - .28f * below, .4f, tread);
        SetGlobalDelta("neck_01", Rotate(headPitch * .35f, 0));
        SetGlobalDelta("head", Rotate(headPitch, 0));

        float blink = Exp(-Pow(Sin(time * 1.81f) * 19, 2));
        foreach (string part in new[] { "Lincoln_Body", "Eyebrows", "UpperLash", "Teeth", "Braces" })
            Blend(part, "Smile", 0);
        foreach (string part in new[] { "Lincoln_Body", "UpperLash" })
            Blend(part, "Blink", blink);
        Blend("Lincoln_Body", "LookLeft", 0);
        Blend("Lincoln_Body", "LookRight", 0);

        for (int i = 0; i < 2; i++)
        {
            int s = i * 2 - 1;
            string sfx = i == 0 ? "l" : "r";
            var wrist = Scaled(
                s * Lerp(.13f + .59f * sweep, .67f + .14f * scull, tread),
                Lerp(1.944f - .564f * gather - .16f * sweep, 1.39f - .031f * scull + .043f * churn, tread),
                Lerp(-.154f - .26f * gather + .068f * sweep, -.33f - .12f * churn, tread));
            var palm = Rotate(0, -s * sweep * effort * .78f) *
                Rotate(Lerp(1.43f - gather * 1.12f, .23f + scull * .26f, tread), 0, s * 1.4f);
            Arm(s, i, sfx, wrist, palm, .17f * sweep, 0);
            PoseFingers(sfx, .96f);

            int thighIdx = bones["thigh_" + sfx];
            int calfIdx = bones["calf_" + sfx];
            int footIdx = bones["foot_" + sfx];
            int ballIdx = bones["ball_" + sfx];

            // Open each knee away from the centreline. Keep the shin in
            // that plane even when the knee folds past a right angle.
            float spread = Lerp(.035f + .28f * tuck + .31f * whip, .56f + .12f * s * scull, tread);
            var thighRot = Rotate(0, -s * .32f * tread) * Rotate(0, 0, s * spread) *
                Rotate(Lerp(.036f + .59f * tuck, 1.45f + .13f * s * scull, tread), 0);
            var shinRot = thighRot * Rotate(-Lerp(.09f + 1.94f * tuck, 1.53f + .28f * s * scull, tread), 0);
            var ankleRot = shinRot * Rotate(Lerp(-1.46f + .09f * scull + .61f * tuck + 1.1f * whip, -.37f + .36f * churn, tread),
                s * Lerp(.92f * whip, .45f + .34f * churn, tread), s * Lerp(-.36f * (1 - whip), -.21f * scull, tread));

            if (swim.Scuba)
            {
                // Opposite hip beats, with the blade trailing the knee on the return.
                float beat = s * (.055f + effort * .26f);
                thighRot = Rotate(.12f + .58f * tread + beat * scull, 0, s * .045f);
                shinRot = thighRot * Rotate(-.28f - .43f * tread + beat * churn * .74f, 0);
                ankleRot = shinRot * Rotate(-1.19f + .28f * tread - beat * scull * .52f, 0);
            }

            var hipSkel = poseGlobal[bones["pelvis"]] * restLocal[thighIdx].Origin;
            var hipBody = ToBody(hipSkel);
            var kneeBody = hipBody + thighRot * new Vector3(0, -thighLen, 0);
            var footBody = kneeBody + shinRot * new Vector3(0, -calfLen, 0);
            var kneeSkel = ToSkel(kneeBody);
            var footSkel = ToSkel(footBody);
            var thighDir = (kneeSkel - hipSkel).Normalized();
            var calfDir = (footSkel - kneeSkel).Normalized();
            // The thigh's forward vector crosses the shin axis at 90 degrees
            // of knee flexion. Use each segment's own frame to avoid a half
            // turn in the calf when blending from the jump into a kick.
            AimBone(thighIdx, thighDir, ToSkel(thighRot * Vector3.Forward), thighRestDir[i], legRestOut[i]);
            AimBone(calfIdx, calfDir, ToSkel(shinRot * Vector3.Forward), calfRestDir[i], legRestOut[i]);
            var footDeltaBody = ankleRot * footRestBody[i].Transposed();
            SetGlobalRotation(footIdx, ToSkelBasis(footDeltaBody) * restGlobal[footIdx].Basis);
            skeleton.SetBonePoseRotation(ballIdx, restLocal[ballIdx].Basis.GetRotationQuaternion());
        }
    }

    private void UpdateStrokePoints()
    {
        Vector3 At(string bone) => body.ToGlobal(ToBody(poseGlobal[bones[bone]].Origin));
        StrokePoints[0] = At("hand_l");
        StrokePoints[1] = At("hand_r");
        StrokePoints[2] = At("foot_l");
        StrokePoints[3] = At("foot_r");
    }
}
