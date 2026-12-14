using System;
using static System.Math;

[Flags]
public enum VisitorCraft { None = 0, Angler = 1, Kayak = 2, Cruiser = 4, Board = 8 }

public readonly record struct VisitorConditions(VisitorCraft Boats, bool Summer, bool Bathing, bool Geese);
public readonly record struct VisitorPose(double X, double Y, double Z, double Yaw, double Roll = 0);
public readonly record struct BoatVisitor(VisitorCraft Kind, VisitorPose Pose);

public sealed class Traffic(int? seed = null)
{
    internal readonly record struct Route(double X, double Z, double A, double B)
    {
        public VisitorPose At(double angle, double y) =>
            new(X + A * Cos(angle), y, Z + B * Sin(angle), Atan2(A * Sin(angle), -B * Cos(angle)));

        public double Tangent(double angle) => double.Hypot(A * Sin(angle), B * Cos(angle));
    }

    internal static readonly Route[] Routes =
    [
        new(-200, -536, 225, 145), new(-80, 115, 153, 545), new(-191, 681, 121, 129),
        new(319, -301, 162, 165), new(-222, -460, 212, 245)
    ];
    private static readonly VisitorCraft[] Kinds =
        [VisitorCraft.Angler, VisitorCraft.Kayak, VisitorCraft.Cruiser, VisitorCraft.Board];
    private static readonly Dock Beach = new(55, 939, -.64);
    public const int FlockSize = 13;
    private readonly Random random = seed is int value ? new(value) : new();
    private VisitorCraft current;
    private Route route;
    private double angle, remaining;
    private double? wait;

    public static VisitorConditions Conditions(int month, double altitude, WeatherState weather)
    {
        bool summer = month is >= 6 and <= 8;
        bool clear = !weather.Rain && !weather.Snow && !weather.Fog;
        bool fair = altitude > .08 && clear && weather.Wind < 18 && weather.Temp.HasValue;
        var boats = VisitorCraft.None;
        if (fair && month is >= 4 and <= 11 && weather.Temp >= 43)
        {
            boats |= VisitorCraft.Angler;
            if (weather.Temp >= 57 && month is >= 5 and <= 10)
                boats |= VisitorCraft.Kayak | VisitorCraft.Cruiser;
            if (summer && weather.Temp >= 69 && weather.Wind < 11)
                boats |= VisitorCraft.Board;
        }

        return new(boats, summer, summer && fair && weather.Temp >= 72 && weather.Wind < 13,
            clear && altitude > -.025);
    }

    public static (double X, double Z) BuoyPoint(double along, double side) => Beach.Offset(along, side);

    public static VisitorPose Bather(int index, double time)
    {
        double phase = time * .18 + index * 2.25;
        var (x, z) = BuoyPoint(12 + index * 6, 6 * Sin(phase));
        return new(x, .016 * Sin(time * 4 + index), z, -.64 + PI / 2 * Tanh(6 * Cos(phase)));
    }

    public static VisitorPose Goose(int index, double time)
    {
        const double launchX = -480, launchZ = -745;
        double phase = time * .029 + index * .033;
        return new(launchX + 98 + 70 * Cos(phase), 14 + index % 4 * 1.1 + .12 * Sin(2 * time + index),
            launchZ + 58 + 54 * Sin(phase) + index * 2, Atan2(70 * Sin(phase), -54 * Cos(phase)),
            .097 * Sin(phase));
    }

    public BoatVisitor? Tick(VisitorConditions conditions, double dt, double time,
        double viewerX, double viewerY, double viewerZ)
    {
        wait ??= 12 + random.NextDouble() * 48;
        if (current != VisitorCraft.None)
        {
            var pose = route.At(angle, .023 * Sin(time * 2));
            double speed = current switch {
                VisitorCraft.Angler => 1.1, VisitorCraft.Kayak => 1.7, VisitorCraft.Cruiser => 5.8, _ => 1.05 };
            angle = (angle + dt * speed / route.Tangent(angle)) % Tau;
            remaining -= dt;
            double dx = pose.X - viewerX, dy = pose.Y - viewerY, dz = pose.Z - viewerZ;
            if ((conditions.Boats & current) != 0 && (remaining > 0 || dx * dx + dy * dy + dz * dz <= 125 * 125))
                return new(current, pose);
            current = VisitorCraft.None;
            wait = 50 + random.NextDouble() * 145;
            return null;
        }

        if (conditions.Boats == VisitorCraft.None || (wait -= dt) > 0)
            return null;

        Span<VisitorCraft> available = stackalloc VisitorCraft[Kinds.Length];
        int count = 0;
        foreach (var kind in Kinds)
            if ((conditions.Boats & kind) != 0) available[count++] = kind;
        var next = available[random.Next(count)];
        route = Routes[random.Next(Routes.Length)];
        angle = random.NextDouble() * Tau;
        var spawn = route.At(angle, 0);
        if (double.Hypot(spawn.X - viewerX, spawn.Z - viewerZ) < 120)
            return null;

        current = next;
        remaining = 100 + random.NextDouble() * 110;
        return new(current, spawn);
    }
}
