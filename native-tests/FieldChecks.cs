using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;

internal static class FieldChecks
{
    internal static readonly WeatherState Weather = new(null, null, 0, null, 0, .5,
        false, false, false, "", 0, null, [], [], [], 0, 0, "");
    internal static EcologyConditions Conditions(int month, int day, double altitude = .5) =>
        new(month, day, Weather, altitude);
    internal static double Round(double value, int digits = 3) => Math.Round(value, digits, MidpointRounding.AwayFromZero);
    internal static double[] Range(IEnumerable<double> values, int digits = 3) =>
        [Round(values.Min(), digits), Round(values.Max(), digits)];
    internal static void Report(string label, object value) => Console.WriteLine($"{label} {JsonSerializer.Serialize(value)}");
    internal static void Require(bool test, string description)
    {
        if (!test) throw new InvalidDataException(description);
    }

    public static int Run(Lake lake, string[] args)
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        try
        {
            if (args.Length > 0 && args[0] == "trips")
            {
                Require(args.Length == 2, "Usage: tools/mac.sh ecology trips <anonymous-trials.json>");
                TripsChecks.Compare(lake, args[1]);
            }
            else if (args.Length is 1 or 2 && args[0] == "bites")
                BiteChecks.Run(lake, args.Length == 2 ? args[1] : null, .08);
            else if (args.Length == 1 && args[0] == "field")
                Public(lake);
            else if (args.Length == 0 || args.Length == 1 && args[0] == "check")
            {
                CalibrationChecks.CompareProfiles();
                Public(lake);
                CalibrationChecks.Cases(lake);
                TripsChecks.Simulate(lake);
                Console.WriteLine("field trips unavailable (use ecology trips with an anonymous trial file)");
            }
            else throw new InvalidDataException("Usage: tools/mac.sh ecology [check|field|bites [weather.json]|trips <anonymous-trials.json>]");
            return 0;
        }
        catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }

    internal static WaterSample Basin(WaterState state, double metres) =>
        WaterColumn.Sample(state, new(0, 0, false, 0, 0, 0, null, state.Light, 0, 0), metres / .3048);
    internal sealed record ErrorStats(int n, double[] observed, double[] modeled, double bias, double mae, double[] error);

    internal static ErrorStats Errors(double[] observed, double[] modeled)
    {
        Require(observed.Length > 0 && observed.Length == modeled.Length &&
            observed.Concat(modeled).All(double.IsFinite), "Expected complete paired observations");
        var residuals = modeled.Zip(observed, (value, sample) => value - sample).ToArray();
        return new(observed.Length, Range(observed), Range(modeled),
            Round(residuals.Average()), Round(residuals.Select(Math.Abs).Average()), Range(residuals));
    }

    internal static IEnumerable<Resident> Census(Population population, EcologyConditions conditions)
    {
        for (int x = -684; x <= 684; x += 228)
        for (int z = -1140; z <= 1140; z += 228)
        {
            population.Advance(conditions, x, z, 0);
            foreach (var fish in population.Fish) yield return fish;
        }
    }

    private static void Field(string label, object value) => Report("field " + label, value);

    private static void Public(Lake lake)
    {
        CheckJune(lake);
        CheckTrout();
        // NALMS-F617370. Weight each date equally.
        double[][] readings = [[3.6, 4, 3.2], [4.42], [2.4], [3.9], [5.282]];
        var state = WaterColumn.State(Conditions(7, 15));
        double k = -Math.Log(Basin(state, 1).Light / Basin(state, 0).Light);
        foreach (double factor in new[] { 1.44, 1.7 })
        {
            var observed = readings.Select(day => day.Average()).ToArray();
            var errors = Errors(observed, Enumerable.Repeat(factor / k, observed.Length).ToArray());
            Field("Secchi proxy m", new { factor, readings = readings.Sum(day => day.Length), kPerM = Round(k),
                errors.n, errors.observed, errors.modeled, errors.bias, errors.mae, errors.error });
        }

        // Lycott E-1 and E-15. Four paired inflow and lake surface observations.
        (int Month, int Day, double Inlet, double Lake, double InletNtu, double LakeNtu)[] pairs =
        [
            (3, 17, 2.5, 0.2, 2.2, 1.6), (4, 21, 8.2, 6, 4.4, 4.2),
            (5, 26, 17.7, 16.1, 3.1, 2.9), (10, 24, 7.4, 10.9, 2.8, 4.2),
        ];
        var deltas = pairs.Select(pair => pair.Inlet - pair.Lake).ToArray();
        var modeled = pairs.Select(pair =>
        {
            var day = WaterColumn.State(Conditions(pair.Month, pair.Day));
            return day.InletTemp - day.Top;
        }).ToArray();
        var lily = Errors(deltas, modeled);
        Field("Lily minus basin °C", new { lily.n, lily.observed, lily.modeled, lily.bias, lily.mae, lily.error,
            deltas = deltas.Select(v => Round(v)),
            prediction = modeled.Select(v => Round(v)), deltaNTU = pairs.Select(pair => Round(pair.InletNtu - pair.LakeNtu)) });

        AirCheck("GZA 2020 oxygen", CalibrationChecks.Oxygen, CalibrationChecks.OxygenDepths, sample => sample.Oxygen,
            [(429, 41.36, 4), (519, 53.8057, 16), (618, 61.1471, -1), (727, 74.5057, -2),
                (828, 68.36, -5), (917, 58.0229, -8), (1015, 51.4914, -2), (1110, 50.1671, 12)]);
        AirCheck("Lycott 1988–89 temperature", CalibrationChecks.Temperature, CalibrationChecks.TemperatureDepths, sample => sample.Temp,
            [(823, 66.4186, -13), (928, 58.1643, -8), (1125, 36.7186, -8), (213, 18.0629, -3)]);
    }

    private static void AirCheck(string label, (int Month, int Day, double[] Samples)[] rows,
        int[] depths, Func<WaterSample, double> metric, (int Date, double Mean, double Trend)[] weeks)
    {
        Require(rows.Length == weeks.Length, "Missing weather week");
        List<double> observed = [], season = [], air = [];
        for (int i = 0; i < rows.Length; i++)
        {
            var (month, day, samples) = rows[i];
            var (date, mean, trend) = weeks[i];
            Require(date == month * 100 + day && samples.Length == depths.Length, "Mismatched profile");
            var conditions = Conditions(month, day);
            var baseline = WaterColumn.State(conditions);
            var forced = WaterColumn.State(conditions with { Weather = Weather with { Mean = mean, Trend = trend } });
            observed.AddRange(samples);
            season.AddRange(depths.Select(depth => metric(Basin(baseline, depth))));
            air.AddRange(depths.Select(depth => metric(Basin(forced, depth))));
        }
        Field(label, new { visits = rows.Length, season = Errors([.. observed], [.. season]), air = Errors([.. observed], [.. air]) });
    }

    private static void CheckJune(Lake lake)
    {
        // MassDEP Table 3 and selected tissue samples. See context/ecology/field-validation.md.
        (int Year, int Day, double Temp, double Oxygen, double Mean, double Trend, int[] Bass, int[] Perch)[] visits =
        [
            (2006, 19, 16.4, 9.5, 65.0043, 3,
                [282, 275, 277, 328, 242, 272, 339, 278, 267, 375, 390, 512],
                [297, 245, 220, 215, 198, 189, 201, 190, 193, 270, 180, 175, 163, 167, 242,
                    169, 199, 186, 200, 267, 168, 161, 183, 160, 200, 163, 195, 158, 165, 247]),
            (2008, 16, 12.2, 4.7, 71.5743, -7,
                [378, 282, 323, 359, 508, 258, 483, 312, 414, 341, 349, 363, 418, 386, 510],
                [183, 242, 178, 177, 193, 219, 197, 202, 226, 228, 183, 251, 168, 203, 170,
                    204, 178, 181, 198, 208, 175, 165, 181, 167, 162, 175, 190, 197, 210, 196]),
        ];
        foreach (string field in new[] { "temp", "oxygen" })
        foreach (string forcing in new[] { "season", "air" })
        {
            List<double> measured = [], predicted = [];
            foreach (var v in visits)
            {
                var state = WaterColumn.State(Conditions(6, v.Day) with
                {
                    Weather = forcing == "air" ? Weather with { Mean = v.Mean, Trend = v.Trend } : Weather,
                });
                double Column(int first, int last) => Enumerable.Range(first, last - first + 1)
                    .Select(m => Basin(state, m)).Average(sample => field == "temp" ? sample.Temp : sample.Oxygen);
                double observed = field == "temp" ? v.Temp : v.Oxygen, modeled = Column(1, 15);
                measured.Add(observed);
                predicted.Add(modeled);
                Field($"{v.Year} {field} {forcing}", new { observed, modeled = Round(modeled),
                    error = Round(modeled - observed), endpointRange = Range([Column(0, 14), Column(0, 15), Column(1, 14), modeled]) });
            }
            Field($"June {field} {forcing}", Errors([.. measured], [.. predicted]));
        }

        foreach (var visit in visits)
        {
            var population = new Population(lake);
            var sizes = Census(population, Conditions(6, visit.Day))
                .ToLookup(fish => fish.Id, fish => fish.Length * 25.4);
            foreach (var (id, sample) in new[] { (1, visit.Perch), (3, visit.Bass) })
            {
                var profile = population.Profiles[id];
                Field($"{visit.Year} {profile.Name}", new { selected = Lengths(sample.Select(v => (double)v)),
                    residents = Lengths(sizes[id]), outsideLimits = sample.Count(mm => mm < profile.Min * 25.4 || mm > profile.Max * 25.4) });
            }
        }
    }

    private static object Lengths(IEnumerable<double> values)
    {
        var sorted = values.Order().ToArray();
        int mid = sorted.Length / 2;
        return new { n = sorted.Length, mm = Range(sorted), median = Round((sorted[mid] + sorted[sorted.Length - 1 - mid]) / 2) };
    }

    private static void CheckTrout()
    {
        // Lycott Appendix D. Repeated 19.9 values mark excluded oxygen readings.
        (string Date, double[] Temp, double?[] Oxygen)[] profiles =
        [
            ("1988-08-15",
                [28.7, 28.7, 29, 28.8, 28.8, 28.6, 25, 20, 13.4, 14.3, 10, 10.6, 9, 8.6, 8.2],
                [14.1, 14.1, 13.65, 14.1, 13.1, 15.75, 17.05, null, null, null, 0.18, 2.9, 0.93, 0.9, 0.29]),
            ("1988-08-23",
                [28.5, 28.5, 28.5, 28.3, 28, 28, 27.8, 25.5, 20.1, 16.8, 16.7, 15, 14.7, 14, 10.2],
                [15.1, 15.1, 15.03, 14.81, 14.23, 15.3, 15.41, null, null, null, 7.08, 2.88, 0.26, 0, 0]),
            ("1989-01-05", [0.9, 1.5, 2.4, 3.2, 3, 2.9, 2.4, 2.5, 2.5, 2.4, 2.2, 2.2],
                [13.68, 13.17, 12.29, 8.71, 7.65, 8.03, 6.21, 4.14, 4.36, 3.79, 1.12, 0]),
            ("1989-02-13", [0.8, 4.1, 4, 4.1, 4, 3.8, 3.7, 3.8, 3.8, 3.7, 3.7, 3.7, 3.8, 3.8, 4],
                [16.85, 17.1, 16.84, 16.16, 16.04, 16.22, 13.87, 13.36, 12.23, 8.81, 8.17, 6.43, 6.02, 0.74, 0]),
        ];
        foreach (var (date, temp, oxygen) in profiles)
        {
            Require(temp.Length == oxygen.Length, "Incomplete trout profile");
            var parts = date.Split('-');
            var state = WaterColumn.State(Conditions(int.Parse(parts[1]), int.Parse(parts[2])));
            List<int> observed = [], predicted = [], missed = [], extra = [], excluded = [];
            for (int m = 0; m < temp.Length; m++)
            {
                if (oxygen[m] is not double measured)
                {
                    excluded.Add(m);
                    continue;
                }
                var sample = Basin(state, m);
                bool suitable = temp[m] < 21.1 && measured >= 5;
                bool simulated = sample.Temp < 21.1 && sample.Oxygen >= 5;
                if (suitable) observed.Add(m);
                if (simulated) predicted.Add(m);
                if (suitable && !simulated) missed.Add(m);
                if (!suitable && simulated) extra.Add(m);
            }
            Field("trout m " + date, new { n = temp.Length - excluded.Count, observed, predicted, missed, extra, excluded });
        }
    }
}
