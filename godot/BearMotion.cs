using static System.MathF;

// Along and side are metres on the crossing. Limb targets are in unscaled
// body lengths so the cubs take shorter, quicker steps on the same bank.
internal readonly record struct BearMotion(float Along, float Side, float Scale, float Height,
    float Pitch, float Roll, float Neck, float Nod, float Look, float Ear, float Swim,
    float Visibility, float Wake, float Cycle, float Stroke)
{
    private static float Ease(float a, float b, float value)
    {
        float u = System.Math.Clamp((value - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    // This cove is outside the fine terrain patches. Use the visible 4 m triangles.
    private static float Bed(Lake lake, float along, float side)
    {
        var p = Encounters.Crossing.Offset(along, side);
        return (float)lake.Grade(p.X, p.Z);
    }

    internal static BearMotion At(Lake lake, float t, int member)
    {
        float scale = member switch { 0 => 1, 1 => .61f, _ => .53f };
        float d = 1.28f * t - (member switch { 0 => 0, 1 => 2.65f, _ => 4.52f });
        if (d <= 0 || d >= 49) return default;
        float visible = Ease(0, .8f, Min(d, 49 - d));
        // Let the cubs fan out only once their feet leave the bottom.
        float drift = member == 0 ? 0 : Ease(.69f, .93f, -Bed(lake, d, 0) / scale);
        float side = drift * (.11f * Sin(.62f * t + member * 2.1f) + (member == 1 ? .13f : -.15f));
        float cycle = d / (.99f * scale) + member;
        float beat = Tau * cycle;
        float stroke = t * (4.76f + member * .97f) + member * 2.2f + .35f * Sin(t * .87f);
        float front = Bed(lake, d + .313f * scale, side);
        float rear = Bed(lake, d - .39f * scale, side);
        float bed = .5f * (front + rear);
        float depth = -bed / scale;
        float wade = Ease(.03f, .43f, depth);
        float swim = Ease(.57f, .685f, depth);
        float slope = Atan2(front - rear, .703f * scale);
        float pitch = slope * (1 - swim) + swim * (.023f + .008f * Sin(stroke));
        float bob = .011f * Sin(2 * beat - .8f) * (1 - swim) + .006f * Sin(2 * stroke) * swim;
        float walk = bed / scale + .58f - .158f * wade;
        float height = scale * (Max(-.226f, walk) + bob);
        float roll = .046f * Sin(beat) * (1 - swim) + .028f * Sin(stroke) * swim;
        float look = .15f * Sin(.97f * t + member * 2) + .034f * Sin(2.31f * t);
        float glance = Ease(24, 25, d) - Ease(25.55f, 26.7f, d);
        look += (member == 0 ? .49f : -.15f) * glance;
        float ear = .31f * Pow(Max(0, Cos(t * 2.73f + member)), 16);
        float neck = -.327f + .413f * wade + .103f * swim - .36f * pitch;
        float nod = -.15f + .24f * wade + .057f * swim + .032f * Sin(t * 2.14f + member)
            - .031f * (1 - swim) * Sin(2 * beat) - .42f * pitch;
        float wake = visible * Ease(.09f, .47f, depth);
        return new(d, side, scale, height, pitch, roll, neck, nod, look, ear, swim,
            visible, wake, cycle, stroke);
    }

    internal readonly record struct Paw(float Aft, float Up, float Angle, float Bank, float Bend);

    internal Paw Step(Lake lake, int i)
    {
        bool front = i < 2;
        var step = Encounters.Stride(i, Cycle, .99f);
        float stroke = Stroke + (i % 2) * PI + (front ? 0 : 1.9f);
        float recover = .5f + .5f * Cos(stroke);
        float reach = (front ? -.025f : .114f) + (front ? .232f : .159f) * Sin(stroke);
        float aft = step.Aft * (1 - Swim) + reach * Swim;
        float at = Along + Scale * ((front ? .313f : -.39f) - aft);
        float x = Side + Scale * (i % 2 == 0 ? -.167f : .167f);
        float heel = Bed(lake, at - .075f * Scale, x);
        float toe = Bed(lake, at + .1f * Scale, x);
        float slope = Atan2(toe - heel, .175f * Scale);
        float across = Bed(lake, at, x + .07f * Scale) - Bed(lake, at, x - .07f * Scale);
        float bank = Atan2(across * Cos(slope), .14f * Scale);
        float floor = (.57f * heel + .43f * toe - Height) / Scale + .06f / (Cos(slope) * Cos(bank));
        float walk = floor + .089f * step.Lift;
        float paddle = -.332f + .128f * recover;
        float up = walk + Swim * (paddle - walk);
        // Flatten the long sole before touchdown. A cub may find the rising
        // bank with its forepaws while its hind feet are still paddling.
        float free = Swim * Ease(0, .16f, up - floor);
        float angle = (slope - .22f * step.Lift * (1 - Swim)) * (1 - free) - (.5f + .48f * recover) * free;
        return new(aft, Max(up, floor), angle, bank * (1 - free), step.Lift * (1 - Swim) + recover * Swim);
    }
}
