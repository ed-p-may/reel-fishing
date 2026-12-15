using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using static System.Math;
using static FieldChecks;

// Measures how forgiving the fishing is. This only observes the game's own
// casting and resident fish. It asserts nothing and changes no tuning.
internal static class BiteChecks
{
    private const double Session = 600, Window = 300;
    private static readonly double[] Wider = [1, 1.5, 2, 3];
    private static readonly string[] Short = ["trout", "perch", "pickerel", "bass", "crappie", "bluegill"];

    private readonly record struct Stand(double X, double Z, double Yaw, double BoatLength = 0);
    private sealed record Scene(string Name, EcologyConditions Conditions);

    // Beginner follows the README's first cast. Guided counts down the field book's
    // plan for that spot. Sighted casts past a fish shown on the cast profile.
    private enum Style { Beginner, Guided, Sighted }

    private sealed class Tally
    {
        public int Casts, Sessions, Early, Bites, Landed;
        public double Seconds;
        public int Beside, Level;
        public readonly int[] Within = new int[Wider.Length];
        public readonly int[] Species = new int[6];
        public readonly List<double> Closest = [];
    }

    public static void Run(Lake lake, string? weatherFile, double dt)
    {
        var scenes = Scenes(weatherFile);
        Console.WriteLine($"Step {dt:0.####} s. Sessions of {Session / 60:0} minutes. Intervals are 95% (Wilson).");
        Console.WriteLine();
        Sight(scenes);
        var stands = Stands(lake);
        var start = Enumerable.Repeat(stands[0], 20).ToArray();
        var jobs = scenes.SelectMany(scene => Enum.GetValues<Style>().SelectMany(style => new[]
            { (scene, style, Place: "start dock", Stands: start), (scene, style, Place: "lakewide", Stands: stands) })).ToArray();
        var results = new Tally[jobs.Length];
        Parallel.For(0, jobs.Length, i => results[i] = Fish(lake, jobs[i].scene.Conditions, jobs[i].style, jobs[i].Stands, dt));
        foreach (string place in new[] { "start dock", "lakewide" })
        {
            Console.WriteLine($"Bites, {place}");
            Console.WriteLine($"{"",-22}{"angler",-10}{"casts",6}{"bites",6}{"/cast",7}{"min/bite",9}  bite in 5 min     landed  beside  level  reach  1.5x   2x    3x   nearest  by species");
            for (int i = 0; i < jobs.Length; i++)
            {
                var (scene, style, where, _) = jobs[i];
                if (where != place) continue;
                var t = results[i];
                string Share(int n) => $"{100.0 * n / t.Casts,4:0}%";
                var (lo, hi) = Wilson(t.Early, t.Sessions);
                var closest = t.Closest.Order().ToArray();
                Console.WriteLine($"{scene.Name,-22}{style,-10}{t.Casts,6}{t.Bites,6}{(double)t.Bites / t.Casts,7:0.00}" +
                    $"{(t.Bites == 0 ? "none" : (t.Seconds / 60 / t.Bites).ToString("0.0")),9}  {$"{100.0 * t.Early / t.Sessions,3:0}% ({100 * lo:0}-{100 * hi:0})",-18}" +
                    $"{t.Landed,6}   {Share(t.Beside)}  {Share(t.Level)}  {string.Join(" ", t.Within.Select(Share))}" +
                    $"{(closest.Length == 0 ? "none" : $"{closest[closest.Length / 2]:0.0} m"),9}  " +
                    string.Join(" ", t.Species.Select((n, id) => (n, id)).Where(s => s.n > 0).Select(s => $"{Short[s.id]} {s.n}")));
            }
            Console.WriteLine();
        }
        Swimming(lake, scenes, stands);
    }

    private static Scene[] Scenes(string? weatherFile)
    {
        var mild = FieldChecks.Weather with { Wind = 5 };
        static EcologyConditions At(int month, int day, double hour, WeatherState weather)
        {
            int offset = month is >= 4 and <= 10 ? 4 : 5;
            var now = new DateTimeOffset(2026, month, day, 0, 0, 0, TimeSpan.FromHours(-offset)).AddHours(hour);
            return EcologyConditions.At(now, weather, Solar.At(now));
        }
        List<Scene> scenes = [];
        if (weatherFile != null)
        {
            // Replays the saved reading at its own time of day, then at noon.
            var weather = global::Weather.Decode(File.ReadAllText(weatherFile));
            var read = DateTimeOffset.FromUnixTimeMilliseconds((long)weather.Read!.Value);
            scenes.Add(new("saved weather", EcologyConditions.At(read, weather, Solar.At(read))));
            var day = Solar.LakeTime(read);
            scenes.Add(new("saved weather, noon", At(day.Month, day.Day, 12, weather)));
        }
        scenes.AddRange(
        [
            new("Jan noon", At(1, 15, 12, mild)), new("Jan 7 pm", At(1, 15, 19, mild)),
            new("May noon", At(5, 20, 13, mild)), new("May 7.45 pm", At(5, 20, 19.75, mild)),
            new("Jul noon", At(7, 25, 13, mild)), new("Jul 8 pm", At(7, 25, 20, mild)), new("Jul 11 pm", At(7, 25, 23, mild)),
            new("Oct noon", At(10, 24, 13, mild)), new("Oct 7 pm", At(10, 24, 19, mild)),
        ]);
        return [.. scenes];
    }

    private static Stand[] Stands(Lake lake)
    {
        List<Stand> stands = [new(lake.DockStart.X, lake.DockStart.Z, lake.DockStart.Yaw)];
        for (int i = 2; i < lake.Docks.Length; i += 2)
        {
            // Stand near the lake end of the dock.
            var dock = lake.Docks[i];
            double east = Sin(dock.Yaw), south = -Cos(dock.Yaw), reach = 0;
            for (double d = 0; d < 20; d += .25)
                if (lake.OnDock(dock.X + east * d, dock.Z + south * d)) reach = d;
            stands.Add(new(dock.X + east * Max(0, reach - .5), dock.Z + south * Max(0, reach - .5), dock.Yaw));
        }
        foreach (var spot in Advice.Spots) stands.Add(new(spot.X, spot.Z, PI / 2, 5.38));
        return [.. stands];
    }

    private static Tally Fish(Lake lake, EcologyConditions conditions, Style style, Stand[] stands, double dt)
    {
        uint seed = 148;
        double Roll() => (seed = unchecked(1664525u * seed + 1013904223u)) / 4294967296.0;
        var t = new Tally();
        var population = new Population(lake);
        var cast = new Casting(lake, population, Roll);
        foreach (var stand in stands)
        {
            // Let cooldowns expire and schools drift before each fresh session.
            cast.Reset();
            for (int i = 0; i < 180; i++) population.Advance(conditions, stand.X, stand.Z, .5);
            double clock = 0;
            double? first = null;
            for (int n = 0; clock < Session; n++)
            {
                double began = clock;
                if (!Cast(n)) clock += 2;
                Require(clock > began, "Session stalled");
            }
            t.Sessions++;
            t.Seconds += clock;
            if (first <= Window) t.Early++;

            void Tick(double seconds)
            {
                population.Advance(conditions, stand.X, stand.Z, seconds);
                cast.Tick(seconds, stand.X, stand.Z, false);
                clock += seconds;
            }

            bool Cast(int n)
            {
                cast.Reset();
                var (bearing, hold, lure, action, feet) = Choose(n);
                cast.Lure = lure;
                cast.Action = action;
                cast.Press();
                for (double s = 0; s < hold - 1e-9; s += dt) Tick(Min(dt, hold - s));
                cast.Release(stand.X, stand.Z, bearing, stand.BoatLength);
                if (cast.State != CastState.Flight) return false;
                t.Casts++;
                bool beside = false, level = false;
                var within = new bool[Wider.Length];
                double closest = double.PositiveInfinity;
                while (cast.State is not (CastState.Idle or CastState.Caught))
                {
                    switch (cast.State)
                    {
                        case CastState.Fish:
                            if (cast.Depth >= Min(feet, cast.Bed - .7) || cast.Reel || Casting.SinkRate(lure) == 0) cast.Press();
                            break;
                        case CastState.Bite:
                            first ??= clock;
                            t.Bites++;
                            t.Species[cast.Hooked!.Id]++;
                            cast.Press();
                            break;
                        case CastState.Fight:
                            if (!cast.Surge || cast.Tension < .38) cast.Press();
                            else cast.Release(stand.X, stand.Z, bearing, stand.BoatLength);
                            break;
                    }
                    Tick(dt);
                    if (cast.State == CastState.Fish) Look();
                }
                if (cast.State == CastState.Caught) t.Landed++;
                if (beside) t.Beside++;
                if (level) t.Level++;
                for (int k = 0; k < within.Length; k++) if (within[k]) t.Within[k]++;
                if (double.IsFinite(closest)) t.Closest.Add(closest);
                return true;

                // Beside: a fish within 9 m across the water. Level: also within 5 ft
                // of the lure's depth. Reach: close enough to notice the lure.
                void Look()
                {
                    int move = cast.Reel ? cast.Action : -1;
                    foreach (var fish in population.Fish)
                    {
                        double dx = fish.X - cast.Point.X, dz = fish.Z - cast.Point.Z, dy = (fish.Depth - cast.Depth) * .3048;
                        if (dx * dx + dz * dz > 81) continue;
                        beside = true;
                        level |= Abs(dy) < 5 * .3048;
                        double distance = Sqrt(dx * dx + dz * dz + dy * dy);
                        closest = Min(closest, distance);
                        double reach = Population.Detection(population.Profiles[fish.Id], fish, cast.Lure, move);
                        for (int k = 0; k < within.Length; k++) within[k] |= distance < reach * Wider[k];
                    }
                }
            }

            (double Bearing, double Hold, int Lure, int Action, double Feet) Choose(int n)
            {
                double fan = stand.Yaw + (stand.BoatLength > 0 ? n * 2.4 : (n % 10 - 4.5) * .13);
                if (style == Style.Beginner) return (fan, .5, 0, 0, 3.5 * Casting.SinkRate(0));
                if (style == Style.Guided)
                {
                    // Plan for the water two thirds of the way out.
                    double away = 25, x = stand.X + Sin(fan) * away, z = stand.Z - Cos(fan) * away;
                    var spot = new LessonSpot("", x, z, [0, 1, 2, 3, 4, 5], "");
                    var plan = lake.Depth(x, z) < 1.5 ? null : Advice.At(population.Column, spot, conditions, population.Profiles).Plans.FirstOrDefault();
                    return plan == null ? (fan, .5, 0, 0, 7.4) : (fan, .5, plan.Lure, plan.Action, plan.Feet);
                }
                Resident? target = null;
                double best = double.PositiveInfinity;
                foreach (var fish in population.Fish)
                {
                    double dx = fish.X - stand.X, dz = fish.Z - stand.Z, distance = Sqrt(dx * dx + dz * dz);
                    double bearing = Atan2(dx, -dz), off = Abs(IEEERemainder(bearing - stand.Yaw, 2 * PI));
                    if (distance < 16 || distance > 45 || stand.BoatLength == 0 && off > 1 || distance >= best) continue;
                    // Try a different fish after each blank cast.
                    if ((fish.Key + n) % 3 != 0) continue;
                    best = distance;
                    target = fish;
                }
                if (target == null) return (fan, .5, 0, 0, 7.4);
                var s = population.Profiles[target.Id];
                var (lure, action) = (from l in new[] { 0, 3, 5 } from a in Enumerable.Range(0, 5)
                    orderby Ecology.Attraction(s, l, a, target.Depth, target.Bed, target) * Ecology.HookFit(s, l, target) descending
                    select (l, a)).First();
                double range = Clamp(best + 4, 20, 60);
                return (Atan2(target.X - stand.X, -(target.Z - stand.Z)), Max(.05, (range - 19) / 44 / .84), lure, action, target.Depth - .5);
            }
        }
        return t;
    }

    private static (double Lo, double Hi) Wilson(int k, int n)
    {
        const double z = 1.96;
        double p = (double)k / n, d = 1 + z * z / n, mid = (p + z * z / (2 * n)) / d;
        double half = z * Sqrt(p * (1 - p) / n + z * z / (4.0 * n * n)) / d;
        return (Max(0, mid - half), Min(1, mid + half));
    }

    // How close a slow spoon or jig must pass before a fish at its usual depth notices.
    private static void Sight(Scene[] scenes)
    {
        Console.WriteLine("Notice distance in metres for a slow silver spoon at 8 ft in open water, then activity score");
        Console.WriteLine($"{"",-22}{string.Join("", Short.Select(s => $"{s,16}"))}");
        foreach (var scene in scenes)
        {
            var state = WaterColumn.State(scene.Conditions);
            var water = WaterColumn.Sample(state, WaterColumn.Basin(state), 8);
            var cells = Ecology.GetProfiles(state).Select(s =>
            {
                var fish = new Resident(0, s.Id, s.Max, 0, 0, 0, 0) { Water = water };
                return $"{Population.Detection(s, fish, 0, 0),8:0.00} / {s.Score,5:0.00}";
            });
            Console.WriteLine($"{scene.Name,-22}{string.Join("", cells)}");
        }
        Console.WriteLine();
    }

    private static void Swimming(Lake lake, Scene[] scenes, Stand[] stands)
    {
        Console.WriteLine("Swimming over one minute, within 26 m of each stand. Seen from above: 12 ft or shallower.");
        Console.WriteLine("fish seen per stand | median speed m/s (body lengths/s) | net drift in one minute, m | under 0.05 m/s");
        var rows = new string[scenes.Length];
        Parallel.For(0, scenes.Length, i =>
        {
            var population = new Population(lake);
            var seen = new List<(int Id, bool Shallow, double Speed, double Lengths, double Net)>();
            foreach (var stand in stands)
            {
                void Advance(double dt) => population.Advance(scenes[i].Conditions, stand.X, stand.Z, dt);
                Advance(0);
                for (int k = 0; k < 60; k++) Advance(.5);
                var began = population.Fish.Where(f => double.Hypot(f.X - stand.X, f.Z - stand.Z) < 26)
                    .ToDictionary(f => f, f => (f.X, f.Z, Shallow: f.Depth * (1 + 3 * f.Water.Silt) <= 12));
                var last = began.ToDictionary(p => p.Key, p => (p.Value.X, p.Value.Z));
                var path = began.ToDictionary(p => p.Key, _ => 0.0);
                for (int k = 0; k < 600; k++)
                {
                    Advance(.1);
                    foreach (var f in began.Keys)
                    {
                        path[f] += double.Hypot(f.X - last[f].X, f.Z - last[f].Z);
                        last[f] = (f.X, f.Z);
                    }
                }
                foreach (var (f, from) in began)
                    seen.Add((f.Id, from.Shallow, path[f] / 60, path[f] / 60 / (f.Length * .0254), double.Hypot(f.X - from.X, f.Z - from.Z)));
            }
            string Describe(IEnumerable<(int Id, bool Shallow, double Speed, double Lengths, double Net)> group)
            {
                var fish = group.ToArray();
                if (fish.Length == 0) return "none";
                double Median(Func<(int Id, bool Shallow, double Speed, double Lengths, double Net), double> f) => fish.Select(f).Order().ElementAt(fish.Length / 2);
                return $"{(double)fish.Length / stands.Length,5:0.0} | {Median(f => f.Speed):0.000} ({Median(f => f.Lengths):0.00}) | {Median(f => f.Net):0.0} | {100.0 * fish.Count(f => f.Speed < .05) / fish.Length:0}%";
            }
            rows[i] = $"{scenes[i].Name}\n  from above   {Describe(seen.Where(f => f.Shallow))}\n" + string.Join("\n",
                Enumerable.Range(0, 6).Select(id => $"  {Short[id],-12} {Describe(seen.Where(f => f.Id == id))}"));
        });
        foreach (var row in rows) Console.WriteLine(row);
    }
}
