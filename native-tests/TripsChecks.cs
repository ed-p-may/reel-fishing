using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using static FieldChecks;

internal static class TripsChecks
{
    private const int SpeciesCount = 6;
    private const int CastsPerTrip = 10;
    private const long MaxSafeInteger = 9007199254740991;
    private sealed record Trip(double Seconds, double Depth, int[] Landed, int Other = 0, int Longest = 0);
    internal sealed record Effort(int n, double hours, int[] landed, double[] perHour,
        double[] sixFishPerHourRange, double[] depthRangeFt, double blankSix, double blankAll)
    {
        public object Rounded() => new { n, hours = Round(hours), landed, perHour = perHour.Select(v => Round(v)),
            sixFishPerHourRange = sixFishPerHourRange.Select(v => Round(v)),
            depthRangeFt = depthRangeFt.Select(v => Round(v)), blankSix = Round(blankSix), blankAll = Round(blankAll) };
    }

    private readonly record struct Position(double X, double Z, double Yaw, double BoatLength = 0);
    private sealed record Protocol(string Season, EcologyConditions Conditions, int Lure, int Action, double Delay, Position Position)
    {
        public string Key => $"{Season}-{Lure}";
    }

    private static IEnumerable<Protocol> Protocols(Lake lake)
    {
        var (x, z, yaw, _) = lake.DockStart;
        var dock = new Position(x, z, yaw);
        var summer = CalibrationChecks.Summer;
        Protocol[] cases =
        [
            new("winter", Conditions(1, 12, .45), 0, 0, 2, dock),
            new("spring", Conditions(5, 20), 5, 3, 2, dock),
            new("summer", summer, 0, 0, 10, dock),
            new("fall", Conditions(10, 24), 5, 3, 4, dock),
            // Standing at the bow of the browser Bass boat.
            new("weeds", summer with { Altitude = .07, Azimuth = 4.98 }, 2, 2, 0, new(490, -101, -Math.PI / 2, 5.38)),
        ];
        foreach (var protocol in cases)
        {
            yield return protocol;
            yield return protocol with { Lure = 4, Action = 1, Delay = 0 };
        }
    }

    private static Trip RunTrip(Lake lake, Protocol protocol, uint seed)
    {
        const double dt = .08;
        var (x, z, yaw, boatLength) = protocol.Position;
        var population = new Population(lake);
        double Roll()
        {
            seed = unchecked(1664525u * seed + 1013904223u);
            return seed / 4294967296.0;
        }

        var cast = new Casting(lake, population, Roll) { Lure = protocol.Lure, Action = protocol.Action };
        void Tick(double seconds)
        {
            population.Advance(protocol.Conditions, x, z, seconds);
            cast.Tick(seconds, x, z, false);
        }

        int[] landed = new int[SpeciesCount];
        int blank = 0, longest = 0, depthSamples = 0;
        double totalDepth = 0, seconds = 0;
        for (int i = 0; i < CastsPerTrip; i++)
        {
            cast.Reset();
            cast.Press();
            Tick(1);
            seconds++;
            double bearing = yaw + (i - 4.5) * .13;
            cast.Release(x, z, bearing, boatLength);
            Require(cast.State == CastState.Flight, $"{protocol.Key} cast {i + 1} failed to launch");
            for (int step = 0; cast.State is not (CastState.Idle or CastState.Caught); step++)
            {
                Require(step < 1600, $"{protocol.Key} cast {i + 1} timed out");
                switch (cast.State)
                {
                    case CastState.Fish:
                        if (cast.Elapsed >= protocol.Delay) cast.Press();
                        else cast.Release(x, z, bearing, boatLength);
                        totalDepth += cast.Depth;
                        depthSamples++;
                        break;
                    case CastState.Bite:
                        cast.Press();
                        break;
                    case CastState.Fight:
                        if (!cast.Surge || cast.Tension < .38) cast.Press();
                        else cast.Release(x, z, bearing, boatLength);
                        break;
                }
                Tick(dt);
                seconds += dt;
            }
            if (cast.State == CastState.Caught)
            {
                landed[cast.Hooked!.Id]++;
                blank = 0;
            }
            else longest = Math.Max(longest, ++blank);
        }
        Require(depthSamples > 0, $"{protocol.Key} never fished in water");
        return new(seconds, totalDepth / depthSamples, landed, Longest: longest);
    }

    public static void Simulate(Lake lake) => Simulate(Protocols(lake), lake, report: true);

    private static Dictionary<string, Effort> Simulate(IEnumerable<Protocol> protocols, Lake lake, bool report)
    {
        Dictionary<string, Effort> results = [];
        uint[] seeds = [148, 526, 983];
        foreach (var protocol in protocols)
        {
            var trips = seeds.Select(seed => RunTrip(lake, protocol, seed)).ToArray();
            var stats = Summarize(trips);
            results.Add(protocol.Key, stats);
            if (report)
                Report($"L {protocol.Season} {Casting.Lures[protocol.Lure]} {Casting.Actions[protocol.Action]} {protocol.Delay}",
                    new { stats.landed, total = stats.landed.Sum(), minutes = Round(stats.hours * 60, 2),
                        perHour = Round(stats.perHour.Sum(), 2), depth = Round(trips.Average(trip => trip.Depth), 2),
                        blanks = trips.Select(trip => trip.Longest), zeros = trips.Count(trip => trip.Landed.Sum() == 0) });
        }
        return results;
    }

    private static Effort Summarize(Trip[] trips)
    {
        double hours = trips.Sum(trip => trip.Seconds) / 3600;
        var landed = Enumerable.Range(0, SpeciesCount).Select(i => trips.Sum(trip => trip.Landed[i])).ToArray();
        var zeros = trips.Where(trip => trip.Landed.Sum() == 0).ToArray();
        var depths = trips.Select(trip => trip.Depth).ToArray();
        var rates = trips.Select(trip => trip.Landed.Sum() * 3600 / trip.Seconds).ToArray();
        return new(trips.Length, hours, landed, landed.Select(n => n / hours).ToArray(),
            [rates.Min(), rates.Max()], [depths.Min(), depths.Max()],
            (double)zeros.Length / trips.Length, (double)zeros.Count(trip => trip.Other == 0) / trips.Length);
    }

    public static void Compare(Lake lake, string path)
    {
        var protocols = Protocols(lake).ToArray();
        var groups = ReadTrips(File.ReadAllText(path), protocols.Select(protocol => protocol.Key).ToHashSet());
        var selected = groups.Keys.Select(group => group.Protocol).ToHashSet();
        var simulations = Simulate(protocols.Where(protocol => selected.Contains(protocol.Key)), lake, report: false);
        foreach (var ((year, protocol), trips) in groups)
        {
            var observed = Summarize([.. trips]);
            var simulation = simulations[protocol];
            Report($"private trips {year} {protocol}", new { observed = observed.Rounded(), simulation = simulation.Rounded(),
                speciesRateErrors = simulation.perHour.Zip(observed.perHour, (v, o) => Round(v - o)),
                acrossSpecies = Errors(observed.perHour, simulation.perHour),
                blankSixError = Round(simulation.blankSix - observed.blankSix) });
        }
    }

    private static Dictionary<(int Year, string Protocol), List<Trip>> ReadTrips(string json, HashSet<string> protocols)
    {
        JsonDocument document;
        try { document = JsonDocument.Parse(json); }
        catch (JsonException) { throw new InvalidDataException("Invalid field trip JSON"); }
        using (document)
        {
            var records = document.RootElement;
            Require(records.ValueKind == JsonValueKind.Array && records.GetArrayLength() > 0, "Expected whole trips");
            Dictionary<(int, string), List<Trip>> groups = [];
            HashSet<long> seen = [];
            int row = 0;
            foreach (var record in records.EnumerateArray())
            {
                row++;
                if (record.ValueKind != JsonValueKind.Object || record.EnumerateObject().Count() != 8 ||
                    !Count(record, "year", 1900, 9999, out long year) ||
                    !Count(record, "id", 0, MaxSafeInteger, out long id) || !seen.Add(id) ||
                    !record.TryGetProperty("protocol", out var key) || key.ValueKind != JsonValueKind.String ||
                    key.GetString() is not string protocol || !protocols.Contains(protocol) ||
                    !Count(record, "casts", CastsPerTrip, CastsPerTrip, out _) ||
                    !Number(record, "seconds", out double seconds) || seconds <= 0 || seconds > 86400 ||
                    !Number(record, "depth", out double depth) || depth < 0 || depth > 52 ||
                    !Count(record, "other", 0, CastsPerTrip, out long other) ||
                    !record.TryGetProperty("landed", out var fish) || fish.ValueKind != JsonValueKind.Array ||
                    fish.GetArrayLength() != SpeciesCount ||
                    fish.EnumerateArray().Any(n => !Integer(n, 0, CastsPerTrip, out _)))
                    throw InvalidRow(row);

                int[] landed = fish.EnumerateArray().Select(n => (int)n.GetDouble()).ToArray();
                if (landed.Sum() + other > CastsPerTrip) throw InvalidRow(row);
                var group = ((int)year, protocol);
                if (!groups.TryGetValue(group, out var trips))
                    groups.Add(group, trips = []);
                trips.Add(new(seconds, depth, landed, (int)other));
            }
            return groups;
        }
    }

    private static InvalidDataException InvalidRow(int row) => new($"Invalid or duplicate trip at row {row}");

    private static bool Count(JsonElement record, string name, long min, long max, out long value)
    {
        value = 0;
        return record.TryGetProperty(name, out var field) && Integer(field, min, max, out value);
    }

    private static bool Integer(JsonElement field, long min, long max, out long value)
    {
        value = 0;
        if (field.ValueKind != JsonValueKind.Number || !field.TryGetDouble(out double number) ||
            number < min || number > max || number != Math.Truncate(number)) return false;
        value = (long)number;
        return true;
    }

    private static bool Number(JsonElement record, string name, out double value)
    {
        value = 0;
        return record.TryGetProperty(name, out var field) && field.ValueKind == JsonValueKind.Number &&
            field.TryGetDouble(out value) && double.IsFinite(value);
    }
}
