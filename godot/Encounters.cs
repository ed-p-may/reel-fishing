using System;
using System.IO;
using static System.Math;

internal enum Encounter { None, Snapper, Eagle, Bears, Beaver, Moose, Otter, Duck, Sasquatch, Footprint, Humps, Shadow }

// Routes use Dock's along/side coordinates, in metres. Only the viewing
// direction is borrowed from the camera. A selected route stays in the world.
internal sealed class Encounters(Random random, string history)
{
    // One ticket for the group. A miss leaves the ordinary wildlife lottery intact.
    private readonly bool mystery = random.Next(20) == 19;
    private readonly bool ordinary = random.Next(7) == 0;
    private bool ended;
    private double delay = 12 + random.NextDouble() * 20;
    public Encounter Kind { get; private set; }
    public Dock Route { get; private set; }
    public bool Finished => ended || (!mystery && !ordinary);
    public bool OrdinaryVisit => ordinary && !mystery;

    public void End()
    {
        if (Kind != Encounter.None) ended = true;
        Kind = Encounter.None;
    }

    public static readonly Dock Crossing = new(-354, 826, 7 * PI / 6);
    public static readonly Dock Shelf = new(-452, -36, PI / 2);

    // Local +Z points aft. During stance the foot travels back at ground speed.
    internal static (float Aft, float Lift) Stride(int foot, float cycles, float length)
    {
        float phase = (cycles + (foot % 2) * .5f + (foot < 2 ? .75f : 0)) % 1;
        const float stance = .62f;
        if (phase < stance) return ((phase - stance / 2) * length, 0);
        float u = (phase - stance) / (1 - stance);
        return (stance * length * (.5f - u * u * (3 - 2 * u)), MathF.Sin(MathF.PI * u));
    }

    private static bool AwayFromHulls(Rowboat fleet, double x, double z)
    {
        foreach (var hull in fleet.Fleet)
        {
            double dx = x - hull.X, dz = z - hull.Z;
            double s = Sin(hull.Yaw), c = Cos(hull.Yaw);
            if (Abs(dx * s - dz * c) < hull.Spec.Length / 2 + .25 &&
                Abs(dx * c + dz * s) < hull.Spec.Beam / 2 + .23) return false;
        }
        return true;
    }

    private static bool Clear(Lake lake, Rowboat fleet, Dock path, int length, double depth, bool traffic)
    {
        for (int i = 0; i <= length * 2; i++)
        {
            var (x, z) = path.Offset(i * .5);
            if (lake.Height(x, z) > -depth || lake.OnDock(x, z) || WaterMaps.InSwimArea(x, z)) return false;
            if (!AwayFromHulls(fleet, x, z)) return false;
            if (traffic)
                foreach (var loop in Traffic.Routes)
                    if (Abs(double.Hypot((x - loop.X) / loop.A, (z - loop.Z) / loop.B) - 1) * Min(loop.A, loop.B) < 7)
                        return false;
        }
        return true;
    }

    public static bool FreeEnd(Dock path, Walker player, Rowboat boat)
    {
        if (boat.Transferring || double.Hypot(path.X - player.X, path.Z - player.Z) < 3) return false;
        for (int i = 0; i <= 4; i++)
        {
            var (x, z) = path.Offset(i * .4, .36);
            if (!AwayFromHulls(boat, x, z)) return false;
        }
        return true;
    }

    public static bool Reach(double distance, double height, bool idle, bool transferring, bool boarding, bool click) =>
        distance <= 1.95 && height < 1.45 && idle && !transferring && (!boarding || click);

    public void Tick(double dt, Lake lake, WaterMaps maps, Walker p, Rowboat boat, double yaw,
        int month, double sun, WeatherState weather, long now, bool underwater, bool contours = false)
    {
        if (Finished || Kind != Encounter.None || dt <= 0 || (delay -= dt) > 0) return;
        delay = 4;
        if (mystery)
        {
            if (!underwater && !contours && !p.Swim.Swimming && !boat.Transferring && sun > .035 &&
                !weather.Rain && !weather.Snow && month is >= 4 and <= 11)
                Mystery(lake, p, boat, yaw, weather, now);
            return;
        }
        if (sun < .07 || weather.Fog || weather.Snow || weather.Rain || weather.Wind > 14 ||
            boat.Transferring || boat.Speed > .1 || p.Pace > .2) return;
        var look = new Dock(p.X, p.Z, yaw);
        double side = random.Next(2) == 0 ? -1 : 1;
        Dock Across(double ahead, double offset)
        {
            var (x, z) = look.Offset(ahead, -offset * side);
            return new(x, z, yaw + side * PI / 2);
        }
        bool Seen(Dock path, double along, double near, double far)
        {
            var (x, z) = path.Offset(along);
            x -= p.X; z -= p.Z;
            double d = double.Hypot(x, z);
            return d > near && d < far && x * Sin(yaw) - z * Cos(yaw) > .76 * d;
        }
        bool summer = month is >= 5 and <= 10;
        if (underwater)
        {
            var walk = Across(4, 1.5);
            if (!p.Swim.Swimming || !Clear(lake, boat, walk, 5, .85, false)) return;
            double last = lake.Height(walk.X, walk.Z);
            for (int i = 1; i <= 10; i++)
            {
                var (x, z) = walk.Offset(i * .5);
                double bed = lake.Height(x, z);
                if (bed < -4 || Abs(bed - last) > .15 || (i == 10 && maps.Plants(x, z, month) < .23)) return;
                last = bed;
            }
            Begin(Encounter.Snapper, walk, now);
            return;
        }
        if (p.Swim.Swimming) return;
        if (summer && Seen(Crossing, 24, 12, 78))
        {
            for (int i = 0; i <= 49; i++)
            {
                var (x, z) = Crossing.Offset(i);
                if (double.Hypot(x - p.X, z - p.Z) < 8 || !AwayFromHulls(boat, x, z)) return;
            }
            Begin(Encounter.Bears, Crossing, now);
            return;
        }
        var feeding = Shelf.Offset(12);
        if (summer && Seen(Shelf, 12, 15, 65) && maps.Plants(feeding.X, feeding.Z, month) > .16)
        {
            Begin(Encounter.Moose, Shelf, now);
            return;
        }
        if (summer && sun > .23 && weather.Cloud < .65)
            foreach (var dock in lake.Docks)
            {
                var (x, z) = dock.Offset(11, -.54);
                var end = new Dock(x, z, dock.Yaw);
                if (!Seen(end, 0, 4, 24) || !FreeEnd(end, p, boat)) continue;
                var (a, b) = end.Offset(.1);
                if (lake.Height(x, z) < -.45 && Clear(lake, boat, new Dock(a, b, end.Yaw), 2, .4, false))
                {
                    Begin(Encounter.Otter, end, now);
                    return;
                }
            }
        var pass = Across(7, 6);
        if (boat.Aboard && boat.Speed < .025 && Abs(boat.Turn) < .025 && weather.Wind < 7 && lake.Depth(pass.X, pass.Z) < 16 &&
            Clear(lake, boat, pass, 12, .6, true))
        {
            Begin(Encounter.Beaver, pass, now);
            return;
        }
        var drift = Across(1.58, 3);
        if (boat.Aboard)
        {
            var (x, z) = new Dock(boat.X, boat.Z, boat.Yaw).Offset(3, side * (boat.Spec.Beam / 2 + .44));
            drift = new(x, z, boat.Yaw + PI);
        }
        var flight = Across(21, 15);
        bool duck = Clear(lake, boat, drift, 6, .09, false);
        if (duck && random.Next(2) == 0)
            Begin(Encounter.Duck, drift, now);
        else if (Clear(lake, boat, flight, 30, 1.5, true))
            Begin(Encounter.Eagle, flight, now);
        else if (duck) Begin(Encounter.Duck, drift, now);
    }

    // The last stride disappears behind
    // the near evergreen at (-439.66, -209.75). Local +X faces open water.
    internal static readonly Dock Hemlocks = new(-440.45, -207.85, 0);

    private void Mystery(Lake lake, Walker p, Rowboat boat, double yaw, WeatherState weather, long now)
    {
        double dx = p.X - Hemlocks.X, dz = p.Z - Hemlocks.Z;
        double distance = double.Hypot(dx, dz);
        if (distance is > 32 and < 91 && dx > .88 * distance &&
            -dx * Sin(yaw) + dz * Cos(yaw) > .94 * distance && !weather.Fog)
        {
            Kind = Encounter.Sasquatch;
            Route = Hemlocks;
            return;
        }
        if (!boat.Aboard && p.Pace < .3)
        {
            var ahead = new Dock(p.X, p.Z, yaw);
            for (double i = 4; i <= 12; i += .5)
            {
                var (x, z) = ahead.Offset(i);
                if (lake.Grade(x, z) is > .36 and < .57 && lake.Forest(x, z) > .35 &&
                    !lake.OnDock(x, z) && lake.Height(x, z) > 0)
                {
                    Kind = Encounter.Footprint;
                    Route = new(x, z, yaw);
                    return;
                }
            }
        }
        if (weather.Wind <= 4 && Solar.LakeTime(DateTimeOffset.FromUnixTimeSeconds(now)).Hour < 11)
        {
            for (int ahead = 26; ahead <= 62; ahead += 9)
            {
                var (x, z) = new Dock(p.X, p.Z, yaw).Offset(ahead, -9);
                var path = new Dock(x, z, yaw + PI / 2);
                if (!Clear(lake, boat, path, 18, 4, true)) continue;
                Kind = Encounter.Humps;
                Route = path;
                return;
            }
        }
        if (!boat.Aboard || boat.Speed > .38 || Abs(boat.Turn) > .12 || weather.Wind > 10) return;
        var centre = new Dock(boat.X, boat.Z, boat.Yaw);
        for (int i = -12; i <= 12; i++)
            for (int offset = -1; offset <= 2; offset++)
            {
                var (x, z) = centre.Offset(offset, i);
                if (lake.Height(x, z) > -5 || lake.OnDock(x, z)) return;
            }
        var start = centre.Offset(.85, -8);
        Route = new(start.X, start.Z, boat.Yaw + PI / 2);
        Kind = Encounter.Shadow;
    }

    private void Begin(Encounter kind, Dock route, long now)
    {
        try
        {
            if (File.Exists(history) && File.ReadAllText(history).Split(' ') is [var name, var stamp] &&
                name == kind.ToString() && long.TryParse(stamp, out long last) && now - last is >= 0 and < 172800)
            {
                ended = true;
                return;
            }
            File.WriteAllText(history, $"{kind} {now}");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        Kind = kind;
        Route = route;
    }
}
