using System;
using System.Numerics;
using static System.MathF;

// A single chance per dive. All positions and depths here are in metres.
internal sealed class DeepPass(Random random)
{
    public bool Tried { get; private set; }
    private Vector3 outward, ahead, lastSwimmer;
    private float escape, age, side;
    public Vector3 Position { get; private set; }
    public Vector3 Heading { get; private set; }
    public float Opacity { get; private set; }
    public float Beat => age * 3.7f + escape * 5;

    public void Tick(float dt, Walker player, bool active, Vector3 eye, Vector3 gaze, float halfWidth)
    {
        var swim = player.Swim;
        if (swim.Depth == 0) Tried = false;
        // Only the main basin reaches 14.5 m. The northern pocket stops short.
        if (!active || !swim.Swimming || swim.Rising || swim.Depth < 9 || swim.Water < 14.5 || eye.Y >= 0)
        {
            Opacity = 0;
            return;
        }

        var swimmer = new Vector3((float)player.X, -(float)swim.Depth, (float)player.Z);
        if (!Tried)
        {
            // Wait until Lincoln levels out. A pass below a steep dive would be in the bed.
            if (Abs(gaze.Y) > .24f || dt <= 0) return;
            Tried = true;
            if (random.NextDouble() >= .3) return;
            ahead = Vector3.Normalize(gaze with { Y = 0 });
            side = random.Next(2) == 0 ? -1 : 1;
            outward = Vector3.Cross(ahead, Vector3.UnitY) * side;
            float range = Max(18, 15 + Vector3.Dot(swimmer - eye, ahead));
            Position = eye + range * (ahead + .64f * halfWidth * outward);
            Position = Position with { Y = float.Clamp(swimmer.Y + 1.8f, -9, -6) };
            lastSwimmer = swimmer;
            escape = age = 0;
        }
        else if (Opacity == 0) return;

        // Keep the original course in world space. Even a slow pan or sideways
        // swim toward it starts an irreversible turn out into deeper haze.
        var movement = swimmer - lastSwimmer;
        lastSwimmer = swimmer;
        if (escape > 0 || Vector3.Dot(gaze, outward) > .02f ||
            Vector3.Dot(movement, outward) > .08f * dt)
            escape += dt;

        age += dt;
        Heading = Vector3.Normalize(outward + (.28f + 5 * escape) * ahead);
        Position += Heading * ((3 + 9 * escape) * dt);
        var offset = Position - eye;
        float forward = Vector3.Dot(offset, gaze);
        float lateral = side * Vector3.Dot(offset, Vector3.Cross(gaze, Vector3.UnitY));
        // Suppress a snap turn, a camera switch or a change of framing on this very frame.
        if (forward <= 0 || lateral < .46f * forward * halfWidth || lateral > 1.45f * forward * halfWidth ||
            offset.Length() < 17 || Vector3.Distance(Position, swimmer) < 14)
        {
            Opacity = 0;
            return;
        }
        Opacity = float.Clamp(age / .55f, 0, 1) * float.Clamp((2.8f - age) / 1.1f, 0, 1)
            * float.Clamp(1 - escape / .26f, 0, 1);
    }
}
