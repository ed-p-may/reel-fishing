using System;
using System.Linq;
using System.Collections.Generic;
using static FieldChecks;

internal static class CalibrationChecks
{
    // GZA oxygen and Lycott temperatures. See context/ecology/factual-audit.md.
    internal static readonly (int Month, int Day, double[] Samples)[] Oxygen =
    [
        (4, 29, [11.2, 11.3, 11.2, 11.2, 11.1, 11.1, 11.1, 11.1, 11, 10.9, 10.9, 10.5, 10.3]),
        (5, 19, [10.2, 10.3, 10.3, 10.5, 10.3, 10.1, 9.7, 9.5, 9.2, 8.8, 8.4, 8, 7.1]),
        (6, 18, [8.8, 9.2, 9.2, 9.1, 12.4, 12.3, 11, 8.6, 4.1, 0.3, 0, 0, 0]),
        (7, 27, [8.8, 8.8, 8.8, 8.6, 8.8, 12.4, 11.6, 9.6, 7.4, 0.3, 0, 0, 0]),
        (8, 28, [8.2, 8.2, 8.2, 8.2, 8.2, 8.2, 10.3, 6.1, 4.3, 0.1, 0, 0, 0]),
        (9, 17, [9.2, 9, 9, 9, 9, 9, 8.9, 8.4, 5.6, 0.1, 0, 0, 0]),
        (10, 15, [8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 8, 8, 0, 0, 0]),
        (11, 10, [8.9, 8.8, 8.9, 8.6, 8.4, 8.2, 7.9, 7.5, 7.5, 7.5, 7.1, 6.7, 5.9]),
    ];
    internal static readonly (int Month, int Day, double[] Samples)[] Temperature =
    [
        (8, 23, [28.5, 28, 25.5, 20.1, 16.8, 16.7]),
        (9, 28, [18.1, 17.3, 14.7, 11.3, 10, 9.4]),
        (11, 25, [5.2, 5.3, 5.2, 5.2, 5.2, 5.2]),
        (2, 13, [0.8, 3.8, 3.8, 3.8, 3.7, 3.7]),
    ];

    internal static readonly int[] OxygenDepths = Enumerable.Range(1, 13).ToArray();
    internal static readonly int[] TemperatureDepths = [0, 5, 7, 8, 9, 10];
    internal static readonly EcologyConditions Summer = Conditions(7, 25, 1) with
        { Weather = FieldChecks.Weather with { Cloud = .1, Wind = 3 } };

    public static void CompareProfiles()
    {
        Compare("oxygen", Oxygen, OxygenDepths, sample => sample.Oxygen);
        Compare("temp", Temperature, TemperatureDepths, sample => sample.Temp);
        Compare("oxygen", [(2, 13, [16.85, 16.22, 13.36, 12.23, 8.81, 8.17])],
            TemperatureDepths, sample => sample.Oxygen);

        (int Month, int Day, double Brook, double Basin)[] pairs =
            [(6, 14, 23, 21.2), (7, 5, 24.1, 23.7), (8, 15, 28.1, 28.5)];
        foreach (var (month, day, brook, basin) in pairs)
        {
            var state = WaterColumn.State(Conditions(month, day));
            Console.WriteLine($"Lily minus basin {month}/{day} {Round(brook - basin, 2)} {Round(state.InletTemp - state.Top, 2)}");
        }
    }

    private static void Compare(string field, (int Month, int Day, double[] Samples)[] rows,
        int[] depths, Func<WaterSample, double> metric)
    {
        List<double> errors = [];
        foreach (var (month, day, observed) in rows)
        {
            var state = WaterColumn.State(Conditions(month, day));
            var simulated = depths.Select(depth => metric(Basin(state, depth))).ToArray();
            var absolute = simulated.Zip(observed, (value, sample) => Math.Abs(value - sample)).ToArray();
            errors.AddRange(absolute);
            Report($"{field} {month}/{day}", new { observed, simulated = simulated.Select(v => Round(v, 2)),
                mae = Round(absolute.Average(), 2) });
        }
        Report($"{field} n {errors.Count} MAE {Round(errors.Average(), 2)} absolute error range", Range(errors, 2));
    }

    public static void Cases(Lake lake)
    {
        var w = Summer.Weather;
        var winter = Summer with { Month = 1, Altitude = .45 };
        (char Letter, EcologyConditions[] Variants)[] cases =
        [
            ('A', [Summer with { Month = 4, Day = 10 }, Summer with { Month = 4, Day = 28 }]),
            ('B', [Summer with { Month = 5, Day = 22 }, Summer with { Month = 6, Day = 14 }]),
            ('C', [Summer, Summer with { Weather = w with { Cloud = .95 } }]),
            ('D', [Summer with { Month = 8, Day = 23 }, Summer with { Month = 8, Day = 30, Weather = w with { Mean = 78 } }]),
            ('E', [Summer with { Altitude = .07, Azimuth = 1.3 }, Summer with { Altitude = .07, Azimuth = 4.98 }]),
            ('F', [Summer with { Altitude = -.5 }, Summer with { Altitude = -.5, Weather = w with { Cloud = 1 } }]),
            ('G', [Summer, Summer with { Weather = w with { Rain = true, Rate = .05 } },
                Summer with { Weather = w with { Precip = [1, 1, 1] } },
                Summer with { Weather = w with { Precip = [1, 1, 1, 0, 0, 0, 0] } }]),
            ('H', new[] { 8, 10 }.Select(month => Summer with { Month = month, Day = 12,
                Weather = w with { Trend = -10, Winds = [30, 34, 35], Wind = 26 } }).ToArray()),
            ('I', [Summer with { Month = 9, Day = 14 }, Summer with { Month = 9, Day = 28 }]),
            ('J', [Summer with { Month = 10, Day = 24, Weather = w with { Trend = -10 } },
                Summer with { Month = 10, Day = 24 }, Summer with { Month = 11, Day = 20 }]),
            ('K', [winter with { Ice = 0 }, winter with { Ice = 1 }, winter with { Ice = 1, SnowCover = 1 }]),
        ];

        HashSet<int> geometry = [];
        int[] encounterLures = [0, 5, 0, 3, 5, 5];
        foreach (var (letter, variants) in cases)
        for (int index = 0; index < variants.Length; index++)
        {
            string label = $"{letter}{index}";
            var population = new Population(lake);
            var bins = new (int N, double Depth, int Group, int Nests, int Shallow)[encounterLures.Length];
            foreach (var fish in Census(population, variants[index]))
            {
                bool viable = fish.Depth > 0 && fish.Depth < fish.Bed && Ecology.Viability(fish.Id, fish.Water) > 0;
                if (!viable) Require(false, $"{label}: invalid resident {fish.Id} at {fish.Depth:F2} ft of {fish.Bed:F2} ft");
                if (label == "C0" && geometry.Add(fish.Id))
                {
                    double Rate(double depth) => population.Response(fish, encounterLures[fish.Id], 0, fish.X, fish.Z, depth, fish.Bed);
                    Require(Rate(fish.Depth) > 0 && Rate(fish.Depth + 6) == 0, $"{label}: incorrect encounter response for species {fish.Id}");
                }

                ref var bin = ref bins[fish.Id];
                bin.N++;
                bin.Depth += fish.Depth;
                bin.Group += fish.SchoolSize;
                if (fish.Nest) bin.Nests++;
                if (fish.Bed <= 8) bin.Shallow++;
            }

            var result = bins.Select((bin, id) =>
            {
                Require(bin.N > 0, $"{label}: no {population.Profiles[id].Name} residents");
                return new[] { bin.N, bin.Depth / bin.N, (double)bin.Group / bin.N, bin.Nests,
                    (double)bin.Shallow / bin.N, population.Profiles[id].Score }.Select(v => Round(v, 2)).ToArray();
            }).ToArray();
            Report(label, result);
            if (letter == 'G')
            {
                foreach (var (x, z) in new[] { (568, -104), (490, -101), (-325, 600) })
                {
                    var site = population.Column.Habitat(population.Environment, x, z).Station;
                    var sample = WaterColumn.Sample(population.Environment, site, 2);
                    Require(site.Bed > 2, $"Station {x} {z} is dry at 2 ft");
                    Report($"station {x} {z} wind/temp/silt/light",
                        new[] { site.Wind, sample.Temp, sample.Silt, sample.Light }.Select(v => Round(v, 2)));
                }
            }
        }
        Require(geometry.Count == encounterLures.Length, "Missing a species encounter geometry check");
    }
}
