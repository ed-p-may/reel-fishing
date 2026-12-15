using System;
using System.Collections.Generic;
using System.IO;
using System.Numerics;

internal static class CastChecks
{
    private static void Near(double actual, double expected, string label, double tolerance = 1e-9)
    {
        if (!double.IsFinite(actual) || Math.Abs(actual - expected) > tolerance)
            throw new InvalidDataException($"{label}: got {actual}, expected {expected} ± {tolerance}");
    }

    private static void Check(bool actual, string label)
    {
        if (!actual) throw new InvalidDataException(label);
    }

    private static void NearVector(Vector3 actual, double x, double y, double z, string label)
    {
        Near(actual.X, x, label + " x", 0.00005);
        Near(actual.Y, y, label + " y", 0.00005);
        Near(actual.Z, z, label + " z", 0.00005);
    }

    public static void Run(Lake lake)
    {
        var (x, z, yaw, _) = lake.DockStart;
        // One second at rest, one second of slow retrieve, then another pause.
        // Spoon, crankbait, suspending minnow, worm, popper and jig.
        double[] rest = [2.1, 0, 0, 1.25, 0, 2.8];
        double[] reelingDepth = [2.22, 7.8 * (1 - Math.Pow(.86, 10)), 3.9 * (1 - Math.Pow(.86, 10)), 1.37, 0, 2.92];
        for (int lure = 0; lure < 6; lure++)
        {
            var rig = new Casting(lake) { Lure = lure };
            rig.Press();
            rig.Tick(1, x, z, false);
            rig.Release(x, z, yaw);
            rig.Lure = (lure + 1) % 6;
            Check(rig.Lure == lure, "Tackle changed during a cast.");
            rig.Tick(1.3, x, z, false);
            rig.Tick(1, x, z, false);
            Near(rig.Depth, rest[lure], $"lure {lure} at rest");
            rig.Press();
            for (int i = 0; i < 10; i++) rig.Tick(.1, x, z, false);
            Near(rig.Depth, reelingDepth[lure], $"lure {lure} underway");
            rig.Release(x, z, yaw);
            rig.Tick(1, x, z, false);
            Near(rig.Depth, reelingDepth[lure] + (lure == 1 ? -1 : rest[lure]), $"lure {lure} on pause");
        }

        var sim = new Casting(lake);
        var cues = new List<string>();
        sim.Cue += cues.Add;
        var tip = new Vector3((float)(x + 0.4), 2.4f, (float)(z + 0.2));
        Span<Vector3> line = stackalloc Vector3[Casting.LinePointCount];

        // Goldens from the original cast simulation with population encounters disabled,
        // and its line equations at t = 5.6 and a fixed rod tip.
        Check(sim.OnDock(x, z) && !sim.OnDock(x + 6 * Math.Sin(yaw), z - 6 * Math.Cos(yaw)),
            "Dock includes the player start and excludes points beyond the boards.");
        sim.Press();
        sim.Tick(0.68, x, z, false);
        Near(sim.Charge, 0.5712, "charge");
        sim.Release(x, z, yaw);
        Near(sim.Range, 44.1328, "charged range");
        Check(sim.State == CastState.Flight && cues.Count == 1 && cues[0] == "cast", "Single cast cue.");
        sim.Tick(0.36, x, z, false);
        var flight = sim.SampleLine(line, tip, x, z, yaw, 5.6);
        Check(line[0] == tip && line[^1] == flight.Lure && flight.WaterEntry is null, "Flight endpoints.");
        Near(sim.Progress, 0.3543986833735523, "flight progress");
        NearVector(flight.Lure, -458.0093725006706, 5.685465908829164, -738.5225901622947, "flight spoon");
        NearVector(line[34], -465.43766746596515, 3.683855046756851, -740.7052989891496, "flight sag and sway");
        sim.Tick(1, x, z, false);
        Check(sim.State == CastState.Fish && cues.Count == 2 && cues[1] == "splash", "Single splash cue.");
        Near(sim.Point.X, -430.9183799199707, "splash x");
        Near(sim.Point.Z, -730.6627127335864, "splash z");
        Near(sim.Bed, 20.921878396496588, "splash bed");
        Near(sim.Depth, 0, "surface depth");

        sim.Tick(2, x, z, false);
        Near(sim.Depth, 4.2, "depth after two seconds");
        var slack = sim.SampleLine(line, tip, x, z, yaw, 5.6);
        NearVector(line[34], -451.8995891299072, 0.1799200476837156, -736.7499659859338, "slack sag");
        NearVector(slack.WaterEntry!.Value, -449.8048929261882, 0.01666041283758624, -736.1422342698453,
            "line entry");
        Near(slack.Lure.Y, -1.28016, "spoon below surface", 0.00001);
        Near(slack.BedClearance, 20.921878396496588 * 0.3048 - 1.28016, "bed clearance");
        sim.Tick(100, x, z, false);
        Near(sim.Depth, sim.Bed, "bed depth clamp");
        Near(sim.SampleLine(line, tip, x, z, yaw, 5.6).BedClearance, 0, "spoon rests at the bed");
        sim.Tick(1, x, z, true);
        Near(sim.Depth, sim.Bed - 2.9, "net rod lift while paused");

        sim.Action = 1;
        sim.Press();
        sim.Tick(0.25, x, z, false);
        sim.Release(x, z, yaw);
        double pausedRange = sim.Range;
        double pausedDepth = sim.Depth;
        sim.Tick(0.5, x, z, false);
        Check(!sim.Reel, "Releasing retrieve pauses reeling.");
        Near(sim.Range, pausedRange, "range during pause");
        Near(sim.Depth, pausedDepth + 1.05, "spoon sinks while retrieve is paused");
        sim.Press();
        for (int i = 0; sim.State == CastState.Fish && i < 400; i++)
            sim.Tick(1.0 / 30, x, z, false);
        Check(sim.State == CastState.Idle && !sim.Reel, "Reeling back to the dock clears the line.");
        Check(string.Join(",", cues) == "cast,splash,return", "Cue sequence for a complete cast.");

        sim.Press();
        sim.Tick(2, x, z, false);
        Near(sim.Charge, 1, "full charge clamp");
        sim.CancelInput();
        sim.Release(x, z, yaw);
        Check(sim.State == CastState.Idle && cues.Count == 3, "Focus loss cancels a held charge silently.");
        sim.Press();
        sim.Release(x, z, yaw + Math.PI);
        Check(sim.State == CastState.Idle && cues[^1] == "land", "Reverse cast into the bank is rejected.");
        sim.Press();
        sim.Release(x, z, yaw);
        Near(sim.Range, 19, "tap range");
        sim.Reset();
        Check(sim.State == CastState.Idle && cues.Count == 5, "Cancel in flight returns to stowed tackle silently.");

        var expected = new (double Range, double Depth, double Lift)[]
        {
            (43.3328, 4.26, 0.04),
            (42.3578, 3.25, 0.09),
            (43.80272771854247, 4.4249073314646985, 0.00001556831393061502),
            (43.8628, 3.203913496880406, -0.08964778528076346),
            (43.7328, 5.715052777223424, -0.16864654437570462)
        };
        for (int action = 0; action < expected.Length; action++)
        {
            sim.Press();
            sim.Tick(0.68, x, z, false);
            sim.Release(x, z, yaw);
            sim.Tick(2, x, z, false);
            sim.Tick(2, x, z, false);
            sim.Action = action;
            sim.Press();
            sim.Tick(0.5, x, z, false);
            Near(sim.Range, expected[action].Range, $"action {action} range");
            Near(sim.Depth, expected[action].Depth, $"action {action} depth");
            Near(sim.Lift, expected[action].Lift, $"action {action} lift");
            var reel = sim.SampleLine(line, tip, x, z, yaw, 5.6);
            Near(line[34].Y, (tip.Y + reel.Lure.Y) / 2 - 0.075, "tightened retrieve sag", 0.00001);
            sim.Reset();
        }

        // A cast straight down the boards must leave the spoon beyond the pier.
        double startX = x - 7 * Math.Sin(yaw), startZ = z + 7 * Math.Cos(yaw);
        sim.Action = 1;
        sim.Press();
        sim.Release(startX, startZ, yaw);
        sim.Tick(1, startX, startZ, false);
        Check(sim.State == CastState.Fish && !sim.OnDock(sim.Point.X, sim.Point.Z), "Splash beyond the pier.");
        sim.Press();
        sim.Tick(1.9, startX, startZ, false);
        Check(sim.State == CastState.Fish && sim.Range > 12, "Approaching the landing buffer.");
        sim.Tick(0.1, startX, startZ, false);
        Check(sim.State == CastState.Idle && cues[^1] == "return", "Retrieve stops short of the deck.");

        // An oblique cast that has already crossed open water stops before the decking.
        double sideX = x + 8 * Math.Cos(yaw), sideZ = z + 8 * Math.Sin(yaw);
        sim.Press();
        sim.Release(sideX, sideZ, yaw - Math.PI / 2);
        Near(sim.Range, 6, "range clipped by the pier");
        sim.Tick(1, sideX, sideZ, false);
        Check(cues[^1] == "splash", "Clipped cast still lands in the water.");
        Near(sim.Bed, 2.243942409372234, "bed beside the pier");
        sim.Reset();

        // Recheck the splash point when the origin moves during flight.
        sim.Press();
        sim.Release(sideX, sideZ, yaw - Math.PI / 2);
        sim.Tick(1, sideX - 2 * Math.Cos(yaw), sideZ - 2 * Math.Sin(yaw), false);
        Check(sim.State == CastState.Idle && cues[^1] == "land", "A shifted cast cannot splash on the decking.");

        foreach (var (hz, frames, range, depth) in new[]
        {
            (30, 36, 53.46428901856862, 3.592678228934033),
            (60, 71, 53.496918766957045, 3.6345112396887194),
            (144, 169, 53.515900070954906, 3.6588462448144083)
        })
        {
            double dt = 1.0 / hz;
            sim.Press();
            for (int i = 0; i < hz; i++) sim.Tick(dt, x, z, false);
            sim.Release(x, z, yaw);
            for (int i = 1; i < frames; i++) sim.Tick(dt, x, z, false);
            Check(sim.State == CastState.Flight, $"Cast remains airborne after {frames - 1} frames at {hz} Hz.");
            sim.Tick(dt, x, z, false);
            Check(sim.State == CastState.Fish, $"Splash on frame {frames} at {hz} Hz.");
            for (int i = 0; i < hz * 2; i++) sim.Tick(dt, x, z, false);
            sim.Action = 2;
            sim.Press();
            for (int i = 0; i < hz * 2; i++) sim.Tick(dt, x, z, false);
            Near(sim.Range, range, $"twitch range at {hz} Hz");
            Near(sim.Depth, depth, $"twitch depth at {hz} Hz");
            sim.Reset();
        }
        RodResponse(lake);
        Console.WriteLine("Six lure depths, silver spoon cast, dock clearance, line geometry, rod motion and 30/60/144 Hz replay checks passed.");
    }

    private static void RodResponse(Lake lake)
    {
        var (x, z, yaw, _) = lake.DockStart;
        foreach (int hz in new[] { 30, 60, 144 })
        {
            var sim = new Casting(lake);
            var motion = new RodMotion();
            sim.Press();
            sim.Release(x,z,yaw);
            sim.Tick(2,x,z,false);
            float dt = 1f/hz;
            void Step(bool lift)
            {
                sim.Tick(dt,x,z,lift);
                motion.Advance(sim,dt,lift,0,0,0);
            }
            Step(true);
            Check(motion.Lag > 0 && motion.Lift is > 0 and < .08f, $"Abrupt lift at {hz} Hz");
            float first = motion.Lift;
            Step(false);
            Check(motion.Lift > first, "Tap lost its momentum");
            for (int i = 0; i < hz; i++) Step(true);
            Near(motion.Lift,.5,"Full rod lift",.001);
            for (int i = 0; i < hz; i++) Step(false);
            Near(motion.Lag,0,"Tip settled after release",.001);
            Near(motion.Load,0,"No residual bend",.001);
            sim.Press();
            for (int i = 0; i < hz; i++) Step(false);
            float angle = motion.Angle;
            sim.CancelInput();
            Step(false);
            Check(motion.Angle < angle, "Crank stopped abruptly");
            for (int i = 1; i < hz; i++) Step(false);
            Near(motion.Angle,-7,"Slow crank travel including coast",.01);
            Near(motion.Winding,0,"Crank settled",.001);
        }
        float small = RodMotion.FightLoad(.15f,.4f,false);
        float big = RodMotion.FightLoad(1,.4f,false);
        Check(small > 0 && big > small*1.6f && big < RodMotion.FightLoad(1,.8f,false) &&
              big < RodMotion.FightLoad(1,.4f,true), "Rod load should reflect size, tension and runs");
    }
}
