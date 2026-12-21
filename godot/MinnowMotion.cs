using System.Numerics;
using static System.MathF;

// Metres in the lake's XZ plane. Bearing runs from +X toward +Z.
// The inner group passes the outer fish in the opposite direction.
internal readonly record struct MinnowMotion(Vector2 Offset, Vector2 Heading, float Height,
    float Pitch, float Bank, float Phase, float Amplitude, float Bend, float Coverage)
{
    internal const float Departure = .84f;
    // Anchor the formation at the original broadside pass by Lincoln's boots.
    private const float Pass = 5.2f;
    private static readonly (float Bearing, float Radius, float Depth)[] School =
    [
        (2.199f, .485f, .078f), (5.713f, .651f, .092f), (1.871f, .701f, .064f),
        (3.096f, .467f, .092f), (.456f, .714f, .079f), (2.646f, .642f, .070f),
        (4.113f, .486f, .096f), (1.367f, .746f, .067f), (3.471f, .659f, .084f),
        (5.170f, .687f, .088f), (2.168f, .655f, .065f)
    ];
    internal static int Count => School.Length;

    private static float Ease(float t)
    {
        t = System.Math.Clamp(t, 0, 1);
        return t * t * (3 - 2 * t);
    }

    // Once a foot or bank hides a departing fish, a pause in the step
    // must not reveal it again. The toe extends 103 mm past the ball joint.
    internal static float DepartingCoverage(float prior, float centerDistance, float bootDistance) =>
        Min(prior, Min(Ease((centerDistance - .32f) / .09f), Ease((bootDistance - .19f) / .09f)));

    private static float Turn(Vector2 a, Vector2 b) =>
        Atan2(a.X * b.Y - a.Y * b.X, Vector2.Dot(a, b));

    internal static MinnowMotion At(int i, float age, float exit)
    {
        var (bearing, lane, depth) = School[i];
        bool inner = lane < .55f;
        float delay = .73f * bearing;
        Vector2 Course(float t)
        {
            // A short surge travels through each group, followed by a glide.
            float surge = .116f * (Sin(2.96f * t - delay) + Sin(delay));
            float travel = .57f * t + surge + .023f * (Sin(3.8f * t + i) - Sin(i));
            float angle = bearing + (inner ? -travel : travel);
            float radius = lane + .019f * (Cos(3.4f * t) - 1) * Sin(1.6f * t + i);
            radius += .21f * (1 - Ease((t + Pass - .045f * i) / 1.92f));
            return radius * new Vector2(Cos(angle), Sin(angle));
        }

        // Continue along the tangent until startled, then transfer speed to
        // the outward kick. The inner fish leave just behind the outer ones.
        float clock = age + exit;
        float lag = (inner ? .054f : .012f) + .009f * (i % 5);
        float run = Max(0, exit - lag);
        const float duration = .16f;
        float turn = Min(duration, run);
        float dart = run - turn * (1 - .5f * turn / duration);
        float arc = clock - Pass - dart;
        Vector2 center = Course(arc), radial = Vector2.Normalize(center);
        Vector2 incoming = center - Course(arc - .03f), outgoing = Course(arc + .03f) - center;
        Vector2 velocity = (incoming + outgoing) / .06f;
        float kick = Ease(run / duration);
        float yaw = Turn(velocity, radial);
        var rotation = Matrix3x2.CreateRotation(kick * yaw);
        Vector2 heading = Vector2.TransformNormal(Vector2.Normalize(velocity), rotation);
        float flex = Sin(PI * kick);
        float bend = (1 - kick) * Turn(incoming, outgoing) / .06f + flex * yaw / duration;
        float steering = System.Math.Clamp(bend * .075f, -1, 1);
        float beat = 2.4f * i + (22 + i % 4) * clock + 1.9f * Sin(2.96f * (clock - Pass) - delay) + 25 * run;
        float effort = Ease((velocity.Length() - .055f) / .52f + kick);
        float height = -depth + .007f * (Sin(3 * clock + i) - Sin(3 * Pass + i)) - .028f * kick;
        float coverage = Ease((age - .044f * i) / .33f) * (1 - Ease((exit - .48f - lag) / .26f));
        return new(center + radial * ((inner ? .78f : .97f) * dart), heading, height,
            .035f * Cos(3 * clock + i) - .23f * flex, -.38f * steering + .075f * Sin(.5f * beat),
            beat, .0024f + .010f * effort, .014f * steering, coverage);
    }
}
