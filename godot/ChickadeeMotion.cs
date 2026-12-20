using static System.MathF;

// Seconds since the visit began and seconds since the first interruption.
// Stillness freezes age at the interruption, including an aborted landing.
internal readonly record struct ChickadeeMotion(float Approach, float Height, float Open, float Stroke,
    float Wrist, float Fan, float Tuck, float Pitch, float Compression, float Look, float Nod, float Tilt,
    float Blink, float Tail, float Flight, float Coverage)
{
    internal const float Touch = 1.60f;
    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static ChickadeeMotion At(float age, float exit)
    {
        float t = age + exit;
        float remaining = Max(0, 1 - age / Touch);
        float approach = remaining * (.26f + .74f * remaining);
        float height = 1.4f * remaining * (.4f + .6f * remaining);
        float flare = Ease(1.29f, 1.56f, age) * (1 - Ease(Touch, 1.75f, age));
        float land = 1 - Ease(1.58f, 1.74f, age);
        // Push from planted feet. A bird that is still airborne can turn away immediately.
        float push = age < Touch ? 0 : .095f;
        float flight = Max(0, exit - push) / (1.45f - push);
        float launch = Ease(0, .105f, exit);
        float open = land + (1 - land) * launch;
        float tuck = Max(1 - Ease(1.30f, 1.53f, age), Ease(push, push + .14f, exit));
        float phase = Tau * (13 * t + .7f * Ease(1.27f, Touch, age));
        // Brake high and unfold above the rail. Resume the downstroke once clear.
        float brace = Ease(1.46f, 1.56f, age) * (1 - Ease(.10f, .15f, exit));
        float stroke = .22f + .99f * Sin(phase);
        stroke += (.98f - stroke) * brace;
        float wrist = .26f * Sin(phase - .89f);
        float fan = Max((.28f * land + .72f * flare) * (1 - launch), launch * (1 - .62f * Ease(.19f, .44f, exit)));
        float crouch = age < Touch ? 0 : Ease(0, .058f, exit) * (1 - Ease(.058f, push, exit));
        float compression = Ease(Touch, 1.65f, age) * (1 - Ease(1.65f, 1.78f, age));
        float pitch = .30f * flare - .27f * (land - flare);
        pitch += (-.20f - pitch) * launch;
        // Brief fixations and much faster changes of gaze. The head leads each dip.
        float glance = .55f * (Ease(1.83f, 1.91f, t) - Ease(2.37f, 2.46f, t))
            - .53f * (Ease(2.50f, 2.59f, t) - Ease(3.24f, 3.33f, t))
            - .13f * (Ease(3.75f, 3.83f, t) - Ease(4.38f, 4.47f, t))
            + .68f * (Ease(4.44f, 4.55f, t) - Ease(5.34f, 5.43f, t))
            - .41f * (Ease(5.90f, 5.99f, t) - Ease(6.31f, 6.41f, t));
        float dip = Ease(2.88f, 3.00f, t) - Ease(3.10f, 3.24f, t)
            + Ease(5.44f, 5.55f, t) - Ease(5.76f, 5.87f, t);
        float rest = (1 - land) * (1 - launch);
        float blink = Min(Abs(t - 1.68f), Min(Abs(t - 3.39f), Abs(t - 5.81f)));
        float flick = Ease(3.25f, 3.34f, t) - Ease(3.34f, 3.55f, t);
        float tail = .16f * flick * rest + .035f * Sin(4.9f * t) + .24f * flare * (1 - launch);
        return new(approach, height, open, stroke, wrist, fan, tuck, pitch - .10f * dip * rest,
            .006f * (compression * (1 - launch) + crouch) + .0007f * Sin(7 * t) * rest,
            glance * rest, (-.42f * dip + .043f * Sin(6 * t)) * rest - pitch * .65f,
            (.21f * glance - .12f * dip) * rest, Max(.03f, Ease(.009f, .046f, blink)), tail,
            flight, Ease(0, .09f, t) * (1 - Ease(1.24f, 1.45f, exit)));
    }
}
