using System;
using System.IO;

internal static class WalkChecks
{
    private static void Check(bool value, string why)
    {
        if (!value) throw new InvalidDataException(why);
    }

    private static void BootContact(Lake lake)
    {
        var w = new Walker(lake, new Casting(lake));
        foreach (var (run, sprint, edge) in new[] { (0, 0, .198), (1, 0, .100), (1, 1, .066) })
        {
            w.Run = run;
            w.Sprint = sprint;
            double stride = Walker.Stride(run, sprint);
            for (int j = -500; j <= 500; j++)
            {
                double phase = j / 1000d;
                w.Phase = phase * Math.Tau;
                var foot = w.Foot(false);
                double s = Math.Sin(foot.Pitch), c = Math.Cos(foot.Pitch);
                double end = s < 0 ? -.23 : .06;
                double toe = foot.Pitch + foot.Flex;
                double toeY = foot.Lift + .09 - .065 * c + .127 * s - .025 * Math.Cos(toe) + .103 * Math.Sin(toe);
                double heelY = foot.Lift + .09 * (1 - c) - .06 * s;
                double clearance = Math.Min(heelY, toeY);
                Check(foot.Flex >= 0 && toe <= Math.Max(0, foot.Pitch) + 1e-6, "Toe bent beyond flat");
                if (Math.Abs(phase) > .42) Check(foot.Flex == 0, "Toe stayed flexed in flight");
                Check(clearance >= -1e-6, "Heel or toe through floor");
                if (Math.Abs(phase) > edge) continue;
                double contact = foot.Z - phase * stride + (s < 0
                    ? -.065 * s - .127 * c - .025 * Math.Sin(toe) - .103 * Math.Cos(toe)
                    : -.09 * s + .06 * c);
                Check(clearance < 1e-6 && Math.Abs(contact - end) < 1e-6, "Boot lifted or slid through support");
                if (phase < -.9 * edge) Check(s > .2, "Missing heel strike");
                if (phase > .9 * edge) Check(s < -.5 && foot.Flex > .38, "Missing toe push-off");
            }
        }
    }

    public static void Run(Lake lake)
    {
        BootContact(lake);
        foreach (int hz in new[] { 30, 60, 144 })
        {
            var cast = new Casting(lake);
            var w = new Walker(lake, cast);
            double dt = 1d / hz;
            int boards = 0, dirt = 0;
            w.Step += (board, _) => { if (board) boards++; else dirt++; };
            void Travel(double seconds, bool sprint = false, bool jog = false)
            {
                for (int i = 0; i < Math.Round(seconds * hz); i++)
                {
                    w.Tick(dt, 1, 0, jog, sprint);
                    var path = w.Foot(i % 2 == 0);
                    Check(float.IsFinite(path.Z + path.Pitch + path.Lift) && path.Lift >= 0, "Invalid gait");
                }
            }

            Travel(1.4);
            Check(cast.OnDock(w.X, w.Z) && boards == 4 && w.Swim.Water == 0, $"Dock heel contacts at {hz} Hz ({boards})");
            w.Yaw += Math.PI;
            Travel(4, jog: true);
            Check(!cast.OnDock(w.X, w.Z) && dirt > 0 && w.Run > .99 && w.Sprint < .01, "Jog off the pier");
            var shore = (w.X, w.Z);
            cast.Press();
            Travel(1);
            Check((w.X, w.Z) == shore, "Moving during charge");
            w.Stop();
            Check(cast.State == CastState.Idle, "Interrupted charge");
            Travel(20, sprint: true);
            Check(w.Resting == 5 && w.Stamina == 0 && w.Sprint > .99, $"Sprint exhaustion at {hz} Hz ({w.Stamina}, {w.Resting})");
            var stop = (w.X, w.Z);
            Travel(5, sprint: true);
            Check(w.Resting == 0 && w.Stamina == 20 && stop == (w.X, w.Z), "Forced rest");
            w.Yaw -= Math.PI;
            Travel(1);
            Check(w.Pace > .99 && w.Run < .01 && w.Sprint < .01, "Walk after recovery");
        }
        Console.WriteLine("Dock, ground, gait, interruptions, sprint and recovery passed at 30/60/144 Hz.");
    }
}
