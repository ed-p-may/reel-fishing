using static System.MathF;

// Metres along the reserved flight line, angles in radians. Use encounter
// time for every joint so skipping a frame cannot delay the fish pickup.
internal readonly record struct EagleMotion(float Along, float Height, float Pitch, float Roll,
    float HeadPitch, float Shoulder, float Wrist, float Sweep, float TailPitch, float Fan,
    float Legs, float Open, bool Carrying)
{
    internal const float Pickup = 4;
    internal const float SplashAlong = 15.21f;
    internal const float Duration = 10;

    // Let the fish follow the climb once its tail approaches the belly.
    internal float FishPitch => Max(-.48f * Legs - Pitch, -.50f - Legs);

    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static EagleMotion At(float t)
    {
        float u = t - Pickup;
        float flare = Ease(-.61f, .23f, u);
        float brake = Ease(-.68f, -.09f, u) - Ease(.05f, .41f, u);
        float reach = Ease(-.77f, -.17f, u);
        float carry = Ease(.28f, .94f, u);

        // Glide into the strike. Lead with the wrist on recovery, spreading
        // the primaries again for the power stroke. Let the bird coast twice.
        float phase = Tau * (u - .26f) / .49f;
        float coast = Ease(1.72f, 2.09f, u) - Ease(2.72f, 3.15f, u)
            + Ease(4.64f, 5.12f, u);
        float power = Ease(.24f, .53f, u) * (1 - coast);
        float beat = Cos(phase);
        float recovery = Max(0, -Sin(phase));
        float lift = .09f + .04f * Sin(3 * t) + .57f * flare;
        float amplitude = .45f + .18f * Ease(.62f, .91f, u);
        float wing = lift + power * (.16f + amplitude * beat - lift) - .58f * coast;
        float wrist = -.086f - .06f * flare + power * (.105f + .25f * Sin(phase) - .24f * recovery);
        float sweep = .08f * brake + .32f * power * recovery;
        float pitch = .56f * Atan(.216f * u) + .066f * brake - .032f * power * Sin(phase);
        float roll = .085f * Sin(2.8f * u) * (1 - Ease(-1.3f, -.5f, u)) - .095f * coast;
        float height = .31f + .54f * u * u - .10f * (Ease(-.5f, 0, u) - Ease(0, .29f, u))
            - .029f * power * beat;
        float legs = -1.64f + 2.20f * reach - .56f * Ease(-.11f, .18f, u) - .98f * carry;
        return new(15 + 5 * u, height, pitch, roll,
            -.78f * pitch - .32f * (Ease(-1.7f, -.44f, u) - Ease(-.12f, .27f, u)),
            wing, wrist, sweep, .14f * brake + .052f * power * Sin(phase - .8f),
            .64f + .36f * reach - .24f * carry, legs,
            .53f * (Ease(-.54f, -.14f, u) - Ease(-.06f, .076f, u)), u >= 0);
    }
}
