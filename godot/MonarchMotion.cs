using static System.MathF;

// Metres in the brim frame during approach, then in the captured departure
// frame. Age stops on interruption, while the stroke clock continues.
internal readonly record struct MonarchMotion(float Across, float Height, float Forward,
    float Yaw, float Pitch, float Bank, float Wing, float Flex, float Tuck,
    float LeftFeel, float RightFeel, float Coverage)
{
    internal const float Contact = 1.6f, Departure = 1.45f;

    // The long rear toes must stay below the hindwings at the bottom of a stroke.
    internal float LegPitch => -.16f * Tuck;
    internal float LegRoll => .38f * Tuck;

    private static float Ease(float start, float end, float t)
    {
        float u = System.Math.Clamp((t - start) / (end - start), 0, 1);
        return u * u * (3 - 2 * u);
    }

    private static float Fan(float t, float open, float wide, float fold, float shut) =>
        Ease(open, wide, t) * (1 - Ease(fold, shut, t));

    internal static MonarchMotion At(float age, float exit)
    {
        float clock = age + exit;
        float launch = Ease(0, .095f, exit);
        float flight = 1 - Ease(1.39f, Contact, age) * (1 - launch);
        float tuck = 1 - Ease(1.24f, 1.53f, age) * (1 - Ease(.046f, .17f, exit));
        float phase = Tau * (8.2f * (clock - Contact) + .34f * Sin(4 * clock) + 1.4f * exit);
        float stroke = Sin(phase);
        // Brief checking strokes amid long still holds. The first broad
        // opening passes through the Milkweed pose at 2.95 seconds.
        float rest = 1.39f - .22f * Fan(age, 1.72f, 1.85f, 1.88f, 2.08f)
            - 1.18f * Fan(age, 2.56f, 3.165f, 3.8f, 4.42f)
            - .52f * Fan(age, 5.14f, 5.32f, 5.35f, 5.57f)
            - .16f * Fan(age, 5.57f, 5.71f, 5.74f, 5.96f);
        float beat = .48f + .91f * stroke;
        float wing = rest + (beat - rest) * flight;
        float flex = .19f * Cos(phase) * flight;
        float left = .08f * Sin(4.7f * clock) + .05f * Sin(11 * clock);
        float right = .13f + .12f * Sin(5.3f * clock + 1) + .06f * Cos(8 * clock);
        float across, height, forward, yaw, pitch, bank;
        if (exit == 0)
        {
            // Curve in from the side, brake and reach down before alighting.
            float u = 1 - Ease(0, Contact, age);
            float arc = Sin(PI * u);
            across = .31f * u + .065f * arc + .041f * Sin(8 * age) * arc;
            height = .37f * u + .043f * arc * Sin(6 * age) + flight * (.042f + .012f * Cos(phase));
            forward = .57f * u - .14f * arc;
            yaw = 2.44f * (1 - Ease(.73f, 1.54f, age)) + .24f * arc * Sin(8 * age);
            pitch = flight * (.14f + .11f * stroke + .18f * Ease(1, 1.44f, age));
            bank = .34f * Sin(7 * age) * arc;
        }
        else
        {
            // Lift above the brim first, then accelerate out over the water.
            float run = exit * Ease(0, .22f, exit);
            across = .46f * run + .13f * launch * Sin(6 * exit);
            height = .18f * Ease(0, .25f, exit) + .61f * exit + launch * (.082f * Sin(8 * exit) + .012f * Cos(phase));
            forward = 1.62f * run;
            yaw = launch * (-.28f - .32f * Cos(6 * exit));
            pitch = launch * (.18f + .29f * (1 - Ease(.08f, .38f, exit)) + .11f * stroke);
            bank = .29f * launch * Sin(6 * exit);
        }
        return new(across, height, forward, yaw, pitch, bank, wing, flex, tuck,
            left, right, 1 - Ease(1.14f, Departure, exit));
    }
}
