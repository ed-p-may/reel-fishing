using System;
using System.Collections.Generic;
using System.IO;
using System.Numerics;
using static System.Math;

internal static class SwimChecks
{
    private const double Dt = 1d / 60;

    private static void Check(bool value, string why)
    {
        if (!value) throw new InvalidDataException(why);
    }

    private static void Hold(Walker player, double seconds, double forward = 0, double pitch = .15, double orbit = 0)
    {
        for (int i = 0; i < Round(seconds / Dt); i++)
            player.Tick(Dt, forward, 0, false, false, pitch, orbit);
    }

    private static void Place(Walker player, double x, double z, double depth = 0)
    {
        player.Ride(x, z, player.Floor(x, z));
        player.Tick(0, 0, 0, false, false);
        player.Swim.Depth = depth;
        player.Tick(0, 0, 0, false, false);
    }

    public static void Run(Lake lake)
    {
        StrokeAndBreath();
        ScubaDive(lake);
        DeepWater(lake, false);
        DeepWater(lake, true);
        WadeAndRescue(lake);
        RoofsAndChest(lake);
        Telephone(lake);
        JumpAndClimb(lake);
        foreach (int hz in new[] { 30, 60, 144 })
        {
            WaterTransfer(lake, hz, false);
            WaterTransfer(lake, hz, true);
        }
        Console.WriteLine("Wading, stroke, air, escape, surveys, treasure, telephone, rescue and all seven hull transfers passed.");
    }

    private sealed class Sightings(int side) : Random
    {
        public int Rolls { get; private set; }
        public override double NextDouble() => ++Rolls == 2 ? .9 : .1;
        public override int Next(int maxValue) => side < 0 ? 0 : 1;
    }

    private static void ScubaDive(Lake lake)
    {
        var player = new Walker(lake, new Casting(lake));
        var swim = player.Swim;
        swim.Scuba = true;
        Place(player, -150, -100);
        for (int dive = 0; dive < 2; dive++)
        {
            Hold(player, .25, 1, .85);
            double released = swim.Depth;
            Hold(player, 4, 0, .85);
            Check(Abs(swim.Tilt) < .001, "Scuba levels out on release");
            double hover = swim.Depth;
            Hold(player, 100, 0, -.85);
            Check(released > 0 && hover > released && hover < .56 && Abs(swim.Depth - hover) < .001 &&
                swim.Breath == Swimmer.BreathSeconds && swim.Stamina == Swimmer.SwimSeconds,
                "Scuba coasts to a shallow hover without forced ascent or fatigue");
            Hold(player, 1, 1, -.85);
            Check(swim.Depth == 0 && !swim.Recovering, "Scuba surfaces under player control");
        }
        player.Rescue();
        swim = player.Swim;
        Check(swim.Scuba && !swim.Swimming && swim.Depth == 0, "Travel keeps kit and resets dive");
        swim.Scuba = false;
        Place(player, -150, -100, 8);
        Hold(player, 20);
        Check(swim.Rising && swim.Stamina < 71, "Stowing restores both limits");
    }

    private static void DeepWater(Lake lake, bool scuba)
    {
        var player = new Walker(lake, new Casting(lake)) { Yaw = 0 };
        player.Swim.Scuba = scuba;
        var ahead = -Vector3.UnitZ;
        var eye = new Vector3(-150, -11, -100);
        var rolls = new Sightings(1);
        var pass = new DeepPass(rolls);
        void Frame() => pass.Tick((float)Dt, player, true, eye, ahead, .9f);

        Place(player, -150, -100);
        Frame(); // Submerged camera over the deepest water, swimmer on the surface.
        Place(player, -150, -100, 8);
        Frame();
        Place(player, -40, -600, 11);
        Frame(); // Deep dive over the shallower northern basin.
        Place(player, -150, -100, 11);
        pass.Tick((float)Dt, player, false, eye, ahead, .9f);
        Check(rolls.Rolls == 0 && pass.Opacity == 0, "Depth, basin and free camera must gate the pass");

        float distance = 0;
        for (int i = 0; i < 240; i++)
        {
            Frame();
            if (i == 40) Check(pass.Opacity == 1, "A quiet dive gets a passing glimpse");
            if (pass.Opacity == 0) continue;
            var offset = pass.Position - eye;
            Check(offset.X > -.45f * offset.Z && offset.Length() > Max(distance, 17),
                "A pass stays peripheral and travels away");
            distance = offset.Length();
        }
        Check(rolls.Rolls == 1 && pass.Opacity == 0, "No second pass while submerged");
        Place(player, -150, -100);
        Frame();
        Place(player, -150, -100, 11);
        for (int i = 0; i < 240; i++) Frame();
        Check(rolls.Rolls == 2 && pass.Opacity == 0, "A missed roll lasts until surfacing");

        foreach (int side in new[] { -1, 1 })
        foreach (string action in new[] { "turn", "swim", "snap", "free", "close" })
        {
            Place(player, -150, -100, 11);
            pass = new DeepPass(new Sightings(side));
            for (int i = 0; i < 45; i++) Frame();
            Check(pass.Opacity == 1, "Pursuit starts during a pass");
            float course = pass.Heading.Z;
            var gaze = action == "snap" ? Vector3.Normalize(pass.Position - eye) :
                action == "turn" ? Vector3.Normalize(ahead + side * .04f * Vector3.UnitX) : ahead;
            if (action == "swim") player.Tick(Dt, 1, side, false, false, 0);
            var camera = action == "close" ? eye + ahead * 9 : eye;
            pass.Tick((float)Dt, player, action != "free", camera, gaze, .9f);
            if (action is "turn" or "swim")
                Check(pass.Heading.Z < course && pass.Opacity is > 0 and < 1, "Pursuit turns the pass away immediately");
            else Check(pass.Opacity == 0, "No single-frame reveal on a snap turn or camera change");
            for (int i = 0; i < 18; i++) Frame();
            Check(pass.Opacity == 0, "Looking back cannot undo the escape");
        }
    }

    private static void StrokeAndBreath()
    {
        var swim = new Swimmer();
        swim.Tick(0, 1.25);
        Check(!swim.Swimming && swim.Wet > .9, "Wading sets wetness before swimming");
        swim.Tick(0, 1.4);
        swim.Tick(0, 1.25);
        Check(swim.Swimming, "Shallow crossing hysteresis");
        swim.Tick(0, 1.21);
        Check(!swim.Swimming && swim.Depth == 0, "Wading resumes above shallow bed");
        swim.Tick(1, 1.94, 1, .85, 1);
        Check(swim.Depth == 0 && swim.Breath == Swimmer.BreathSeconds, "Shallow water prevents diving");
        swim = new Swimmer();
        swim.Tick(0, 14);
        var beats = new List<string>();
        for (int i = 0; i < 250; i++)
        {
            swim.Tick(Dt, 14, 1, .15, 1);
            if (swim.Beat is { } beat) beats.Add(beat);
        }
        Check(beats.Count >= 4 && beats[0] == "pull" && beats[1] == "kick" && swim.Effort > .99 &&
            swim.Depth == 0 && swim.Breath == Swimmer.BreathSeconds, "Surface chase view and repeating pull/kick cycle");
        for (int i = 0; i < 120; i++) swim.Tick(Dt, 14, 1, PI / 4, 1);
        double depth = swim.Depth;
        Check(Abs(depth - Sqrt(2)) < .001, "Forward pitch controls dive");
        swim.Tick(1, 14, 1, 0, 1);
        Check(swim.Depth == depth, "Level input holds depth");
        swim.Tick(1, 14, 1, -.5, 1);
        Check(swim.Depth < depth, "Look up to climb");
        for (int i = 0; i < 16 * 60; i++) swim.Tick(Dt, 14, 1, .85, 1);
        Check(swim.Rising && swim.Breath == 0 && swim.Depth > 10, "Air runs out at depth");
        for (int i = 0; i < 67; i++) swim.Tick(Dt, 14, 1, .85, 1);
        Check(swim.Depth == 0 && swim.CatchingBreath && swim.Speed(false) == 0, "Protected surface recovery");
        double stamina = swim.Stamina;
        for (int i = 0; i < 4 * 60; i++) swim.Tick(Dt, 14);
        Check(!swim.Recovering && swim.Breath == Swimmer.BreathSeconds && Abs(stamina - swim.Stamina - 4) < .001,
            "Surface breath refills independently of stamina");
    }

    private static void WadeAndRescue(Lake lake)
    {
        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var ramp = lake.RampStart;
        player.Ride(ramp.X, ramp.Z, ramp.Feet);
        player.Yaw = ramp.Yaw;
        bool waded = false;
        for (int i = 0; i < 60 * 45 && !player.Swim.Swimming; i++)
        {
            player.Tick(Dt, 1, 0, false, true);
            waded |= player.Swim.Water > 0 && !player.Swim.Swimming;
        }
        Check(waded && player.Swim.Swimming && player.Feet == 0 && player.Swim.Wet == 1, "Ramp leads through wading to swimming");
        var start = (player.X, player.Z);
        Hold(player, 1, 1, orbit: -.5);
        double heading = player.Yaw - .5;
        Check(player.SwimHeading == heading &&
            Abs((player.X - start.X) * Cos(heading) + (player.Z - start.Z) * Sin(heading)) < .15,
            "Swims along the orbit-adjusted heading");
        player.Yaw = Atan2(ramp.X - player.X, player.Z - ramp.Z);
        for (int i = 0; i < 45 * 60 && player.Swim.Water > 0; i++)
            player.Tick(Dt, 1, 0, false, false);
        Check(!player.Swim.Swimming && player.Swim.Water == 0 && player.Swim.Wet > .5, "Returning to shore leaves clothing wet");
        var wet = player.Swim.Wet;
        Hold(player, 3);
        Check(Abs(player.Swim.Wet - (wet - 3.0 / 75)) < .001, "Dry shoreline restores clothing over time");

        cast.Press();
        Place(player, -146, -82);
        Check(cast.State == CastState.Idle, "Water entry resets a pending cast");
        Hold(player, 90);
        Check(player.Swim.Swimming && player.Swim.Stamina == 0, "Resting at the surface exhausts an outing");
        player.Rescue();
        Check((player.X, player.Z, player.Yaw, player.Feet) == ramp && !player.Swim.Swimming &&
            player.Swim.Wet == 0 && player.Swim.Stamina == Swimmer.SwimSeconds, "Rescue resets at the ramp");
    }

    private static void RoofsAndChest(Lake lake)
    {
        (int X, int Z)[] locations = [(-160, -82), (-419, -729), (-87, 831), (404, -383),
            (-433, -731), (-113, 882), (506, -460), (-260, 812), (22, -901),
            (-440, -740), (-356, 260), (116, 516), (108, 584), (304, -552)];
        var depths = new Dictionary<(double, double), double>();
        foreach (var (x, z) in locations) depths[(x, z)] = -lake.Height(x, z);
        var diver = new Walker(lake, new Casting(lake));
        var finds = diver.Finds;
        int caveCount = 0, vehicleCount = 0, unmarked = 0;
        foreach (var site in finds.Sites)
        {
            var (name, x, y, z, _) = site;
            double bed = depths[(x, z)];
            if (name == "Foundation")
            {
                unmarked++;
                Check(site.Unmarked && finds.Occupied(x, z) && !finds.Occupied(x + 6, z), "Unmarked house footprint");
                Check(finds.Obscured(x, y + 2, z - 2.4, x + 4, y + 2, z - 2.4), "Solid brick chimney");
                Place(diver, x, z + 9);
                diver.Yaw = 0;
                Hold(diver, 4, 1, .96);
                Hold(diver, 10, 1, 0);
                Check(diver.Z < z - 4 && diver.Swim.Depth > 2 && diver.Swim.Breath > 3, "House in one breath");
                Hold(diver, 9, 0, 0);
                Check(diver.Swim.Depth == 0 && diver.Swim.Recovering, "Automatic ascent past back wall");
                Place(diver, lake.RampStart.X, lake.RampStart.Z);
                Place(diver, x, z, 3.2);
                Hold(diver, 22, 0, 0);
                Check(diver.Swim.Depth == 0 && diver.Swim.Recovering, "Open roof escape");
                Place(diver, lake.RampStart.X, lake.RampStart.Z);
            }
            else if (name is "Grotto" or "Rootwood" or "Icefall")
            {
                caveCount++;
                Check(y == -bed, $"{name} origin follows the original survey");
                double level = bed - 2;
                Check(finds.Blocked(x + 2.5, z, level) && finds.Blocked(x, z, level - 2), $"{name} keeps its walls and roof solid");
                foreach (int side in new[] { -1, 1 })
                {
                    diver.Swim.Scuba = true;
                    Place(diver, x, z + side * .1, level);
                    Hold(diver, 100);
                    Check(Abs(diver.Swim.Depth - level) < .001 && !diver.Swim.Rising, $"{name} scuba hover");
                    diver.Yaw = side > 0 ? 0 : PI;
                    Hold(diver, 5, 1, 0);
                    Check((diver.Z - z) * side < -3.43, $"{name} manual scuba exit");
                    Place(diver, lake.RampStart.X, lake.RampStart.Z);
                    diver.Swim.Scuba = false;
                    Place(diver, x, z + side * 5, level);
                    diver.Yaw = side > 0 ? 0 : PI;
                    for (int i = 0; i < 12 * 60 && (diver.Z - z) * side >= -5; i++)
                    {
                        diver.Tick(Dt, 1, 0, false, false);
                        Check(!finds.Blocked(diver.X, diver.Z, diver.Swim.Depth) && diver.Swim.Depth > 0 &&
                            -lake.Height(diver.X, diver.Z) - diver.Swim.Depth >= 1.55 - 1e-6, $"{name} lane clearance");
                    }
                    Check((diver.Z - z) * side < -5, $"{name} can be swum through from {side}");
                    Place(diver, x, z + side * .1, level);
                    for (int i = 0; i < 24 * 60 && !diver.Swim.Recovering; i++)
                    {
                        diver.Tick(Dt, 0, 0, false, false);
                        Check(!finds.Blocked(diver.X, diver.Z, diver.Swim.Depth), $"{name} automatic escape through solid");
                    }
                    Check((diver.Z - z) * side > 3.43 && diver.Swim.Depth == 0 && diver.Swim.Recovering,
                        $"{name} air exit from half {side}");
                    Place(diver, lake.RampStart.X, lake.RampStart.Z);
                }
            }
            else
            {
                if (name != "Wreck")
                {
                    if (site.Unmarked) unmarked++;
                    else vehicleCount++;
                    Check(finds.Occupied(x, z) && !finds.Occupied(x + 6, z, .5), $"{name} benthos footprint");
                }
                var probe = new Swimmer();
                probe.Tick(0, bed);
                probe.Depth = bed;
                finds.Constrain(x, z, probe, 0, Dt);
                Check(probe.Depth > 0 && probe.Depth < bed && !finds.Blocked(x, z, probe.Depth) &&
                    finds.Blocked(x, z, probe.Depth + .2), $"{name} stops descent at its top");
                double ray = -probe.Depth - .96;
                Check(finds.Obscured(x + 5, ray, z, x - 5, ray, z) &&
                    !finds.Obscured(x + 5, ray, z, x + 4, ray, z), $"{name} chase camera occlusion");
            }
            Check(lake.Depth(x, z) == bed / .3048 && lake.Height(x, z) == -bed,
                $"{name} collision changes the original survey");
        }
        Check(caveCount == 3 && vehicleCount == 5 && unmarked == 5 && Abs(lake.Height(-160, -82) + 15.69) < 1e-6, "Discovery inventory and wreck sounding");

        Place(diver, -146, -82.8);
        diver.Yaw = -PI / 2;
        Check(!finds.Open(diver), "Chest unavailable at the surface");
        for (int i = 0; i < 18 * 60 && !finds.Near(diver); i++)
            diver.Tick(Dt, 1, 0, false, false, .85);
        Check(diver.Swim.Breath > 4 && finds.Open(diver) && finds.Opened && !finds.Open(diver),
            "Chest opens once per outing and is reachable in one breath");
        var newDiver = new Walker(lake, new Casting(lake));
        Place(newDiver, diver.X, diver.Z, diver.Swim.Depth);
        Check(!newDiver.Finds.Opened && newDiver.Finds.Open(newDiver), "A fresh session resets the chest");
    }

    private sealed class Calls : Random
    {
        public int Rolls { get; private set; }
        public override double NextDouble() => ++Rolls == 1 ? .5 : .01;
    }

    private static void Telephone(Lake lake)
    {
        var player = new Walker(lake, new Casting(lake));
        var finds = player.Finds;
        var booth = finds.Booth;
        double x = booth.X, z = booth.Z;
        var calls = new Calls();
        bool Ring(bool wet = true) => finds.TryRing(player, wet, calls);

        Place(player, x, z + 8, 2);
        Check(!Ring(), "The booth is out of earshot");
        Place(player, x, z + 4, 2);
        Check(!Ring(false) && calls.Rolls == 0, "The listener must be underwater");
        Check(!Ring() && calls.Rolls == 1, "Silent visit");
        Place(player, x, z - 4, 2);
        Check(!Ring() && calls.Rolls == 1, "Circling a silent booth");
        Place(player, x, z - 4);
        Check(!Ring(), "No ring above water");
        Place(player, x, z - 4, 2);
        Check(Ring() && !Ring(false) && !Ring() && calls.Rolls == 2, "One ring even after switching views");

        foreach (int side in new[] { -1, 1 })
        {
            player.Rescue();
            Place(player, x, z + side * 4, 2);
            player.Yaw = side < 0 ? PI : 0;
            Hold(player, 5, 1, 0);
            double standOff = (player.Z - z) * side;
            double edge = side < 0 ? .51 : 1.15;
            Check(standOff > edge + .37 && standOff < edge + .44, "Stay outside booth and door");
            Hold(player, 17);
            Check(player.Swim.Depth == 0 && player.Swim.Recovering, "Surface alongside the booth");
        }
        player.Rescue();
        Place(player, x, z, .8);
        Hold(player, 22);
        Check(player.Swim.Depth == 0 && player.Swim.Recovering, "Surface directly over the roof");
    }

    private static void WaterTransfer(Lake lake, int hz, bool scuba)
    {
        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var boat = new Rowboat(lake, cast, player, seed: 42);
        player.Swim.Scuba = scuba;
        var hull = boat.Current;
        hull.X = hull.Z = 0;
        hull.Yaw = .83;
        Place(player, 0, 0);
        void Frame() => boat.Tick(1d / hz, 0, 0, false, 7);
        Check(boat.Transfer() == "", "Deep-water setup");
        for (int i = 0; i < 2 * hz; i++) Frame();
        Check(boat.Aboard && boat.Jump() == "" && boat.DeepLanding, $"Deep jump at {hz} Hz");
        double Distance() => double.Hypot(player.X, player.Z);
        double maxFeet = 0;
        for (int i = 0; i < hz && boat.Jumping; i++)
        {
            double before = Distance();
            Frame();
            Check(Distance() >= before - 1e-8 && Distance() - before < 5 / (double)hz, "Continuous outward travel");
            if (boat.Progress < .2) Check(Abs(player.Feet - hull.Spec.Deck) < 1e-6, "Load before takeoff");
            maxFeet = Max(maxFeet, player.Feet);
        }
        Check(maxFeet > hull.Spec.Deck + .1 && player.Swim.Swimming && player.Feet == 0, "Rise and splash");
        Check(boat.Transfer() == "" && boat.Climbing, "Return from treading water");
        double rail = hull.Spec.Beam / 2;
        bool braced = false, cleared = false;
        for (int i = 0; i < 2 * hz && boat.Climbing; i++)
        {
            double before = Distance();
            Frame();
            Check(Distance() <= before + 1e-8 && before - Distance() < 3 / (double)hz, "Continuous inward travel");
            if (boat.Progress is > .33 and < .38)
                braced |= Distance() > rail + .28 && Distance() < rail + .42 && player.Feet < .03;
            if (before > rail && Distance() <= rail)
                cleared = player.Feet > hull.Spec.Deck * .8;
        }
        Check(braced && cleared && boat.Aboard && Distance() < 1e-6, $"Brace outside, rise, then board at {hz} Hz");

        Check(player.Swim.Scuba == scuba && !player.Swim.Swimming, "Reboarding preserves equipment");
        boat.LeaveForTravel();
        Place(player, 4.2 * Cos(hull.Yaw), 4.2 * Sin(hull.Yaw));
        Check(boat.Transfer() == "" && boat.Climbing, "Reach from the outer boarding range");
        for (int i = 0; i < 3 * hz && boat.Climbing; i++)
        {
            double before = Distance();
            Frame();
            Check(before - Distance() < 3.5 / hz, "Long approach does not lunge to the rail");
        }
        Check(boat.Aboard && Distance() < 1e-6, "Finish long approach");
    }

    private static void JumpAndClimb(Lake lake)
    {
        var types = new HashSet<string>();
        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var boats = new Rowboat(lake, cast, player, seed: 42);
        void Tick(double seconds)
        {
            for (int i = 0; i < Round(seconds / Dt); i++) boats.Tick(Dt, 0, 0, false, 7);
        }
        foreach (var boat in boats.Fleet)
        {
            if (!types.Add(boat.Spec.Kind)) continue;
            // Use the reserved launch lane to exercise every type away from the dock.
            (boat.X, boat.Z) = boat.Dock.Offset(Boat.BerthAlong + 23, boat.Side * Boat.BerthOffset);
            Place(player, boat.X, boat.Z);
            Check(boats.Transfer() == "", $"{boat.Spec.Name} setup boards");
            Tick(2);
            Check(boats.Aboard && boats.Current == boat, $"{boat.Spec.Name} setup at deck");
            cast.Press();
            Check(boats.Jump() == "Bring in your line first" && boats.Aboard, $"{boat.Spec.Name} line-out restriction");
            cast.Reset();
            Check(boats.Jump() == "" && boats.Jumping && boats.Leaving && !boats.Aboard, $"{boat.Spec.Name} jumps");
            Tick(.4);
            Check(boats.Transferring && boats.Jumping && player.Feet > 0, $"{boat.Spec.Name} jump clears the water");
            Tick(.35);
            Check(!boats.Transferring && !boats.Jumping && player.Swim.Water > 0 && player.Feet <= 0,
                $"{boat.Spec.Name} lands in water");
            if (player.Swim.Swimming)
            {
                player.Swim.Depth = .6;
                Check(boats.Hint == "" && boats.Transfer() == "Surface first to board", $"{boat.Spec.Name} reboarding requires surface");
                player.Swim.Depth = 0;
                player.Tick(0, 0, 0, false, false);
            }
            Check(boats.Hint == "Climb into " + boat.Spec.Name && boats.Transfer() == "", $"{boat.Spec.Name} reboards from water");
            Tick(1.3);
            double wet = player.Swim.Wet;
            Check(boats.Aboard && boats.Current == boat && !player.Swim.Swimming && player.Swim.Water == 0 &&
                player.Feet == boat.Spec.Deck && wet > .4, $"{boat.Spec.Name} reaches dry deck with wet clothing");
            Tick(1);
            Check(Abs(wet - player.Swim.Wet - 1d / 75) < 1e-6, $"{boat.Spec.Name} dries aboard");
            Check(boats.Jump() == "", $"{boat.Spec.Name} can jump again");
            Tick(1);
        }
        Check(types.Count == 7, "Jump coverage includes the full fleet design set");
    }
}
