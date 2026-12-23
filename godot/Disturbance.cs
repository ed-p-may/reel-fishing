using System;
using System.Collections.Generic;
using static System.Math;
using static Ecology;

// Lincoln's body in the water, in metres. Top and Bottom are distances below the surface.
public readonly record struct Intruder(
    double X, double Z, double Heading, double HalfLength, double Top, double Bottom, double Speed)
{
    // Closest point along the body, so a swimmer's hands and feet count as much as his chest.
    internal (double X, double Z) Closest(double x, double z)
    {
        double east = Sin(Heading), south = -Cos(Heading);
        double along = Clamp((x - X) * east + (z - Z) * south, -HalfLength, HalfLength);
        return (X + east * along, Z + south * along);
    }

    internal double Distance(double x, double z, double depth)
    {
        var (cx, cz) = Closest(x, z);
        double above = Max(0, Max(Top - depth, depth - Bottom));
        return Sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz) + above * above);
    }
}

// One frightened fish. It bursts away, stays wary where it stopped, then rejoins its route.
// Distances and times are gameplay estimates. No local study measured them.
internal sealed class Alarm
{
    // Distance in metres that alarms each species when Lincoln swims at an ordinary pace.
    private static readonly double[] Flight = [1.5, 1.25, .85, 1.3, 1.25, 1.1];
    internal static readonly double[] Run = [9, 5.5, 6, 5, 5, 3.6];
    // Body lengths per second at the start of the burst.
    internal static readonly double[] Burst = [7, 8, 8, 5, 8, 10];
    private static readonly double[] Settle = [70, 45, 60, 55, 50, 30];
    internal const double TurnRate = 12, Longest = 4; // radians per second, seconds
    internal const double Shallowest = 1.3; // feet of water a fleeing fish will cross
    internal const double Again = 1; // seconds before a cornered fish tries another way
    private const double OrdinaryPace = 1.1;

    internal double Began, Until, Heading, Length, Left, Speed, Level;
    // How far the fish ended up from its route.
    internal double AwayX, AwayZ;

    internal bool Bursting(double time) => time >= Began && Left > 0 && time < Began + Longest;

    // A still diver can come about twice as close as a swimming one.
    internal static double Reach(int id, bool nest, double speed) =>
        Flight[id] * (nest ? .7 : 1) * (.5 + .5 * Min(2, speed / OrdinaryPace));

    // A guarding male circles straight back to his nest.
    internal static double Wait(int id, bool nest, double draw) => (nest ? 5 : Settle[id]) * (.7 + .6 * draw);
}

public sealed partial class Population
{
    private readonly Dictionary<int, Alarm> alarms = [];

    // Call before Advance while Lincoln is in the water. A frightened fish ignores lures until it settles.
    public void Disturb(Intruder body)
    {
        foreach (var fish in near)
        {
            if (Abs(fish.X - body.X) > 6 || Abs(fish.Z - body.Z) > 6) continue;
            double reach = Alarm.Reach(fish.Id, fish.Nest, body.Speed);
            double distance = body.Distance(fish.X, fish.Z, fish.Depth * .3048);
            if (alarms.TryGetValue(fish.Key, out var alarm))
            {
                // Stay wary while he lingers. Bolt again if he follows.
                if (distance < 2 * reach) alarm.Until = Max(alarm.Until, time + (fish.Nest ? 2 : 15));
                if (distance >= reach || time < alarm.Began + Alarm.Again || alarm.Bursting(time)) continue;
            }
            else if (distance >= reach) continue;
            var (x, z) = body.Closest(fish.X, fish.Z);
            double heading = double.Hypot(fish.X - x, fish.Z - z) > .05 ? Atan2(fish.Z - z, fish.X - x) : fish.Yaw;
            bool below = fish.Depth * .3048 >= (body.Top + body.Bottom) / 2;
            if (fish.Nest)
            {
                Startle(fish, heading, below, 0);
                continue;
            }
            foreach (var mate in fish.School.Fish)
            {
                double apart = double.Hypot(mate.X - fish.X, mate.Z - fish.Z);
                if (mate.Seen != time || apart > 9) continue;
                if (mate != fish && alarms.TryGetValue(mate.Key, out var other) && (time < other.Began + Alarm.Again || other.Bursting(time))) continue;
                Startle(mate, heading, below, apart * .05);
            }
        }
    }

    private void Startle(Resident fish, double heading, bool below, double delay)
    {
        int id = fish.Id;
        var s = profiles[id];
        var draw = new RandomDraw(unchecked((uint)fish.Key * 2654435761u ^ (uint)(long)(time * 60)));
        double cold = id == 0 ? TroutCold(fish.Water.Temp) : s.Cold;
        double length = (fish.Nest ? 1.6 : Alarm.Run[id]) * (1 - .5 * cold) * (.8 + .4 * draw.Next());
        double jitter = (draw.Next() - .5) * .4, best = double.NegativeInfinity, clear = 0, course = heading;
        // Turn from the bank. Weed fish prefer a line into cover.
        double shelter = id is 2 or 5 ? .9 : id == 3 ? .4 : 0;
        foreach (double turn in (ReadOnlySpan<double>)[0, .5, -.5, 1, -1, 1.5, -1.5])
        {
            double way = heading + jitter + turn, open = 0;
            for (double d = .25; d <= length && lake.Depth(fish.X + d * Cos(way), fish.Z + d * Sin(way)) > Alarm.Shallowest; d += .25) open = d;
            double score = 2 * open / length + Cos(turn) + shelter *
                Column.Plants(fish.X + open * Cos(way), fish.Z + open * Sin(way), s.State.Month);
            if (score > best) (best, clear, course) = (score, open, way);
        }
        alarms[fish.Key] = new()
        {
            Began = time + delay, Until = time + delay + Alarm.Wait(id, fish.Nest, draw.Next()),
            Heading = course, Length = Max(.1, clear), Left = clear,
            Speed = Alarm.Burst[id] * fish.Length * .0254 * (1 - .45 * cold), Level = fish.Depth + (below ? 1.5 : -1.5),
        };
        inspections.Remove(fish.Key);
    }
}
