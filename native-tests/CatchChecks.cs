using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;

internal static class CatchChecks
{
    // Fixed-roll July dock replays. First captured from the browser before the port, then
    // recaptured when fish began to follow lures (planning/archive/catchable-fish.md).
    public static void Run(Lake lake)
    {
        float bluegill = Casting.LeaderDrop(5, 6.4);
        if (bluegill < .09f || Casting.LeaderDrop(3, 11.9) < bluegill ||
            Casting.LeaderDrop(3, 12) != 0 || Casting.LeaderDrop(3, 21) != 0)
            throw new InvalidDataException("Small catch clearance or largemouth lip-grip threshold changed.");
        foreach (double length in new[] { 14d, 20, 26 })
            if (Casting.LeaderDrop(2, length) < bluegill + .08f)
                throw new InvalidDataException($"Pickerel lacks mouth clearance at {length} inches.");
        foreach (int id in new[] { 0, 1, 4 })
            if (Casting.LeaderDrop(id, 14) <= 0)
                throw new InvalidDataException("Only largemouth bass use a lip grip.");

        Replay(lake, .3, "catch", 453);
        Replay(lake, -.7, "return", 554);
        Replay(lake, -.9, "snap", 194);
        Replay(lake, .3, "miss", 468);
        Console.WriteLine("Dock replays passed: moving profile mark, strike, hook, catch, missed bite, empty retrieve and break.");
    }

    private static void Replay(Lake lake, double offset, string outcome, int end)
    {
        var weather = new WeatherState(null, null, 3, null, 0, .1, false, false, false, "", 0, null, [], [], [], 0, 0, "Fixture");
        var conditions = new EcologyConditions(7, 25, weather, 1);
        var population = new Population(lake);
        // Schools now cross every cast from this dock, so fish refuse the lure on the empty retrieve.
        var cast = new Casting(lake, population, () => outcome == "return" ? 1 - 1e-12 : 0);
        var (x, z, yaw, _) = lake.DockStart;
        yaw += offset;
        var events = new List<(string, int)>();
        int tick = 0;
        cast.Cue += cue => events.Add((cue, tick));
        void Frame(double dt)
        {
            population.Advance(conditions, x, z, dt);
            cast.Tick(dt, x, z, false);
        }
        cast.Press();
        Frame(1);
        cast.Release(x, z, yaw);
        Resident? marked = null;
        double first = 0;
        bool moved = false;
        while (tick < end)
        {
            if (cast.State == CastState.Fish)
            {
                if (cast.Elapsed > 10 && !cast.Reel) cast.Press();
                if (offset == .3 && population.Fish.FirstOrDefault(f => f.Key == -23437098) is { } fish &&
                    Casting.ProfileDistance(fish, x, z, yaw, cast.CastDistance) is double d)
                {
                    double sample = Math.Round(d * 140 / cast.CastDistance) * cast.CastDistance / 140;
                    if (fish.Depth < lake.Depth(x + Math.Sin(yaw) * sample, z - Math.Cos(yaw) * sample))
                    {
                        if (marked == null) first = d;
                        marked = fish;
                        moved |= Math.Abs(first - d) > .01;
                    }
                }
            }
            if (cast.State == CastState.Bite && outcome != "miss")
            {
                if (offset == .3 && (!moved || marked == null || cast.Hooked != marked ||
                    Math.Abs(cast.StrikeDepth - 7.028838) > 1e-6 || cast.StrikeMove != "Slow reel" || marked.Length != 8))
                    throw new InvalidDataException($"Profile and strike disagree at {tick}, mark {marked?.Key}, strike {cast.Hooked?.Key}, moved {moved}.");
                cast.Press();
            }
            tick++;
            Frame(.08);
        }
        var expected = new List<(string, int)> { ("cast", 0), ("splash", 15) };
        if (outcome != "return")
        {
            int bite = offset == .3 ? 427 : 152;
            expected.Add(("bite", bite));
            if (outcome != "miss") expected.Add(("hook", bite));
        }
        expected.Add((outcome, end));
        if (!events.SequenceEqual(expected))
            throw new InvalidDataException($"Expected {outcome} at {end}, got {string.Join(", ", events)}");
        if (outcome == "catch")
        {
            for (int i = 0; i < 8; i++) { cast.Press(); cast.Release(x, z, yaw); Frame(.08); }
            if (cast.State != CastState.Caught || cast.Hooked != marked || events.Count != expected.Count)
                throw new InvalidDataException("Repeated Space dismissed the fish or repeated catch.");
            cast.Reset();
        }
        if (cast.Hooked != null || cast.State != (outcome == "miss" ? CastState.Fish : CastState.Idle))
            throw new InvalidDataException($"Invalid state after {outcome}");
    }
}
