using static System.MathF;

// Travel in the guide frame until release, then relative to the last world
// pose. Age freezes on interruption. Exit and the wing clock keep advancing.
internal readonly record struct DragonflyMotion(float Across, float Height, float Forward,
    float Yaw, float Pitch, float Bank, float Fore, float Hind, float Feather,
    float Flight, float Tuck, float Look, float Tail, float Coverage)
{
    internal const float Contact = 1.65f, Departure = 1.45f;

    private static float Ease(float start, float end, float t)
    {
        float u = System.Math.Clamp((t - start) / (end - start), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static DragonflyMotion At(float age, float exit)
    {
        float clock = age + exit;
        float closing = 1 - Ease(1.45f, Contact, age);
        float launch = Ease(0, .056f, exit);
        float flight = closing + (1 - closing) * launch;
        float tuck = 1 - Ease(1.23f, 1.53f, age) * (1 - Ease(.042f, .134f, exit));

        // Lead with the hindwings in a hover. Bring the pairs together for
        // the power strokes on takeoff, then separate them in cruise.
        float phase = Tau * (26.4f * clock + .24f * Sin(7 * clock));
        float hover = Ease(.38f, .69f, age) * (1 - Ease(1.33f, Contact, age));
        float lag = (1.22f + 1.49f * hover) * (1 - launch) + launch * (.23f + Ease(.12f, .35f, exit));
        float flick = .13f * Sin(43 * (age - 4.65f)) * Ease(4.62f, 4.7f, age) * (1 - Ease(4.76f, 4.95f, age));
        float fore = .10f + flick + flight * (.14f + .72f * Sin(phase) - flick);
        float hind = .10f + flick + flight * (.14f + .72f * Sin(phase + lag) - flick);
        float feather = .27f * Cos(phase) * flight;
        float look = .31f * (Ease(2.13f, 2.23f, age) - Ease(2.76f, 2.92f, age))
            - .38f * (Ease(3.83f, 3.93f, age) - Ease(4.32f, 4.49f, age))
            + .20f * (Ease(5.82f, 5.94f, age) - Ease(6.41f, 6.55f, age));
        float tail = .048f * Sin((age - 3.2f) * 3.2f) - .11f * flight;
        float across, height, forward, yaw, pitch, bank;
        if (exit == 0)
        {
            // Brake into a short hover beside the tip, then line up and drop.
            float dash = 1 - Ease(-.19f, .67f, age);
            float settle = 1 - Ease(.95f, Contact, age);
            across = -.33f * dash - .066f * settle + .014f * hover * Sin(10 * age);
            height = .24f * dash + .103f * settle + .009f * hover * Sin(13 * age);
            forward = -.52f * dash - .085f * settle;
            yaw = -.67f * (1 - Ease(.59f, 1.42f, age));
            pitch = -.19f * dash + .16f * hover;
            bank = .22f * Sin(8 * age) * dash;
        }
        else
        {
            float run = exit * Ease(.018f, .23f, exit);
            across = -.86f * run * Ease(.18f, .78f, exit);
            height = .155f * Ease(.006f, .17f, exit) + .71f * Max(0, exit - .006f)
                + .048f * Sin(9 * exit) * Ease(.01f, .07f, exit);
            forward = 2.33f * run;
            yaw = .47f * Ease(.2f, .69f, exit);
            pitch = .37f * (1 - Ease(.04f, .23f, exit)) - .083f;
            bank = -.27f * Sin(5 * exit);
        }
        return new(across, height, forward, yaw, pitch, bank, fore, hind, feather, flight,
            tuck, look * (1 - flight), tail, 1 - Ease(1.12f, Departure, exit));
    }
}
