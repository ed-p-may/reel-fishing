using System;
using System.IO;
using static System.Math;

internal static class TrafficChecks
{
    public static void Run(Lake lake)
    {
        static void Check(bool pass, string message)
        {
            if (!pass) throw new InvalidDataException(message);
        }

        var warm = new WeatherState(null, 78, 5, null, 0, .2, false, false, false,
            "Clear", 0, null, [], [], [], 0, 0, "Fixture");
        const VisitorCraft all = VisitorCraft.Angler | VisitorCraft.Kayak | VisitorCraft.Cruiser | VisitorCraft.Board;
        var summer = Traffic.Conditions(7, .3, warm);
        Check(summer == new VisitorConditions(all, true, true, true), "Clear summer traffic and bathing");
        var cool = Traffic.Conditions(4, .3, warm with { Temp = 43 });
        Check(cool.Boats == VisitorCraft.Angler && !cool.Summer && !cool.Bathing, "April anglers");
        Check(Traffic.Conditions(12, .3, warm).Boats == VisitorCraft.None, "December boats");
        Check(Traffic.Conditions(7, .08, warm) == new VisitorConditions(VisitorCraft.None, true, false, true),
            "Daylight thresholds differ for boats and geese");
        Check(!Traffic.Conditions(7, -.025, warm).Geese, "Roost threshold");
        Check(Traffic.Conditions(7, .3, warm with { Wind = 11 }).Boats == (all & ~VisitorCraft.Board), "Board wind cutoff");
        Check(!Traffic.Conditions(7, .3, warm with { Wind = 13 }).Bathing, "Bathing wind cutoff");
        Check(Traffic.Conditions(7, .3, warm with { Wind = 18 }).Boats == VisitorCraft.None, "Boat wind cutoff");
        Check(!Traffic.Conditions(7, .3, warm with { Temp = null }).Bathing &&
            Traffic.Conditions(7, .3, warm with { Temp = null }).Boats == VisitorCraft.None, "Offline summer weather");
        foreach (var rough in new[] { warm with { Fog = true }, warm with { Rain = true }, warm with { Snow = true } })
            Check(Traffic.Conditions(7, .3, rough) == new VisitorConditions(VisitorCraft.None, true, false, false),
                "Fair weather required for visitors while markers remain");

        foreach (var route in Traffic.Routes)
        {
            for (int i = 0; i < 720; i++)
            {
                var p = route.At(i * Tau / 720, 0);
                Check(lake.Depth(p.X, p.Z) > 0 && !lake.OnDock(p.X, p.Z) && !WaterMaps.InSwimArea(p.X, p.Z),
                    $"Boat route crosses excluded surface at ({p.X:F1}, {p.Z:F1})");
            }
        }
        for (int i = 0; i < 3; i++)
        {
            for (double t = 0; t < 36; t += .5)
            {
                var swimmer = Traffic.Bather(i, t);
                Check(WaterMaps.InSwimArea(swimmer.X, swimmer.Z) && lake.Depth(swimmer.X, swimmer.Z) > 0,
                    "Bather remains in the marked swim area");
            }
        }
        for (int i = 0; i < Traffic.FlockSize; i++)
        {
            var bird = Traffic.Goose(i, 42);
            Check(bird.Y > 13 && bird.Y < 18 && Traffic.Goose(i, 43).X != bird.X, "Flock motion and flight height");
        }

        var traffic = new Traffic(234);
        double time = 0;
        BoatVisitor? Tick(VisitorConditions conditions, double x = 8000, double z = 0)
        {
            time += .08;
            return traffic.Tick(conditions, .08, time, x, 0, z);
        }

        var noCraft = summer with { Boats = VisitorCraft.None };
        for (int i = 0; i < 900; i++) Check(Tick(noCraft) is null, "Visitor spawned in poor conditions");

        BoatVisitor? active = null;
        double start = time;
        var onlyCruiser = summer with { Boats = VisitorCraft.Cruiser };
        while (active is null && time - start <= 61) active = Tick(onlyCruiser);
        Check(active?.Kind == VisitorCraft.Cruiser && time - start is >= 12 and <= 60.2, "Initial visitor wait uses eligible time");
        var initial = Tick(onlyCruiser).GetValueOrDefault().Pose;
        var next = Tick(onlyCruiser).GetValueOrDefault().Pose;
        Check(Abs(double.Hypot(next.X - initial.X, next.Z - initial.Z) / .08 - 5.8) < .05,
            "Cruiser follows the route at browser speed");
        for (int i = 0; i < 2800; i++)
        {
            var close = Tick(onlyCruiser, next.X, next.Z);
            Check(close is not null, "Expired craft despawned next to the viewer");
            next = close.GetValueOrDefault().Pose;
        }
        Check(Tick(onlyCruiser) is null, "Expired craft retires out of range");

        active = null;
        start = time;
        while (active is null && time - start <= 196) active = Tick(onlyCruiser);
        Check(active is not null && time - start is >= 50 and <= 195.2, "Visitor cooldown");
        Check(Tick(noCraft, active.GetValueOrDefault().Pose.X, active.GetValueOrDefault().Pose.Z) is null,
            "Weather changes remove even a nearby craft");
        Console.WriteLine("Visitor weather windows, lake routes, swim zone, flock and spawn lifecycle passed.");
    }
}
