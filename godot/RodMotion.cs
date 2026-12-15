using System;
using static System.MathF;

// Presentation only. All angles are radians. Casting owns the lure and the fight.
internal sealed class RodMotion
{
    private static readonly float[] Rates = [7, 12, 6, 3, 4];
    private Spring lift, action, retrieve, brace, bend, tip, sway, speed;
    public float Lift => lift.Value;
    public float Retrieve => retrieve.Value;
    public float Brace => brace.Value;
    public float Load => bend.Value;
    public float Sway => sway.Value;
    public float Angle { get; private set; }
    public float Winding => Math.Clamp(speed.Value / 3, 0, 1);
    public float Pitch => lift.Value + action.Value + .66f*Brace - .19f*Retrieve;
    public float Lag => Pitch - tip.Value;

    // Exact damped oscillator for a constant target. Keep velocity on a key
    // reversal so even a very short lift has a follow-through.
    private struct Spring
    {
        public float Value;
        private float velocity;
        public void Follow(float target, float frequency, float damping, float dt)
        {
            float decay = damping*frequency, w = frequency*Sqrt(1 - damping*damping);
            float c = Cos(w*dt), s = Sin(w*dt)/w, envelope = Exp(-decay*dt);
            float x = Value - target;
            Value = target + envelope*(x*c + (velocity + decay*x)*s);
            velocity = envelope*(velocity*c - (frequency*frequency*x + decay*velocity)*s);
        }
    }

    public void Advance(Casting cast, float dt, bool lifting, float charge, float follow, float landing)
    {
        bool fighting = cast.State == CastState.Fight;
        bool winding = cast.State == CastState.Fish && cast.Reel;
        float length = (float)(cast.Hooked?.Length ?? 0);
        float tension = (float)cast.Tension;
        float age = (float)cast.Elapsed;
        float size = Math.Clamp((length - 5) / 20, 0, 1);
        float targetSpeed = cast.Reel ? Rates[cast.Action] : 0;
        if (fighting && cast.Reel) targetSpeed = 8.1f - 3.6f*tension - (cast.Surge ? 1.7f : 0);
        float load = 1.04f*charge - .93f*follow + .27f*landing;
        float side = 0;
        if (cast.Taut)
        {
            // Longer fish pull harder, with slower, clustered head shakes.
            float beat = age*(19 - 8*size) + .66f*Sin(age*5.2f);
            float burst = .3f + .7f*Pow(Max(0, Cos(age*4.8f)), 2);
            float shake = burst * Sin(beat);
            load = fighting
                ? FightLoad(size, tension, cast.Surge) + (.08f + .14f*size)*shake
                : .41f + .25f*size + .53f*Exp(-7*age) + .14f*shake;
            side = (.032f + .085f*size)*(Sin(age*4.7f) + .8f*burst*Cos(beat));
        }
        else if (winding) load += cast.Action == 1 ? .24f : .14f;

        // Couple hand, crank and flexible tip in small steps on slower frames.
        int steps = Math.Max(1, (int)Ceiling(dt*120));
        float h = dt/steps;
        for (int i = 0; i < steps; i++)
        {
            lift.Follow(lifting ? .5f : 0, lifting ? 16 : 14, .85f, h);
            action.Follow(winding ? (float)cast.Lift : 0, 32, .79f, h);
            retrieve.Follow(winding ? 1 : 0, 17, .95f, h);
            brace.Follow(fighting ? .42f + .32f*tension + .13f*size : 0, 17, .88f, h);
            float previous = speed.Value;
            speed.Follow(targetSpeed, 28, .97f, h);
            Angle -= (previous + speed.Value)*.5f*h;
            bend.Follow(load + .23f*Lift, 21, .54f, h);
            sway.Follow(side, 18, .64f, h);
            tip.Follow(Pitch, 23, .34f, h);
        }
    }

    internal static float FightLoad(float size, float tension, bool surge) =>
        .34f + .72f*size + (.43f + .34f*size)*tension + (surge ? .16f + .32f*size : 0);
}
