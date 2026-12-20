using static System.MathF;

// Metres along and across the feeding shelf. All channels use encounter age
// so a dropped frame cannot delay a footfall, the pickup or the turn home.
internal readonly record struct MooseMotion(float Along, float Turn, float Bob, float Roll,
    float Neck, float Nod, float Look, float Chew, float Browse, float Sway, float LeftEar, float RightEar)
{
    private const float Period = 1.32f;
    // Shorter, quicker steps around the pivot. Convert each plant back to
    // encounter time so the stance spanning the change of pace stays fixed.
    private const float WalkStart = 14.4f;
    private static float StrideTime(float t) => t + Min(0, t - WalkStart);
    private static float EncounterTime(float stride) => stride - .5f * Min(0, stride - WalkStart);

    // The shelf is outside both fine terrain patches.
    internal static float Bed(Lake lake, float x, float z) => (float)lake.Grade(x, z);
    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    private static float TurnAt(float t) => PI * Ease(10.95f, 14.45f, t);
    private static float AlongAt(float t)
    {
        // Accelerate over the last half-step of the turn, then cover 1 m/s.
        float u = System.Math.Clamp(t - 13.6f, 0, .8f);
        return 12 - u * u / 1.6f - Max(0, t - WalkStart);
    }

    internal static MooseMotion At(float t)
    {
        float reach = Ease(1.25f, 3.52f, t) - Ease(7.06f, 9.24f, t);
        float dip = Ease(1.57f, 3.82f, t) - Ease(6.85f, 8.81f, t);
        float lift = Ease(8.5f, 9.25f, t) - Ease(9.25f, 10.27f, t);
        float step = Ease(10.78f, 11.64f, t);
        float beat = Tau * (StrideTime(t) - 11) / Period;
        float nod = step * Sin(2 * beat - .54f);
        float lead = Ease(10.64f, 11.96f, t) - Ease(12.55f, 14.1f, t);
        float chew = .5f + .5f * Sin(t * 7.1f + .42f * Sin(2.51f * t));
        float chewing = (Ease(6.84f, 7.28f, t) - Ease(15.8f, 17, t)) * chew;
        float browse = Ease(6.7f, 7.05f, t) * (1 - Ease(10.9f, 16.45f, t));
        return new(AlongAt(t), TurnAt(t),
            .005f * Sin(2.6f * t) - .046f * reach + .028f * nod,
            .029f * Sin(beat) * step,
            .235f - .87f * reach + .055f * lift - .033f * nod,
            .02f - .44f * dip + .061f * lift + .013f * Sin(3 * t) - .034f * chewing,
            .108f * Sin(.7f * t) + .14f * Sin(1.68f * t) * dip + .35f * lead,
            chewing, browse, .063f * Sin(4.9f * t) + .14f * lead,
            .51f * (Ease(1, 1.18f, t) - Ease(1.18f, 1.46f, t)) + .24f * lead,
            .48f * (Ease(9.7f, 9.84f, t) - Ease(9.84f, 10.23f, t)) - .26f * lead);
    }

    internal static (float Along, float Side, float Lift) Hoof(int leg, float t, float x, float z)
    {
        // Anchor each hoof at its mid-stance position in lake coordinates.
        // Interpolating between successive plants also works during a pivot.
        (float Along, float Side) Plant(float strideTime)
        {
            float when = EncounterTime(strideTime);
            float turn = TurnAt(when);
            // Widen the stance through the tightest part of the turn.
            float side = x + Sign(x) * .13f * Sin(turn);
            return (AlongAt(when) + side * Sin(turn) - z * Cos(turn), side * Cos(turn) + z * Sin(turn));
        }
        float clock = StrideTime(t);
        float cycle = (clock - 11) / Period + (leg % 2) * .5f + (leg < 2 ? .75f : 0);
        float phase = cycle - Floor(cycle);
        float mid = clock + (.31f - phase) * Period;
        var a = Plant(mid);
        if (phase <= .62f) return (a.Along, a.Side, 0);
        var b = Plant(mid + Period);
        float u = Ease(.62f, 1, phase);
        float stride = Sqrt((b.Along - a.Along) * (b.Along - a.Along) + (b.Side - a.Side) * (b.Side - a.Side));
        return (a.Along + u * (b.Along - a.Along), a.Side + u * (b.Side - a.Side),
            4 * u * (1 - u) * Min(.22f, .24f * stride));
    }

    // Local offsets from the standing pose. Keep the long lower leg at its
    // rest length and let the hock trail as the hoof swings forwards.
    internal static (float KneeUp, float KneeAft, float HockUp, float HockAft) HindLeg(
        float up, float aft, float lift)
    {
        const float height = .58f, rake = .09f;
        float back = System.Math.Clamp(rake - .39f * aft + .54f * lift, -.125f, .35f);
        float rise = Sqrt(height * height + rake * rake - back * back);
        return (.43f * up + .18f * lift, .38f * aft - .28f * lift,
            up + rise - height, aft + back - rake);
    }
}
