using static System.MathF;

// Local metres from the shore end of the rowboat. Positive back points up the bank.
internal readonly record struct RaccoonMotion(float Back, float Turn, float Rise, float Speed, float Cycle,
    float Look, float Sniff, float Blink, float Sway, float Flick, float Visibility, float Exit, float RunDistance, float ApproachSpeed)
{
    internal const float Bank = 2.45f, Rail = 2.124f, Top = .534f, Stride = .62f;
    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    // Constant travel with a short deceleration into the last step.
    private static float Approach(float t)
    {
        float left = Max(0, 1.85f - t);
        return (left < .4f ? left * left / .8f : left - .2f) * 3.5f / 1.65f;
    }

    private const float Pivot = .48f, Period = .19f;
    private static float TurnAt(float exit) => PI * Ease(Pivot, 1.06f, exit);
    private static float Flight(float exit) => Ease(.78f, 2.4f, exit);

    internal static RaccoonMotion At(float age, float exit)
    {
        float t = age + exit;
        // A startle can interrupt the approach or the reach. Unwind from that exact pose.
        float rise = Ease(1.68f, 2.56f, age) * (1 - Ease(.04f, .62f, exit));
        float turn = TurnAt(exit);
        float incoming = Approach(age);
        float flight = (3.5f - incoming) * Flight(exit);
        float back = incoming + .5f * (1 - Ease(.23f, .98f, rise)) + flight;
        float run = 1 - Ease(1.43f, 1.85f, age);
        float speed = run * (1 - Ease(0, .24f, exit)) + Ease(.74f, 1.12f, exit) * (1 - incoming / 3.5f);
        float cycle = exit < Pivot ? -incoming / Stride : (exit - Pivot) / Period;
        float glance = .612f * (Ease(2.78f, 3.49f, t) - Ease(4.18f, 4.85f, t))
            - .67f * (Ease(5.52f, 5.95f, t) - Ease(7.24f, 7.74f, t))
            + .24f * Ease(8.62f, 9.38f, t);
        float look = rise * (glance + .044f * Sin(t * 2.5f)) + .73f * (Ease(0, .35f, exit) - turn / PI);
        float sniff = (Ease(2.53f, 2.8f, t) - Ease(3.08f, 3.51f, t)
            + Ease(4.6f, 5.04f, t) - Ease(5.32f, 5.73f, t)
            + Ease(7.62f, 8.21f, t) - Ease(8.55f, 9.06f, t)) * rise;
        float blink = Min(Abs(t - 2.37f), Min(Abs(t - 4.42f), Abs(t - 8.84f)));
        float sway = Sin(Tau * cycle) * speed;
        float flick = Max(0, 1 - 6 * Min(Abs(t - 3.24f), Abs(t - 6.63f)));
        return new(back, turn, rise, speed, cycle, look, sniff, Max(.025f, Ease(.017f, .093f, blink)),
            sway, flick, Ease(0, .13f, t) * (1 - Ease(2.17f, 2.4f, exit)), exit, 3.5f - incoming, run);
    }

    internal readonly record struct Paw(float X, float Back, float Lift, float Yaw = 0);

    // During the pivot, sample each paw's mid-stance heading and uphill distance.
    // Hold them in shore space, then swing to the next plant in the first half-cycle.
    private Paw Retreat(float x, float z, int side, bool fore)
    {
        float clock = Max(0, Cycle - .5f * (fore ? 1 - side : side));
        float mid = Floor(clock) + .75f;
        float a = Pivot + Period * Max(0, mid - 1);
        float b = Pivot + Period * mid;
        float swing = Ease(0, .5f, clock - Floor(clock));
        float turn = TurnAt(b) - TurnAt(a);
        float advance = RunDistance * (Flight(b) - Flight(a));
        float yaw = TurnAt(a) + swing * turn - Turn;
        float travel = RunDistance * (Flight(a) - Flight(Exit)) + swing * advance;
        float lift = 4 * swing * (1 - swing) * Min(1, .65f * turn + 2 * advance);
        return new(x * Cos(yaw) + z * Sin(yaw) - travel * Sin(Turn),
            z * (Cos(yaw) - 1) - x * Sin(yaw) + travel * Cos(Turn), lift, yaw);
    }

    internal Paw Step(int side, bool fore)
    {
        float x = (side == 0 ? -1 : 1) * (fore ? .118f : .087f);
        if (Exit >= Pivot) return Retreat(x, fore ? -.34f : 0, side, fore);
        float phase = Cycle + side * .5f + (fore ? .46f : 0);
        phase -= Floor(phase);
        float u = Min(phase / .52f, 1);
        float lift = u == 1 ? 0 : Sin(PI * u);
        // A startled runner gathers one diagonal pair at a time before turning.
        float start = (fore ? 1 - side : side) * .12f;
        float gather = Ease(start, start + .12f, Exit);
        float back = (phase - Ease(0, 1, u) + .24f) * Stride * ApproachSpeed * (1 - gather);
        lift = (lift * lift * (1 - gather) + 2 * gather * (1 - gather)) * ApproachSpeed;
        if (fore) back += .5f * Ease(.23f, .98f, Min(.27f, Rise));
        if (!fore && Rise is > 0 and < 1)
        {
            // Two short steps per foot move the hindquarters under the shoulders.
            float a = Rise - .155f * side;
            float first = Ease(.22f, .46f, a);
            float last = Ease(.56f, .825f, a);
            back += .5f * Ease(.23f, .98f, Rise) - .25f * (first + last);
            lift += .66f * (Sin(PI * first) + Sin(PI * last));
        }
        return new(x, back, Max(0, lift));
    }

    internal float Reach(int side) => Ease(.18f + .09f * side, .92f + .08f * side, Rise);
    internal float Grip(int side, float t)
    {
        float at = side == 0 ? 4.97f : 7.92f;
        return Ease(.6f, 1, Rise) * (1 - .72f * (1 - Ease(0, .28f, Abs(t - at))));
    }
}
