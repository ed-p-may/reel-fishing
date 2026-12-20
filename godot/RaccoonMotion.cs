using static System.MathF;

// Local metres from the shore end of the rowboat. Positive back points up the bank.
internal readonly record struct RaccoonMotion(float Back, float Turn, float Rise, float Speed, float Cycle,
    float Look, float Sniff, float Blink, float Sway, float Flick, float Visibility)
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

    internal static RaccoonMotion At(float age, float exit)
    {
        float t = age + exit;
        // A startle can interrupt the approach or the reach. Unwind from that exact pose.
        float rise = Ease(1.68f, 2.56f, age) * (1 - Ease(.04f, .62f, exit));
        float turn = Ease(.41f, .99f, exit);
        float incoming = Approach(age);
        float flight = (3.5f - incoming) * Ease(.78f, 2.4f, exit);
        float back = incoming + .5f * (1 - Ease(.23f, .98f, rise)) + flight;
        float run = (1 - Ease(1.43f, 1.85f, age)) * (1 - Ease(0, .24f, exit));
        float speed = run + Ease(.74f, 1.12f, exit) * (1 - incoming / 3.5f);
        float cycle = (flight - incoming) / Stride;
        float glance = .612f * (Ease(2.78f, 3.49f, t) - Ease(4.18f, 4.85f, t))
            - .67f * (Ease(5.52f, 5.95f, t) - Ease(7.24f, 7.74f, t))
            + .24f * Ease(8.62f, 9.38f, t);
        float look = rise * (glance + .044f * Sin(t * 2.5f)) + .73f * (Ease(0, .35f, exit) - turn);
        float sniff = (Ease(2.53f, 2.8f, t) - Ease(3.08f, 3.51f, t)
            + Ease(4.6f, 5.04f, t) - Ease(5.32f, 5.73f, t)
            + Ease(7.62f, 8.21f, t) - Ease(8.55f, 9.06f, t)) * rise;
        float blink = Min(Abs(t - 2.37f), Min(Abs(t - 4.42f), Abs(t - 8.84f)));
        float sway = Sin(Tau * cycle) * speed;
        float flick = Max(0, 1 - 6 * Min(Abs(t - 3.24f), Abs(t - 6.63f)));
        return new(back, PI * turn, rise, speed, cycle, look, sniff, Max(.025f, Ease(.017f, .093f, blink)),
            sway, flick, Ease(0, .13f, age) * (1 - Ease(2.17f, 2.4f, exit)));
    }

    internal (float Back, float Lift) Step(int side, bool fore)
    {
        float phase = Cycle + side * .5f + (fore ? .46f : 0);
        phase -= Floor(phase);
        float u = Min(phase / .52f, 1);
        float lift = u == 1 ? 0 : Sin(PI * u);
        float back = (phase - Ease(0, 1, u) + .24f) * Stride * Speed;
        lift = lift * lift * Speed;
        if (!fore && Rise is > 0 and < 1)
        {
            // Two short steps per foot move the hindquarters under the shoulders.
            float a = Rise - .155f * side;
            float first = Ease(.22f, .46f, a);
            float last = Ease(.56f, .825f, a);
            back += .5f * Ease(.23f, .98f, Rise) - .25f * (first + last);
            lift += .66f * (Sin(PI * first) + Sin(PI * last));
        }
        return (back, Max(0, lift));
    }

    internal float Reach(int side) => Ease(.18f + .09f * side, .92f + .08f * side, Rise);
    internal float Grip(int side, float t)
    {
        float at = side == 0 ? 4.97f : 7.92f;
        return Ease(.6f, 1, Rise) * (1 - .72f * (1 - Ease(0, .28f, Abs(t - at))));
    }
}
