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

    internal readonly record struct Flight(VisitorPose Body, float Stroke, float Wrist, float Sweep, float Heave);

    public static VisitorPose Goose(int index, double time) => GooseFlight(index, time).Body;

    internal static Flight GooseFlight(int index, double time)
    {
        // Two staggered files behind the leader. Offset the ellipse as well
        // as the time along it so the formation turns with the flight path.
        int rank = (index + 1) / 2;
        int side = index % 2 == 0 ? 1 : -1;
        double offset = side * rank * 2.55;
        double a = 70 + offset, b = 54 + offset;
        const double rate = .20;
        double angle = time * rate - rank * (side > 0 ? .086 : .087);
        double dx = -a * Sin(angle), dz = b * Cos(angle);
        double speed = rate * double.Hypot(dx, dz);
        // Show only a shallow body roll as the flock steers through the turn.
        double bank = -.18 * Atan(rate * rate * rate * a * b / (9.81 * speed));

        // Around 3.8 beats/s, easing into a short glide every few seconds.
        // Keep the clock running through the glide so neighbours drift apart.
        double phase = Tau * (3.8 + .074 * Sin(2.7 * index)) * time + 2.35 * index + .22 * Sin(1.6 * time + index);
        double rest = Clamp((Cos(time * 1.13 + index * .87 + 1.1) - .82) / .17, 0, 1);
        double power = 1 - rest * rest * (3 - 2 * rest);
        double beat = Cos(phase), recovery = Max(0, -Sin(phase));
        double stroke = .07 + power * (.07 + .56 * beat);
        double wrist = -.09 + power * (.21 * Sin(phase) - .59 * recovery * recovery);
        double sweep = .05 + power * .42 * recovery * recovery;
        double heave = -.022 * power * beat;
        double height = 14.14 + .24 * rank + .21 * Sin(angle * 2 + index * 1.3) + heave;
        var body = new VisitorPose(-382 + a * Cos(angle), height, -687 + b * Sin(angle), Atan2(-dx, -dz), bank);
        return new(body, (float)stroke, (float)wrist, (float)sweep, (float)heave);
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
