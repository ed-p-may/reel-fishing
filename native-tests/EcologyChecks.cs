using System;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using static System.Math;

internal static class EcologyChecks
{
    private static readonly WeatherState Calm = new(null, null, 0, null, 0, .5,
        false, false, false, "", 0, null, [], [], [], 0, 0, "Fixture");
    private static readonly WeatherState Clear = Calm with { Cloud = .1, Wind = 3 };
    private static readonly EcologyConditions Summer = new(7, 25, Clear, 1);

    public static void Run(Lake lake)
    {
        Cases(lake);
        Columns(lake);
        Movement(lake);
        Roaming(lake);
        Encounter(lake);
        Approach(lake);
        Console.WriteLine("Ecology A–L passed across all six species, including lakewide browser parity, movement and encounter.");
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidDataException(message);
    }

    private static void Near(double actual, double expected, double tolerance, string message) =>
        Require(Abs(actual - expected) <= tolerance, $"{message}: {actual:R}, expected {expected:R}");

    private static int Round(double value) => (int)Floor(value + .5);

    private static void Cases(Lake lake)
    {
        var night = Summer with { Altitude = -.5 };
        var winter = Summer with { Month = 1, Altitude = .45 };
        var late = Summer with { Month = 10, Day = 24 };
        var wind = Clear with { Trend = -10, Winds = [30, 34, 35], Wind = 26 };
        // Exact A–K variants from the archived calibration. Each browser hash covers
        // ordered keys, sizes, school sizes, spawning and nests. It also covers
        // mean depth and oxygen to .01, and activity to .0001, for all six species.
        // F0 and F1 were recaptured when the night activity penalty was halved. Only activity changed.
        (string Id, EcologyConditions Conditions, string Hash)[] cases =
        [
            ("A0", Summer with { Month = 4, Day = 10 }, "5a7e93cff00d1a638f4d28f6c25e238c976c41cb8e2927a03929367b980f3ab0"),
            ("A1", Summer with { Month = 4, Day = 28 }, "a7ac800d3e8b2c14b34fa024abcc0ed574ff1ab0862fe23c4bdd5a4ad0292bb8"),
            ("B0", Summer with { Month = 5, Day = 22 }, "f98c69d5de70965a32d20a39e375434c4f0e6dbda6a333c3906419ca358bdac5"),
            ("B1", Summer with { Month = 6, Day = 14 }, "95f02d44f3dcd242733ac379cce7ecac2b5d00627a703101f31d8358ab690c3c"),
            ("C0", Summer, "b511ec09facec392149b5ca78d0fe7676019d9523200d0efd008bfea2ec45fa5"),
            ("C1", Summer with { Weather = Clear with { Cloud = .95 } }, "cbfa9b06fbb5adaeb6e79931eff28dfdb97a34ba93f009016cfdf14ebbf253c4"),
            ("D0", Summer with { Month = 8, Day = 23 }, "fb65f0a80372f0812208f3e4a12ce2fb4a26a52b7e772f2d4b11638cf87b9350"),
            ("D1", Summer with { Month = 8, Day = 30, Weather = Clear with { Mean = 78 } }, "81305eaf31da97cacf3c80ae2e472a1aa80a32188b108b5852c4a8e9f212106a"),
            ("E0", Summer with { Altitude = .07, Azimuth = 1.3 }, "8f29e759b2b00c59e3a5e4b216da039f1e7f92e631996bf4737579417b9ca20a"),
            ("E1", Summer with { Altitude = .07, Azimuth = 4.98 }, "8e7eb8f23e37582d292a557e667cb759f647e4628b2e24104ef27a86a295ed11"),
            ("F0", night, "8ac5d5a43c0408c68a0f1dbaadcbb08f80ebb3c0c5a1af0aab129cabd15493d3"),
            ("F1", night with { Weather = Clear with { Cloud = 1 } }, "8ac5d5a43c0408c68a0f1dbaadcbb08f80ebb3c0c5a1af0aab129cabd15493d3"),
            ("G0", Summer, "b511ec09facec392149b5ca78d0fe7676019d9523200d0efd008bfea2ec45fa5"),
            ("G1", Summer with { Weather = Clear with { Rain = true, Rate = .05 } }, "6f4ddaae037c346bcff63d01add46552ed79cd86b132143d9274ca8850bc520a"),
            ("G2", Summer with { Weather = Clear with { Precip = [1, 1, 1] } }, "3581810421356ee84c56862a1ae13fb6f67e2865437b11fd478335893d4ae396"),
            ("G3", Summer with { Weather = Clear with { Precip = [1, 1, 1, 0, 0, 0, 0] } }, "b511ec09facec392149b5ca78d0fe7676019d9523200d0efd008bfea2ec45fa5"),
            ("H0", Summer with { Month = 8, Day = 12, Weather = wind }, "75edb390c27a87b94245cb494d98640fc77dbdf8768af46749209b15b2c0ce0b"),
            ("H1", Summer with { Month = 10, Day = 12, Weather = wind }, "5abdb4239f3661a617dd6932af988bd949c8b98f02c6c08e30cbacac5a2a4680"),
            ("I0", Summer with { Month = 9, Day = 14 }, "119310d2d61b745990feab438fde40182fdeed61abbd37165966a3f95a3c42bc"),
            ("I1", Summer with { Month = 9, Day = 28 }, "300c707c02b1d338a5bafb3af4af2c1f77b8ec6f8553d719f5df92641b2b8de5"),
            ("J0", late with { Weather = Clear with { Trend = -10 } }, "74b1fe78887d8e3343d3a5b9bab3e4856d0fc099c6eabacd5135307a935ab091"),
            ("J1", late, "d43d309655d177078dcba84b149ce5d69da4e8f08d4357967fa7f34f981136c4"),
            ("J2", Summer with { Month = 11, Day = 20 }, "c3be59fc51e4f8a3fbea915f1c8b79358458225820adcff697eb03c2875c8c3c"),
            ("K0", winter with { Ice = 0 }, "d8b462e26ee313f587e20931dc47404fc4b45972271b8258c8c0250ff3611b58"),
            ("K1", winter with { Ice = 1 }, "768e0ff80bf26ae89f5cd0fda7f14ac29275254aca51fe6a12bc7a81928ce654"),
            ("K2", winter with { Ice = 1, SnowCover = 1 }, "89b4fc29c3fbfa061c2a7742d17956cd50111010878b2481b60ee0e035afcd3b"),
        ];
        int[] lure = [0, 5, 0, 3, 5, 5];
        foreach (var (id, conditions, expected) in cases)
        {
            // A new population starts each variant with unadapted daylight and cohesion.
            var pop = new Population(lake);
            var data = new StringBuilder();
            var counts = new int[6];
            var depths = new double[6];
            var oxygen = new double[6];
            for (int x = -684; x <= 684; x += 228)
            for (int z = -1140; z <= 1140; z += 228)
            {
                pop.Advance(conditions, x, z, 0);
                foreach (var fish in pop.Fish)
                {
                    int species = fish.Id;
                    if (!(fish.Depth > 0 && fish.Depth < fish.Bed && Ecology.Viability(species, fish.Water) > 0))
                        throw new InvalidDataException($"{id}: fish {fish.Key} left viable water.");
                    if (id == "C0" && counts[species] == 0)
                    {
                        double Rate(double depth) => pop.Response(fish, lure[species], 0, fish.X, fish.Z, depth, fish.Bed);
                        Require(Rate(fish.Depth) > 0 && Rate(fish.Depth + 6) == 0, $"L: lure depth for species {species}.");
                    }
                    counts[species]++;
                    depths[species] += fish.Depth;
                    oxygen[species] += fish.Water.Oxygen;
                    data.Append(CultureInfo.InvariantCulture,
                        $"{fish.Key},{Round(fish.Length * 10)},{fish.SchoolSize},{(fish.Nest ? 1 : 0)},{(fish.Spawning ? 1 : 0)};");
                }
            }
            for (int s = 0; s < 6; s++)
            {
                Require(counts[s] > 0, $"{id}: no fish of species {s}.");
                data.Append(CultureInfo.InvariantCulture,
                    $"{Round(100 * depths[s] / counts[s])},{Round(100 * oxygen[s] / counts[s])},{Round(1e4 * pop.Profiles[s].Score)};");
            }
            string hash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(data.ToString())));
            Require(hash == expected, $"{id}: browser census differs ({hash}; counts {string.Join(", ", counts)}).");
        }
    }

    private static void Columns(Lake lake)
    {
        var column = new WaterColumn(lake);
        WaterSample At(EcologyConditions conditions, double feet)
        {
            var state = WaterColumn.State(conditions);
            return WaterColumn.Sample(state, column.Station(state, -150, -100), feet);
        }

        // Historical test cases for the six species, with depths in feet.
        var spring = new EcologyConditions(4, 21, Calm);
        Require(Abs(At(spring, 0).Temp - At(spring, 40).Temp) < .2, "April mixing changed.");
        var august = new EcologyConditions(8, 24, Calm);
        Require(Ecology.Viability(0, At(august, 16)) == 0 &&
            Ecology.Viability(0, At(august, 24.6)) > .9 &&
            Ecology.Viability(0, At(august, 30)) == 0, "August trout refuge changed.");
        Require(At(new(10, 6, Calm), 35).Oxygen < 3 && At(new(10, 24, Calm), 35).Oxygen > 7,
            "Fall oxygen recovery changed.");
        var winter = new EcologyConditions(1, 12, Calm, .48);
        double open = At(winter with { Ice = 0 }, 5).Light;
        double ice = At(winter with { Ice = 1 }, 5).Light;
        double snow = At(winter with { Ice = 1, SnowCover = 1 }, 5).Light;
        Require(open > ice && ice > 5 * snow && At(winter, 0).Temp < At(winter, 10).Temp &&
            At(winter, 45).Oxygen < At(winter, 5).Oxygen, "Winter inversion, oxygen or darkening changed.");

        var rain = Clear with { Rain = true, Rate = .05 };
        var old = WaterColumn.State(Summer with { Weather = rain with { Precip = [1, 1, 1, 0, 0, 0, 0] } });
        var wet = WaterColumn.State(Summer with { Weather = rain with { Precip = [0, 0, 0, 0, 1, 1, 1] } });
        double core = column.Station(wet, 568, -104).Silt;
        Require(core > .9 && core > 4 * column.Station(old, 568, -104).Silt &&
            column.Station(wet, -325, 600).Silt < .001, "Tributary plume core, rain history or clean bay changed.");
        var dock = lake.DockStart;
        Require(column.Station(wet, dock.X, dock.Z).Dock, "Dock no longer shades the water.");

        var noon = Summer with { Altitude = .68, Weather = Clear with { Wind = 2, Cloud = .01 } };
        var east = WaterColumn.State(noon with { Azimuth = 1.9 });
        var west = WaterColumn.State(noon with { Azimuth = 4.4 });
        Require(column.Station(west, 580, -300).Warming > column.Station(east, 580, -300).Warming,
            "Afternoon warming no longer lags solar noon.");
    }

    private static void Movement(Lake lake)
    {
        var shoal = new Population(lake);
        var w = new EcologyConditions(6, 14, Calm with { Cloud = .1 }, .7);
        const double x = 500.446, z = -437.535;
        const int key = 24577800;
        // Recaptured when schools began travelling between spots and trout kept their speed round tight loops.
        (double X, double Z, double Depth, double Bearing)[] poses =
        [
            (498.4857861227965, -435.7253721813999, 21.779601834785765, -4.249658933089442),
            (498.94213279307405, -434.54671901987314, 22.158463186131293, 0.9708974850765354),
            (500.0485410037188, -433.60363521004604, 22.035810514700817, 0.3335748890200199),
            (500.159475112834, -434.28228676565885, 21.74490578193316, -1.967005151133323),
        ];
        Resident? resident = null;
        double previousX = 0, previousZ = 0;
        for (int t = 0; t <= 21; t++)
        {
            shoal.Advance(w, x, z, t == 0 ? 0 : 1);
            var school = shoal.Fish.Where(f => f.Id == 0 && double.Hypot(f.HomeX - x, f.HomeZ - z) < .02).ToArray();
            Require(school.Length == 7, $"Shoal lost a trout at {t} s.");
            var fish = school.Single(f => f.Key == key);
            resident ??= fish;
            Require(ReferenceEquals(fish, resident), "Moving resident changed identity within its cell.");
            Require(t == 0 || double.Hypot(fish.X - previousX, fish.Z - previousZ) <= .58 * 1.35 + 1e-9,
                "Trout exceeded the cruise speed limit.");
            previousX = fish.X;
            previousZ = fish.Z;
            foreach (var member in school)
            {
                Require(member.Depth < member.Bed && Ecology.Viability(0, member.Water) > 0, "Trout left usable water.");
                foreach (var neighbour in school)
                    if (member != neighbour)
                        Require(double.Hypot(member.X - neighbour.X, member.Z - neighbour.Z) > .15, "Trout school overlapped.");
            }
            if (t % 7 != 0) continue;
            var pose = poses[t / 7];
            Near(fish.X, pose.X, 1e-8, "Trout turn X");
            Near(fish.Z, pose.Z, 1e-8, "Trout turn Z");
            Near(fish.Depth, pose.Depth, 1e-8, "Trout turn depth");
            Near(fish.Yaw, pose.Bearing, 1e-8, "Trout turn bearing");
        }
    }

    private static void Roaming(Lake lake)
    {
        // Cold, dark water once left most fish looking frozen.
        var dock = lake.DockStart;
        var night = new EcologyConditions(12, 14, Calm, -.9);
        var pop = new Population(lake);
        pop.Advance(night, dock.X, dock.Z, 0);
        var start = pop.Fish.ToDictionary(f => f, f => (f.X, f.Z));
        var last = start.ToDictionary(p => p.Key, p => p.Value);
        var path = start.ToDictionary(p => p.Key, _ => 0.0);
        var far = start.ToDictionary(p => p.Key, _ => 0.0);
        for (int i = 0; i < 1200; i++)
        {
            pop.Advance(night, dock.X, dock.Z, .25);
            foreach (var f in pop.Fish)
            {
                if (!start.TryGetValue(f, out var home)) continue;
                Require(f.Drive is >= 0 and <= 1 && f.Turn is >= -1 and <= 1 && f.Stroke is >= 0 and < MathF.Tau, "Invalid swim pose.");
                Require(f.Depth < f.Bed && Ecology.Viability(f.Id, f.Water) > 0, "A roaming fish left usable water.");
                path[f] += double.Hypot(f.X - last[f].X, f.Z - last[f].Z);
                far[f] = Max(far[f], double.Hypot(f.X - home.X, f.Z - home.Z));
                last[f] = (f.X, f.Z);
            }
        }
        double Median(System.Collections.Generic.Dictionary<Resident, double> values, int id) =>
            values.Where(p => p.Key.Id == id).Select(p => p.Value).Order().ElementAt(start.Keys.Count(f => f.Id == id) / 2);
        foreach (int id in new[] { 0, 1, 3, 4, 5 })
            Require(Median(path, id) / 300 > .04, $"Species {id} barely moves on a winter night.");
        Require(Median(path, 2) / 300 < .05, "Pickerel no longer hold still.");
        Require(Median(far, 1) > 8 && Median(far, 4) > 8, "Perch and crappie schools no longer leave their loops.");
    }

    private static void Encounter(Lake lake)
    {
        var dock = lake.DockStart;
        var pop = new Population(lake);
        pop.Advance(Summer, dock.X, dock.Z, .1);
        int draws = 0;
        double Zero() { draws++; return 0; }
        Require(pop.Encounter(0, 0, true, -150, -100, 22, 50, 0, .05, Zero) is null && draws == 1,
            "L: empty water produced a fish or changed the encounter roll.");
        var first = pop.Fish.First(f => f.Id == 0);
        Require(pop.Fish.Select(f => f.Pattern).Distinct().Order().SequenceEqual([0, 1, 2, 3]),
            "The resident population did not include all four markings.");
        Require(first.Key == -21037200 && first.Length == 11 && pop.Fish.Count == 291,
            "L: seeded dock placement or order changed.");
        Near(first.X, -408.5429915842808, 1e-8, "L: first trout X");
        Near(first.Depth, 20.722222920739135, 1e-8, "L: first trout depth");
        var fish = pop.Encounter(0, 0, true, first.X, first.Z, first.Depth, first.Bed, 0, .05, Zero);
        Require(ReferenceEquals(first, fish) && draws == 2, "L: the aligned lure missed the displayed resident.");
        pop.Release();
        pop.Advance(Summer with { Weather = Clear with { Read = 2 } }, dock.X, dock.Z, 1);
        Require(pop.Fish.All(f => f.Key != first.Key), "L: released resident bypassed cooldown after refresh.");
        pop.Advance(Summer, dock.X, dock.Z, 46);
        Require(pop.Fish.Any(f => f.Key == first.Key && f.Pattern == first.Pattern), "L: resident failed to return after cooldown.");

        pop = new(lake);
        pop.Advance(Summer, dock.X, dock.Z, 0);
        var trout = pop.Fish.First(f => f.Id == 0);
        Resident? Offer(int lure, Func<double> roll) =>
            pop.Encounter(lure, 0, true, trout.X, trout.Z, trout.Depth, trout.Bed, 0, .1, roll);
        for (int i = 0; i < 70; i++)
            Require(Offer(0, () => .99) is null, "L: refusal fixture hooked a fish.");
        Require(Offer(0, Zero) is null, "L: repeated offering remained tempting indefinitely.");
        Require(Offer(5, Zero)?.Key == trout.Key, "L: resident ignored a different lure after refusal.");
    }

    private static void Approach(Lake lake)
    {
        var dock = lake.DockStart;
        // Offer a still lure beside one fish with strikes refused, and follow its response.
        (double Near, double Turned, double Speed, double Left) Offer(EcologyConditions conditions, Func<Resident, bool> pick,
            double away, double hz)
        {
            var pop = new Population(lake);
            pop.Advance(conditions, dock.X, dock.Z, 0);
            pop.Advance(conditions, dock.X, dock.Z, 1 / hz);
            var fish = pop.Fish.First(pick);
            double x = fish.X - away * Cos(fish.Yaw), z = fish.Z - away * Sin(fish.Yaw), depth = fish.Depth, bed = lake.Depth(x, z);
            double near = away, turned = 0, speed = 0, left = 0;
            for (int i = 0; i < 16 * hz; i++)
            {
                var (px, pz, yaw) = (fish.X, fish.Z, fish.Yaw);
                Require(pop.Encounter(0, 0, true, x, z, depth, bed, 0, 1 / hz, () => 1 - 1e-12) is null, "L: refused strike hooked.");
                pop.Advance(conditions, dock.X, dock.Z, 1 / hz);
                Require(fish.Depth < fish.Bed && Ecology.Viability(fish.Id, fish.Water) > 0, "L: a following fish left usable water.");
                left = double.Hypot(fish.X - x, fish.Z - z);
                near = Min(near, left);
                speed = Max(speed, double.Hypot(fish.X - px, fish.Z - pz) * hz);
                turned = Max(turned, Abs(IEEERemainder(fish.Yaw - yaw, 2 * PI)) * hz);
            }
            return (near, turned, speed, left);
        }

        var night = Summer with { Altitude = -.5 };
        foreach (double hz in new[] { 30.0, 60, 144 })
        foreach (var (conditions, id) in new[] { (Summer, 1), (night, 1), (Summer, 3), (night, 3) })
        {
            var (near, turned, speed, left) = Offer(conditions, f => f.Id == id && !f.Nest && f.Bed > f.Depth + 2, 2, hz);
            Require(near < .9, $"L: species {id} ignored a lure 2 m behind it at {hz} Hz ({near:0.00} m).");
            Require(turned < 6.01 && speed < 1.31, $"L: species {id} snapped toward the lure.");
            Require(left > near + .3, $"L: species {id} never lost interest.");
        }
        var nesting = new EcologyConditions(6, 14, Calm with { Cloud = .1 }, .7);
        Require(Offer(nesting, f => f.Nest, 2, 60).Near > .9, "L: a nesting fish left its nest for a lure.");
    }
}
