using static System.MathF;

// Local metres relative to the original bow sighting, facing the paddler.
// Age stops on the first stroke. Blend out of that pose on the exit clock.
internal readonly record struct KayakOtterMotion(float Advance, float Drift, float Height,
    float Pitch, float Turn, float Roll, float Neck, float Look, float Nod, float Tilt,
    float Tail, float Sweep, float Tip, float Curl, float Eye, float Beat, float Effort,
    float Dive, float Coverage, float Wake)
{
    internal const float Duration = .92f, Scale = 1.12f, Bow = 1.93f, Side = 1.65f;

    private static float Ease(float a, float b, float t)
    {
        float u = System.Math.Clamp((t - a) / (b - a), 0, 1);
        return u * u * (3 - 2 * u);
    }

    internal static KayakOtterMotion At(float age, float exit, float escape = 0)
    {
        float t = age + exit;
        float rise = Ease(.05f, .95f, age);
        float lift = Ease(.72f, 1.35f, age);
        float peer = Ease(1.86f, 2.12f, age) - Ease(2.25f, 2.57f, age);
        float scan = Ease(2.94f, 3.31f, age) - Ease(3.92f, 4.23f, age);
        float settle = Ease(4.43f, 5, age);
        float duck = Ease(0, .26f, exit);
        float dive = Ease(.08f, .65f, exit);
        float glide = Ease(.48f, Duration, exit);
        float swim = 1 - lift + .33f * settle;
        float beat = 8.6f * t + 2.1f * dive;
        float effort = .27f + .73f * swim + .72f * duck;
        float blink = Min(Abs(age - 1.63f), Abs(age - 3.87f));
        float eyes = (.06f + .94f * Ease(.012f, .082f, blink)) * (1 - duck) + .16f * duck;
        // Low glide into a short, steady high look. The head leads the dive,
        // the back rolls through the surface and the tail follows last.
        float height = -.395f + .295f * rise + .005f * Sin(t * 4.4f) + .009f * peer;
        height += .008f * lift + (.025f * duck - .43f * Ease(.19f, .87f, exit)) * rise;
        height -= .11f * dive * (1 - rise);
        // Clear the keel before the turning bow reaches the sighting. Keep the
        // leisurely tail roll when the paddler stays put.
        height += (-.78f - height) * Ease(0, .28f, escape);
        float pitch = (.16f - .094f * lift + .016f * Cos(beat) * effort) * (1 - dive)
            - .55f * Ease(.06f, .48f, exit) + .41f * glide;
        float neck = (-.10f + .327f * lift - .12f * settle + .05f * peer) * (1 - duck)
            - .39f * (duck - dive);
        float look = (.22f * (1 - lift) - .36f * scan + .08f * peer + .043f * Sin(3 * age)) * (1 - duck);
        float nod = (.035f - .176f * lift + .055f * peer - .08f * scan + .014f * Sin(7 * age)) * (1 - duck)
            - .29f * (duck - dive);
        float advance = -.37f + .37f * Ease(-.14f, 1.61f, age) + .026f * settle + .48f * Ease(0, 1.13f, exit);
        float turn = .022f + .065f * Sin(2.4f * age) - .17f * scan + .92f * dive;
        float drift = .006f + .026f * Sin(2 * age + 1.1f) - .22f * glide;
        float tail = .10f * effort * Sin(beat - .8f) + .35f * (duck - dive) - .45f * (dive - glide);
        float tip = .16f * effort * Sin(beat - 1.7f) + .24f * (dive - glide);
        float wake = Ease(.48f, .94f, age) * (.12f + .55f * swim + .22f * duck) * (1 - dive);
        return new(advance, drift, height, pitch, turn, .036f * Sin(beat * .5f) * effort,
            neck, look, nod, .10f * scan - .05f * peer, tail, .21f * Sin(beat * .5f - .7f) - .38f * dive,
            tip, .26f * Sin(beat * .5f - 1.6f), eyes, beat, effort, dive,
            Ease(0, .21f, t) * (1 - Ease(.71f, Duration, exit)), wake);
    }

    internal (float Swing, float Ankle, float Fan) Paw(int leg)
    {
        bool front = leg < 2;
        float side = leg % 2 == 0 ? -1 : 1;
        float phase = Beat + (side > 0 ? PI : 0) + (front ? PI : 0);
        float push = Sin(phase) * Effort;
        return ((front ? -.66f : -1.03f) + (front ? .28f : .43f) * push - .25f * Dive,
            -.34f + .31f * Cos(phase) * Effort, side * (.19f + .12f * push));
    }
}
