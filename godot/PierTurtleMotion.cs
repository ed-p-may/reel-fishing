using static System.MathF;

// Signed metres along the board, uphill from the crest. Footfalls stay in
// this frame while the shell rocks and pitches independently over the lip.
internal readonly record struct PierTurtleMotion(float Travel, float Height, float Along, float Pitch,
    float Roll, float Yaw, float Swim, float Stroke, float Release, float Reach,
    float Look, float Raise, float Blink, float Coverage)
{
    internal const float Stop = .346f, Stride = .148f;
    private const float Run = (float)Stillness.RampRun, Drop = (float)Stillness.Drop;
    private static readonly float Slope = Atan2(Drop, Run), Length = Sqrt(Run * Run + Drop * Drop);

    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static float Board(float s) => (float)Stillness.Deck + Min(0, s) * (Drop / Length);
    internal static float Station(float s) => (float)Stillness.RampTop - Max(0, s)
        - System.Math.Clamp(s, -Length, 0) * (Run / Length) - Min(s + Length, 0);

    internal static PierTurtleMotion At(float age, float exit)
    {
        // Swim to the foot of the ramp, climb at a walking pace and ease
        // out of the last step before extending the neck to bask.
        float t = age + exit;
        float climb = Max(0, 5.16f - age);
        float s = Stop - .397f * (climb < .34f ? climb * climb / .68f : climb - .17f)
            - .48f * (1 - Ease(0, .92f, age));
        float release = Ease(0, .18f, exit);
        // An interruption in the water needs no long slide back down the plank.
        float departure = exit + .92f * (1 - Ease(-1.94f, -.90f, s)) * Ease(0, .90f, exit);
        float slide = Ease(.13f, 1.64f, departure);
        s += (Min(s, -1.98f) - s) * slide - 3.96f * Ease(1.28f, 4.86f, departure);
        float swim = 1 - Ease(-Length - .23f, -Length + .18f, s);
        // The leading claws still overlap the submerged end of the plank
        // when the body becomes buoyant. Keep the nose up until clear.
        float afloat = 1 - Ease(-Length - .28f, -Length - .025f, s);
        float turn = Ease(1.47f, 2.25f, departure);
        float walk = (1 - swim) * (1 - release) * Ease(0, .11f, Stop - s);
        float phase = Tau * (s - Stop) / Stride;
        float pitch = Slope * (1 - Ease(-.135f, .135f, s)) * (1 - afloat);
        float stroke = Tau * (1.24f * t + .45f * Ease(1.4f, 2.1f, exit));
        float height = Board(Max(-Length, s)) + .006f * (1 - Ease(0, .105f, Abs(s)));
        height += .004f * walk * (1 - Cos(2 * phase));
        // Fold the feet and rest on the plastron. Its lowest plates are
        // 9.6 mm above the walking origin. While crossing the crest the
        // underside is tangent to the lip, then parallel to the slope.
        if (release > 0 && swim < 1)
        {
            float uphill = (float)Stillness.RampTop - Station(s);
            float supported = (float)Stillness.Deck + (uphill * Sin(pitch) - .0096f) / Cos(pitch);
            height += (supported - height) * release * (1 - swim);
        }
        height += .016f * (swim - afloat);
        height -= afloat * (.021f + .34f * Ease(1.44f, 3.58f, departure) + .008f * Sin(stroke));
        float yaw = .056f * Sin(phase) * walk + PI * turn + .043f * Sin(stroke) * swim;
        pitch += .034f * Cos(phase) * walk + afloat * (.05f * Cos(stroke) + .21f * Sin(PI * turn));

        float bask = Ease(4.78f, 5.54f, age);
        float glance = Ease(5.91f, 6.65f, age) - Ease(7.48f, 8.18f, age);
        float dip = Ease(8.41f, 8.93f, age) - Ease(9.31f, 10.12f, age);
        float withdraw = Ease(0, .21f, exit) - Ease(1.6f, 2.28f, departure);
        float reach = (.83f + .17f * bask - .29f * dip) * (1 - release) + .91f * release - .68f * withdraw;
        float look = (.14f * bask - .57f * glance + .12f * dip) * (1 - release) - .33f * Sin(PI * turn);
        float raise = (.017f * Sin(t * 4) + .13f * glance - .24f * dip) * (1 - release) - .09f * withdraw;
        float blink = Min(Abs(t - 7.64f), Min(Abs(t - 10.28f), Abs(exit - .14f)));
        return new(s, height, Station(s), pitch, .042f * Cos(phase) * walk, yaw, swim, stroke,
            release, reach, look, raise, Max(.04f, Ease(.019f, .084f, blink)),
            Ease(0, .18f, t) * (1 - Ease(3.82f, 4.4f, exit)));
    }

    internal (float Plant, float Lift, float Angle) Step(int leg)
    {
        bool fore = leg < 2;
        // Diagonally opposite limbs nearly coincide. Stagger the hind push.
        float u = (Travel - Stop) / Stride + (leg is 0 or 3 ? 0 : .5f) + (fore ? 0 : .045f);
        float f = u - Floor(u);
        float last = Travel + Stride * (.28f - f);
        if (last >= Stop - .27f * Stride) last = Stop;
        float next = Min(Stop, last + Stride);
        if (next >= Stop - .27f * Stride) next = Stop;
        float swing = Ease(.56f, 1, f);
        float lift = .026f * 4 * swing * (1 - swing) * Min(1, (next - last) / Stride);
        float plant = last + (next - last) * swing + (fore ? .119f : -.119f);
        float angle = Slope * (1 - Ease(-.006f, .012f, plant));
        return (plant, lift, angle);
    }
}
