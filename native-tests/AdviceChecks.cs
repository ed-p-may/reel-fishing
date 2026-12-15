using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

internal static class AdviceChecks
{
    private static void Check(bool test, string label)
    {
        if (!test) throw new InvalidDataException(label);
    }

    public static void Run(Lake lake)
    {
        var column = new WaterColumn(lake);
        var dock = Advice.Spots[0];
        var basin = Advice.Spots[1];
        var brook = Advice.Spots[2];
        var weeds = Advice.Spots[3];
        var flat = Advice.Spots[4];
        var weather = FieldChecks.Weather;
        var summer = new EcologyConditions(7, 25, weather with { Cloud = .1, Wind = 3 }, 1);
        var winter = new EcologyConditions(1, 15, weather, .45);
        LessonAdvice At(LessonSpot spot, EcologyConditions conditions) => Advice.At(column, spot, conditions);
        LessonPlan? Plan(LessonSpot spot, EcologyConditions conditions, int id) =>
            At(spot, conditions).Plans.FirstOrDefault(plan => plan.Id == id);
        LessonPlan Target(LessonSpot spot, EcologyConditions conditions, int id) =>
            Plan(spot, conditions, id) ?? throw new InvalidDataException($"{spot.Name} lacked target {id}.");

        var (x, z, _, _) = lake.DockStart;
        double range = double.Hypot(dock.X - x, dock.Z - z);
        Check(range < 63, "First note is within range from the dock.");
        Check(At(dock, summer).Site.Slope > .75, "Dock note sits at a sharp drop.");
        Check(lake.Depth(basin.X, basin.Z) > 40, "Basin note sits in deep water.");
        Check(At(flat, summer).Site.Slope < .25, "South flat has a gentle slope.");
        Check(At(weeds, summer).Site.Station.Cover > At(weeds, winter).Site.Station.Cover * 3,
            "Summer weed cover increases at the island.");
        Check(Advice.Spots.All(spot => lake.Depth(spot.X, spot.Z) > 1.5), "Lessons are over water.");

        var dockJig = Target(dock, summer, 4);
        var sim = new Casting(lake) { Lure = dockJig.Lure, Action = dockJig.Action };
        sim.Press();
        sim.Tick((range - 19) / (44 * .84), x, z, false);
        sim.Release(x, z, Math.Atan2(dock.X - x, z - dock.Z));
        for (int step = 0; step < 40 && sim.State == CastState.Flight; step++) sim.Tick(.05, x, z, false);
        Check(sim.State == CastState.Fish && Math.Abs(sim.Bed - lake.Depth(dock.X, dock.Z)) < .01,
            "Dock lesson cast lands at its surveyed bed.");
        for (int step = 0; step < Math.Round(dockJig.Seconds * 20); step++) sim.Tick(.05, x, z, false);
        Check(Math.Abs(sim.Depth - dockJig.Feet) < .15, "Count after splashdown reaches the lesson depth.");

        var trout = Target(basin, summer, 0);
        Check(trout.Feet is > 16 and < 26 && Casting.Lures[trout.Lure] == "Silver spoon" &&
            Casting.Actions[trout.Action] == "Slow reel" && trout.Why.Contains("slow reel"),
            "Summer trout lesson uses the cool layer and a slow spoon.");
        Check(At(basin, summer).Note.StartsWith("Oxygen") && Target(basin, winter, 0).Feet < trout.Feet,
            "Basin notes report low summer oxygen and shallower winter trout.");
        Check(Plan(dock, winter, 0) is not null && Plan(dock, summer, 0) is null,
            "Trout leave the hot dock shallows.");

        var shower = summer with { Weather = summer.Weather with { Rain = true, Rate = .05 } };
        var wet = shower with { Weather = shower.Weather with {
            Precip = [0, 0, 0, 0, 1, 1, 1], Temps = [70, 70, 70, 70, 70, 70, 70] } };
        Check(At(brook, shower).Note.StartsWith("Rain") && At(brook, wet).Note.StartsWith("Runoff") &&
            !At(flat, wet).Note.Contains("Runoff"), "Wet weeks affect Lily Brook separately from a first shower.");
        Check(At(brook, winter).Trend == "Seasonal estimate" && At(brook, wet).Trend == "Steady week",
            "Lesson distinguishes offline weather from a week of observations.");

        var fall = new EcologyConditions(10, 22, weather);
        var cooling = Target(weeds, fall with { Weather = weather with { Trend = -10 } }, 3);
        var warming = Target(weeds, fall with { Weather = weather with { Trend = 10 } }, 3);
        Check(cooling.Feet > warming.Feet && Casting.Lures[cooling.Lure] == "Soft worm" && cooling.Why.Contains("Cooling"),
            "Cooling fall water deepens the bass presentation.");
        Check(Target(basin, summer with { Altitude = .06, Azimuth = 4.3 }, 4).Feet < Target(basin, summer, 4).Feet,
            "Low summer sun raises crappie in the water column.");
        Check(Target(basin, summer with { Altitude = -1 }, 0).Slow, "Night trout note indicates a slow bite.");

        var seen = new HashSet<int>();
        for (int month = 1; month <= 12; month++)
        foreach (double altitude in new[] { .05, .8, -.7 })
        foreach (var spot in Advice.Spots)
        {
            var advice = At(spot, new(month, 15, weather, altitude));
            Check(advice.Plans.Count <= 2, "A lesson offers at most two target species.");
            foreach (var plan in advice.Plans)
            {
                seen.Add(plan.Id);
                Check(plan.Score > 0 && Ecology.Viability(plan.Id, plan.Env) > 0 &&
                    (plan.Id != 0 || plan.Env.Oxygen >= 5), "Suggestions fit the local water.");
                Check(plan.Feet >= 0 && plan.Feet < advice.Site.Station.Bed, "Target stays above the bed.");
                Check(plan.Action >= 0 && plan.Action < Casting.Actions.Length, "Target has a valid retrieve.");
                double dive = Casting.DiveDepth(plan.Lure, plan.Action);
                double sink = Casting.SinkRate(plan.Lure);
                Check(dive > 0 ? plan.Feet <= dive && plan.Seconds == 0 :
                    sink == 0 ? plan.Feet == 0 && plan.Seconds == 0 : plan.Feet > 0 && plan.Seconds > 0,
                    "Presentation fits the lure and retrieve.");
            }
        }
        Check(seen.Count == 6, "Every species has a suitable lesson during the year.");
        Check(At(dock with { X = 1300, Z = 1300 }, winter).Plans.Count == 0, "Dry sites offer no targets.");

        Check(Target(basin, winter, 0).Why.Contains("chase in cold water"), "Winter trout lesson explains cold-water activity.");
        var residents = Ecology.GetProfiles(WaterColumn.State(winter));
        foreach (var species in residents) species.Density = species.Id == 0 ? .001 : .2;
        Check(At(basin, winter).Plans[0].Id == 0 && Advice.At(column, basin, winter, residents).Plans[0].Id == 4,
            "Lessons rank species by their chance of being present.");
        var spring = new EcologyConditions(4, 28, weather, .6);
        Check(Target(flat, spring, 1).Why.Contains("2 to 10 ft") &&
            Target(brook with { Species = [2] }, spring, 2).Why.Contains("1 to 3 ft") &&
            !Target(flat, summer, 1).Why.Contains("eggs"), "Spawning advice is specific to season and species.");
        Check(Plan(brook with { Species = [0] }, summer with { Weather = summer.Weather with { Mean = 52, Precip = [1, 1] } }, 0)
            is null, "A cool creek plume can still offer poor trout habitat.");
        var blue = Target(flat with { Species = [5] }, summer, 5);
        Check(Casting.Lures[blue.Lure] == "Marabou jig" && blue.Why.Contains("miss the hook"),
            "Bluegill lesson explains lure size.");
        Console.WriteLine("Fishing notes, suggested tackle and counts, seasonal depths, runoff and reachability passed.");
    }
}
