using System;
using System.IO;
using static System.Math;

internal static class RowboatChecks
{
    private static void Check(bool value, string why)
    {
        if (!value) throw new InvalidDataException(why);
    }

    private static void Cross(Rowboat boat, int hz, bool hop = false)
    {
        var path = boat.Steps ?? throw new InvalidDataException("No foot targets for crossing");
        bool leaving = boat.Leaving;
        double start = path.Along;
        bool lift = false, split = false, airborne = false;
        int stable = 0;
        for (int n = 0; n < 3 * hz && boat.Transferring; n++)
        {
            var oldLeft = path.Foot(0);
            var oldRight = path.Foot(1);
            boat.Tick(1d / hz, 0, 0, false, 7);
            var left = path.Foot(0);
            var right = path.Foot(1);
            Check(path.Along >= start - 1e-8 && path.Along - start < 4.5 / hz, "Continuous forward weight shift");
            start = path.Along;
            if (path.Crossing is > 0 and < 1)
            {
                lift |= Max(left.Height, right.Height) > boat.Spec.Deck + .065;
                split |= Abs(left.Hull - right.Hull) > .92;
                airborne |= path.Height > .59 && Min(left.Height, right.Height) > .55;
            }
            if (path.Start == 1 && path.Finish == 0 &&
                (Abs(left.Along - oldLeft.Along) < 1e-7 || Abs(right.Along - oldRight.Along) < 1e-7)) stable++;
        }
        Check(lift && stable >= hz / 4, $"Foot plant and rail clearance at {hz} Hz");
        Check(hop ? airborne : split, $"Reach the other surface by {(hop ? "hop" : "step")} at {hz} Hz");
        Check(boat.Steps == null && !boat.Transferring && boat.Aboard != leaving &&
            Abs(path.Along - path.Distance) < 1e-6 && path.Weight == (leaving ? 0 : 1), "Finish on destination");
    }

    private static void Bank(Lake lake, int hz)
    {
        var cast = new Casting(lake);
        var walker = new Walker(lake, cast);
        var boat = new Rowboat(lake, cast, walker, seed: 42);
        var lane = new Dock(-489, -728.4, lake.RampStart.Yaw);
        var bank = lane.Offset(-1.8);
        (boat.Current.X, boat.Current.Z) = lane.Offset(.9);
        boat.Current.Yaw = lane.Yaw - PI / 2;
        walker.Ride(bank.X, bank.Z, walker.Floor(bank.X, bank.Z));
        walker.Yaw = lane.Yaw;
        Check(!cast.OnDock(bank.X, bank.Z) && walker.Feet is > 0 and < .3 &&
            boat.CanSail(boat.X, boat.Z, boat.Yaw, 7), "Dry sloping bank beside navigable water");
        Check(boat.Transfer() == "", "Board from shore");
        Cross(boat, hz);
        Check(boat.Transfer() == "", "Step out to shore");
        Cross(boat, hz);
        Check(walker.Feet == walker.Floor(walker.X, walker.Z) && walker.Feet > 0 &&
            !cast.OnDock(walker.X, walker.Z) && boat.Hint == "Board Rowboat", "Dry bank and return within reach");
    }

    public static void Run(Lake lake)
    {
        foreach (int hz in new[] { 30, 60, 144 })
        {
            Bank(lake, hz);
            var cast = new Casting(lake);
            var walker = new Walker(lake, cast);
            var boat = new Rowboat(lake, cast, walker, seed: 42);
            double dt = 1d / hz;
            void Tick(double seconds, int forward = 0, int turn = 0, bool boost = false)
            {
                for (int i = 0; i < Round(seconds * hz); i++) boat.Tick(dt, forward, turn, boost, 7);
            }

            var start = (walker.X, walker.Z, walker.Yaw);
            var berth = (boat.X, boat.Z);
            Check(boat.Moored && boat.Hint == "Board Rowboat" && boat.BesidePier(-1) && !boat.BesidePier(1),
                "Starting mooring, boarding reach or port clearance");
            Check(boat.CanSail(boat.X, boat.Z, boat.Yaw, 7) &&
                !boat.CanSail(walker.X, walker.Z, walker.Yaw, 7), "Hull overlaps the public pier");
            double dockEdgeX = walker.X + 1.6 * Cos(walker.Yaw);
            double dockEdgeZ = walker.Z + 1.6 * Sin(walker.Yaw);
            Check(!cast.OnDock(dockEdgeX, dockEdgeZ) && lake.Depth(dockEdgeX, dockEdgeZ) >= .55 &&
                !boat.CanSail(dockEdgeX, dockEdgeZ, boat.Yaw, 7), "Hull strip crosses the dock while the center clears");
            Check(lake.Depth(64.25, 936) is > 0 and < .55 &&
                !boat.CanSail(64.25, 936, 0, 5), "Draft allows travel through shallow water");
            Check(boat.CanSail(55, 939, -.64, 5) && !boat.CanSail(55, 939, -.64, 7),
                "Summer buoy line does not block the Town Beach lane");

            cast.Press();
            Check(boat.Transfer() == "Bring in your line first" && !boat.Transferring, "Boarding during charge");
            cast.CancelInput();
            Check(boat.Transfer() == "" && boat.Transferring && !boat.Aboard && boat.Hint == "", "Begin boarding");
            Check(boat.Steps is { Duration: > 1.75 and < 1.95 }, "Starting pier approach, step and seat timing");
            Cross(boat, hz);
            Check(boat.Aboard && !boat.Transferring && !boat.Moored && boat.Progress == 1 &&
                (walker.X, walker.Z) == berth && walker.Feet == boat.Spec.Deck && walker.Yaw == boat.Yaw, "At row seat");
            Check(boat.Hint == "Step ashore", "Safe pier transfer hint");

            var port = boat.Gunwale(boat.Yaw - PI / 2);
            var starboard = boat.Gunwale(boat.Yaw + PI / 2);
            Check(port is { } p && starboard is { } s && Abs(p.Delta) < 1e-8 && Abs(s.Delta) < 1e-8 &&
                !cast.OnDock(p.X, p.Z) && lake.Height(p.X, p.Z) < 0 &&
                !cast.OnDock(s.X, s.Z) && lake.Height(s.X, s.Z) < 0, "Safe gunwale on each open side");

            cast.Press();
            cast.Tick(.5, walker.X, walker.Z, false);
            cast.Release(walker.X, walker.Z, walker.Yaw, boat.Spec.Length, seated: true);
            Check(cast.State == CastState.Flight && Abs(cast.Range - (19 + .42 * 44) * .72) < 1e-8, "Seated cast length");
            walker.Yaw += .3;
            Tick(.5, forward: 1, turn: 1, boost: true);
            Check((boat.X, boat.Z) == berth && boat.Yaw == start.Yaw && walker.Yaw > boat.Yaw &&
                boat.Speed == 0 && boat.Travel == 0 && boat.Turn == 0 && !boat.Boost &&
                boat.Transfer() == "Bring in your line first", "Boat moves or disembarks with line out");
            cast.Reset();
            walker.Yaw = boat.Yaw;

            Tick(3.5, forward: 1);
            var slow = (boat.X, boat.Z);
            Check(boat.Speed is > 2.64 and <= 2.65 && boat.Travel == 1 && !boat.Boost &&
                !boat.BesidePier(-1) && !boat.BesidePier(1) && walker.Feet == boat.Spec.Deck,
                "Forward stroke and oar clearance");
            Check(boat.Hint == "" && boat.Transfer() == "Move closer to shore", "Allows disembarking in open water");

            Tick(1, forward: 1, boost: true);
            Check(boat.Speed is > 3.59 and <= 3.6 && boat.Boost && boat.X > slow.X &&
                (walker.X, walker.Z) == (boat.X, boat.Z), "Boost or passenger tracking");
            var fast = (boat.X, boat.Z);
            Tick(.11);
            Check(boat.Speed is > .3 and < .7 && !boat.Boost && boat.X > fast.X, "Coasting from a stroke");

            Tick(.25, turn: 1);
            Check(Abs(boat.Yaw - start.Yaw - .33) < .025 && boat.Turn == 1, "A/D heading change");
            Tick(.25, turn: -1);
            Check(Abs(boat.Yaw - start.Yaw) < 1e-8 && boat.Turn == -1, "Turn back to the pier heading");

            Tick(4.3, forward: -1);
            Check(boat.Speed > 2.64 && boat.Travel == -1 && boat.X < slow.X && boat.Hint == "Step ashore",
                "Reverse toward the pier");
            boat.Stop();
            var stationary = (boat.X, boat.Z);
            Tick(.3);
            Check((boat.X, boat.Z) == stationary && boat.Speed == 0 && boat.Travel == 0, "Interrupted while rowing");
            walker.Yaw += PI;
            Tick(dt);
            Check(Abs(boat.Yaw - start.Yaw - PI) < 1e-8 && !boat.BesidePier(-1) && boat.BesidePier(1),
                "Starboard clearance after turning at the dock");
            Check(boat.Transfer() == "" && boat.Leaving && boat.Transferring && !boat.Aboard, "Begin stepping ashore");
            Tick(.12);
            Check((walker.X, walker.Z) == stationary, "Seated departure should stand before crossing");
            Cross(boat, hz);
            Check(!boat.Leaving && !boat.Transferring && (boat.X, boat.Z) == stationary &&
                !boat.Moored && cast.OnDock(walker.X, walker.Z) && walker.Feet == walker.Floor(walker.X, walker.Z),
                "Arrive safely on the pier");
            Check(boat.Hint == "Board Rowboat" && boat.Transfer() == "", "Reboard after stepping ashore");
            Cross(boat, hz);
            Check(boat.Aboard && (walker.X, walker.Z) == stationary && boat.BesidePier(1),
                "Opposite-side boarding should take the same seat with the other oar stowed");

            // Stop at the first exit offered when backing in from open water.
            walker.Yaw = start.Yaw;
            Tick(5, forward: 1);
            Check(boat.Hint == "", "Expected open water before approach");
            for (int i = 0; i < hz * 6 && boat.Hint == ""; i++) boat.Tick(dt, -1, 0, false, 7);
            Check(boat.Hint == "Step ashore" && boat.Transfer() == "", "Missing exit on approach");
            Cross(boat, hz, hop: true);
            Check(boat.Hint == "Board Rowboat", "Exit left Lincoln outside boarding reach");
            boat.Transfer();
            Tick(.2);
            Check(boat.Transferring, "Travel setup");
            boat.LeaveForTravel();
            walker.Rescue();
            Tick(2, forward: 1);
            Check(!boat.Aboard && !boat.Transferring && boat.Steps == null && boat.Speed == 0 &&
                (walker.X, walker.Z) == (lake.RampStart.X, lake.RampStart.Z), "Travel resumed a transfer");
        }

        Console.WriteLine("Rowboat transfer, draft, pier, seated cast, gunwales, strokes and return passed at 30/60/144 Hz.");
    }
}
