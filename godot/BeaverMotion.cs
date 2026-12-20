using static System.MathF;

// Metres along the crossing and radians about local X. The tail points aft,
// so negative pitch lifts it. Sample by encounter age, independent of frame rate.
internal readonly record struct BeaverMotion(float Along, float Height, float Pitch, float Roll,
    float HeadPitch, float HeadYaw, float TailPitch, float TailYaw, float PaddlePitch,
    float LeftKick, float RightKick, float Wake, float Visibility)
{
    internal const float Impact = 6;
    private const float Speed = 1.18f;
    // Centre of the flattened paddle at impact, relative to the route origin.
    internal const float SplashAlong = Speed * Impact - .52f;

    private static float Ease(float start, float end, float t)
    {
        float u = System.Math.Clamp((t - start) / (end - start), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static BeaverMotion At(float t)
    {
        float rising = 1 - Ease(0, .83f, t);
        float stroke = 6.6f * t + .24f * Sin(t * 2);
        float glide = 1 - Ease(5.41f, 5.75f, t);
        float lift = Ease(5.63f, 5.86f, t);
        float strike = Ease(5.86f, Impact, t);
        float lag = Ease(5.64f, 5.75f, t) - Ease(5.75f, 5.89f, t);
        float tuck = Ease(5.9f, 6.19f, t);
        // Roll the blade down as the rump comes up, or the tip rebounds above the splash.
        float followThrough = .55f * Ease(5.95f, 6.19f, t);
        float dive = Ease(5.98f, 6.56f, t);
        float kick = .5f * Sin(stroke) * glide;
        float trail = -.94f - .37f * tuck;
        float pitch = .011f * (lift - strike) + .21f * rising - .72f * tuck + .25f * dive;
        return new(
            Speed * t,
            -.132f - .224f * rising + .003f * Cos(2 * stroke) * glide + .073f * Ease(5.47f, 5.86f, t) - .64f * dive,
            pitch, .018f * Sin(stroke) * glide,
            .33f - .11f * lift - .47f * tuck, .056f * Sin(t * 1.7f) * glide,
            -1.108f * (lift - strike) - pitch * .55f + followThrough, .08f * Sin(stroke - .65f) * glide,
            .72f * lag + .025f * Sin(stroke) * glide,
            trail + kick, trail - kick,
            Ease(.44f, .91f, t) * (1 - Ease(5.94f, 6.22f, t)),
            Ease(0, .44f, t) * (1 - Ease(6.27f, 6.6f, t)));
    }
}
