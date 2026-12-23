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
    // High bits of a multiplicative hash separate neighbours in a school.
    public int Pattern { get; } = (int)(unchecked((uint)key * 2654435761u) >> 30);
    internal float Stroke { get; set; } = Abs(key % 101) * .061f;
    internal float Drive { get; set; }
    internal float Turn { get; set; }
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
    double Pace, double Phase, (double Back, double Ahead) Roam, Resident[] Fish);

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
    // Furthest a school wanders from home along the contour, in metres.
    private static readonly double[] Wander = [30, 24, 0, 12, 20, 12];
    private const double
        NightSight = .5, // share of daylight sight that every species keeps in the dark
        Notice = 1.5, // a fish turns toward a lure from this multiple of its striking distance
        NightNotice = .5, // added to Notice in the dark
        Patience = 5, Pursuit = 8, // seconds close to a lure and seconds following it
        Dash = 3, // body lengths per second toward a lure
        TurnRate = 6, // radians per second
        Idle = .8; // least cruising pace in cold or dark water

    private readonly Dictionary<int, IReadOnlyList<School>> cells = [];
    private readonly List<Resident> near = [];
    private readonly Dictionary<int, double> resting = [];
    private readonly Dictionary<int, Inspection> inspections = [];
    private readonly Dictionary<int, Alarm> alarms = [];
    private readonly double[] travel = new double[6];
    private SpeciesProfile[] profiles = [];
    private EcologyConditions? current;
    private EcologyConditions live;
    private long skySecond = long.MinValue;
    private Resident? hooked;
    private double time, lastTime, still;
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
        // A fish follows the lure while Noticed is the latest frame.
        public double Noticed = double.NaN;
        public double Following;
        public (double X, double Z, double Depth) Bait;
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
        lastTime = time;
        time += dt;
        foreach (var (key, until) in resting)
            if (until <= time) resting.Remove(key);
        foreach (var (key, look) in inspections)
            if (time - look.Last > 12) inspections.Remove(key);
        foreach (var (key, alarm) in alarms)
            if (alarm.Until <= time) alarms.Remove(key);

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
            travel[s.Id] += dt * Max(lightCycle * cooling, s.Id == 2 ? 0 : Idle);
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

    // Stay over similar depth and weeds so a wandering school keeps to its habitat.
    private (double Back, double Ahead) RoamRoute(SpeciesProfile s, HabitatSite site, HoldingSite home, double radius, double commute)
    {
        // Trout in a cool inlet pocket stay in the plume.
        if (home.Nest || home.Spawning || s.Id == 0 && site.Station.Inflow > .08) return default;
        double cos = Cos(site.Bearing), sin = Sin(site.Bearing), bed = site.Station.Bed;
        double room = Max(2, bed * .2);
        bool Clear(double along, double across)
        {
            double x = site.X + cos * along - sin * across, z = site.Z + sin * along + cos * across;
            double depth = lake.Depth(x, z);
            if (s.Id == 0) return depth > home.Depth + .55;
            return depth > Max(3, home.Depth + .65) && Abs(depth - bed) < room &&
                Abs(Column.Plants(x, z, s.State.Month) - site.Station.Cover) < .35;
        }
        double March(int way, double from)
        {
            double far = 0, side = radius * .36;
            for (double d = 2; d <= Wander[s.Id]; d += 2)
            {
                double along = way * (from + d);
                if (!Clear(along + way * radius, 0) || !Clear(along, side) || !Clear(along, -side)) break;
                far = d;
            }
            return far;
        }
        return (March(-1, 0), March(1, commute));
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
            double pace = s.Speed * (.6 + draw.Next() * .65) / radius;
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
                var school = new School(s, patch, nest, path.Item1, path.Item2, nest.Nest ? .09 : pace, phase + angle,
                    RoamRoute(s, patch, nest, path.Item1, path.Item2), fish);
                foreach (var f in fish) f.School = school;
                (schools ??= []).Add(school);
            }
        }
        return schools is not null ? schools : Array.Empty<School>();
    }

    private bool HoldPosition(School school, Resident fish, Resident? previous)
    {
        if (previous is null) return false;
        fish.Stroke = previous.Stroke;
        fish.Drive = fish.Turn = 0;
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

    // Call before Advance while Lincoln is in the water. A frightened fish ignores lures until it settles.
    public void Disturb(Intruder body)
    {
        foreach (var fish in near)
        {
            if (Abs(fish.X - body.X) > 6 || Abs(fish.Z - body.Z) > 6) continue;
            double reach = Alarm.Reach(fish.Id, fish.Nest, body.Speed);
            double distance = body.Distance(fish.X, fish.Z, fish.Depth * .3048);
            if (alarms.TryGetValue(fish.Key, out var alarm))
            {
                // Stay wary while he lingers. Bolt again if he follows.
                if (distance < 2 * reach) alarm.Until = Max(alarm.Until, time + (fish.Nest ? 2 : 15));
                if (distance >= reach || time < alarm.Began || alarm.Bursting(time)) continue;
            }
            else if (distance >= reach) continue;
            var (x, z) = body.Closest(fish.X, fish.Z);
            double heading = double.Hypot(fish.X - x, fish.Z - z) > .05 ? Atan2(fish.Z - z, fish.X - x) : fish.Yaw;
            bool below = fish.Depth * .3048 >= (body.Top + body.Bottom) / 2;
            if (fish.Nest)
            {
                Startle(fish, heading, below, 0);
                continue;
            }
            foreach (var mate in fish.School.Fish)
            {
                double apart = double.Hypot(mate.X - fish.X, mate.Z - fish.Z);
                if (mate.Seen != time || apart > 9) continue;
                if (mate != fish && alarms.TryGetValue(mate.Key, out var other) && (time < other.Began || other.Bursting(time))) continue;
                Startle(mate, heading, below, apart * .05);
            }
        }
    }

    private void Startle(Resident fish, double heading, bool below, double delay)
    {
        int id = fish.Id;
        var s = profiles[id];
        var draw = new RandomDraw(unchecked((uint)fish.Key * 2654435761u ^ (uint)(long)(time * 60)));
        double cold = id == 0 ? TroutCold(fish.Water.Temp) : s.Cold;
        double length = (fish.Nest ? 1.6 : Alarm.Run[id]) * (1 - .5 * cold) * (.8 + .4 * draw.Next());
        double jitter = (draw.Next() - .5) * .4, best = double.NegativeInfinity, clear = 0, course = heading;
        // Turn from the bank. Weed fish prefer a line into cover.
        double shelter = id is 2 or 5 ? .9 : id == 3 ? .4 : 0;
        foreach (double turn in (ReadOnlySpan<double>)[0, .5, -.5, 1, -1, 1.45, -1.45])
        {
            double way = heading + jitter + turn, open = 0;
            for (double d = .5; d <= length && lake.Depth(fish.X + d * Cos(way), fish.Z + d * Sin(way)) > 1.8; d += .5) open = d;
            double score = 2 * open / length + Cos(turn) + shelter *
                Column.Plants(fish.X + open * Cos(way), fish.Z + open * Sin(way), s.State.Month);
            if (score > best) (best, clear, course) = (score, open, way);
        }
        alarms[fish.Key] = new()
        {
            Began = time + delay, Until = time + delay + Alarm.Wait(id, fish.Nest, draw.Next()),
            Heading = course, Length = Max(.1, clear), Left = clear,
            Speed = Alarm.Burst[id] * fish.Length * .0254 * (1 - .45 * cold), Drop = below ? 1.5 : -1.5,
        };
        inspections.Remove(fish.Key);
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
        // Schools set out from home and wander both ways over several minutes.
        double heading = Cos(group.Phase) < 0 ? -1 : 1;
        double swing = Wander[s.Id] == 0 ? 0 : heading * Sin(travel * s.Speed * .7 / Wander[s.Id]);
        double roam = swing * (swing < 0 ? group.Roam.Back : group.Roam.Ahead);
        double across = group.Radius * .36 * Cos(theta);
        double cos = Cos(a), sin = Sin(a);
        double homeX = site.X + cos * roam, homeZ = site.Z + sin * roam;
        double dx = cos * along - sin * across, dz = sin * along + cos * across;
        double minBed = s.Id == 0 ? home.Depth + .55 : 1.4;
        double clearance = s.Id == 0 ? double.PositiveInfinity : Min(lake.Depth(homeX + dx, homeZ + dz),
            lake.Depth(homeX + dx * .5, homeZ + dz * .5));
        double free = Fade(minBed - .3, minBed + 1.7, clearance);
        double turn = (1 - free) * Min(1.5, group.Radius);
        double u = free * along + turn * Sin(theta);
        double v = free * across + turn * (.3 * Cos(theta) - .45);
        double cx = homeX + cos * u - sin * v, cz = homeZ + sin * u + cos * v;
        double side = fish.Side * (1 + 1.8 * dispersed);
        double outward = fish.Offset * (1 + 1.8 * dispersed);
        if (group.Fish.Length > 1)
        {
            double room = lake.Depth(cx + cos * side - sin * outward, cz + sin * side + cos * outward);
            outward -= Fade(minBed + .8, minBed - .25, room) * (.7 + Max(0, outward) * .85);
        }
        double x = cx + cos * side - sin * outward, z = cz + sin * side + cos * outward;
        double bearing = a + Atan2(-.36 * Sin(theta), Cos(theta));
        var alarm = previous is null ? null : alarms.GetValueOrDefault(fish.Key);
        bool bolting = alarm?.Bursting(time) == true;
        var bait = previous is not null && alarm is null && inspections.TryGetValue(fish.Key, out var look) && look.Noticed == lastTime
            ? look.Bait : ((double X, double Z, double Depth)?)null;
        if (bait is { } lure)
        {
            // Turn, then close on the lure. Schoolmates keep their places, drawn in tighter.
            double vx = lure.X + .12 * fish.Side - previous!.X, vz = lure.Z + .12 * fish.Offset - previous.Z;
            double distance = double.Hypot(vx, vz), length = fish.Length * .0254;
            bearing = distance > .05 ? Atan2(vz, vx) : previous.Yaw;
            double gap = Max(0, distance - .5 * length - .1);
            double speed = Clamp(Dash * length, .6, 1.3) * (1 - .3 * s.Cold);
            double step = Min(gap * (1 - Exp(-dt / .35)), dt * speed) * Max(0, Cos(bearing - previous.Yaw));
            x = previous.X + vx * step / Max(1e-9, distance);
            z = previous.Z + vz * step / Max(1e-9, distance);
        }
        else if (bolting)
        {
            // Swim along the turning body, fastest at the start.
            double toward = IEEERemainder(alarm!.Heading - previous!.Yaw, 2 * PI);
            bearing = previous.Yaw + Clamp(toward, -Alarm.TurnRate * dt, Alarm.TurnRate * dt);
            double step = Min(alarm.Left, dt * alarm.Speed * (.2 + .8 * alarm.Left / alarm.Length) *
                Max(.1, Cos(alarm.Heading - bearing)));
            double nextX = previous.X + step * Cos(bearing), nextZ = previous.Z + step * Sin(bearing);
            bool blocked = lake.Depth(nextX, nextZ) <= 1.6;
            if (blocked) (nextX, nextZ) = (previous.X, previous.Z);
            alarm.Left = blocked || alarm.Left - step < .02 ? 0 : alarm.Left - step;
            (alarm.AwayX, alarm.AwayZ) = (nextX - x, nextZ - z);
            (x, z) = (nextX, nextZ);
        }
        else if (previous is not null)
        {
            // A wary fish keeps its distance until the alarm passes.
            if (alarm is not null && time >= alarm.Began) (x, z) = (x + alarm.AwayX, z + alarm.AwayZ);
            // Bound actual speed through a turn, a weather refresh or a change of route.
            double vx = x - previous.X, vz = z - previous.Z;
            double distance = double.Hypot(vx, vz);
            double step = Min(1 - Exp(-dt / .35), dt * s.Speed * 1.35 / Max(1e-9, distance));
            x = previous.X + vx * step;
            z = previous.Z + vz * step;
            bearing = distance > 1e-6 ? Atan2(vz, vx) : previous.Yaw;
        }
        if (previous is not null)
        {
            double turned = IEEERemainder(bearing - previous.Yaw, 2 * PI);
            double limit = (bolting ? Alarm.TurnRate : TurnRate) * dt;
            if (Abs(turned) > limit) bearing = previous.Yaw + Sign(turned) * limit;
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
        double climb = dt;
        if (bait is { } offer) (desired, climb) = (offer.Depth + .6 * fish.Lift, 2.5 * dt);
        if (bolting) (desired, climb) = (previous!.Depth + alarm!.Drop, 4 * dt);
        double dive = previous is not null ? Clamp(desired, previous.Depth - climb, previous.Depth + climb) : desired;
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
        // Sample the actual path before Locate overwrites the previous pose.
        // These smoothed weights only drive the school mesh.
        if (previous is not null && dt > 0)
        {
            double speed = Sqrt((x-previous.X)*(x-previous.X) + (z-previous.Z)*(z-previous.Z)) / (dt * fish.Length * .0254);
            double yawRate = IEEERemainder(bearing - previous.Yaw, 2 * PI) / dt;
            float blend = (float)Min(1, dt * (bolting ? 15 : 6));
            fish.Drive = float.Lerp(previous.Drive, (float)Min(1, speed / Dash), blend);
            fish.Turn = float.Lerp(previous.Turn, (float)Clamp(yawRate / TurnRate, -1, 1), blend);
            // Integrate frequency rather than multiplying absolute time by a
            // changing speed. Preserve phase when the lake refreshes a school.
            if (FishMotion.Active(fish.Id))
                fish.Stroke = (previous.Stroke + (float)dt * FishMotion.SwimRate(fish.Id, fish.Drive)) % MathF.Tau;
        }
        else if (previous is null) fish.Drive = fish.Turn = 0;
        Locate(fish, x, z, feet, bed, bearing, env);
        return true;
    }

    private static double Daylight(WaterSample env) => Fade(0, .55, Sqrt(env.Light));

    public static double Detection(SpeciesProfile s, Resident fish, int lure, int action, double verticalSpeed = 0)
        => Detection(s, fish.Id, fish.Water, lure, action, verticalSpeed);

    private static double Detection(SpeciesProfile s, int id, WaterSample env, int lure, int action, double verticalSpeed)
    {
        double night = NightSight + (1 - NightSight) * Senses[id];
        double contrast = night + (1 - night) * Daylight(env);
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
        if (Sightline(s, fish, x, z, depth) is not { } line) return 0;
        double reach = Detection(s, fish, lure, action, verticalSpeed);
        return InterestAt(s, fish.Water, lure, action, depth, bed, fish.Bed - fish.Depth > 3,
            fish.Nest, depth - fish.Depth, line.Distance, reach, line.Barrier);
    }

    // Distance to the lure and weeds in the way. A rise in the bed hides it entirely.
    private (double Distance, double Barrier)? Sightline(SpeciesProfile s, Resident fish, double x, double z, double depth)
    {
        double gap = depth - fish.Depth;
        if (Abs(gap) > VerticalReach[s.Id]) return null;
        double dx = x - fish.X, dz = z - fish.Z, dy = gap * .3048;
        double middleX = (x + fish.X) / 2, middleZ = (z + fish.Z) / 2;
        if (lake.Depth(middleX, middleZ) <= (depth + fish.Depth) / 2) return null;
        return (Sqrt(dx * dx + dz * dz + dy * dy),
            Max(Column.Plants(x, z, s.State.Month), Column.Plants(middleX, middleZ, s.State.Month)));
    }

    private static double Veil(int id, double barrier) => 1 - (id == 2 ? .76 : .43) * barrier;

    // A fish turns to follow before it is close enough to strike. Nesting fish stay put.
    private void Follow(SpeciesProfile s, Resident fish, int lure, int action, double x, double z, double depth,
        double verticalSpeed, double patience, double dt)
    {
        if (fish.Nest || Sightline(s, fish, x, z, depth) is not { } line) return;
        double reach = Detection(s, fish, lure, action, verticalSpeed) * Veil(s.Id, line.Barrier);
        if (line.Distance >= reach * (Notice + NightNotice * (1 - Daylight(fish.Water)))) return;
        var look = Inspect(fish, lure);
        if (look.Duration > Patience + 12 * patience || look.Following > Pursuit + 12 * patience) return;
        look.Noticed = look.Last = time;
        look.Following += dt;
        look.Bait = (x, z, depth);
    }

    private Inspection Inspect(Resident fish, int lure)
    {
        if (!inspections.TryGetValue(fish.Key, out var look) || look.Lure != lure)
            inspections[fish.Key] = look = new(lure);
        return look;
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
        reach *= Veil(id, barrier);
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
            if (Abs(fish.X - x) > 9 || Abs(fish.Z - z) > 9 || alarms.ContainsKey(fish.Key)) continue;
            var s = profiles[fish.Id];
            if (Viability(s.Id, target) == 0) continue;
            double patience = fish.Id == 3 ? coldPause : 0;
            Follow(s, fish, lure, retrieve, x, z, depth, verticalSpeed, patience, dt);
            double rate = Interest(s, fish, lure, retrieve, x, z, depth, bed, verticalSpeed);
            if (rate == 0) continue;
            var look = Inspect(fish, lure);
            look.Last = time;
            look.Duration += dt;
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
