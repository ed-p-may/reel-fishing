using System;
using System.Collections.Generic;
using System.Linq;
using static System.Math;
using static WaterColumn;
using static Ecology;

public sealed class Resident(int key, int id, double length, double phase, double dx, double dz, double lift)
{
    public int Key { get; } = key;
    public int Id { get; } = id;
    public double Length { get; } = length;
    public double X { get; internal set; }
    public double Z { get; internal set; }
    public double Depth { get; internal set; }
    public double Bed { get; internal set; }
    public double Yaw { get; internal set; }
    public WaterSample Water { get; internal set; }
    public int SchoolSize => School.Fish.Length;
    public bool Nest => School.Home.Nest;
    public bool Spawning => School.Home.Spawning;
    public double HomeX => School.Site.X;
    public double HomeZ => School.Site.Z;
    public double HomeDepth => School.Home.Depth;
    internal double Phase { get; } = phase;
    internal double Side { get; } = dx;
    internal double Offset { get; } = dz;
    internal double Lift { get; } = lift;
    internal double Seen { get; set; } = double.NaN;
    internal School School { get; set; } = null!;
}

internal sealed record School(
    SpeciesProfile Species, HabitatSite Site, HoldingSite Home, double Radius, double Commute,
    double Pace, double Phase, Resident[] Fish);

public sealed class Population(Lake lake)
{
    private const int Spacing = 12;
    // These targets control encounters. The sampling cells cover every third
    // row and column of survey water.
    private static readonly int[] EncounterTargets = [800, 5500, 360, 520, 4000, 5200];
    private static readonly double[] Extent = [22, 12, 1.4, 6, 10, 4];
    private static readonly double[] Sight = [6, 3, 4, 5, 3.8, 2.3];
    private static readonly double[] Senses = [.17, .08, .26, .37, .48, .07];
    private static readonly double[] Signal = [1, 1.08, .99, .67, 1.1, .74];
    private static readonly double[] Motion = [.94, 1.08, 1.04, .86, .93];
    private static readonly double[] VerticalReach = [5.2, 2.8, 4.5, 5.5, 4, 2];

    private readonly Dictionary<int, IReadOnlyList<School>> cells = [];
    private readonly List<Resident> near = [];
    private readonly Dictionary<int, double> resting = [];
    private readonly Dictionary<int, Inspection> inspections = [];
    private readonly double[] travel = new double[6];
    private SpeciesProfile[] profiles = [];
    private EcologyConditions? current;
    private EcologyConditions live;
    private long skySecond = long.MinValue;
    private Resident? hooked;
    private double time, still;
    private double? daylight, dispersion;

    public IReadOnlyList<Resident> Fish => near;
    public WaterColumn Column { get; } = new(lake);
    public WaterState Environment { get; private set; }
    public IReadOnlyList<SpeciesProfile> Profiles => profiles;
    public double Time => time;

    private sealed class Inspection(int lure)
    {
        public readonly int Lure = lure;
        public double Last;
        public double Duration;
    }

    private struct RandomDraw(uint seed)
    {
        private uint state = seed;
        public double Next()
        {
            state = unchecked(1664525u * state + 1013904223u);
            return state / 4294967296.0;
        }
    }

    public void Advance(DateTimeOffset now, WeatherState weather, double x, double z, double dt)
    {
        long second = now.ToUnixTimeSeconds();
        if (second != skySecond)
        {
            live = EcologyConditions.At(now, weather, Solar.At(now));
            skySecond = second;
        }
        Advance(live with { Weather = weather }, x, z, dt);
    }

    public void Advance(EcologyConditions conditions, double x, double z, double dt)
    {
        double lastTime = time;
        time += dt;
        foreach (var (key, until) in resting)
            if (until <= time) resting.Remove(key);
        foreach (var (key, look) in inspections)
            if (time - look.Last > 12) inspections.Remove(key);

        Dictionary<int, Resident>? last = null;
        if (current is not EcologyConditions previous || Changed(previous, conditions))
        {
            last = near.ToDictionary(f => f.Key);
            current = conditions;
            Environment = State(conditions);
            profiles = GetProfiles(Environment);
            Balance();
            cells.Clear();
        }

        // Ease school cohesion and integrate angular travel continuously across samples.
        double sun = Fade(-.08, .28, conditions.Altitude);
        double scatter = Fade(.16, -.1, conditions.Altitude);
        daylight ??= sun;
        dispersion ??= scatter;
        daylight += (sun - daylight) * (1 - Exp(-dt / 45));
        dispersion += (scatter - dispersion) * (1 - Exp(-dt / 90));
        foreach (var s in profiles)
        {
            double lightCycle = .32 + .68 * Clamp(s.Score, 0, 1);
            double cooling = s.Id == 0 ? 1 : (1 - s.Cold * (s.Id == 2 ? .48 : .64)) / (1 - s.Cold * .42);
            travel[s.Id] += dt * lightCycle * cooling;
        }

        int cx = (int)Floor(x / Spacing), cz = (int)Floor(z / Spacing);
        near.Clear();
        for (int i = cx - 9; i <= cx + 9; i++)
        for (int j = cz - 9; j <= cz + 9; j++)
        {
            int index = i * 1000 + j;
            if (!cells.TryGetValue(index, out var schools))
            {
                schools = Place(i, j);
                cells.Add(index, schools);
            }
            for (int k = 0; k < schools.Count; k++)
            {
                var school = schools[k];
                foreach (var fish in school.Fish)
                {
                    if (fish.Key == hooked?.Key || resting.ContainsKey(fish.Key)) continue;
                    double run = fish.Id == 1 && school.Home.Spawning ? time * .25 : 0;
                    var prior = last is null ? fish : last.GetValueOrDefault(fish.Key);
                    var tracked = prior?.Seen == lastTime ? prior : null;
                    if (!Position(school, fish, travel[fish.Id] + run, dispersion.Value, daylight.Value, dt, tracked))
                        continue;
                    fish.Seen = time;
                    near.Add(fish);
                }
            }
        }
    }

    private static bool Changed(EcologyConditions a, EcologyConditions b)
    {
        static double Bucket(double v, int scale) => Floor(v * scale + .5);
        if (a.Month != b.Month || a.Day != b.Day || a.Ice != b.Ice || a.SnowCover != b.SnowCover ||
            Bucket(a.Altitude, 50) != Bucket(b.Altitude, 50) || Bucket(a.Azimuth, 100) != Bucket(b.Azimuth, 100) ||
            Bucket(a.MoonStrength, 100) != Bucket(b.MoonStrength, 100)) return true;
        var w = a.Weather;
        var n = b.Weather;
        return !ReferenceEquals(w, n) && (w.Read != n.Read || w.Mean != n.Mean ||
            w.Trend != n.Trend || w.Cloud != n.Cloud || w.Wind != n.Wind || w.Rain != n.Rain ||
            w.Rate != n.Rate || w.Snow != n.Snow || w.WindFrom != n.WindFrom || w.Today != n.Today ||
            !Same(w.Precip, n.Precip) || !Same(w.Winds, n.Winds) || !Same(w.Temps, n.Temps));
    }

    private static bool Same(IReadOnlyList<double> a, IReadOnlyList<double> b) => ReferenceEquals(a, b) || a.SequenceEqual(b);

    private static double ExpectedSize(SpeciesProfile s, HoldingSite home, double size)
    {
        if (home.Nest) return s.Id == 5 ? 4.5 : 1;
        if (s.Id == 2 && home.Spawning) return 2.5;
        if (s.Group == 1) return 1;
        double cohort = s.Id == 0 ? .59 + 1.06 * (s.Spring + s.Fall) : 1;
        return s.Group * cohort * (1.2 - size * .47);
    }

    private static Resident[] Members(SpeciesProfile s, HoldingSite home, double size, int cell, int nest, ref RandomDraw draw)
    {
        int id = s.Id;
        int count = id == 2 && home.Spawning ? 2 + (int)Floor(draw.Next() * 2) :
            home.Nest || s.Group == 1 ? 1 :
            Max(1, (int)Floor(ExpectedSize(s, home, size) * (.6 + .8 * draw.Next()) + .5));
        var fish = new Resident[count];
        for (int k = 0; k < count; k++)
        {
            double length = s.Min + (s.Max - s.Min) * Clamp(size + (draw.Next() - .5) * .25, 0, 1);
            double angle = draw.Next() * 2 * PI;
            double spread = Sqrt(draw.Next()) * (count == 1 ? 0 : id == 1 ? 5 : id == 2 ? .45 : 3);
            int key = (cell * 6 + id) * 100 + nest + k;
            fish[k] = new(key, id, Floor(length * 10 + .5) / 10, angle,
                spread * Cos(angle), spread * Sin(angle), draw.Next() - .5);
        }
        return fish;
    }

    private void Balance()
    {
        var samples = new List<(double Quality, double Count)>[profiles.Length];
        for (int id = 0; id < samples.Length; id++) samples[id] = [];
        for (int i = -60; i <= 60; i += 3)
        for (int j = -96; j <= 96; j += 3)
            Place(i, j, samples);

        foreach (var s in profiles)
        {
            double target = EncounterTargets[s.Id] * (s.Id == 0 ? 1 + .65 * (s.Spring + s.Fall) : 1);
            double rate = .1;
            for (int pass = 0; pass < 4; pass++)
            {
                double total = 0;
                foreach (var (quality, count) in samples[s.Id]) total += count * (1 - Exp(-rate * quality));
                rate = Min(3, rate * target / Max(1, total * 9));
            }
            s.Density = rate;
        }
    }

    private (double Radius, double Commute) TroutRoute(HabitatSite site, HoldingSite home, double radius, double commute)
    {
        double cos = Cos(site.Bearing), sin = Sin(site.Bearing);
        bool Clear(double along, double across) => lake.Depth(site.X + cos * along - sin * across,
            site.Z + sin * along + cos * across) > home.Depth + .55;
        double reach = radius;
        for (; reach > 1.5; reach *= .7)
        {
            bool safe = true;
            for (int i = 0; i < 16 && safe; i++)
            {
                double angle = i * PI / 8;
                safe = Clear(reach * Sin(angle), .36 * reach * Cos(angle));
            }
            if (safe) break;
        }
        for (int d = 1; d <= Ceiling(commute); d++)
        {
            if (Clear(d + reach, 0) && Clear(d, reach * .36) && Clear(d, -reach * .36)) continue;
            return (reach, d - 1);
        }
        return (reach, commute);
    }

    private IReadOnlyList<School> Place(int i, int j, IReadOnlyList<List<(double Quality, double Count)>>? samples = null)
    {
        uint seed = unchecked((uint)(i + 1234) * 73856093u ^ (uint)(j + 528) * 19349663u);
        var rand = new RandomDraw(seed);
        double x = (i + rand.Next()) * Spacing, z = (j + rand.Next()) * Spacing;
        if (lake.Depth(x, z) < 1.5) return Array.Empty<School>();
        var site = Column.Habitat(Environment, x, z);
        List<School>? schools = null;
        foreach (var s in profiles)
        {
            int id = s.Id;
            var draw = new RandomDraw(seed ^ unchecked((uint)(id + 13) * 2654435761u));
            double chance = draw.Next(), size = Pow(draw.Next(), 1.5), variety = draw.Next();
            if (Holding(s, site, size, variety) is not HoldingSite home) continue;
            if (samples is not null)
            {
                samples[id].Add((home.Quality, ExpectedSize(s, home, size)));
                continue;
            }
            if (chance >= 1 - Exp(-s.Density * home.Quality)) continue;
            double range = Extent[id] * (.4 + draw.Next() * .6) * (1 - site.Slope * .38);
            double cold = id == 0 ? TroutCold(home.Temp) : s.Cold;
            double radius = home.Nest ? .45 : range * (1 - cold * (id == 0 ? 1 : .42)) *
                (id == 3 ? 1 + s.Autumn * Environment.Trend * .33 : 1);
            double pace = s.Speed * (.6 + draw.Next() * .65) / range;
            double phase = draw.Next() * PI * 2;
            int nests = home.Nest && id == 5 ? 3 + (int)Floor(draw.Next() * 4) : 1;
            for (int n = 0; n < nests; n++)
            {
                double angle = n * PI * 2 / nests;
                var patch = n == 0 ? site : Column.Habitat(Environment, x + 1.6 * Cos(angle), z + 1.6 * Sin(angle));
                var place = n == 0 ? home : Holding(s, patch, size, variety);
                if (place is not HoldingSite nest || (n != 0 && !nest.Nest)) continue;
                var fish = Members(s, nest, size, i * 1000 + j, n, ref draw);
                var path = id == 0 ? TroutRoute(site, home, radius, phase < PI ? 17 * s.Summer : 0) : (radius, 0.0);
                var school = new School(s, patch, nest, path.Item1, path.Item2, nest.Nest ? .09 : pace, phase + angle, fish);
                foreach (var f in fish) f.School = school;
                (schools ??= []).Add(school);
            }
        }
        return schools is not null ? schools : Array.Empty<School>();
    }

    private bool HoldPosition(School school, Resident fish, Resident? previous)
    {
        if (previous is null) return false;
        if (fish == previous) return true;
        var s = school.Species;
        var state = s.State;
        var local = Column.Station(state, previous.X, previous.Z, previous.Bed,
            Column.Plants(previous.X, previous.Z, state.Month));
        var env = Sample(state, local, previous.Depth);
        if (Viability(s.Id, env) == 0) return false;
        Locate(fish, previous.X, previous.Z, previous.Depth, previous.Bed, previous.Yaw, env);
        return true;
    }

    private static void Locate(Resident fish, double x, double z, double feet, double bed, double bearing, WaterSample env)
    {
        fish.X = x;
        fish.Z = z;
        fish.Depth = feet;
        fish.Bed = bed;
        fish.Yaw = bearing;
        fish.Water = env;
    }

    private bool Position(School group, Resident fish, double travel, double dispersion, double daylight, double dt, Resident? previous)
    {
        var s = group.Species;
        var site = group.Site;
        var home = group.Home;
        double dispersed = s.Id == 1 && !home.Spawning ? dispersion : 0;
        double theta = group.Phase + travel * group.Pace + dispersed * fish.Phase;
        double a = site.Bearing;
        // Daylight moves some summer trout along the contour. For other fish an
        // obstruction steers a long excursion into a holding loop.
        double along = group.Radius * Sin(theta) + group.Commute * daylight;
        double across = group.Radius * .36 * Cos(theta);
        double cos = Cos(a), sin = Sin(a);
        double dx = cos * along - sin * across, dz = sin * along + cos * across;
        double minBed = s.Id == 0 ? home.Depth + .55 : 1.4;
        double clearance = s.Id == 0 ? double.PositiveInfinity : Min(lake.Depth(site.X + dx, site.Z + dz),
            lake.Depth(site.X + dx * .5, site.Z + dz * .5));
        double free = Fade(minBed - .3, minBed + 1.7, clearance);
        double turn = (1 - free) * Min(1.5, group.Radius);
        double u = free * along + turn * Sin(theta);
        double v = free * across + turn * (.3 * Cos(theta) - .45);
        double cx = site.X + cos * u - sin * v, cz = site.Z + sin * u + cos * v;
        double side = fish.Side * (1 + 1.8 * dispersed);
        double outward = fish.Offset * (1 + 1.8 * dispersed);
        if (group.Fish.Length > 1)
        {
            double room = lake.Depth(cx + cos * side - sin * outward, cz + sin * side + cos * outward);
            outward -= Fade(minBed + .8, minBed - .25, room) * (.7 + Max(0, outward) * .85);
        }
        double x = cx + cos * side - sin * outward, z = cz + sin * side + cos * outward;
        double bearing = a + Atan2(-.36 * Sin(theta), Cos(theta));
        if (previous is not null)
        {
            // Bound actual speed through a turn, a weather refresh or a change of route.
            double vx = x - previous.X, vz = z - previous.Z;
            double distance = double.Hypot(vx, vz);
            double step = Min(1 - Exp(-dt / .35), dt * s.Speed * 1.35 / Max(1e-9, distance));
            x = previous.X + vx * step;
            z = previous.Z + vz * step;
            bearing = distance > 1e-6 ? Atan2(vz, vx) : previous.Yaw;
        }
        double bed = lake.Depth(x, z);
        double rise = group.Commute != 0 ? 1.6 * s.Summer * (1 - daylight) * (1 - .3 * s.State.SolarGain) : 0;
        double vertical = fish.Lift * 1.5 + .23 * Sin(fish.Phase + travel * .61);
        double homeGap = site.Station.Bed - home.Depth;
        bool bottom = s.Id == 1 && homeGap < 3;
        if (bed < 1.2) return HoldPosition(group, fish, previous);
        double target = bottom || home.Nest ? Min(bed - homeGap, home.Depth + 1) : home.Depth;
        double desired = home.Nest ? bed - .7 + .15 * vertical :
            target + vertical - Min(rise, Max(0, target - s.Lo));
        double dive = previous is not null ? Clamp(desired, previous.Depth - dt, previous.Depth + dt) : desired;
        double feet = Clamp(dive, .35, bed - .45);
        var state = s.State;
        var local = Column.Station(state, x, z, bed, Column.Plants(x, z, state.Month));
        var env = Sample(state, local, feet);
        if (Viability(s.Id, env) == 0)
        {
            // Keep the portion of a rise or dive that remains in usable water.
            double safe = Clamp(previous?.Depth ?? home.Depth, .35, bed - .45);
            if (Viability(s.Id, Sample(state, local, safe)) == 0) safe = Min(home.Depth, bed - .45);
            if (Viability(s.Id, Sample(state, local, safe)) == 0) return HoldPosition(group, fish, previous);
            for (int i = 0; i < 5; i++)
            {
                double mid = (safe + feet) / 2;
                if (Viability(s.Id, Sample(state, local, mid)) != 0) safe = mid;
                else feet = mid;
            }
            feet = safe;
            env = Sample(state, local, feet);
        }
        Locate(fish, x, z, feet, bed, bearing, env);
        return true;
    }

    public static double Detection(SpeciesProfile s, Resident fish, int lure, int action, double verticalSpeed = 0)
        => Detection(s, fish.Id, fish.Water, lure, action, verticalSpeed);

    private static double Detection(SpeciesProfile s, int id, WaterSample env, int lure, int action, double verticalSpeed)
    {
        double contrast = Senses[id] + (1 - Senses[id]) * Fade(0, .55, Sqrt(env.Light));
        double motion = action < 0 ? .65 : Motion[action];
        double chase = id == 3 ? 1 + s.Autumn * .3 * Min(0, s.State.Trend) : 1;
        return Sight[id] * contrast * (1 - env.Silt * .68) * Signal[lure] * chase *
            Min(1.15, motion + Abs(verticalSpeed) * .07);
    }

    public double Response(Resident fish, int lure, int action, double x, double z, double depth, double bed, double verticalSpeed = 0)
    {
        var s = profiles[fish.Id];
        return Interest(s, fish, lure, action, x, z, depth, bed, verticalSpeed) * HookFit(s, lure, fish);
    }

    private double Interest(SpeciesProfile s, Resident fish, int lure, int action, double x, double z,
        double depth, double bed, double verticalSpeed)
    {
        int id = s.Id;
        double gap = depth - fish.Depth, vertical = VerticalReach[id];
        if (Abs(gap) > vertical) return 0;
        double reach = Detection(s, fish, lure, action, verticalSpeed);
        double dx = x - fish.X, dz = z - fish.Z, dy = gap * .3048;
        double distance = Sqrt(dx * dx + dz * dz + dy * dy);
        if (distance >= reach) return 0;
        double middleX = (x + fish.X) / 2, middleZ = (z + fish.Z) / 2;
        if (lake.Depth(middleX, middleZ) <= (depth + fish.Depth) / 2) return 0;
        double barrier = Max(Column.Plants(x, z, s.State.Month), Column.Plants(middleX, middleZ, s.State.Month));
        return InterestAt(s, fish.Water, lure, action, depth, bed, fish.Bed - fish.Depth > 3,
            fish.Nest, gap, distance, reach, barrier);
    }

    // Lessons pass the lure directly above or below a hypothetical holding station.
    internal static double StationResponse(SpeciesProfile s, WaterSite site, HoldingSite home, WaterSample env,
        double length, int lure, int action, double depth)
    {
        double gap = depth - home.Depth;
        if (Abs(gap) > VerticalReach[s.Id] || site.Bed <= (depth + home.Depth) / 2) return 0;
        double reach = Detection(s, s.Id, env, lure, action, 0);
        return InterestAt(s, env, lure, action, depth, site.Bed, site.Bed - home.Depth > 3,
            home.Nest, gap, Abs(gap) * Casting.FeetToMetres, reach, site.Cover) * HookFit(s, lure, length);
    }

    private static double InterestAt(SpeciesProfile s, WaterSample env, int lure, int action, double depth,
        double bed, bool suspended, bool nest, double gap, double distance, double reach, double barrier)
    {
        int id = s.Id;
        reach *= 1 - (id == 2 ? .76 : .43) * barrier;
        if (distance >= reach) return 0;
        double intercept = Fade(reach, 0, distance) * Fade(VerticalReach[id], 0, Abs(gap));
        bool guarding = nest && distance < .9;
        return intercept * Attraction(s, lure, action, depth, bed, env.Temp, suspended) * Viability(id, env) *
            (guarding ? 1.7 : 1) * (id == 4 ? Pow(Fade(2, 0, gap), 2) : 1);
    }

    public Resident? Encounter(int lure, int action, bool reel, double x, double z, double depth,
        double bed, double verticalSpeed, double dt, Func<double> rng) =>
        Encounter(lure, action, reel, !reel && action == 4, x, z, depth, bed, verticalSpeed, dt, rng);

    public Resident? Encounter(int lure, int action, bool reel, bool lifting, double x, double z, double depth,
        double bed, double verticalSpeed, double dt, Func<double> rng)
    {
        if (current is null) return null;
        int retrieve = reel ? action : lifting ? 4 : -1;
        bool moving = reel || lifting || Abs(verticalSpeed) > .08;
        still = moving ? 0 : still + dt;
        var state = Environment;
        var site = Column.Station(state, x, z, bed, Column.Plants(x, z, state.Month));
        var target = Sample(state, site, depth);
        double coldPause = lure == 2 ? Fade(16, 5, target.Temp) : 0;
        double pause = Fade(lure == 3 ? 16 : 6 + 12 * coldPause, .8 + 5 * coldPause, still);
        if (pause == 0 || target.Oxygen < 1.7) return null;
        double roll = -double.LogP1(-rng()) / (dt * .46);
        foreach (var fish in near)
        {
            if (Abs(fish.X - x) > 9 || Abs(fish.Z - z) > 9) continue;
            var s = profiles[fish.Id];
            if (Viability(s.Id, target) == 0) continue;
            double rate = Interest(s, fish, lure, retrieve, x, z, depth, bed, verticalSpeed);
            if (rate == 0) continue;
            if (!inspections.TryGetValue(fish.Key, out var look) || look.Lure != lure)
                inspections[fish.Key] = look = new(lure);
            look.Last = time;
            look.Duration += dt;
            double patience = fish.Id == 3 ? coldPause : 0;
            roll -= rate * HookFit(s, lure, fish) * pause * Fade(6 + 12 * patience, 1 + 5 * patience, look.Duration);
            if (roll < 0)
            {
                hooked = fish;
                return fish;
            }
        }
        return null;
    }

    public void Release()
    {
        still = 0;
        if (hooked is not null) resting[hooked.Key] = time + 45;
        hooked = null;
    }
}
