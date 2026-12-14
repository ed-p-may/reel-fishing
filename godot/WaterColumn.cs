using System;
using static System.Math;

public readonly record struct EcologyConditions(
    int Month, int Day, WeatherState Weather, double Altitude = .5, double Azimuth = Math.PI,
    double? Bearing = null, double MoonStrength = 0, double? Ice = null, double? SnowCover = null)
{
    public static EcologyConditions At(DateTimeOffset now, WeatherState weather, SkyState sky)
    {
        var local = Solar.LakeTime(now);
        return new(local.Month, local.Day, weather, sky.Sun.Altitude, sky.Sun.Azimuth,
            sky.Sun.Bearing, sky.MoonStrength);
    }
}

public readonly record struct WaterState(
    int Month, double Date, double Wind, double? WindBearing, double Storm, double Trend,
    double Plume, double Flow, double NightLight, double Frozen, double Snow, double Light, bool Afternoon,
    double SolarGain, double StoredHeat, double Sun, double Azimuth, double Top, double Low, double Seasonal,
    double Mixed, double Base, double Loss, double Bottom, double InletTemp, double NorthTemp,
    double SurfaceDO, double Recovery);

public readonly record struct WaterSite(
    double Bed, double Cover, bool Dock, double Wind, double Silt, double Inflow,
    double? InletTemp, double Exposure, double Shade, double Warming);

public readonly record struct WaterSample(double Temp, double Oxygen, double Light, double Silt);

public readonly record struct HabitatSite(double X, double Z, WaterSite Station, double Slope, double Prey, double Bearing);

public sealed class WaterColumn
{
    // Month, air normal (°F), surface/deep (°C), mixed depth, gradient base and
    // oxygen loss depth (ft), deep DO (mg/L). See context/ecology/water.md.
    private static readonly double[][] Year =
    [
        [1, 25, 1.6, 3.6, 1, 9, 29, 1], [2, 24, .9, 4, 1, 7, 32, 1],
        [3, 32, 2, 3.7, 2, 8, 31, 2], [4, 42, 4.5, 4.5, 52, 53, 52, 11],
        [4.7, 49, 6, 6, 52, 53, 52, 11.4], [5.55, 56, 16, 7, 5, 28, 43, 3],
        [6.45, 65, 21, 7, 10, 28, 38, 5], [6.9, 67.5, 22.6, 7.8, 14, 29, 28, .1],
        [7, 68, 23, 8, 15, 29, 28, .4], [7.8, 70, 25, 8, 16, 27, 25, .3],
        [8.75, 67, 24, 9, 15.7, 27, 28, .1], [9.55, 60, 20, 9, 19, 32, 27, .5],
        [10.2, 52, 15.5, 8.5, 26, 33, 29, .9], [10.74, 46, 10.4, 10.3, 52, 53, 52, 8],
        [11.8, 36, 5.3, 5.3, 52, 53, 52, 11], [12.5, 30, 3.3, 4, 13, 24, 43, 8],
        [13, 25, 1.6, 3.6, 1, 9, 29, 1],
    ];
    private static readonly int[] Days = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    private static readonly (double X, double Z, double Load)[] Mouths = [(580, -92, 1), (-315, -905, .5)];
    private static readonly int[] Fetch = [12, 32, 75, 160, 320];

    // Siting matches src/lake.js. The shore shade affects habitat lakewide even
    // before every dock is present in the native scene.
    private static readonly (int X, int Z, double Yaw)[] DockSeeds =
    [
        (-480,-745,1.855), (650,-160,4.45), (10,990,0), (-450,-190,1.55), (80,-1000,3.14),
        (150,-846,-2.44), (579,-512,-2.16), (629,-383,-2.01), (647,-303,-1.96), (485,14,-.66),
        (425,57,-.53), (332,86,-.15), (220,179,-1.19), (190,268,-1.4), (181,410,-1.46),
        (175,515,-1.52), (170,586,-1.6), (127,689,-1.15), (92,800,-1.4), (-50,984,-.17),
        (-262,974,-.46), (-336,994,.4), (-358,883,1.27), (-437,927,.8), (-508,885,.27),
        (-618,877,.33), (-703,843,2.32), (-571,812,2.56), (-531,740,2.02), (-521,634,1.78),
        (-511,536,1.89), (-445,358,1.79), (-450,270,1.79), (-438,186,1.52), (-436,81,1.49),
        (-446,-67,1.6), (-447,-250,1.38), (-463,-347,1.36), (-483,-429,1.36), (-513,-584,1.24),
        (-509,-683,1.89), (-420,-803,2.46), (-323,-900,2.24),
    ];
    private readonly (double X, double Z, double East, double South)[] docks;
    private readonly Lake lake;
    private readonly WaterMaps maps;

    public WaterColumn(Lake lake)
    {
        this.lake = lake;
        maps = new(lake);
        docks = Array.ConvertAll(DockSeeds, SiteDock);
    }

    private (double X, double Z, double East, double South) SiteDock((int X, int Z, double Yaw) seed)
    {
        var (x, z, yaw) = seed;
        double east = Sin(yaw), south = -Cos(yaw);
        bool AtShore(double k) => lake.Height(x + k * east, z + k * south) >= 0 &&
            lake.Height(x + (k + 1) * east, z + (k + 1) * south) < 0;
        for (double distance = 0; distance <= 300; distance += .5)
        {
            if (AtShore(-distance)) return (x - distance * east, z - distance * south, east, south);
            if (AtShore(distance)) return (x + distance * east, z + distance * south, east, south);
        }
        throw new InvalidOperationException($"No shoreline at dock {x}, {z}");
    }

    public static double Fade(double a, double b, double value)
    {
        double f = Clamp((value - a) / (b - a), 0, 1);
        return f * f * (3 - 2 * f);
    }

    public static WaterState State(EcologyConditions conditions)
    {
        var (month, day, w, sun, azimuth, bearing, moon, ice, snowCover) = conditions;
        double date = month + (day - 1.0) / Days[month];
        int end = Array.FindIndex(Year, row => row[0] > date);
        var a = Year[end - 1];
        var b = Year[end];
        double fraction = (date - a[0]) / (b[0] - a[0]);
        double Anchor(int i) => a[i] + (b[i] - a[i]) * fraction;
        double normal = Anchor(1), surface = Anchor(2), deep = Anchor(3);
        double windLoad = 0;
        foreach (double wind in w.Winds) windLoad = windLoad * .6 + Max(0, wind - 16);
        windLoad = Clamp(windLoad / 30, 0, 1);
        double trend = Clamp(w.Trend / 12, -1, 1);
        double anomaly = Clamp(((w.Mean ?? normal) - normal) * .17 + trend * .6, -3, 3);
        double frozen = (ice ?? Fade(4.5, 1.1, surface + anomaly * .35)) * Fade(5, 3.8, surface);
        double storm = windLoad * (1 - frozen);
        double heat = Clamp(surface + anomaly - storm * .65, .4, 29);
        double recentSnow = 0, recentRain = 0;
        for (int i = 0; i < w.Precip.Count; i++)
        {
            bool snowing = i < w.Temps.Count && w.Temps[i] < 32;
            recentSnow = recentSnow * .8 + (snowing ? w.Precip[i] : 0);
            recentRain = recentRain * .58 + (snowing ? 0 : w.Precip[i]);
        }
        double snow = snowCover ?? Clamp((w.Snow ? .55 : 0) + recentSnow * 2, 0, 1);
        double runoff = w.Today + recentRain;
        double flow = Clamp(.28 + runoff * 1.35 + w.Rate * .4, 0, 1);
        double plume = Clamp((runoff + w.Rate * .4) / 1.4, 0, 1);
        double transmission = 1 - frozen * (.32 + .62 * snow);
        double light = Fade(-.13, .52, sun) * (1 - .64 * w.Cloud) * (w.Rain ? .79 : 1) * transmission;
        double nightLight = .009 * moon * Fade(-.04, -.55, sun) * transmission * Pow(1 - w.Cloud, 2);
        double west = -Sin(azimuth);
        double solarGain = Fade(-.68, .72, west) * Fade(-.4, .14, sun);
        double storedHeat = solarGain * (1 - .58 * w.Cloud) * (w.Rain ? .6 : 1);
        double cooling = Fade(8.5, 10.8, date) * Clamp(storm - trend * .65, 0, 1);
        double mix = 1 - Fade(.4, 4, surface - deep);
        double top = heat * (1 - frozen) + .8 * frozen;
        // Lycott stations 4 and 7S. A cool week can reverse the small warm bias at Lily Brook.
        double air = ((w.Mean ?? normal) - 32) / 1.8;
        double contrast = Clamp(air - top, -5, 5);
        double summer = Fade(14, 20, top);
        double inletTemp = top + contrast * (1 - summer) + (.5 + .5 * anomaly) * summer;
        double turn = cooling * Fade(15, 9, heat);
        double low = deep + (top - deep) * Clamp(mix * Fade(5, 7, deep) + turn, 0, 1);
        double bottom = Anchor(7);
        double? windBearing = w.WindFrom is double windFrom && double.IsFinite(windFrom) ? windFrom * PI / 180 : null;
        return new(month, date, w.Wind, windBearing, storm, trend, plume, flow, nightLight,
            frozen, snow, light, west > 0, solarGain, storedHeat, sun, bearing ?? azimuth,
            top, low, surface, Anchor(4) + storm * 3, Anchor(5) + storm * 3, Anchor(6) + 2 * storm,
            bottom + (9 - bottom) * turn, Clamp(inletTemp, .5, 29), Clamp(air, .5, 28), Saturation(top),
            Fade(10.2, 10.74, date) * Fade(11.8, 10.74, date));
    }

    // Benson & Krause freshwater saturation at approximate local pressure (278 m).
    private static double Saturation(double temp)
    {
        double k = 1 / (273.15 + temp);
        return .967 * Exp(-139.34411 + k * (157570.1 + k * (-66423080 +
            k * (12438000000 - 862194900000 * k))));
    }

    private double LocalWind(WaterState state, double x, double z)
    {
        if (state.WindBearing is not double bearing || state.Wind <= 2) return state.Wind;
        double east = Sin(bearing), south = -Cos(bearing);
        foreach (int m in Fetch)
            if (lake.Depth(x + east * m, z + south * m) == 0)
                return state.Wind * (.2 + .8 * m / 400);
        return state.Wind;
    }

    private bool UnderDock(double x, double z)
    {
        foreach (var (sx, sz, east, south) in docks)
        {
            double u = x - sx, v = z - sz;
            if (Abs(u) > 12 || Abs(v) > 12) continue;
            double along = u * east + v * south;
            if (along is >= -3 and <= 11 && Abs(v * east - u * south) < 1.32) return true;
        }
        return false;
    }

    public double Plants(double x, double z, int month) => maps.Plants(x, z, month);

    // Profiles and note diagrams share 140 intervals, including the endpoint.
    public const int Intervals = 140;
    public double Sounding(double x, double z, double yaw, double range, int month,
        (double Bed, double Cover)[] samples)
    {
        double limit = 5, dx = Sin(yaw), dz = -Cos(yaw);
        for (int i = 0; i <= Intervals; i++)
        {
            double d = range * i / Intervals, px = x + dx * d, pz = z + dz * d;
            double bed = lake.Depth(px, pz);
            samples[i] = (bed, Plants(px, pz, month));
            limit = Max(limit, Ceiling(bed / 5) * 5);
        }
        return limit;
    }

    public static WaterSite Basin(WaterState state) => new(0, 0, false, 0, 0, 0, null, state.Light, 0, 0);

    public WaterSite Station(WaterState state, double x, double z, double? bed = null, double cover = 0)
    {
        double depth = bed ?? lake.Depth(x, z);
        double silt = 0, inflow = 0, inletTemp = state.InletTemp;
        for (int i = 0; i < Mouths.Length; i++)
        {
            var (mx, mz, load) = Mouths[i];
            double distance = double.Hypot(x - mx, z - mz);
            double r = distance / (30 + 120 * state.Plume);
            double flow = state.Flow * load * Exp(-Pow(distance / (32 + state.Flow * 105), 2));
            if (flow > inflow)
            {
                inflow = flow;
                inletTemp = i == 0 ? state.InletTemp : state.NorthTemp;
            }
            silt = Max(silt, state.Plume * load * Exp(-r * r));
        }
        double shallow = Fade(16, 2, depth);
        double sunward = lake.Depth(x + Sin(state.Azimuth) * 19, z - Cos(state.Azimuth) * 19);
        bool dock = depth < 30 && UnderDock(x, z);
        double shade = dock ? 1 : Clamp((sunward == 0 ? Fade(1.25, .12, state.Sun) : 0) + cover * .55, 0, 1);
        double exposure = state.Light * (1 - shade * .84);
        double wind = shallow != 0 ? LocalWind(state, x, z) : state.Wind;
        double warming = (.38 * exposure + 2.22 * state.StoredHeat * (1 - shade * .5)) * shallow *
            Fade(17, 2, wind) * (1 - state.Frozen);
        return new(depth, cover, dock, wind, silt, inflow, inletTemp, exposure, shade, warming);
    }

    public HabitatSite Habitat(WaterState state, double x, double z)
    {
        double bed = lake.Depth(x, z);
        double cover = Plants(x, z, state.Month);
        double dx = lake.Depth(x + 6, z) - lake.Depth(x - 6, z);
        double dz = lake.Depth(x, z + 6) - lake.Depth(x, z - 6);
        double slope = Clamp(double.Hypot(dx, dz) / 7, 0, 1);
        var station = Station(state, x, z, bed, cover);
        double variation = .5 + .25 * Sin(x * .073 + z * .023) + .25 * Sin(z * .11 - x * .036);
        double seam = 4 * station.Silt * (1 - station.Silt);
        double prey = Clamp(variation * .72 + cover * .38 + slope * .21 +
            seam * .28 + station.Warming * .1 - station.Silt * .35, 0, 1);
        return new(x, z, station, slope, prey, Atan2(dx, -dz));
    }

    public static WaterSample Sample(WaterState state, WaterSite site, double feet)
    {
        double f = Fade(state.Mixed, state.Base, feet);
        double temperature = state.Top + (state.Low - state.Top) * f;
        double silt = site.Silt * Fade(14, 2, feet);
        double temp = temperature + site.Warming * Fade(16, 0, feet) +
            ((site.InletTemp ?? state.InletTemp) - temperature) * site.Inflow * Fade(14, 2, feet) * .72;
        double winter = Max(state.Frozen, Fade(4.6, 1.5, state.Seasonal));
        // The nearly isothermal October 24 profile still showed a bottom oxygen deficit.
        double depletion = winter * Fade(1, state.Loss + 6, feet) + (1 - winter) *
            Max(Fade(state.Loss - 3, state.Loss + 3, feet), state.Recovery * Clamp(feet / 46, 0, 1));
        double peak = Fade(1, 6, state.Top - state.Low) * 6 * f * (1 - f);
        double oxygen = (state.SurfaceDO + peak) * (1 - depletion) + state.Bottom * depletion;
        double light = (site.Exposure + state.NightLight) * Exp(-feet * (.092 + .34 * site.Silt));
        return new(temp, oxygen, light, silt);
    }
}
