using System;
using System.IO;
using System.Linq;

internal static class EncounterChecks
{
    private sealed class Rolls(int choice = 0, bool miss = false) : Random
    {
        public override int Next(int maxValue) => maxValue == 7 ? (miss ? 1 : 0) : choice;
        public override double NextDouble() => .5;
    }

    public static void Run(Lake lake)
    {
        static void Check(bool valid, string why)
        {
            if (!valid) throw new InvalidDataException(why);
        }
        var planted = Encounters.Stride(2, .15f, 1.4f);
        var later = Encounters.Stride(2, .45f, 1.4f);
        Check(planted.Lift == 0 && later.Lift == 0 && Math.Abs(later.Aft - planted.Aft - .42f) < .0001f,
            "Stance cancels forward travel");
        Check(Encounters.Stride(0, .06f, 1).Lift > .99f && Encounters.Stride(1, .06f, 1).Lift == 0,
            "Opposite forefoot stays planted during recovery");
        var maps = new WaterMaps(lake);
        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var boat = new Rowboat(lake, cast, player, 42);
        var clear = new WeatherState(null, 73, 3, 0, 0, .2, false, false, false, "", 0, null, [], [], [], 0, 0, "");
        string history = Path.GetTempFileName();
        Encounters Try(double yaw = 0, int choice = 0, bool dive = false, long now = 1000000)
        {
            var visit = new Encounters(new Rolls(choice), history);
            void Tick(double dt, double sun) => visit.Tick(dt, lake, maps, player, boat, yaw, 7, sun, clear, now, dive);
            Tick(60, -.4);
            Tick(0, .7);
            Check(visit.Kind == Encounter.None, "Night and pause");
            Tick(5, .7);
            return visit;
        }
        try
        {
            Check(new Encounters(new Rolls(miss: true), history).Finished, "Quiet outing");
            var dock = lake.Docks[0];
            var dockVisit = Try(dock.Yaw);
            Check(dockVisit.Kind == Encounter.Otter, "Empty sunny end");
            var end = dockVisit.Route;
            var longBoat = boat.Fleet.MaxBy(b => b.Spec.Length)!;
            var parked = (longBoat.X, longBoat.Z, longBoat.Yaw);
            (longBoat.X, longBoat.Z) = end.Offset(longBoat.Spec.Length / 2 + 1, .36);
            longBoat.Yaw = end.Yaw;
            Check(!Encounters.FreeEnd(end, player, boat), "Bow occupies the slide even with centre clear");
            (longBoat.X, longBoat.Z, longBoat.Yaw) = parked;
            player.Ride(end.X, end.Z, .52);
            Check(!Encounters.FreeEnd(end, player, boat), "Yield to Lincoln");
            dockVisit.End();
            Check(dockVisit.Finished, "No reroll after exit");
            player.Ride(0, 0, 0);
            Check(Try(choice: 1).Kind == Encounter.Eagle, "Open flight");
            Check(Try().Kind == Encounter.Duck, "Open drift");
            Check(Try().Finished && Try(now: 1172800).Kind == Encounter.Duck, "48-hour cooldown");
            Check(Encounters.Reach(1.5, .5, true, false, false, false) &&
                !Encounters.Reach(2, .5, true, false, false, true) &&
                !Encounters.Reach(1, .5, false, false, false, true) &&
                !Encounters.Reach(1, .5, true, true, false, true) &&
                !Encounters.Reach(1, .5, true, false, true, false) &&
                Encounters.Reach(1, .5, true, false, true, true), "Duck reach, line and boarding priority");
            player.Ride(-250, 860, 0);
            player.UpdateWater(.1);
            Check(Try(dive: true).Kind == Encounter.Snapper, "Submerged shelf");
            player.Rescue();
            var kayak = boat.Fleet.First(b => b.Spec.Kind == "Kayak");
            kayak.X = -250; kayak.Z = 860; kayak.Yaw = 0;
            player.Ride(kayak.X, kayak.Z, 0);
            boat.Transfer();
            for (int i = 0; i < 240 && boat.Transferring; i++) boat.Tick(1d / 60, 0, 0, false, 7);
            Check(boat.Aboard && Try().Kind == Encounter.Beaver && Try(choice: 1, now: 1200000).Kind == Encounter.Beaver,
                "Sheltered pass from either side");
            boat.LeaveForTravel();
            player.Ride(-440, -8, 0);
            Check(Try().Kind == Encounter.Moose, "Feeding bank");
            var centre = Encounters.Crossing.Offset(24);
            player.Ride(centre.X + 27, centre.Z, 0);
            Check(Try(-Math.PI / 2).Kind == Encounter.Bears, "Cove crossing");
            foreach (var path in new[] { Encounters.Shelf, Encounters.Crossing })
            {
                int length = path == Encounters.Shelf ? 12 : 49;
                double last = lake.Height(path.X, path.Z);
                Check(last > 0 && lake.Forest(path.X, path.Z) > .34, "Wooded bank");
                for (int i = 1; i <= length; i++)
                {
                    var (x, z) = path.Offset(i);
                    double y = lake.Height(x, z);
                    Check(!lake.OnDock(x, z) && !WaterMaps.InSwimArea(x, z) && Math.Abs(y - last) < .51, "Continuous footing");
                    if (i == length) Check(length == 12 ? y is > -1.35 and < -.95 : y > 0 && lake.Forest(x, z) > .34, "Route endpoint");
                    last = y;
                }
            }
            Console.WriteLine("Seven encounters, routes, boarding priority and cooldown passed.");
        }
        finally { File.Delete(history); }
    }
}
