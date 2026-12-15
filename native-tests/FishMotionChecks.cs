using System;
using System.IO;
using static System.MathF;

internal static class FishMotionChecks
{
    private static void Require(bool ok, string reason)
    {
        if (!ok) throw new InvalidDataException(reason);
    }

    public static void Run()
    {
        foreach (int id in new[] { 1, 4, 5 })
            Require(!FishMotion.Active(id), "Perch, crappie and bluegill should keep their existing animation.");

        foreach (int id in new[] { 2, 0, 3 })
        {
            Require(FishMotion.Active(id) && FishMotion.SwimRate(id, 1) > FishMotion.SwimRate(id, 0),
                "A dart should advance the swim stroke faster than a glide.");
            var fish = new Resident(-17, id, id == 2 ? 24 : 17, 0, 0, 0, 0);
            Require(fish.Stroke is >= 0 and < Tau, "A signed resident key gave a negative stroke.");
            fish.Stroke = 5.97f;
            foreach (int fps in new[] { 30, 60, 144 })
            {
                var run = new FishMotion(fish);
                Require(run.Phase == fish.Stroke, "Hook set restarted the swimming stroke.");
                var slack = new FishMotion(fish);
                float dt = 1f / fps;
                for (int k = 0; k < fps; k++)
                {
                    run.Fight(dt, .78f, true, true);
                    slack.Fight(dt, .05f, false, false);
                }
                Require(run.Wave > slack.Wave * 2, "A loaded run should flex the fish more than slack line.");
                float roll = 0, arch = 0, twist = 0, late = 0;
                for (int k = 0; k < 9 * fps; k++)
                {
                    float oldPhase = run.Phase, oldRoll = run.Roll;
                    run.Land(dt, Math.Clamp((k * dt - 1.72f) / 1.03f, 0, 1), 0);
                    float step = IEEERemainder(run.Phase - oldPhase, Tau);
                    Require(step > 0 && step < 28 * dt && Abs(run.Roll - oldRoll) < 25 * dt,
                        "Fish snapped or restarted its stroke during pickup.");
                    if (k < 3 * fps) continue;
                    if (k < 5 * fps)
                    {
                        roll = Max(roll, Abs(run.Roll));
                        arch = Max(arch, Abs(run.Bow));
                        twist = Max(twist, Abs(run.Twist));
                    }
                    if (k >= 7 * fps) late = Max(late, Abs(run.Roll) + Abs(run.Bow) + Abs(run.Twist) + run.Wave);
                }
                Require(late < .09f, "A long inspection should settle to quiet movement.");
                Require(id switch
                {
                    2 => roll > .8f && twist > .52f,
                    0 => arch > .58f && roll < .36f,
                    _ => arch > .24f && roll < .08f && twist < .08f
                }, $"Lost the characteristic landing motion for fish {id} at {fps} Hz.");
                for (int k = 0; k < fps / 2; k++) run.Land(dt, 0, 0);
                Require(run.Wave < .09f, "Lowering the hand replayed the struggle.");
                for (int k = 0; k < fps / 2; k++) run.Land(dt, 0, 1);
                Require(run.Wave > .18f, "Missing release kick.");
            }
        }
        Console.WriteLine("Fish fight, hold, settling and release passed at 30, 60 and 144 Hz.");
    }
}
