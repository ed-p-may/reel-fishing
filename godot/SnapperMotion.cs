using static System.MathF;

// Metres along the submerged shelf. Only the two access sites use the fine 0.5 m patch.
internal readonly record struct SnapperMotion(float Along, float Height, float Pitch, float Roll,
    float Neck, float Nod, float Look, float Eye, float Sweep, float Curl, float TailPitch, float TipPitch,
    float Visibility)
{
    internal const float Start = 6, Duration = 29, Stride = .452f;

    internal const float RearPad = -.201f, StanceHalf = .32f;

    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static float Bed(Lake lake, Dock route, float along, float side = 0)
    {
        var p = route.Offset(along, side);
        return (float)Terrain.Floor(lake, [], p.X, p.Z);
    }

    internal static SnapperMotion At(Lake lake, Dock route, float t)
    {
        float walk = Max(0, t - Start);
        float moving = Ease(0, 1.1f, walk);
        float d = .215f * walk * Ease(0, .85f, walk);
        float beat = Tau * (d / Stride);
        float floor = Bed(lake, route, d);
        float pitch = Atan2(Bed(lake, route, d + .36f) - Bed(lake, route, d - .36f), .72f);
        float bank = Atan2(Bed(lake, route, d, .42f) - Bed(lake, route, d, -.42f), .84f);
        float height = floor + .222f + moving * (.005f * Sin(2 * beat - .4f));
        float roll = bank + moving * .038f * Sin(beat - .7f);
        // Raise the neck to look around, then ease into a lower, steadier reach.
        float alert = Ease(2.6f, 4.83f, t);
        float neck = -.078f + .49f * alert - .15f * moving + .018f * Sin(1.13f * t) - .47f * pitch;
        float nod = -.19f * alert + .088f * moving - .032f * moving * Sin(beat * 2) - .34f * pitch;
        float look = .21f * (Ease(1, 3, t) - Ease(4.5f, 6.6f, t)) + .054f * Sin(t * .92f);
        float blink = Min(Abs(t - 2.33f), Min(Abs(t - 12.18f), Abs(t - 22.64f)));
        float sweep = moving * .098f * Sin(beat - 1.04f);
        float curl = moving * .135f * Sin(beat - 2.43f);
        // Let the trailing tip follow changes in grade behind the shell.
        float baseBed = Bed(lake, route, d - .51f);
        float hingeBed = Bed(lake, route, d - .966f);
        float slope = Atan2(baseBed - hingeBed, .456f);
        float tip = Atan2(hingeBed - Bed(lake, route, d - 1.41f), .444f);
        return new(d, height, pitch, roll, neck, nod, look, Max(.01f, Ease(.045f, .154f, blink)),
            sweep, curl, slope - pitch, tip - slope, Ease(0, .8f, Min(t, Duration - t)));
    }

    internal readonly record struct Foot(float Along, float Side, float Height, float Pitch, float Bank, float Lift);

    private float Cycles(int i) => Along / Stride + (i is 1 or 2 ? .5f : 0) + (i < 2 ? .91f : 0);

    internal (float Phase, float Size) Silt(int rear)
    {
        float cycles = Cycles(rear);
        float phase = cycles - Floor(cycles);
        // Leg 2 starts in mid-stance. Only leg 3 pushes off as the walk begins.
        float size = rear == 2 && cycles < 1 ? 0 : Sin(PI * Sqrt(phase)) * Visibility;
        return (phase, size);
    }

    internal Foot Step(Lake lake, Dock route, int i)
    {
        // Near-diagonal pairs. The rear foot folds a little before the opposite forefoot.
        bool front = i < 2;
        float sign = i % 2 == 0 ? -1 : 1;
        float cycles = Cycles(i);
        const float swing = 1 - 2 * StanceHalf;
        float phase = cycles - Floor(cycles);
        float u = Min(1, phase / swing);
        float lift = Sin(PI * u);
        lift = u == 1 ? 0 : lift * lift;
        float at = Along + (front ? .43f : RearPad) +
            Stride * (Ease(0, 1, u) - phase - StanceHalf);
        float x = sign * (.562f + (front ? .074f : .047f) * lift);
        float heel = Bed(lake, route, at - .08f, x);
        float toe = Bed(lake, route, at + .16f, x);
        float pitch = Atan2(toe - heel, .24f);
        float bank = Atan2((Bed(lake, route, at, x + .1f) - Bed(lake, route, at, x - .1f)) * Cos(pitch), .2f);
        float pad = (2 * heel + toe) / 3 + .053f / (Cos(pitch) * Cos(bank));
        return new(at, x, pad + lift * (front ? .092f : .071f),
            pitch - .26f * lift * Cos(PI * u), bank - sign * .21f * lift, lift);
    }
}
