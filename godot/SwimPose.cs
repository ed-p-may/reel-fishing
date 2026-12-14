using Godot;
using System.Collections.Generic;
using static Godot.Mathf;

public sealed partial class Angler
{
    private readonly List<(StandardMaterial3D Cloth, Color Color, float Roughness)> fabric = new();
    private float wetness;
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
        foreach (var (cloth, color, roughness) in fabric)
        {
            cloth.AlbedoColor = color.Darkened(.51f * wet);
            cloth.Roughness = Lerp(roughness, .47f, wet);
        }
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
        float inhale = Pulse(.1f, .36f, .38f, .64f) * (1 - .82f * below);
        float tuck = Pulse(.31f, .54f, .54f, .72f), whip = Pulse(.43f, .6f, .6f, .78f);
        float scull = Sin(phase * Tau), churn = Cos(phase * Tau);
        float tread = (1 - effort) * (1 - below);
        float incline = -Pi / 2 + .114f + .29f * inhale - (float)swim.Tilt * below;
        rotation = Rotate(Lerp(incline, -.42f + .04f * scull, tread), 0);
        float hip = Lerp(-.167f - .133f * tuck + .022f * inhale, -.5f + .036f * scull, tread);
        body.Transform = new(rotation * Basis.FromScale(Shape), Vector3.Up * hip - rotation.Y * (.88f * Shape.Y));
        Pose("Pelvis", Pivot("Pelvis"), Basis.Identity);
        Pose("Head", Pivot("Head"), Rotate(Lerp(.48f + .69f * inhale - .28f * below, .4f, tread), 0));
        Blend("Eyes", "Blink", Exp(-Pow(Sin(time * 1.81f) * 19, 2)));
        for (int i = 0; i < 2; i++)
        {
            int s = i * 2 - 1;
            string side = i == 0 ? "L" : "R";
            var wrist = new Vector3(s * Lerp(.13f + .59f * sweep, .67f + .14f * scull, tread),
                Lerp(1.944f - .564f * gather - .16f * sweep, 1.39f - .031f * scull + .043f * churn, tread),
                Lerp(-.154f - .26f * gather + .068f * sweep, -.33f - .12f * churn, tread));
            var palm = Rotate(0, -s * sweep * effort * .78f) *
                Rotate(Lerp(1.43f - gather * 1.12f, .23f + scull * .26f, tread), 0, s * 1.4f);
            Arm(s, side, wrist, palm, .17f * sweep, 0);
            if (i == 0) Fingers(wrist, palm, 1);
            StrokePoints[i] = body.ToGlobal(wrist);

            float spread = Lerp(.15f * tuck + .3f * whip - .036f, .56f + .12f * s * scull, tread);
            var thigh = Rotate(Lerp(.036f + .59f * tuck, 1.45f + .13f * s * scull, tread),
                s * Lerp(.29f * tuck - .85f * whip, .43f * churn, tread), -s * spread);
            var shin = thigh * Rotate(-Lerp(.09f + 1.94f * tuck, 1.53f + .28f * s * scull, tread), 0);
            var ankle = shin * Rotate(Lerp(-1.46f + .09f * scull + .61f * tuck + 1.1f * whip, -.37f + .36f * churn, tread),
                s * Lerp(.92f * whip, .45f + .34f * churn, tread), s * Lerp(-.36f * (1 - whip), -.21f * scull, tread));
            var start = Pivot("Thigh" + side);
            var knee = start + thigh * new Vector3(0, -.41f, -.022f);
            var foot = knee + shin * new Vector3(0, -.373f, .022f);
            Pose("Thigh" + side, start, thigh);
            Pose("Shin" + side, knee, shin);
            Pose("Boot" + side, foot, ankle);
            StrokePoints[i + 2] = body.ToGlobal(foot);
        }
    }
}
