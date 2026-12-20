using static System.MathF;

// Route origin at the lip of the dock. Positive along points out into the lake.
// All poses, including the stance phase, depend on encounter time, never frame count.
internal readonly record struct OtterMotion(float Time, float Along, float Side, float Height,
    float Pitch, float Turn, float Roll, float Neck, float Look, float Nod, float Twist,
    float Tail, float Sweep, float Tip, float Curl, float Wake, float Visibility)
{
    internal const float Deck = (float)Stillness.Deck, Close = 1.9f, Impact = 6.98f, Duration = 8.15f;

    private static float Ease(float start, float end, float t)
    {
        float u = System.Math.Clamp((t - start) / (end - start), 0, 1);
        return u * u * (3 - 2 * u);
    }

    private static float Pulse(float start, float end, float t) =>
        t <= start || t >= end ? 0 : Sin(PI * Ease(start, end, t));

    // Sample the rendered floor once per visitor. Include the approach,
    // the offset return lane and the nose beyond the last root position.
    internal static float Bed(Lake lake, Dock end)
    {
        double highest = double.NegativeInfinity;
        for (int i = 0; i <= 10; i++)
            for (int j = -1; j <= 3; j++)
            {
                var (x, z) = end.Offset(.2 * i, .18 * j);
                highest = System.Math.Max(highest, Terrain.Floor(lake, [], x, z));
            }
        return (float)highest;
    }

    // A negative retreat backs off the lip. Once on the planks, finish
    // the roll faster, but end the visit if the player closes the gap.
    internal static float Advance(float t, float dt, bool clear, double distance, ref float retreat)
    {
        if (distance <= Close) return Duration;
        if (retreat == 0 && clear) return t + dt;
        if (retreat < 0 || t < 1.8f)
        {
            retreat = -1;
            return t - 2 * dt;
        }
        retreat += dt;
        float extra = Ease(0, .24f, retreat) * (1 - Ease(6.18f, 6.6f, t)) * (t is > 3.85f and < 4.7f ? 6 : 1.5f);
        return t + dt * (1 + extra);
    }

    internal static bool Splash(float previous, float time) =>
        previous < Impact && time >= Impact && time < Duration;

    private static float RollAt(float t) => PI * (Ease(3.02f, 3.82f, t) + Ease(4.74f, 5.45f, t));

    internal static OtterMotion At(float t, float bed = float.NegativeInfinity)
    {
        float surface = Ease(.04f, .55f, t);
        float swim = 1 - Ease(1.02f, 1.38f, t);
        float reach = Ease(1.01f, 1.39f, t);
        float pull = Ease(1.35f, 1.79f, t);
        float clamber = Ease(1.52f, 2.52f, t);
        float sniff = Ease(2.53f, 2.73f, t) - Ease(2.8f, 3.08f, t);
        float crouch = Ease(2.88f, 3.25f, t) - Ease(5.29f, 5.62f, t);
        float rock = Ease(3.78f, 4.05f, t) - Ease(4.54f, 4.82f, t);
        float roll = RollAt(t) + .18f * rock * Sin(10 * t);
        float turn = Ease(5.49f, 6.24f, t);
        float push = Ease(6.06f, 7.36f, t);
        float leap = Ease(6.45f, 6.71f, t);
        float dive = Ease(6.68f, 7.38f, t);
        float trail = Ease(7.1f, Duration, t);
        float pitch = .11f * (1 - surface) + .84f * (reach - pull)
            - .86f * (Ease(6.62f, 7.05f, t) - Ease(7.1f, 7.78f, t));
        float height = -.295f + .205f * surface + .008f * swim * Sin(t * 8)
            + .574f * reach + .192f * pull - .041f * crouch
            - .031f * (Ease(6.14f, 6.43f, t) - leap) + .047f * leap - 1.07f * dive - .096f * trail;
        // Leave room for the feet on the glide and for the muzzle on the
        // steep part of the dive. Deep docks keep the original trajectory.
        float clearance = Max(.205f, -.40f * Sin(pitch) + .025f);
        height = Max(height, bed + clearance);
        // Stay offshore until the chin clears the deck, then pull the hips up.
        float along = 1.46f - 1.01f * Ease(-.34f, 1.38f, t) - .27f * Ease(1.18f, 1.44f, t)
            - .2f * pull - .86f * clamber
            + 1.55f * push + .94f * trail;
        // Roll over the outside shoulder. Its radius exceeds the rib cage's
        // and the low pair of paws folds in before it carries the weight.
        float shoulder = Max(0, Cos(roll));
        height -= .01f * Ease(.03f, .48f, -Cos(roll));
        height += .017f * Abs(Sin(roll)) * Ease(-.48f, 0, Cos(roll))
            + .03f * shoulder * Abs(Sin(2 * roll));
        height += .011f * Pulse(1.50f, 1.63f, t);
        // Turn back towards the launch lane checked by Encounters.FreeEnd.
        float side = .105f * roll - .3f * turn;
        float neck = .04f * swim - .38f * (reach - pull) + .043f * sniff
            - .34f * crouch + .055f * rock * Sin(12 * t) - .17f * (leap - dive);
        float look = .09f * swim * Sin(t * 4) + .24f * (Ease(2.29f, 2.48f, t) - Ease(2.49f, 2.76f, t))
            + .19f * Sin(5 * t) * crouch - .48f * Pulse(5.29f, 6.11f, t);
        float nod = .05f * swim * Sin(t * 7) - .29f * (reach - pull)
            + .032f * sniff * Sin(27 * (t - 2.75f)) - .18f * crouch - .18f * (leap - dive);
        float beat = 9 * t;
        float bend = Ease(1.44f, 1.78f, t) - Ease(1.79f, 2.03f, t);
        float tail = .166f * (Ease(1.97f, 2.48f, t) - Ease(2.93f, 3.24f, t))
            + .12f * swim * Sin(beat - .7f) + .19f * bend - .1f * crouch
            - .22f * (leap - dive) + .18f * Sin(beat) * trail;
        float sweep = .14f * swim * Sin(beat - 1) + .19f * crouch * Cos(t * 4) + .61f * Sin(PI * turn);
        float tip = .21f * swim * Sin(beat - 1.6f) - .27f * bend
            + .17f * crouch * Sin(t * 6) + .25f * (leap - dive);
        float curl = .14f * Sin(t * 5) + .55f * Pulse(5.68f, 6.53f, t);
        return new(t, along, side, height, pitch, turn, roll, neck, look, nod, RollAt(t + .108f) - roll,
            tail, sweep, tip, curl, surface * swim + Ease(Impact, 7.18f, t) - Ease(7.2f, 7.72f, t),
            Ease(0, .32f, t) - Ease(7.58f, Duration, t));
    }

    internal readonly record struct Limb(float Forward, float Lift, float Lateral, float Swing, float Ankle);

    internal Limb Paw(int i)
    {
        bool front = i < 2;
        float t = Time, phase = (i % 2) * PI;
        float paddle = 1 - Ease(1.04f, front ? 1.36f : 1.74f, t);
        float tuck = Ease(3, 3.48f, t) - Ease(5.06f, 5.53f, t);
        float launch = Ease(front ? 6.41f : 6.62f, front ? 6.72f : 6.92f, t);
        float swing = paddle * (front ? -.62f + .29f * Sin(12 * t + phase) : -1 + .55f * Sin(9 * t + phase))
            + tuck * ((front ? -.61f : .88f) + .19f * Sin(11 * t + phase))
            - launch * (front ? .78f : 1.13f);
        float ankle = .55f * tuck - .65f * launch;
        float catchLip = front ? Ease(1.27f, 1.39f, t) - Ease(1.65f, 1.81f, t) : 0;
        // Hold the ankle 25 mm above the plank and 28 mm inboard while the
        // chest moves over it. Counter-rotate the sole to keep the toes flat.
        float dy = Deck + .025f - Height, du = Along + .028f;
        float reach = du * Cos(Pitch) + dy * Sin(Pitch) - .117f;
        float rise = dy * Cos(Pitch) - du * Sin(Pitch) + .136f;
        float fold = Ease(2.88f, 3.25f, t) - Ease(5.29f, 5.62f, t);
        float gather = Ease(6.14f, 6.43f, t) - Ease(6.45f, 6.71f, t);
        float compress = .042f * fold + .032f * gather + .04f * launch * (1 - Ease(6.72f, 6.85f, t));
        if (front) compress += .05f * Pulse(1.25f, 1.39f, t);
        else compress += .03f * Pulse(1.63f, 1.82f, t);
        // Draw the near paws under the ribs as the shoulder rolls down.
        compress += .019f * Pulse(3.11f, 3.32f, t);

        // Opposite diagonal pairs. During stance the paw slides backwards
        // relative to the body by the distance the body advanced.
        float walk = Ease(front ? 1.68f : 1.76f, 1.91f, t) - Ease(2.36f, 2.54f, t);
        float pivot = Sin(PI * Turn);
        float step = walk + Ease(6.09f, 6.25f, t) - Ease(6.46f, 6.64f, t);
        float diagonal = i is 0 or 3 ? 0 : .5f;
        float stride = (t < 5 ? -Along - .88f : Along + .88f) / .32f + diagonal;
        float u = stride - Floor(stride);
        float advance = u < .5f ? .08f - .32f * u : -.08f + .16f * Ease(.5f, 1, u);
        float lift = u < .5f ? 0 : .048f * Sin(Tau * (u - .5f));
        // During the half turn each paw travels a different arc. Counter the
        // yaw and lateral shift at the planted foot, then lift it to recover.
        float angle = PI * Turn;
        float cycle = 3 * Turn + diagonal;
        float v = cycle - Floor(cycle);
        float arc = pivot * PI / 3 * (v - .25f - Ease(.5f, 1, v));
        float sideways = -arc * ((front ? .15f : -.15f) + .3f / PI * Cos(angle));
        float around = arc * ((i % 2 == 0 ? -.086f : .086f) - .3f / PI * Sin(angle));
        float pickUp = .04f * pivot * Pulse(.5f, 1, v);
        return new(catchLip * reach + step * advance + around, catchLip * rise + compress + step * lift + pickUp,
            sideways, swing, ankle - catchLip * Pitch);
    }
}
