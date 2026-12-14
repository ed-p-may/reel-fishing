using System;
using System.Collections.Generic;
using System.IO;
using static System.Math;

public sealed record BoatSpec(string Kind, string Name, string Drive, double Speed, double Boost,
    double Turn, double Draft, double Beam, double Length, double Deck, bool Seated = false,
    bool Adjustable = false, double SeatRise = 0);

public sealed class Boat
{
    internal const double BerthAlong = 8, BerthOffset = 2.7;

    public BoatSpec Spec { get; }
    public Dock Dock { get; }
    public int Side { get; }
    public double X { get; internal set; }
    public double Z { get; internal set; }
    public double Yaw { get; internal set; }
    public bool Moored { get; internal set; } = true;
    public bool Seated { get; internal set; }

    internal Boat(BoatSpec spec, Dock dock, int side)
    {
        Spec = spec;
        Dock = dock;
        Side = side;
        (X, Z) = dock.Offset(BerthAlong, side * BerthOffset);
        Yaw = dock.Yaw;
        Seated = spec.Seated;
    }
}

internal static class FleetNavigation
{
    private const double LaunchDistance = 32, SweepStep = .2;
    private static readonly double[] HullStations = [-.36, 0, .36];
    private static readonly double[] HullSides = [-.46, .46];
    private static readonly BoatSpec Row = new("Row", "Rowboat", "Oars", 2.65, 3.6, 1.32, .55, 1.5, 4.28, .41, true);
    // Deep-draft and wide boats get first pick, as in the browser fleet.
    private static readonly (BoatSpec Spec, int Count)[] Allocation =
    [
        (new("Dual", "Fish / ski", "Outboard · Shift for speed", 6.8, 18.5, .96, 1.48, 2.36, 5.82, .514, true, true, .427), 1),
        (new("Bass", "Bass boat", "Electric trolling motor", 2.15, 3.45, 1.08, 1.25, 2.09, 5.38, .485), 4),
        (new("Pontoon", "Pontoon", "Low-speed motor", 1.9, 3.05, .69, 1.2, 2.49, 6.6, .566), 3),
        (new("Utility", "Motor rowboat", "Oars · Shift for outboard", 2.85, 10.2, 1.18, .95, 1.51, 4.24, .41, true), 6),
        (Row, 5),
        (new("Canoe", "Canoe", "Single paddle", 2.75, 4.25, 1.48, .43, .93, 4.48, .41, true), 6),
        (new("Kayak", "Kayak", "Double paddle", 3.12, 4.9, 1.93, .30, .845, 3.32, .35, true), 7),
    ];

    public static Boat[] Place(Lake lake, int? seed)
    {
        var random = seed.HasValue ? new Random(seed.Value) : Random.Shared;
        var start = lake.Docks[0];
        var sites = new (Dock Dock, int Side, bool Taken)[lake.Docks.Length - 1];
        for (int i = 0; i < sites.Length; i++)
            sites[i] = (lake.Docks[i + 1], random.Next(2) == 0 ? -1 : 1, false);
        random.Shuffle(sites);
        var fleet = new List<Boat> { new(Row, start, 1) };
        foreach (var (spec, count) in Allocation)
        {
            int left = count;
            for (int i = 0; i < sites.Length && left > 0; i++)
            {
                var (dock, side, taken) = sites[i];
                if (taken || (spec.Kind == "Dual" && double.Hypot(dock.X - start.X, dock.Z - start.Z) < 580))
                    continue;
                // A site's other side may still be usable at this draft.
                var candidate = new Boat(spec, dock, side);
                if (!ClearLaunch(lake, fleet, candidate))
                {
                    candidate = new Boat(spec, dock, -side);
                    if (!ClearLaunch(lake, fleet, candidate)) continue;
                }
                fleet.Add(candidate);
                sites[i].Taken = true;
                left--;
            }
            if (left > 0)
                throw new InvalidDataException($"Missing {left} navigable berth(s) for {spec.Name}.");
        }
        return fleet.ToArray();
    }

    private static bool ClearLaunch(Lake lake, List<Boat> fleet, Boat candidate)
    {
        int steps = (int)Ceiling(LaunchDistance / SweepStep);
        for (int step = 0; step <= steps; step++)
        {
            var (x, z) = candidate.Dock.Offset(Boat.BerthAlong + LaunchDistance * step / steps,
                candidate.Side * Boat.BerthOffset);
            if (!CanSail(lake, fleet, candidate, x, z, candidate.Yaw, 7)) return false;
        }
        foreach (var other in fleet)
        {
            // Reserve the previous boats' access too.
            if (double.Hypot(other.X - candidate.X, other.Z - candidate.Z) > LaunchDistance + 8)
                continue;
            for (int step = 1; step <= steps; step++)
            {
                var (x, z) = other.Dock.Offset(Boat.BerthAlong + LaunchDistance * step / steps,
                    other.Side * Boat.BerthOffset);
                if (Overlaps(other.Spec, x, z, other.Yaw, candidate)) return false;
            }
        }
        return true;
    }

    internal static (double X, double Z) Offset(double x, double z, double yaw, double along, double side = 0) =>
        (x + Sin(yaw) * along + Cos(yaw) * side, z - Cos(yaw) * along + Sin(yaw) * side);

    internal static bool CanSail(Lake lake, IReadOnlyList<Boat> fleet, Boat boat, double x, double z, double yaw, int month)
    {
        bool summer = month is >= 6 and <= 8;
        bool Blocked(double a, double b) => lake.OnDock(a, b) || (summer && WaterMaps.InSwimArea(a, b));

        var spec = boat.Spec;
        if (Abs(x) > 1380 || Abs(z) > 1390 || lake.Depth(x, z) < spec.Draft || Blocked(x, z)) return false;
        foreach (double station in HullStations)
        foreach (double side in HullSides)
        {
            var p = Offset(x, z, yaw, station * spec.Length, side * spec.Beam);
            if (lake.Depth(p.X, p.Z) == 0 || Blocked(p.X, p.Z)) return false;
        }
        for (int i = 0; i < fleet.Count; i++)
        {
            var other = fleet[i];
            if (other != boat && Overlaps(spec, x, z, yaw, other)) return false;
        }
        return true;
    }

    private static bool Overlaps(BoatSpec spec, double x, double z, double yaw, Boat other)
    {
        double dx = x - other.X, dz = z - other.Z;
        if (Abs(dx) > 8 || Abs(dz) > 8) return false;
        double c = Abs(Cos(yaw - other.Yaw)), s = Abs(Sin(yaw - other.Yaw));
        return !Separated(yaw, spec, other.Spec) && !Separated(other.Yaw, other.Spec, spec);

        bool Separated(double angle, BoatSpec first, BoatSpec second)
        {
            double across = Abs(dx * Cos(angle) + dz * Sin(angle));
            double along = Abs(dx * Sin(angle) - dz * Cos(angle));
            return 2 * across >= first.Beam + second.Beam * c + second.Length * s ||
                2 * along >= first.Length + second.Length * c + second.Beam * s;
        }
    }
}
