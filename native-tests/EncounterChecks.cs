using System;
using System.IO;
using System.Linq;

internal static class EncounterChecks
{
    private sealed class Rolls(int choice = 0, bool miss = false, bool mystery = false) : Random
    {
        public override int Next(int maxValue) => maxValue switch
        {
            20 => mystery ? 19 : 0,
            7 => miss ? 1 : 0,
            _ => choice
        };
        public override double NextDouble() => .5;
    }

    private static void BeaverCrossing()
    {
        // Lower edge at the last blade section, including its 4 mm half-thickness.
        static float Tip(BeaverMotion p) => p.Height - .255f * MathF.Sin(p.Pitch)
            - .18f * MathF.Sin(p.Pitch + p.TailPitch)
            - .257f * MathF.Sin(p.Pitch + p.TailPitch + p.PaddlePitch)
            - .004f * MathF.Cos(p.Pitch + p.TailPitch + p.PaddlePitch);

        var entry = BeaverMotion.At(0);
        if (entry.Height > -.32f || entry.Pitch <= 0 || entry.Wake != 0 || entry.Visibility != 0)
            throw new InvalidDataException("Beaver should surface nose first before leaving a wake");
        var lift = BeaverMotion.At(5.75f);
        var top = BeaverMotion.At(5.86f);
        var hit = BeaverMotion.At(BeaverMotion.Impact);
        if (lift.PaddlePitch < .5f || top.PaddlePitch > .1f || Tip(top) < .29f ||
            Tip(hit) is < -.006f or > 0 || MathF.Abs(hit.Along - BeaverMotion.SplashAlong - .52f) > .01f)
            throw new InvalidDataException("Paddle must trail, extend and strike at the waterline");
        if (BeaverMotion.At(.22f).Visibility is <= 0 or >= 1 || top.Visibility != 1 ||
            BeaverMotion.At(6.45f).Visibility is <= 0 or >= 1 || BeaverMotion.At(6.6f).Visibility != 0)
            throw new InvalidDataException("Contour view should reveal and hide the submerged beaver gradually");
        if (top.Wake != 1 || BeaverMotion.At(6.08f).Wake is < .49f or > .51f)
            throw new InvalidDataException("The wake should fade through the dive");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            float previous = 0;
            int kicks = 0;
            for (int i = 1; i <= 7 * hz; i++)
            {
                float t = (float)i / hz;
                var p = BeaverMotion.At(t);
                if (t >= .83f && t < 5.4f)
                {
                    float kick = p.LeftKick - p.RightKick;
                    if (previous < 0 && kick >= 0) kicks++;
                    previous = kick;
                    if (p.Height is < -.14f or > -.12f || Tip(p) > -.09f ||
                        MathF.Abs(p.LeftKick + p.RightKick + 1.88f) > .001f)
                        throw new InvalidDataException("Glide must stay low with alternating kicks");
                }
                if (t >= BeaverMotion.Impact && Tip(p) > 0)
                    throw new InvalidDataException("Paddle tip rebounded out of the water after impact");
                if (t > 6.5f && (Tip(p) > -.18f || p.Wake != 0))
                    throw new InvalidDataException("Dive must clear the surface and release the wake");
            }
            if (kicks < 5) throw new InvalidDataException("Missing hind-foot strokes");
        }
    }

    public static void Run(Lake lake)
    {
        BeaverCrossing();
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
            long morning = new DateTimeOffset(2026, 7, 14, 8, 0, 0, TimeSpan.FromHours(-4)).ToUnixTimeSeconds();
            Encounters Secret(double yaw, long when, double wind = 2)
            {
                var ticket = new Encounters(new Rolls(miss: true, mystery: true), history);
                ticket.Tick(35, lake, maps, player, boat, yaw, 7, .32, clear with { Wind = wind }, when, false);
                return ticket;
            }
            var bank = Encounters.Hemlocks;
            player.Ride(bank.X + 43, bank.Z, 0);
            Check(Secret(-Math.PI / 2, morning).Kind == Encounter.Sasquatch, "Distant evergreen gap");
            player.Ride(bank.X + 14, bank.Z, 0);
            Check(Secret(-Math.PI / 2, morning).Kind != Encounter.Sasquatch, "No close view");
            player.Ride(bank.X - 3.3, bank.Z + 1.1, 1);
            Check(Secret(Math.PI / 2, morning).Kind == Encounter.Footprint, "Separate wooded mud clue");
            var tip = lake.Docks[0].Offset(10);
            player.Ride(tip.X, tip.Z, .52);
            Check(Secret(lake.Docks[0].Yaw, morning).Kind == Encounter.Humps, "Open water beyond dock");
            player.Ride(0, 0, 0);
            var arcs = Secret(0, morning);
            Check(arcs.Kind == Encounter.Humps && Secret(0, morning, 7).Kind == Encounter.None &&
                Secret(0, morning + 21600).Kind == Encounter.None, "Deep calm morning only");
            arcs.End();
            Check(arcs.Finished, "No repeat");
            var row = boat.Fleet.First(b => b.Spec.Kind == "Row");
            var berth = (row.X, row.Z, row.Yaw);
            row.X = row.Z = row.Yaw = 0;
            boat.Transfer();
            for (int i = 0; i < 240 && boat.Transferring; i++) boat.Tick(1d / 60, 0, 0, false, 7);
            Check(boat.Aboard && Secret(0, morning + 21600).Kind == Encounter.Shadow, "Deep drift");
            var held = new Encounters(new Rolls(mystery: true), history);
            foreach (var (dive, chart) in new[] { (true, false), (false, true) })
            {
                held.Tick(35, lake, maps, player, boat, 0, 7, .32, clear, morning, dive, chart);
                Check(held.Kind == Encounter.None && !held.Finished, "Wait for an unobstructed surface view");
            }
            held.Tick(5, lake, maps, player, boat, 0, 7, .32, clear, morning, false);
            Check(held.Kind == Encounter.Humps && File.ReadAllText(history) == "", "One shared draw, no mystery save");
            boat.LeaveForTravel();
            (row.X, row.Z, row.Yaw) = berth;
            player.Ride(lake.DockStart.X, lake.DockStart.Z, .52);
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
            Console.WriteLine("Seven encounters, three mysteries, routes, boarding priority and cooldown passed.");
        }
        finally { File.Delete(history); }
    }
}
