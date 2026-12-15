using System;
using static System.MathF;

// Presentation only. The same oscillator follows one fish from hook set to
// release. Landing's pose clock stops for inspection and reverses on release,
// so it cannot also measure fatigue.
internal sealed class FishMotion
{
    private readonly int species;
    private readonly float tempo;
    private float age, landed, energy;
    internal float Phase { get; private set; }
    internal float Wave { get; private set; }
    internal float Bow { get; private set; }
    internal float Twist { get; private set; }
    internal float Roll { get; private set; }
    internal float Yaw { get; private set; }
    internal float Pitch { get; private set; }

    internal static bool Active(int id) => id is 0 or 2 or 3;

    internal static float SwimRate(int id, float drive) => id switch
    {
        2 => 2.4f + 12 * drive,
        0 => 6.8f + 11 * drive,
        _ => 4.6f + 9 * drive
    };

    internal FishMotion(Resident fish)
    {
        species = fish.Id;
        tempo = 1.14f - .28f * Math.Clamp((float)(fish.Length - 6) / 20, 0, 1);
        Phase = fish.Stroke;
    }

    internal void Fight(float dt, float tension, bool surge, bool reeling)
    {
        float hook = Exp(-4 * age);
        float pull = .24f + .32f * tension + (surge ? .48f : 0) + (reeling ? .12f : 0);
        Advance(dt, Min(1, pull + .65f * hook), 0);
    }

    private static float Ease(float t)
    {
        t = Math.Clamp(t, 0, 1);
        return t * t * (3 - 2 * t);
    }

    internal void Land(float dt, float lift, float escape)
    {
        landed += dt;
        // A second effort as the arm rises, followed by long quiet breaths.
        // Keep a small kick for the instant the fish re-enters the water.
        float fade = 1 - Ease((landed - 2.9f) / (species == 2 ? 3.4f : 2.75f));
        float effort = (.76f + .22f * lift) * fade;
        Advance(dt, Max(effort, .69f * escape), lift);
    }

    private void Advance(float dt, float target, float lift)
    {
        age += dt;
        energy += (target - energy) * (1 - Exp(-dt * 10));
        float rhythm = age * tempo;
        float burst = .5f + .5f * Sin(5.2f * rhythm + .83f * Sin(3.1f * rhythm));
        float strength = energy * (.43f + .57f * burst);
        float rate = species == 2 ? 20 : species == 0 ? 16 : 12;
        Phase = (Phase + dt * tempo * (3 + rate * (.46f * energy + .54f * strength))) % Tau;
        float kick = Sin(Phase);
        float coil = Sin(7.2f * rhythm + .59f * Sin(4.1f * rhythm));
        float roll = Sin(5.7f * rhythm + .68f * Sin(2.2f * rhythm));
        float shake = strength * kick;
        Yaw = shake * (.37f - .29f * lift);
        Pitch = strength * (.15f * coil - .1f * kick);
        switch (species)
        {
            case 2: // Long, lateral S strokes with the tail lagging the roll.
                Wave = .06f + 2.15f * strength;
                Bow = .32f * strength * coil;
                Roll = energy * (1.19f * roll + .29f * kick);
                Twist = -.72f * Roll + .47f * shake;
                break;
            case 0: // Trout arch up and fold back across the line.
                Wave = .075f + 1.15f * strength;
                Bow = 1.54f * strength * coil + .18f * shake;
                Roll = .33f * energy * roll;
                Twist = -.26f * shake;
                break;
            default: // A bass flexes against a comparatively stable jaw.
                Wave = .045f + .83f * strength;
                Bow = .86f * strength * (.73f * coil + .27f);
                Roll = .075f * energy * roll;
                Twist = -.062f * shake;
                Pitch *= .55f;
                break;
        }
    }
}
