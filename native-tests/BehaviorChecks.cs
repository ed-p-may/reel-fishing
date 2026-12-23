using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using static System.Math;

// How fish answer Lincoln in the water and how schools travel around the lake.
internal static class BehaviorChecks
{
    private static readonly EcologyConditions Summer = new(7, 25, FieldChecks.Weather with { Cloud = .1, Wind = 3 }, 1);
    private static readonly EcologyConditions Winter = Summer with { Month = 1, Day = 15, Altitude = .45 };
    private static readonly EcologyConditions Nesting = Summer with { Month = 6, Day = 14, Altitude = .7 };

    public static void Run(Lake lake)
    {
        Disturbance(lake);
        Console.WriteLine("Fish behaviour passed: alarm distance, escape, recovery, nests, lures and refresh.");
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidDataException(message);
    }

    private static Intruder Swimmer(Resident fish, double away, double speed) =>
        new(fish.X - away * Cos(fish.Yaw), fish.Z - away * Sin(fish.Yaw), 0, 0, fish.Depth * .3048 - .2, fish.Depth * .3048 + .2, speed);

    private static Population At(Lake lake, EcologyConditions conditions, double x, double z)
    {
        var pop = new Population(lake);
        pop.Advance(conditions, x, z, 0);
        pop.Advance(conditions, x, z, .1);
        return pop;
    }

    private static void Disturbance(Lake lake)
    {
        // Trout leave the shallows by July, so meet them in May.
        var dock = lake.DockStart;
        var may = Summer with { Month = 5, Day = 20 };
        foreach (int id in Enumerable.Range(0, 6))
        {
            var conditions = id == 0 ? may : Summer;
            bool Suits(Resident f) => f.Id == id && !f.Nest && f.Bed > 5;
            var (x, z, _) = lake.Docks.Select(d => (d.X, d.Z, d.Yaw)).First(d => At(lake, conditions, d.X, d.Z).Fish.Any(Suits));
            foreach (double hz in new[] { 30.0, 60, 144 })
            {
                var pop = At(lake, conditions, x, z);
                var fish = pop.Fish.First(Suits);
                // Four feet is close enough for a swimmer to alarm most species. Three alarms all but pickerel.
                pop.Disturb(Swimmer(fish, 3, 1.1));
                pop.Advance(conditions, x, z, 1 / hz);
                Require(fish.Drive < .7, $"Species {id} fled a swimmer 3 m away.");
                pop.Disturb(Swimmer(fish, .8, 1.1));
                var (sx, sz) = (fish.X, fish.Z);
                double far = 0, speed = 0, turn = 0;
                for (int i = 0; i < 4 * hz; i++)
                {
                    var (px, pz, yaw) = (fish.X, fish.Z, fish.Yaw);
                    pop.Advance(conditions, x, z, 1 / hz);
                    Require(fish.Depth < fish.Bed && Ecology.Viability(id, fish.Water) > 0, $"Species {id} fled into bad water.");
                    speed = Max(speed, double.Hypot(fish.X - px, fish.Z - pz) * hz);
                    turn = Max(turn, Abs(IEEERemainder(fish.Yaw - yaw, 2 * PI)) * hz);
                    far = Max(far, double.Hypot(fish.X - sx, fish.Z - sz));
                }
                Require(far > (id == 5 ? 1.2 : 2), $"Species {id} moved only {far:0.0} m from a swimmer at {hz} Hz.");
                Require(speed < Alarm.Burst[id] * fish.Length * .0254 * 1.01 + .01 && turn < Alarm.TurnRate + .01,
                    $"Species {id} jumped away at {speed:0.0} m/s.");
                Require(pop.Encounter(0, 0, true, fish.X, fish.Z, fish.Depth, fish.Bed, 0, .05, () => 0) != fish,
                    $"Species {id} struck while frightened.");
                pop.Release();
                // Left alone it settles, stops avoiding the spot and responds to a lure again.
                for (int i = 0; i < 240; i++) pop.Advance(conditions, x, z, .5);
                Require(pop.Fish.Contains(fish), $"Species {id} vanished after a fright.");
                Require(Enumerable.Range(0, 6).Any(lure => pop.Encounter(lure, 0, true, fish.X, fish.Z, fish.Depth, fish.Bed, 0, .05, () => 0) != null),
                    $"Species {id} never settled.");
            }
        }

        // A still diver gets closer than a swimming one, and depth counts. A bass has no schoolmates to warn it.
        var calm = At(lake, Summer, dock.X, dock.Z);
        var bass = calm.Fish.First(f => f.Id == 3 && f.Depth > 5);
        double Bolted(Intruder body)
        {
            var pop = At(lake, Summer, dock.X, dock.Z);
            var one = pop.Fish.First(f => f.Key == bass.Key);
            var (x, z) = (one.X, one.Z);
            pop.Disturb(body);
            for (int i = 0; i < 60; i++) pop.Advance(Summer, dock.X, dock.Z, 1 / 30.0);
            return double.Hypot(one.X - x, one.Z - z);
        }
        double swam = Bolted(Swimmer(bass, .9, 1.1)), hovered = Bolted(Swimmer(bass, .9, 0));
        double above = Bolted(Swimmer(bass, .9, 1.1) with { Top = 0, Bottom = .1 });
        Require(swam > 1 && hovered < .5, $"A bass moved {hovered:0.0} m from a still diver and {swam:0.0} m from a swimmer.");
        Require(above < .5, $"A bass {bass.Depth:0} ft down fled {above:0.0} m from a swimmer at the surface.");

        // The school leaves together and a weather refresh does not cancel the fright.
        var school = At(lake, Summer, dock.X, dock.Z);
        var lead = school.Fish.First(f => f.Id == 1 && f.Bed > 5);
        var mates = school.Fish.Where(f => f.HomeX == lead.HomeX && f.HomeZ == lead.HomeZ && f.Id == 1).ToDictionary(f => f.Key, f => (f.X, f.Z));
        school.Disturb(Swimmer(lead, .8, 1.1));
        for (int i = 0; i < 90; i++)
            school.Advance(Summer with { Weather = Summer.Weather with { Read = i / 30 } }, dock.X, dock.Z, 1 / 30.0);
        var moved = school.Fish.Where(f => mates.ContainsKey(f.Key)).Select(f => double.Hypot(f.X - mates[f.Key].X, f.Z - mates[f.Key].Z)).ToArray();
        Require(mates.Count > 4 && moved.Length == mates.Count && moved.Count(d => d > 1.5) > .8 * mates.Count, "A perch school did not leave together.");

        // Cold water shortens the escape.
        double Escape(EcologyConditions conditions)
        {
            var pop = At(lake, conditions, dock.X, dock.Z);
            var from = pop.Fish.Where(f => f.Id == 5 && f.Bed > 5).ToDictionary(f => f, f => (f.X, f.Z));
            foreach (var f in from.Keys) pop.Disturb(Swimmer(f, .7, 1.1));
            for (int i = 0; i < 90; i++) pop.Advance(conditions, dock.X, dock.Z, 1 / 30.0);
            return from.Average(p => double.Hypot(p.Key.X - p.Value.X, p.Key.Z - p.Value.Z));
        }
        double warm = Escape(Summer), cold = Escape(Winter);
        Require(cold > .5 && cold < .8 * warm, $"Cold bluegill fled {cold:0.0} m against {warm:0.0} m in summer.");

        // A guarding male returns to his nest within seconds.
        var nests = At(lake, Nesting, dock.X, dock.Z);
        var male = nests.Fish.First(f => f.Nest);
        double NestGap() => double.Hypot(male.X - male.HomeX, male.Z - male.HomeZ);
        nests.Disturb(Swimmer(male, .4, 1.1));
        double gone = 0;
        for (int i = 0; i < 60; i++) { nests.Advance(Nesting, dock.X, dock.Z, 1 / 30.0); gone = Max(gone, NestGap()); }
        for (int i = 0; i < 40; i++) nests.Advance(Nesting, dock.X, dock.Z, .5);
        Require(gone > .7 && NestGap() < .7, $"A nesting male left {gone:0.0} m and stopped {NestGap():0.0} m away.");

        // Lincoln only counts while he is in the water.
        var walker = new Walker(lake, new Casting(lake));
        Require(walker.Wake(false) is null, "Lincoln disturbed fish from the dock.");
        walker.Ride(-150, -100, 0);
        for (int i = 0; i < 60; i++) walker.Tick(1 / 60.0, 1, 0, false, false);
        Require(walker.Wake(false) is { HalfLength: > 0, Speed: > .5 }, "Swimming did not disturb fish.");
        for (int i = 0; i < 180; i++) walker.Tick(1 / 60.0, 0, 0, false, false);
        Require(walker.Wake(false) is { Speed: < .05 } && walker.Wake(true) is { Speed: > 2 }, "Floating still or jumping in had the wrong strength.");
    }
}
