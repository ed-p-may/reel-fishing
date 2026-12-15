using System;
using System.IO;
using System.Linq;
using static System.Math;

internal static class FleetChecks
{
    private static void Check(bool passed, string description)
    {
        if (!passed) throw new InvalidDataException(description);
    }

    public static void Run(Lake lake)
    {
        var cast = new Casting(lake);
        Check(lake.Docks.Length == 43 && lake.Docks.Distinct().Count() == 43, "Survey dock count");
        foreach (var dock in lake.Docks)
        {
            var sea = dock.Offset(1);
            var deck = dock.Offset(8);
            var berth = dock.Offset(8, 2.7);
            Check(lake.Height(dock.X, dock.Z) >= 0 && lake.Height(sea.X, sea.Z) < 0 &&
                cast.OnDock(deck.X, deck.Z) && !cast.OnDock(berth.X, berth.Z), $"Dock shoreline and footprint at {dock}");
        }

        var controller = new Rowboat(lake, cast, new Walker(lake, cast), seed: 42);
        var reference = controller.Fleet;
        int[] seeds = [42, -177, int.MaxValue, 0, 7, 27, 60, 1698, 1771, 1990, 2026, 79025];
        var expected = new (string Kind, int Count)[]
        {
            ("Row", 6), ("Utility", 6), ("Bass", 4), ("Canoe", 6), ("Kayak", 7), ("Dual", 1), ("Pontoon", 3)
        };
        foreach (int seed in seeds)
        {
            var fleet = FleetNavigation.Place(lake, seed);
            Check(fleet.Length == 33 && fleet.Select(b => b.Dock).Distinct().Count() == 33 &&
                expected.All(spec => fleet.Count(b => b.Spec.Kind == spec.Kind) == spec.Count), $"Fleet allocation for seed {seed}");
            Check(fleet[0].Spec.Kind == "Row" && fleet[0].Dock == lake.Docks[0] && fleet[0].Side == 1 &&
                (fleet[0].X, fleet[0].Z) == (reference[0].X, reference[0].Z), $"Fixed starting rowboat for seed {seed}");
            var dual = fleet.Single(b => b.Spec.Kind == "Dual");
            Check(double.Hypot(dual.Dock.X - lake.Docks[0].X, dual.Dock.Z - lake.Docks[0].Z) >= 580,
                $"Dual-console is too close to launch for seed {seed}");
            foreach (var boat in fleet)
            {
                Check(boat.Yaw == boat.Dock.Yaw && boat.Side is -1 or 1 && boat.Moored, $"Initial berth for {boat.Spec.Kind}");
                for (double distance = 8; distance <= 40; distance += .25)
                {
                    var (x, z) = boat.Dock.Offset(distance, 2.7 * boat.Side);
                    Check(FleetNavigation.CanSail(lake, fleet, boat, x, z, boat.Yaw, 7),
                        $"Blocked summer launch at {distance} m in {boat.Spec.Kind} on seed {seed} at {boat.Dock}");
                }
            }
            bool same = fleet.Zip(reference).All(p => (p.First.Dock, p.First.Side, p.First.Spec) ==
                (p.Second.Dock, p.Second.Side, p.Second.Spec));
            Check(same == (seed == 42), $"Random berth reproducibility for seed {seed}");
        }

        foreach (var group in reference.GroupBy(b => b.Spec.Kind))
            Pilot(lake, Array.IndexOf(reference, group.Last()));
        ChangeBoats(lake);
        Collision(lake, reference);
        Console.WriteLine("Fleet counts, 43 dock sites, 12 seeded launch grids, seven pilot checks, stances and hull sweep passed.");
    }

    private static void FinishTransfer(Rowboat boat)
    {
        Check(boat.Steps is { Duration: > 0 and < 2.65 }, "Bounded dock crossing");
        for (int i = 0; i < 160 && boat.Transferring; i++)
            boat.Tick(1d / 60, 0, 0, false, 7);
        Check(!boat.Transferring && boat.Steps == null, "Finish and clear foot targets");
    }

    private static void Pilot(Lake lake, int index)
    {
        var cast = new Casting(lake);
        var walker = new Walker(lake, cast);
        var controller = new Rowboat(lake, cast, walker, seed: 42);
        var boat = controller.Fleet[index];
        var spec = boat.Spec;
        void Expect(bool passed, string description) => Check(passed, $"{spec.Kind}: {description}");
        void Tick(double seconds, int throttle = 0, int turn = 0, bool boost = false)
        {
            for (int n = 0; n < Round(60 * seconds); n++)
                controller.Tick(1d / 60, throttle, turn, boost, 7);
        }

        var pier = boat.Dock.Offset(8);
        walker.Ride(pier.X, pier.Z, walker.Floor(pier.X, pier.Z));
        walker.Yaw = boat.Yaw;
        Expect(controller.Hint == "Board " + spec.Name && !controller.ToggleSeat(), "Pier boarding prompt and stance");
        cast.Press();
        Expect(controller.Transfer() == "Bring in your line first" && !controller.Transferring, "Boarding while charging");
        cast.CancelInput();
        Expect(controller.Transfer() == "" && controller.Current == boat && controller.Transferring && !controller.ToggleSeat(),
            "Selected boat and stance during transfer");
        FinishTransfer(controller);
        Expect(controller.Aboard && !boat.Moored && controller.Seated == spec.Seated && walker.Feet == spec.Deck,
            "Boarding completed on correct deck with correct stance");
        Expect(controller.ToggleSeat() == spec.Adjustable && controller.Seated == (spec.Seated != spec.Adjustable),
            "Only the dual-console may switch stance");

        double FromBerth() => double.Hypot(boat.X - pier.X, boat.Z - pier.Z);
        for (int n = 0; n < 900 && FromBerth() < 19; n++) Tick(1d / 60, throttle: 1);
        Expect(FromBerth() is >= 19 and < 20 && controller.Hint == "", "Departure reaches open water under helm control");
        var location = (boat.X, boat.Z, boat.Yaw);
        cast.Press();
        cast.Tick(.02, boat.X, boat.Z, false);
        double range = (19 + cast.Charge * 44) * (controller.Seated ? .72 : 1);
        cast.Release(boat.X, boat.Z, boat.Yaw, spec.Length, controller.Seated);
        Expect(cast.State == CastState.Flight && Abs(cast.Range - range) < 1e-8, "Cast range follows stance");
        Tick(.5, throttle: 1, turn: 1, boost: true);
        Expect((boat.X, boat.Z, boat.Yaw) == location && controller.Speed == 0 &&
            !controller.ToggleSeat() && controller.Transfer() == "Bring in your line first", "Line out blocks motion, stance and exit");
        cast.Reset();

        for (int n = 0; n < 900 && controller.Hint == ""; n++) Tick(1d / 60, throttle: -1);
        Expect(controller.Hint == "Step ashore" && controller.Transfer() == "", "Safe reverse to exit");
        Tick(.12);
        Expect(((walker.X, walker.Z) == (boat.X, boat.Z)) == controller.Seated, "Seated departure pauses before crossing");
        FinishTransfer(controller);
        Expect(!controller.Aboard && cast.OnDock(walker.X, walker.Z) && controller.Hint == "Board " + spec.Name,
            "Disembarking lands on pier within reboarding reach");
        Expect(controller.Transfer() == "", "Reboard");
        FinishTransfer(controller);
        Expect(controller.Aboard && controller.Seated == (spec.Seated != spec.Adjustable), "Stance persists while ashore");

        (boat.X, boat.Z, boat.Yaw) = (-150, -100, 0);
        walker.Yaw = 0;
        Tick(.25, turn: 1);
        Expect(Abs(boat.Yaw - .25 * spec.Turn) < 1e-10, "Normal turn rate");
        Tick(.25, turn: -1);
        Tick(3, throttle: 1);
        Expect(Abs(controller.Speed - spec.Speed) < .01 && !controller.Boost, "Normal speed");
        Tick(3, throttle: 1, boost: true);
        Expect(Abs(controller.Speed - spec.Boost) < .02 && controller.Boost, "Boost speed");
    }

    private static void ChangeBoats(Lake lake)
    {
        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var ride = new Rowboat(lake, cast, player, seed: 42);
        var row = ride.Current;
        var kayak = ride.Fleet.First(b => b.Spec.Kind == "Kayak");
        var opposite = row.Dock.Offset(8, -2.7);
        var start = row.Dock.Offset(7, .65);
        player.Ride(start.X, start.Z, .52);
        (kayak.X, kayak.Z, kayak.Yaw) = (opposite.X, opposite.Z, row.Yaw);
        Check(ride.Transfer() == "", "Board starting boat");
        FinishTransfer(ride);
        Check(ride.Current == row && ride.Aboard && ride.Transfer() == "", "Step back onto the shared pier");
        FinishTransfer(ride);
        Check(!ride.Aboard && cast.OnDock(player.X, player.Z), "Step ashore before changing boats");
        for (int i = 0; i < 60 && ride.Hint != "Board Kayak"; i++)
            player.Tick(1d / 60, 0, -1, false, false);
        Check(ride.Hint == "Board Kayak" && ride.Transfer() == "", "Board the nearer hull across the pier");
        FinishTransfer(ride);
        var parked = (row.X, row.Z);
        ride.Tick(.5, 1, 0, true, 7);
        Check(ride.Aboard && ride.Current == kayak && !kayak.Moored && !row.Moored &&
            (row.X, row.Z) == parked && (kayak.X, kayak.Z) != opposite, "Only the new boat should move");
    }

    private static void Collision(Lake lake, Boat[] reference)
    {
        var dock = lake.Docks[0];
        var a = new Boat(reference.First(b => b.Spec.Kind == "Kayak").Spec, dock, 1)
            { X = -150, Z = -100, Yaw = 0 };
        var b = new Boat(reference.First(b => b.Spec.Kind == "Dual").Spec, dock, 1)
            { X = -149.2, Z = -96.8, Yaw = .7 };
        bool CanSail(Boat boat, Boat other) =>
            FleetNavigation.CanSail(lake, new[] { boat, other }, boat, boat.X, boat.Z, boat.Yaw, 7);
        Check(CanSail(a, b) && CanSail(b, a), "One hull's axes alone would miss a separating axis");
        b.Z = -97.1;
        Check(!CanSail(a, b) && !CanSail(b, a), "A hull overlap must block either active hull");

        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var controller = new Rowboat(lake, cast, player, seed: 42);
        var dual = controller.Fleet.Single(boat => boat.Spec.Kind == "Dual");
        var obstacle = controller.Fleet[0];
        (dual.X, dual.Z, dual.Yaw) = (-150, -100, 0);
        (obstacle.X, obstacle.Z, obstacle.Yaw) = (-150, -108, .42);
        player.Ride(dual.X + 3, dual.Z, .52);
        Check(controller.Transfer() == "", "Board the dual-console for the sweep test");
        FinishTransfer(controller);
        Check(controller.Current == dual && controller.Aboard &&
            controller.CanSail(dual.X, dual.Z, dual.Yaw, 7) &&
            controller.CanSail(dual.X, dual.Z - 17, dual.Yaw, 7), "Sweep endpoints must both clear");
        controller.Tick(1, 1, 0, true, 7);
        Check(dual.Z is < -101 and > -104 && controller.Speed == 0 &&
            controller.CanSail(dual.X, dual.Z, dual.Yaw, 7), "Boosted movement tunneled through a moored hull");
    }
}
