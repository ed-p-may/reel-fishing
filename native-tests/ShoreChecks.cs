using System;
using System.IO;
using System.Linq;
using static System.Math;

internal static class ShoreChecks
{
    public static void Run(Lake lake, string directory)
    {
        using var reader = Shore.Open(File.ReadAllBytes(Path.Combine(directory, "shore.bin")));
        var shore = new Shore(reader, lake);
        StillnessChecks.Run(lake, shore);
        EncounterChecks.Run(lake);

        static void Check(bool passes, string message)
        {
            if (!passes) throw new InvalidDataException(message);
        }

        var camper = new Walker(lake, new Casting(lake), shore);
        var pier = lake.Docks[1];
        var entry = pier.Offset(-9, -9);
        camper.Ride(entry.X, entry.Z, camper.Floor(entry.X, entry.Z));
        camper.Yaw = pier.Yaw + PI;
        for (int i = 0; i < 360 && lake.BunkLocal(camper.X, camper.Z).Z < -.2; i++)
            camper.Tick(1d/60, 1, 0, false, false);
        Check(lake.BunkLocal(camper.X, camper.Z).Z >= -.2 && Abs(camper.Feet - Lake.BunkFloor) < .1, "Cabin approach");
        camper.Yaw = pier.Yaw;
        for (int i = 0; i < 300; i++) camper.Tick(1d/60, 1, 0, false, false);
        Check(lake.BunkLocal(camper.X, camper.Z).Z < -4, "Cabin exit");
        var wall = pier.Offset(-17, -12.15);
        Check(camper.Blocked(wall.X, wall.Z), "Cabin wall");
        // Sample at least once per metre, including both endpoints at bends.
        int segments = 0;
        foreach (var road in lake.Gis.GetProperty("roads").EnumerateArray())
        for (int j = 1; j < road.GetArrayLength(); j++)
        {
            double x = road[j-1][0].GetDouble(), z = road[j-1][1].GetDouble();
            double dx = road[j][0].GetDouble()-x, dz = road[j][1].GetDouble()-z;
            int n = Max(1, (int)Ceiling(double.Hypot(dx, dz)));
            for (int i = 0; i <= n; i++)
            {
                double a = x + dx*i/n, b = z + dz*i/n;
                Check(shore.Road(a,b) >= 0 && !shore.OpenGround(a,b), $"Road gap at {a}, {b}");
            }
            segments++;
        }
        Check(segments > 0, "Missing mapped roads");
        foreach (var house in lake.Gis.GetProperty("houses").EnumerateArray())
            Check(shore.Blocked(house[0].GetDouble(), house[1].GetDouble()), "Missing residential footprint");
        var ramp = new Dock(-489, -728.4, 1.855);
        var shed = ramp.Offset(-23,12.44);
        var tank = ramp.Offset(-129.7,-13.3);
        Check(shore.Blocked(shed.X, shed.Z) && shore.Blocked(tank.X,tank.Z) &&
            shore.Blocked(89.857,969.554) && shore.Blocked(110,941), "Access obstructions");
        foreach (var (u,v) in new[] { (10,9), (15,16), (5,19), (70,0), (126,13) })
        {
            var p = ramp.Offset(-u,-v);
            Check(!shore.OpenGround(p.X,p.Z), $"Plant on walk or drive at {u}, {v}");
        }
        Check(!shore.OpenGround(109,988) && !shore.OpenGround(108,984) && !shore.OpenGround(60,942),
            "Grass on Town Beach pavement or sand");
        Check(shore.OpenGround(-1080,550), "Open meadow lost its ground cover");

        int stones = 0, reeds = 0, buried = 0;
        foreach (var site in new[] { ramp, lake.Docks[0], lake.Docks[1], new Dock(55,939,-.64) })
        for (int i = -2; i <= 2; i++)
        for (int j = -2; j <= 2; j++)
        {
            int col = (int)Floor(site.X/8)+i, row = (int)Floor(site.Z/8)+j;
            var patch = Shore.Waterline(lake,col,row);
            Check(patch.SequenceEqual(Shore.Waterline(lake,col,row)), "Waterline moved on revisit");
            foreach (var item in patch)
            {
                float x = item.X, z = item.Z;
                double bed = Lake.InPatch(x,z) ? Lake.TriangleHeight(x,z,.5,lake.Grade) : lake.Grade(x,z);
                Check(Abs(item.Y-bed) < .0001 && bed is >= -.541 and <= .211, "Floating waterline detail");
                Check(!lake.OnDock(x,z) && !WaterMaps.InSwimArea(x,z), "Waterline blocked a dock or swim lane");
                double side = (x-ramp.X)*Cos(ramp.Yaw) + (z-ramp.Z)*Sin(ramp.Yaw);
                double along = (x-ramp.X)*Sin(ramp.Yaw) - (z-ramp.Z)*Cos(ramp.Yaw);
                Check(Abs(side) > 5.6 || Abs(along) > 9, "Waterline blocked the ramp");
                if (bed >= 0) continue;
                if (bed + item.Height < 0) buried++;
                else if (bed + .7*item.Height > 0)
                {
                    if (item.Rush) reeds++;
                    else stones++;
                }
            }
        }
        Check(stones > 0 && reeds > 0 && buried > 0, "Missing emergent or submerged detail");

        foreach (var start in new[] { lake.RampStart, lake.BeachStart })
        {
            Check(Shore.Clearing(start.X,start.Z), "Woodland sound at public access");
            var route = new Dock(start.X, start.Z, start.Yaw);
            double h = start.Feet, d = 0;
            while (h > 0 && d < 45)
            {
                d += .2;
                var p = route.Offset(d);
                Check(!shore.Blocked(p.X,p.Z), $"Blocked walk at {p}");
                double y = lake.Height(p.X,p.Z);
                Check(Abs(h-y) < .15, $"Abrupt grade at {p}");
                h = y;
            }
            Check(h <= 0, "Access does not reach water");
            var dry = route.Offset(d-2);
            var cast = new Casting(lake);
            cast.Press();
            cast.Release(dry.X, dry.Z, route.Yaw);
            var target = route.Offset(d-2+cast.Range);
            Check(cast.State == CastState.Flight && lake.Depth(target.X,target.Z) > 0, "Access cast missed water");
        }
        var beach = lake.BeachStart;
        var diver = new Walker(lake, new Casting(lake), shore);
        diver.Ride(beach.X, beach.Z, beach.Feet);
        foreach (var target in new[] { (Shore.ShedX, 960), (Shore.ShedX, Shore.ShedZ) })
        {
            diver.Yaw = Atan2(target.Item1 - diver.X, diver.Z - target.Item2);
            for (int i = 0; i < 600 && double.Hypot(diver.X-target.Item1, diver.Z-target.Item2) > .1; i++)
                diver.Tick(1d/60, 1, 0, false, false);
        }
        Check(Shore.AtDiveShed(diver.X, diver.Z) && diver.Z < Shore.ShedZ && diver.Feet > 0,
            "Cannot reach the dive shed from the beach");
        Check(!Shore.AtDiveShed(Shore.ShedX, Shore.ShedZ + 2.7), "Dive gear reachable behind shed");

        Check(!Shore.AtDiveShed(Shore.ShedX + 1.1, Shore.ShedZ - .5), "Door prompt at side wall");
        var door = new ShedDoor();
        Check(!door.Open && door.Hint == "Open door", "The doorway gives away the discovery");
        door.Push();
        door.Tick(.35f, true);
        door.Push();
        Check(!door.Open && door.Hint == "", "Second press skips door swing");
        door.Tick(.5f, true);
        Check(door.Open && door.Hint == "Take scuba kit", "Open door should offer the kit");
        door.Tick(1.2f, false);
        Check(!door.Open && door.Progress == 0 && door.Hint == "Open door", "Door stays open after leaving");

        // Walk into the launch shed from the drive. Reversing clears it.
        var walker = new Walker(lake, new Casting(lake), shore) { Yaw = ramp.Yaw + PI/2 };
        var approach = ramp.Offset(-23, 6);
        walker.Ride(approach.X, approach.Z, lake.Height(approach.X,approach.Z));
        for (int i = 0; i < 240; i++) walker.Tick(1d/60, 1, 0, false, false);
        double before = double.Hypot(walker.X - approach.X, walker.Z - approach.Z);
        Check(before is > .1 and < 6.44 && !walker.Blocked(walker.X, walker.Z), "Walked through launch shed");
        for (int i = 0; i < 30; i++) walker.Tick(1d/60, -1, 0, false, false);
        Check(double.Hypot(walker.X - approach.X, walker.Z - approach.Z) < before, "Unable to back away");
        Console.WriteLine($"Shoreline, {segments} road segments, footprints, both access walks and casts passed.");
    }
}
