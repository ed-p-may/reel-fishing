using System;
using static System.Math;
using static WaterColumn;

public sealed record SpeciesProfile(
    int Id, string Name, int Min, int Max, int Group, double Speed, double Lo, double Hi, double Score,
    string Lure, string Tip, WaterState State, double Cold, double Summer, double Twilight, double Stable,
    bool Late, double Autumn, double Spring, double Fall)
{
    internal double Density { get; set; }
}

public readonly record struct HoldingSite(double Depth, double Quality, bool Nest, bool Spawning, double Temp);

public static class Ecology
{
    // Order matches the specimen models and historical catches. Lengths are in
    // inches; group size and cruise speed (m/s) are gameplay estimates.
    private static readonly (string Name, int Min, int Max, int Group, double Speed)[] Species =
    [
        ("Rainbow trout", 10, 21, 3, .58), ("Yellow perch", 6, 14, 15, .27),
        ("Chain pickerel", 14, 26, 1, .07), ("Largemouth bass", 9, 21, 1, .24),
        ("Black crappie", 6, 15, 9, .22), ("Bluegill", 4, 10, 12, .13),
    ];
    // Share of activity lost at night. Shorter sight already lowers the odds in the dark.
    private static readonly double[] Darkness = [.31, .39, .28, .2, .1, .41];
    private static readonly double[] WarmLimits = [21.1, 28, 31, 33, 30, 33];
    private static readonly double[] OxygenFloors = [4, 1.8, 1.7, 2, 1.7, 1.7];
    private static readonly double[] SpawnStart = [0, 7, 4, 16, 14];
    private static readonly double[] SpawnEnd = [0, 11, 10, 21, 20];

    public static (int Lo, int Hi) Refuge(WaterState state)
    {
        var basin = WaterColumn.Basin(state);
        int lo = 0, hi = 0;
        for (int depth = 1; depth <= 52; depth++)
        {
            var sample = Sample(state, basin, depth);
            if (sample.Temp >= 21.1 || sample.Oxygen < 5) continue;
            if (lo == 0) lo = depth;
            hi = depth;
        }
        return (lo, hi);
    }

    public static SpeciesProfile[] GetProfiles(WaterState state)
    {
        double top = state.Top, light = state.Light, trend = state.Trend, date = state.Date;
        double spring = Fade(3, 4, date) * Fade(7.6, 6.1, date);
        double fall = Fade(8.7, 9.8, date) * Fade(12.5, 11, date);
        double cold = Fade(14, 4, top);
        double summer = Fade(15, 22, top);
        double twilight = Fade(-.16, .04, state.Sun) * Fade(.6, .09, state.Sun);
        double day = Fade(0, .35, light);
        double perchDay = .65 * Fade(-.08, .28, state.Sun) + .35 * day;
        double stable = fall * Fade(-1, 0, trend) * Fade(17, 11, top);
        var trout = Refuge(state);
        double compression = Fade(14, 21, top);
        double upper = Max(trout.Lo, 1 + compression * (state.Mixed + 1));
        double troutLimit = Min(trout.Hi, 13 + (trout.Hi - 13) * compression);
        double pickerelRun = spring * Fade(3, 5, top) * Fade(11, 9, top);
        double perchRun = spring * Fade(5, 7, top) * Fade(12, 11, top);
        double shallow = spring * Fade(5, 11, top) * Fade(24, 18, top);
        double crappieShallow = spring * Fade(2, 7, top) * Fade(25, 19, top);
        double blueSpawn = Fade(17, 21, top) * Fade(9, 8.7, date);
        double autumn = fall * Fade(17, 11, top);
        bool late = fall > .25 && top < 14;
        SpeciesProfile Profile(int id, double lo, double hi, double score, string lure, string tip)
        {
            var (name, min, max, group, speed) = Species[id];
            return new(id, name, min, max, group, speed, Max(1, lo), hi,
                score * (1 - Darkness[id] * Fade(-.05, -.2, state.Sun)), lure, tip, state,
                id == 0 ? TroutCold(top) : cold, summer, twilight, stable, late, autumn, spring, fall);
        }
        return
        [
            Profile(0, upper, troutLimit, .52 + .37 * day + .24 * twilight,
                "Silver spoon", upper > 1 ? "Let the spoon sink into cool, oxygenated water. Check oxygen before fishing deeper." :
                    "Search deep points and open water. Pause between slow turns to sweep different depths."),
            Profile(1, 5 + 3 * cold, 21 + 11 * cold, .21 + .82 * perchDay + .12 * twilight,
                "Marabou jig", perchRun > .1 ? "Look for spawners in 2 to 10 ft near weeds and brush. Non-spawning schools stay out on deeper flats." :
                    "Hop a jig along a gentle flat. If deep oxygen drops, fish higher off the bed or move shallower."),
            Profile(2, 2 + 3 * cold - 3 * pickerelRun + 2 * summer, 9 + 6 * cold - 7 * pickerelRun + 4 * summer,
                .58 + .3 * day + .25 * twilight, cold > .5 ? "Silver spoon" : "Minnow jerkbait",
                pickerelRun > .1 ? "Check flooded weeds in 1 to 3 ft near ice-out. Work a spoon through the gaps." :
                    "Twitch and pause across weed gaps. In winter, check deeper weed edges and drop-offs."),
            Profile(3, 1 + (1 + 8 * cold) * (1 - shallow), 8 + (4 + 9 * cold) * (1 - shallow),
                (1 - cold * .72) * (.82 + twilight * .38),
                late || cold > .4 ? "Soft worm" : twilight > .5 ? "Surface popper" : "Perch crankbait",
                late ? "Fish breaks beside green weeds. Try shallow shelves on mild afternoons and deeper drops after cold snaps." :
                    cold > .4 ? "Drag a worm slowly down a drop-off and let it sit." :
                    "Work shaded weed edges and dock pilings where baitfish gather."),
            Profile(4, 2 + (4 + 2 * cold) * (1 - crappieShallow), 8 + (8 + 6 * cold) * (1 - crappieShallow),
                .83 + .4 * twilight - .29 * light,
                "Marabou jig", "Look for suspended schools off weed edges or breaks. Jiggle a small jig just above the fish."),
            Profile(5, 2 + 9 * cold * (1 - spring) - blueSpawn, 8 + 11 * cold * (1 - spring) + 5 * summer,
                (.25 + day * .74 + (.15 + .42 * summer) * twilight) * (1 - cold * .5),
                "Marabou jig", "Work a tiny jig inside weed pockets. Bigger bluegill often suspend just beyond the outer edge."),
        ];
    }

    public static double Viability(int id, WaterSample sample) =>
        Fade(WarmLimits[id], WarmLimits[id] - 3, sample.Temp) *
        Fade(OxygenFloors[id], OxygenFloors[id] + 2, sample.Oxygen);

    public static double TroutCold(double temp) => .35 * Fade(10, 0, temp);

    private static bool Breeding(int id, WaterState state, double size)
    {
        double date = state.Date, top = state.Top;
        if (id == 0 || size <= .23 || date < 3 || date >= 9 || state.Frozen > .5) return false;
        if (id == 5)
        {
            // Size staggers repeat breeding bouts through the summer.
            double phase = (date - 3) * 30 + size * 16;
            return top is >= 19 and <= 27 && phase % 24 < 12;
        }
        double temp = top + 4 * (size - .5);
        return date < (id <= 2 ? 6 : 7.5) && temp >= SpawnStart[id] && temp <= SpawnEnd[id];
    }

    public static HoldingSite? Holding(SpeciesProfile s, HabitatSite site, double size, double variety)
    {
        int id = s.Id;
        var state = s.State;
        double cold = s.Cold, summer = s.Summer, stable = s.Stable;
        var water = site.Station;
        double bed = water.Bed, cover = water.Cover, silt = water.Silt, shade = water.Shade;
        double slope = site.Slope, prey = site.Prey;
        bool spawning = Breeding(id, state, size);
        bool nest = spawning && id >= 3 && variety < .45;
        double edge = 4 * cover * (1 - cover);
        double adult = Fade(.32, .7, size);
        double room = bed - .65;
        if (room < .6 || s.Hi == 0) return null;
        double target = s.Lo + (s.Hi - s.Lo) * variety, quality = 1;
        switch (id)
        {
            case 0:
                target = Max(1, target);
                if (water.Inflow > .08 && water.InletTemp < state.Top && bed < s.Lo)
                {
                    target = Min(room, 1 + variety * 4);
                    quality = water.Inflow * 3 * (1 - silt * .85);
                }
                else quality = Fade(s.Lo - 2, s.Lo + 1, bed) * (1 - silt * .7);
                quality *= .48 + prey;
                break;
            case 1:
                target = room - .3 - variety * 1.6;
                quality = .42 + .4 * prey + (1 - slope) * .48;
                if (spawning) quality *= (.4 + cover) * Fade(14, 10, bed) * (1.2 - slope);
                break;
            case 2:
                target = room * (.42 + variety * .46 + .1 * summer);
                quality = .09 + cover * 1.8 + edge + .3 * slope * cold;
                quality *= (.45 + prey) * (1 - summer * Fade(22, 27, state.Top + water.Warming) *
                    Fade(9, 2, bed) * (.9 - .35 * shade));
                if (spawning) quality *= Fade(5, 3, bed) * (.1 + cover) * (1.2 - slope);
                else quality += cold * (.12 + .68 * slope + .6 * prey) * Fade(2, 11, bed);
                break;
            case 3:
                target += 3 * water.Exposure * summer - stable * water.Warming;
                target -= s.Twilight * summer * (1 + .65 * state.SolarGain);
                target -= 2 * state.Trend * s.Autumn;
                quality = (.26 + edge + shade * summer + slope * (.4 + cold)) * (.35 + prey);
                quality *= 1 + s.Spring * cold * water.Warming * .5;
                quality *= 1 + s.Autumn * (slope + edge + water.Warming * stable * .35 - .55);
                break;
            case 4:
                target -= s.Twilight * 3;
                target += 2 * variety * s.Fall;
                quality = (.44 + edge + slope * .55) * (.35 + prey) * (1 - .12 * silt);
                break;
            case 5:
                target += adult * (5 * summer + 2 * water.Exposure) - (1 - adult) * 3 * (1 - cold);
                quality = (1 - adult) * (.08 + 2 * cover + shade) + adult * (.46 + edge + prey * .42);
                if (cold != 0) quality += cold * slope;
                break;
        }
        if (water.Dock && id is 3 or 4 or 5) quality *= 1.9;
        if (nest)
        {
            quality *= Fade(id == 3 ? 4.5 : 7, 3, bed) * (1.2 - slope);
            target = room - .15;
        }
        if (id == 1 && !spawning)
        {
            quality *= .25 + .75 * Fade(2 + cold * 3, 8 + cold * 5, bed);
            quality *= 1 - .5 * s.Spring * Fade(18, 10, bed);
        }
        if (id == 3)
            quality *= 1 - s.Autumn * Fade(7 + cold * 5 - stable * Min(4, 2 * water.Warming), 1, bed);
        if (id is 4 or 5 && !nest)
        {
            double winter = cold * (1 - s.Spring) * (1 - s.Fall * .85);
            quality *= 1 - winter * Fade(11, 2, bed) * (.9 - .5 * cover);
            quality *= 1 + s.Spring * cold * (water.Warming + .65) * Fade(13, 3, bed);
        }
        double depth = Clamp(target, .55, room);
        var env = Sample(state, water, depth);
        while (env.Oxygen < (id == 0 ? 5 : 3.5) && depth > 1.5) env = Sample(state, water, --depth);
        double gap = id <= 2 && spawning ? 0 : Max(0, Max(s.Lo - bed, bed - s.Hi));
        if (id == 4 && !nest) quality *= Fade(1, Max(3, s.Lo), bed);
        double offshore = id is 0 or 4 ? 1 : id == 5 ? adult * Fade(9, 18, state.Top) : 0;
        quality *= offshore + (1 - offshore) * Exp(-gap / (id is 1 or 2 ? 3 : 6));
        if (id == 4 && !nest && bed > 4 && depth > bed - 1.5) depth = bed - 1.5;
        if (id == 0) quality *= Fade(21.1, 17, env.Temp);
        env = Sample(state, water, depth);
        quality *= Viability(id, env) * HabitatWeight(id, cover, bed, depth);
        return quality > .01 ? new(depth, quality, nest, spawning, env.Temp) : null;
    }

    private static double HabitatWeight(int id, double cover, double bed, double depth) => id switch
    {
        0 => 1 - .63 * cover,
        1 => 1 + .3 * cover,
        2 => .77 + 1.65 * cover,
        3 => .87 + cover * (2.65 - 2.08 * cover),
        4 => 1 + cover * (1.83 - 1.78 * cover) * (depth < bed - 1 ? 1 : .25),
        5 => .75 + 1.5 * cover,
        _ => 1,
    };

    private static readonly double[][] Appeal =
    [
        [1, .48, .72, .35, .08, .69], [.64, .38, .14, .19, .03, 1], [.9, .89, 1, .32, .92, .38],
        [.62, .94, .92, 1, .9, .73], [.3, .18, .34, .06, .02, 1], [.05, .03, .1, .32, .24, .77],
    ];
    private static readonly double[][] Moves =
    [
        [1, .66, .8, .48, .6], [.7, .19, .4, .9, 1], [.8, 1, 1, .35, .53], [.85, .85, 1, .58, .86],
        [.79, .14, .34, 1, .71], [.5, .07, .12, 1, .79],
    ];
    private static readonly double[] Pause = [.63, .31, .76, .91, .38, .85];
    private static readonly double[] Rest = [.66, .85, .95, .9, 1, .94];
    private static readonly double[] BluegillFit = [1, 1, .02, .06, .04, 1];

    public static double Attraction(SpeciesProfile s, int lure, int action, double depth, double bed, Resident? fish = null) =>
        Attraction(s, lure, action, depth, bed, fish?.Water.Temp ?? s.State.Top, fish?.Bed - fish?.Depth > 3);

    internal static double Attraction(SpeciesProfile s, int lure, int action, double depth, double bed,
        double temp, bool suspended)
    {
        int id = s.Id;
        double cold = id == 0 ? TroutCold(temp) : s.Cold;
        double bottom = id == 1 && !suspended ? .18 + .82 * Fade(4, 1, bed - depth) : 1;
        double rest = Rest[id] + cold * (id == 3 ? .5 : .17);
        double motion = action < 0 ? Pause[lure] * rest : Moves[id][action];
        double chase = action == 1 ? 1 - cold * (id == 2 ? .46 : .87) : 1;
        double appetite = id == 3 ? 1 + s.Autumn * .26 * Min(0, s.State.Trend) : 1;
        return s.Score * Appeal[id][lure] * motion * chase * appetite * bottom;
    }

    public static double HookFit(SpeciesProfile s, int lure, Resident? fish = null) =>
        HookFit(s, lure, fish?.Length ?? s.Max);

    internal static double HookFit(SpeciesProfile s, int lure, double size)
    {
        if (s.Id == 5) return Fade(3, 9, size) * BluegillFit[lure];
        if (s.Id == 1 && lure != 5) return Fade(5, 12, size);
        if (s.Id == 2 && lure is 2 or 3) return .6 + .4 * Fade(14, 24, size);
        return 1;
    }
}
