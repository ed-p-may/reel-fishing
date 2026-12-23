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
        Roaming(lake);
        Preferences(lake);
        Homecoming(lake);
        Shallows(lake);
        Console.WriteLine("Fish behaviour passed: alarm, escape, recovery, nests, refresh, roaming, seasonal pace and shoreward shifts.");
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
                var (sx, sz, level) = (fish.X, fish.Z, fish.Depth);
                double far = 0, speed = 0, turn = 0;
                for (int i = 0; i < 4 * hz; i++)
                {
                    var (px, pz, yaw) = (fish.X, fish.Z, fish.Yaw);
                    pop.Advance(conditions, x, z, 1 / hz);
                    Require(fish.Depth < fish.Bed && Ecology.Viability(id, fish.Water) > 0, $"Species {id} fled into bad water.");
                    speed = Max(speed, double.Hypot(fish.X - px, fish.Z - pz) * hz);
                    turn = Max(turn, Abs(IEEERemainder(fish.Yaw - yaw, 2 * PI)) * hz);
                    Require(Abs(fish.Depth - level) < 4, $"Species {id} changed depth by {Abs(fish.Depth - level):0.0} ft in its escape.");
                    if (i == (int)hz) Require(double.Hypot(fish.X - sx, fish.Z - sz) > (id == 3 ? .7 : 1), $"Species {id} was slow to leave.");
                    far = Max(far, double.Hypot(fish.X - sx, fish.Z - sz));
                }
                Require(far > 2, $"Species {id} moved only {far:0.0} m from a swimmer at {hz} Hz.");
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

    // Schools travel between spots, keep to usable water and never jump, including when the weather reading changes.
    private static void Roaming(Lake lake)
    {
        var dock = lake.DockStart;
        var pace = new Dictionary<bool, double>();
        foreach (bool warm in new[] { true, false })
        {
            var conditions = warm ? Summer : Winter;
            var pop = At(lake, conditions, dock.X, dock.Z);
            var start = pop.Fish.ToDictionary(f => f.Key, f => (f.X, f.Z, f.Id, f.Nest, f.Length));
            var last = start.ToDictionary(p => p.Key, p => (p.Value.X, p.Value.Z));
            var far = start.ToDictionary(p => p.Key, _ => 0.0);
            var path = start.ToDictionary(p => p.Key, _ => 0.0);
            var idle = start.ToDictionary(p => p.Key, _ => 0);
            const double dt = .25;
            for (int i = 0; i < 3600; i++)
            {
                pop.Advance(conditions with { Weather = conditions.Weather with { Read = i / 400 } }, dock.X, dock.Z, dt);
                foreach (var f in pop.Fish)
                {
                    Require(f.Depth < f.Bed && Ecology.Viability(f.Id, f.Water) > 0, "A travelling fish left usable water.");
                    if (!start.TryGetValue(f.Key, out var from)) continue;
                    double step = double.Hypot(f.X - last[f.Key].X, f.Z - last[f.Key].Z);
                    Require(step < dt * (f.Id == 0 ? 1 : .7), $"Species {f.Id} jumped {step:0.00} m.");
                    idle[f.Key] = step < .001 ? idle[f.Key] + 1 : 0;
                    Require(idle[f.Key] < 120, $"Species {f.Id} froze for 30 s.");
                    path[f.Key] += step;
                    far[f.Key] = Max(far[f.Key], double.Hypot(f.X - from.X, f.Z - from.Z));
                    last[f.Key] = (f.X, f.Z);
                }
            }
            double Median(Dictionary<int, double> values, int id) => values.Where(p => start[p.Key].Id == id && !start[p.Key].Nest)
                .Select(p => p.Value / (values == path ? start[p.Key].Length * .0254 * 900 : 1)).Order().ToArray() is { Length: > 0 } v ? v[v.Length / 2] : double.NaN;
            foreach (int id in new[] { 3, 4, 5 })
                Require(Median(far, id) > (warm ? 12 : 5), $"Species {id} stayed within {Median(far, id):0.0} m in {(warm ? "summer" : "winter")}.");
            Require(Median(path, 2) < .3, "Pickerel no longer hold still.");
            pace[warm] = Median(path, 3);
        }
        Require(pace[true] > 1.4 * pace[false] && pace[true] < 1.5 && pace[false] > .2,
            $"Bass swam {pace[true]:0.00} body lengths a second in summer and {pace[false]:0.00} in winter.");
    }

    // Bass move toward the bank at dusk and off it after a cold front.
    private static void Preferences(Lake lake)
    {
        var front = Summer with { Weather = Summer.Weather with { Trend = -10, Winds = [30, 34, 35], Wind = 26 } };
        var bed = new[] { Summer with { Altitude = .07 }, front }.Select(conditions =>
        {
            var beds = lake.Docks.Where((_, i) => i % 5 == 0).AsParallel().SelectMany(d =>
            {
                var pop = At(lake, conditions, d.X, d.Z);
                for (int i = 0; i < 1800; i++) pop.Advance(conditions, d.X, d.Z, .5);
                return pop.Fish.Where(f => f.Id == 3 && !f.Nest).Select(f => f.Bed - f.HomeBed).ToArray();
            }).ToArray();
            return beds.Average();
        }).ToArray();
        Require(bed[0] < bed[1] - .5, $"Bass moved {bed[0]:0.0} ft deeper at dusk and {bed[1]:0.0} ft after a cold front.");
    }

    // Spawning runs and a cool inlet call schools home. They must swim there without vanishing or sticking on a shoal.
    private static void Homecoming(Lake lake)
    {
        var march = Summer with { Month = 4, Day = 8 };
        var run = Summer with { Month = 5, Day = 6 };
        var wet = run with { Weather = run.Weather with { Precip = [1.5, 1.5, 1.5], Today = 1 } };
        int away = 0, arrived = 0;
        var places = lake.Docks.Where((_, i) => i % 4 == 0).Select(d => (d.X, d.Z)).Append((540.0, -110.0)).ToArray();
        var faults = places.AsParallel().SelectMany(place => new[] { (march, run), (run, wet) }.SelectMany(change =>
        {
            var (x, z) = place;
            var pop = At(lake, change.Item1, x, z);
            for (int i = 0; i < 1200; i++) pop.Advance(change.Item1, x, z, .5);
            var last = pop.Fish.ToDictionary(f => f.Key, f => (f.X, f.Z));
            pop.Advance(change.Item2, x, z, .5);
            var called = pop.Fish.Where(f => f.Spawning && f.Id <= 2 && f.School.Trip.Leg > 0).Select(f => f.Key).ToHashSet();
            var still = new Dictionary<int, int>();
            var found = new List<string>();
            for (int i = 0; i < 1200; i++)
            {
                pop.Advance(change.Item2, x, z, .5);
                foreach (var f in pop.Fish)
                {
                    if (last.TryGetValue(f.Key, out var p))
                    {
                        still[f.Key] = double.Hypot(f.X - p.X, f.Z - p.Z) < .001 ? still.GetValueOrDefault(f.Key) + 1 : 0;
                        if (still[f.Key] == 90) found.Add($"species {f.Id} stuck {double.Hypot(f.X - f.HomeX, f.Z - f.HomeZ):0} m from home near {x:0}, {z:0}");
                    }
                    last[f.Key] = (f.X, f.Z);
                }
            }
            var home = pop.Fish.Count(f => called.Contains(f.Key) && f.School.Trip.Leg == 0 && double.Hypot(f.X - f.HomeX, f.Z - f.HomeZ) < 25);
            lock (places) { away += called.Count; arrived += home; }
            return found;
        })).ToArray();
        Require(faults.Length == 0, $"{faults.Length} fish stopped on the way home: {string.Join("; ", faults.Take(3))}.");
        Require(away > 10 && arrived > .6 * away, $"Only {arrived} of {away} spawners called home arrived within ten minutes.");
    }

    // Fish in water barely deep enough to swim still bolt from a wader.
    private static void Shallows(Lake lake)
    {
        int tried = 0, fled = 0;
        foreach (var conditions in new[] { Summer, Nesting, Summer with { Month = 4, Day = 12 } })
        foreach (var dock in lake.Docks.Where((_, i) => i % 4 == 0))
        {
            var pop = At(lake, conditions, dock.X, dock.Z);
            foreach (int key in pop.Fish.Where(f => f.Bed < 2.6 && !f.Nest).Select(f => f.Key).Take(3).ToArray())
            {
                var fresh = At(lake, conditions, dock.X, dock.Z);
                var fish = fresh.Fish.First(f => f.Key == key);
                var (x, z) = (fish.X, fish.Z);
                var wader = new Intruder(x - .5 * Cos(fish.Yaw), z - .5 * Sin(fish.Yaw), 0, 0, 0, fish.Bed * .3048, 1.2);
                for (int i = 0; i < 60; i++) { fresh.Disturb(wader); fresh.Advance(conditions, dock.X, dock.Z, 1 / 30.0); }
                tried++;
                if (double.Hypot(fish.X - x, fish.Z - z) > .8) fled++;
            }
        }
        Require(tried > 10 && fled > .9 * tried, $"Only {fled} of {tried} fish in the shallows fled a wader.");
    }
}
