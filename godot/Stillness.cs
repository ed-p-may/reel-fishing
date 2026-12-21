using System;
using static System.Math;

internal enum Guest { None, Monarch, Raccoon, Otter, Minnow, Chickadee, Dragonfly, Turtle }

// One lottery per outing, independent of the weather, wildlife and fishing RNGs.
// A quiet spell can be interrupted without rerolling the outing.
internal sealed class Stillness
{
    private readonly Random random;
    private readonly double wait;
    private bool spent;
    private double quiet, yaw, x, z, away;
    private CastState previous;
    public Guest Kind { get; private set; }
    public bool Finished => spent && Kind == Guest.None;
    public float Age { get; private set; }
    public float Exit { get; private set; }
    public float OtterEscape { get; private set; }
    public int Side { get; private set; }
    public double ShoreYaw { get; private set; }
    public const double RampX = .62, RampTop = 10.996, RampRun = 1.28, Deck = .515, Drop = .67;

    public Stillness(Random random)
    {
        this.random = random;
        spent = random.Next(3) != 0;
        wait = 10 + random.NextDouble() * 6;
    }

    public void Interrupt()
    {
        quiet = away = 0;
        Kind = Guest.None;
    }

    public void Tick(float dt, Lake lake, WaterMaps maps, Walker player, Rowboat boat, Casting cast,
        int month, double sun, WeatherState weather, bool cap, bool rod, bool input)
    {
        if (dt <= 0 || Finished) return;
        double range = double.Hypot(player.X - boat.X, player.Z - boat.Z);
        away = !boat.Aboard && !boat.Moored && !boat.Transferring && range > 6 ? away + dt : 0;
        bool still = !input && !boat.Transferring && player.Swim.Effort < .03 && player.Pace < .03 &&
            boat.Speed < .025 && !cast.Reel && cast.State is CastState.Idle or CastState.Fish;
        if (!still || previous != cast.State || Abs(player.Yaw - yaw) > .025 ||
            double.Hypot(player.X - x, player.Z - z) > .04)
        {
            quiet = 0;
            x = player.X;
            z = player.Z;
            yaw = player.Yaw;
            previous = cast.State;
        }
        if (still) quiet += dt;
        if (Kind == Guest.None && quiet < wait) return;
        bool dry = !weather.Rain && !weather.Snow && !weather.Fog;
        bool warm = month is >= 5 and <= 9 && weather.Temp >= 63;
        bool sunny = warm && sun > .24 && weather.Cloud < .65;
        bool butterfly = sunny && cap && !boat.Aboard && player.Swim.Water == 0 && weather.Wind < 10;
        bool dragonfly = warm && rod && weather.Wind < 6 && sun > .12;
        if (Kind != Guest.None)
        {
            float duration = Kind switch { Guest.Turtle => 12, Guest.Raccoon => 10, Guest.Otter => 5, _ => 7 };
            // Looking back from the bank is safe until Lincoln comes close.
            bool startled = !dry || Age >= duration || (Kind != Guest.Raccoon && quiet <= dt) || Kind switch
            {
                Guest.Monarch => !butterfly,
                Guest.Dragonfly => !dragonfly,
                Guest.Raccoon => range < 6 || boat.Transferring || boat.Aboard || cast.State != CastState.Idle,
                _ => false
            };
            if (startled || Exit > 0) Exit += dt;
            else Age += dt;
            // The paddler can accelerate even after an unhurried dive has begun.
            if (Kind == Guest.Otter && Exit > 0 && (boat.Speed >= .025 || OtterEscape > 0))
                OtterEscape += dt;
            if (Exit >= DepartureSeconds) Kind = Guest.None;
            return;
        }

        // Probe geography only after settling. Give the location-specific
        // visitors a chance even when the cap and rod are both available.
        quiet -= 2;
        if (!dry) return;
        var dock = lake.Docks[0];
        var end = dock.Offset(RampTop, RampX);
        double distance = double.Hypot(player.X - end.X, player.Z - end.Z);
        if (player.Swim.Swimming)
        {
            if (sunny && distance is > 4 and < 9 && ClearRamp(dock, boat)) Kind = Guest.Turtle;
            else return;
        }
        else if (boat.Aboard)
        {
            if (cast.State == CastState.Idle && sun > .025 && boat.Spec.Kind == "Kayak")
            {
                Side = random.Next(2) == 0 ? 1 : -1;
                if (!OtterWater(lake, boat, Side)) Side = -Side;
                if (OtterWater(lake, boat, Side)) Kind = Guest.Otter;
            }
            if (cast.State == CastState.Idle && sun > .08 && boat.Spec.Kind == "Row" && Trees(lake, boat))
            {
                Side = boat.BesidePier(1) ? -1 : 1;
                if (!boat.BesidePier(Side)) Kind = Guest.Chickadee;
            }
        }
        else if (player.Swim.Water > 0)
        {
            if (sun > .14 && weather.Wind < 9 && Shallows(lake, maps, player, month)) Kind = Guest.Minnow;
        }
        else if (sun is > -.065 and < .10 && away >= 12 && range is > 6 and < 18 &&
            cast.State == CastState.Idle && !lake.OnDock(player.X, player.Z) && Bank(lake, player, boat))
            Kind = Guest.Raccoon;
        else if (sunny && distance is > 2 and < 9 && dock.Contains(player.X, player.Z) && ClearRamp(dock, boat)
            && (!(butterfly || dragonfly) || random.Next(3) == 0)) Kind = Guest.Turtle;

        if (Kind == Guest.None)
        {
            if (butterfly && (!dragonfly || random.Next(2) == 0)) Kind = Guest.Monarch;
            else if (dragonfly) Kind = Guest.Dragonfly;
        }
        if (Kind == Guest.None) return;
        spent = true;
        Age = Exit = 0;
    }

    public float DepartureSeconds => Kind switch
    {
        Guest.Turtle => 4.4f,
        Guest.Raccoon => 2.4f,
        Guest.Minnow => MinnowMotion.Departure,
        Guest.Monarch => MonarchMotion.Departure,
        Guest.Dragonfly => DragonflyMotion.Departure,
        Guest.Otter => KayakOtterMotion.Duration,
        _ => 1.45f
    };

    // A boat can be left across the approach even though its regular
    // berth is beside the dock. Keep the full slide and swim path clear.
    private static bool ClearRamp(Dock dock, Rowboat boat)
    {
        for (int along = 11; along <= 17; along++)
        {
            var p = dock.Offset(along, RampX);
            foreach (var hull in boat.Fleet)
                if (double.Hypot(hull.X - p.X, hull.Z - p.Z) < hull.Spec.Length * .55) return false;
        }
        return true;
    }

    private static bool Shallows(Lake lake, WaterMaps maps, Walker player, int month)
    {
        double x = player.X, z = player.Z;
        if (player.Swim.Water is < .15 or > .47 || maps.Turbidity(x, z, month) > .25) return false;
        for (int i = 0; i < 12; i++)
        {
            var (s, c) = SinCos(i * Tau / 12);
            if (lake.Grade(x + s, z + c) > -.09 || lake.OnDock(x + s, z + c)) return false;
        }
        return true;
    }

    private static bool OtterWater(Lake lake, Rowboat boat, int side)
    {
        // Reserve the full swimmer, including the trailing tail and the forward dive.
        // Include the tail sweep, drift and the half-step between samples.
        const double margin = .95;
        double along = KayakOtterMotion.Bow, across = KayakOtterMotion.Side;
        for (int i = -1; i <= 2; i++)
        {
            double factor = 1 + i * .64 / double.Hypot(along, across);
            var p = FleetNavigation.Offset(boat.X, boat.Z, boat.Yaw, along * factor, side * across * factor);
            if (lake.Height(p.X, p.Z) > -1.25) return false;
            foreach (var dock in lake.Docks)
                if (dock.Contains(p.X, p.Z, margin)) return false;
            foreach (var other in boat.Fleet)
                if (other != boat.Current && double.Hypot(other.X - p.X, other.Z - p.Z) < other.Spec.Length * .55 + margin) return false;
        }
        return true;
    }

    private bool Trees(Lake lake, Rowboat boat)
    {
        for (int radius = 8; radius <= 56; radius += 8)
            for (int i = 0; i < 24; i++)
            {
                double angle = i * Tau / 24;
                var p = FleetNavigation.Offset(boat.X, boat.Z, angle, radius);
                if (lake.Height(p.X, p.Z) <= .35 || lake.Forest(p.X, p.Z) < .34 || Shore.Clearing(p.X, p.Z)) continue;
                ShoreYaw = angle;
                return true;
            }
        return false;
    }

    // The low wooden transom is 2.12 m aft. Reject steep or obstructed
    // approaches and make sure there's a continuous way back into cover.
    private static bool Bank(Lake lake, Walker player, Rowboat boat)
    {
        if (boat.Spec.Kind != "Row") return false;
        var foot = FleetNavigation.Offset(boat.X, boat.Z, boat.Yaw, -2.45);
        if (lake.Grade(foot.X, foot.Z) is < 0 or > .14 || lake.Height(foot.X, foot.Z) < 0) return false;
        for (int i = 0; i <= 10; i++)
        {
            double t = i * .1;
            double x = foot.X + (player.X - foot.X) * t, z = foot.Z + (player.Z - foot.Z) * t;
            if (player.Blocked(x, z) || lake.Grade(x, z) > .55 + t * (player.Feet + .8)) return false;
            var q = FleetNavigation.Offset(foot.X, foot.Z, boat.Yaw, -4 * t);
            if (player.Blocked(q.X, q.Z) || lake.OnDock(q.X, q.Z) || lake.Height(q.X, q.Z) < 0) return false;
        }
        var end = FleetNavigation.Offset(foot.X, foot.Z, boat.Yaw, -4);
        return lake.Forest(end.X, end.Z) > .3;
    }
}
