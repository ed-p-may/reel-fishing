using System;
using System.Collections.Generic;
using System.Linq;
using static System.Math;
using static WaterColumn;

public sealed record LessonSpot(string Name, double X, double Z, IReadOnlyList<int> Species, string Lesson);

public sealed record LessonPlan(string Name, int Id, int Lure, int Action, int Feet, WaterSample Env,
    double Score, double Seconds, string Why, bool Slow)
{
    public string Start => Seconds > 0
        ? FormattableString.Invariant($"Count down {Seconds:0.#} seconds after splashdown.")
        : Casting.DiveDepth(Lure, Action) > 0
            ? "Reel to dive, watching your depth as you pass the mark."
            : "Fish it right on top.";
}

public sealed record LessonAdvice(HabitatSite Site, IReadOnlyList<LessonPlan> Plans,
    string Season, string Trend, string Note);

public static class Advice
{
    // Landmarks are in lake metres. Species lists give each lesson a fixed teaching focus.
    public static IReadOnlyList<LessonSpot> Spots { get; } = Array.AsReadOnly<LessonSpot>(
    [
        new("Dock drop-off", -445, -739, Array.AsReadOnly<int>([3, 4, 0]),
            "Tight contour lines mark a sharp drop. Cast past the break and lift your rod tip as the bottom climbs back toward you."),
        new("Deep basin", -70, -155, Array.AsReadOnly<int>([0, 4]),
            "Watch for suspended fish over deep water. Track your lure depth on the cast profile as it falls."),
        new("Lily Brook inlet", 490, -101, Array.AsReadOnly<int>([5, 2, 3, 0]),
            "This inlet runs shallow. Cast across the flow and start reeling before your lure hits bottom."),
        new("Island weed edge", -330, 460, Array.AsReadOnly<int>([2, 3, 4]),
            "The shelf drops off east of the island. Cast along a contour to keep your lure at a steady height above the bed."),
        new("South flat", -230, 875, Array.AsReadOnly<int>([1, 5, 4]),
            "Wide contours show a gentle flat. Fan casts left and right to locate a moving school."),
    ]);
    private static readonly string[] Seasons = ["Winter", "Spring", "Summer", "Fall"];
    private static readonly double[] Sizes = [.15, .4, .65, .85];
    private static readonly double[] Preferences = [.1, .3, .5, .7, .9];

    public static LessonAdvice At(WaterColumn column, LessonSpot spot, EcologyConditions conditions,
        IReadOnlyList<SpeciesProfile>? residents = null)
    {
        var lake = State(conditions);
        var site = column.Habitat(lake, spot.X, spot.Z);
        var profiles = Ecology.GetProfiles(lake);
        var plans = spot.Species.Select(id => Plan(profiles[id], site, residents?[id].Density ?? 0))
            .OfType<LessonPlan>().OrderByDescending(plan => plan.Score).Take(2).ToArray();
        var weather = conditions.Weather;
        string trend = weather.Temps.Count == 0 ? "Seasonal estimate" :
            (weather.Trend > 0 ? "Warming" : weather.Trend < 0 ? "Cooling" : "Steady") + " week";
        return new(site, plans, Seasons[lake.Month % 12 / 3], trend, Note(lake, site.Station, weather));
    }

    private static (int Lure, int Action)[] Techniques(SpeciesProfile species) => species.Id switch
    {
        0 => [(0, 0)],
        1 => [(5, 4)],
        2 => [(2, 2), (0, 2)],
        3 when species.Cold > .4 || species.Late => [(3, 4)],
        3 when species.Twilight > .5 => [(4, 2), (1, 2), (2, 2), (3, 4)],
        3 => [(1, 2), (2, 2), (3, 4)],
        _ => [(5, 3)],
    };

    private static LessonPlan? Plan(SpeciesProfile species, HabitatSite site, double density)
    {
        // Vary possible holding stations and lengths independently of the resident schools.
        var station = site.Station;
        var samples = new List<(double Weight, HoldingSite Home, WaterSample Env, double Length)>(Sizes.Length * Preferences.Length);
        foreach (double size in Sizes)
        foreach (double preference in Preferences)
        {
            if (Ecology.Holding(species, site, size, preference) is not HoldingSite home) continue;
            var env = Sample(species.State, station, home.Depth);
            // Once the lake is stocked, rank by the chance that a school holds here.
            double weight = density > 0 ? 1 - Exp(-density * home.Quality) : home.Quality;
            samples.Add((weight, home, env, species.Min + size * (species.Max - species.Min)));
        }

        if (samples.Count == 0) return null;
        bool spawning = samples.Any(sample => sample.Home.Spawning);
        LessonPlan? best = null;
        foreach (var (lure, action) in Techniques(species))
        {
            double sink = Casting.SinkRate(lure);
            int fixedDepth = (int)Casting.DiveDepth(lure, action);
            int first = sink > 0 ? 1 : fixedDepth;
            double last = sink > 0 ? station.Bed : fixedDepth;
            for (int feet = first; feet < station.Bed && feet <= last; feet++)
            {
                var env = Sample(species.State, station, feet);
                if (Ecology.Viability(species.Id, env) == 0 || species.Id == 0 && env.Oxygen < 5) continue;
                double score = 0;
                foreach (var (weight, home, holdingWater, length) in samples)
                    score += weight * Population.StationResponse(species, station, home, holdingWater, length, lure, action, feet);
                if (score <= (best?.Score ?? 0)) continue;
                double seconds = sink > 0 ? Floor(10 * feet / sink + .5) / 10 : 0;
                best = new(species.Name, species.Id, lure, action, feet, env, score, seconds,
                    Reason(species, station, feet, spawning), species.Score <= .56);
            }
        }
        return best;
    }

    private static string Reason(SpeciesProfile s, WaterSite site, int feet, bool spawning) => s.Id switch
    {
        0 when feet > 13 => "Trout hold in cool, oxygenated water. Use a slow reel to keep the spoon in that band.",
        0 => "Trout still chase in cold water. Try a few brisk turns, then pause to let the spoon flutter.",
        1 when spawning && site.Bed <= 10 =>
            "Perch scatter eggs over weeds and brush. Work a jig close to the bed in 2 to 10 ft.",
        1 when site.Bed - feet > 3 => "Perch may suspend above the bed. Work short lifts through that depth.",
        1 => "Look for perch feeding along the bottom. Let the jig settle back down after each lift.",
        2 when spawning && site.Bed < 5 =>
            "Pickerel pair up near ice-out. Check gaps in the shallowest weeds, often in 1 to 3 ft.",
        2 when site.Cover > .2 => "Pickerel ambush from thick weeds. Twitch through an open gap, pause, and probe the next pocket.",
        2 => "With sparse weeds, work a twitch and pause along the drop so a pickerel can ambush.",
        3 when feet == 0 => "Bass often come shallow in dim light. Pop twice and let the rings settle.",
        3 when s.Autumn > .25 && s.State.Trend < -.3 =>
            "Cooling fall water slows bass down. Fish slowly along the deeper side of the break.",
        3 when s.Cold > .4 || s.Late => "Cold bass rarely chase far. Give the worm one gentle lift, then let it sit.",
        3 => "Bass patrol edges and cover here. Mix short pauses into your retrieve.",
        4 => "Crappie feed upward. Keep the jig just above the pale fish arches on your cast profile.",
        _ => "Bluegill may nip a big worm and miss the hook. Jiggle a small jig right in the school.",
    };

    private static string Note(WaterState lake, WaterSite site, WeatherState weather)
    {
        if (site.Silt > .12)
            return "Runoff muddies this inlet and cuts visibility. Cast near the clearer outer edge.";
        if (Sample(lake, site, site.Bed).Oxygen < 3)
            return "Oxygen is low on the bottom. Fish higher in the water column even when deep water is cold.";
        if (lake.Sun < -.16)
            return "Fish slow down and see less in the dark. Make shorter casts right over likely cover.";
        if (weather.Rain)
            return "Rain dims the water. Keep your lure close to the fish and watch for strikes on the pause.";
        if (site.Warming > .5 && lake.Afternoon)
            return "Afternoon sun has warmed this shelf. Work the shallow edge before dark.";
        if (lake.Sun < .18)
            return "In dim light, try higher in the water column before fishing deep.";
        if (site.Cover > .4)
            return "Heavy weeds shelter baitfish but block strikes. Aim for clean lanes beside the green marks.";
        if (lake.Top < 10)
            return "Cold water slows bass more than trout. Give bass extra time between lifts.";
        return "";
    }
}
