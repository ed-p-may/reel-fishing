using System;
using System.Collections.Generic;

// Stockbridge Bowl Alliance / GEI June 2026 dense plant patches.
// Segment endpoints and approximate radius in local metres.
public sealed class WaterMaps(Lake lake)
{
    private static readonly (double X, double Z, double EndX, double EndZ, double Radius)[] Beds = {
        (-355,235,-338,360,41), (-338,360,-350,510,39), (-350,510,-302,610,31),
        (224,68,390,-60,43), (390,-60,452,-132,37), (435,-277,508,-340,38),
        (445,-124,564,-136,39), (-159,905,-80,905,28), (145,554,167,490,25)
    };
    private static readonly double[] Season = [0, .12, .1, .15, .31, .56, .85, 1, 1, .86, .58, .3, .16];
    private static double Clamp(double x) => Math.Clamp(x, 0, 1);
    public const int DepthSize = 1501, GrowthSize = 600;
    public const int Width = 2100, Length = 2850;

    // Distant dry valleys also descend below the lake datum.
    public static bool Submerged(double x, double y, double z) =>
        y < 0 && Math.Abs(x) <= Width / 2 && Math.Abs(z) <= Length / 2;

    // Two unsigned channels, high byte first. Clamp before filtering at shore.
    public byte[] DepthPixels()
    {
        var result = new byte[DepthSize * DepthSize * 2];
        for (int i = 0; i < result.Length / 2; i++)
        {
            int cm = Math.Max(0, -lake.BowlSample(i % DepthSize, i / DepthSize));
            result[i * 2] = (byte)(cm >> 8);
            result[i * 2 + 1] = (byte)(cm & 255);
        }
        return result;
    }

    public byte[] GrowthPixels(int month)
    {
        var result = new byte[GrowthSize * GrowthSize];
        for (int i = 0; i < result.Length; i++)
        {
            double x = i % GrowthSize * 5 - 1497.5, z = i / GrowthSize * 5 - 1497.5;
            result[i] = (byte)Math.Floor(255 * Plants(x, z, month) + .5);
        }
        return result;
    }

    public static bool InSwimArea(double x, double z)
    {
        double dx = x - 55, dz = z - 939;
        const double yaw = -.64;
        double along = dx * Math.Sin(yaw) - dz * Math.Cos(yaw);
        return along is >= -6 and <= 29 && Math.Abs(dx * Math.Cos(yaw) + dz * Math.Sin(yaw)) < 10;
    }

    // Strength of the mapped June 2026 milfoil beds, zero outside them.
    public double Milfoil(double x, double z)
    {
        double mapped = 0;
        foreach (var (a, b, c, d, r) in Beds)
        {
            double u = c - a, v = d - b;
            double t = Clamp(((x - a) * u + (z - b) * v) / (u * u + v * v));
            double dx = x - a - t * u, dz = z - b - t * v;
            mapped = Math.Max(mapped, 1 - (dx * dx + dz * dz) / (r * r));
        }
        return mapped;
    }

    public double Plants(double x, double z, int month)
    {
        double bed = lake.Depth(x, z);
        if (bed <= 0 || bed > 20) return 0;
        if (InSwimArea(x, z)) return 0;

        double mapped = Milfoil(x, z);
        double slope = double.Hypot(lake.Depth(x + 6, z) - lake.Depth(x - 6, z),
            lake.Depth(x, z + 6) - lake.Depth(x, z - 6)) / 12;
        double outlet = Clamp((z - 425) / 210) * Clamp((-x - 120) / 185);
        double shelf = Clamp((15 - bed) / 9) * Clamp(1.12 - slope * 2.5);
        double patch = .75 + .16 * Math.Cos(x * .14 + z * .035) + .09 * Math.Sin(z * .27 - x * .094);
        return Season[month] * Clamp((.065 + (.51 + .66 * outlet) * shelf + mapped * .97) * patch)
            * Clamp((20 - bed) / 4);
    }

    // Illustrative suspended sediment. It does not alter depth or fishing habitat.
    public double Turbidity(double x, double z, int month)
    {
        static double Smooth(double t) => t * t * (3 - 2 * t);
        return .76 * Smooth(Clamp((z - 260) / 530)) * Smooth(Clamp((37 - lake.Depth(x, z)) / 25))
            + .24 * Plants(x, z, month);
    }

    public static double Runoff(double today, double rate, IReadOnlyList<double> temps, IReadOnlyList<double> precip)
    {
        double recent = 0;
        for (int i = 0; i < precip.Count; i++)
            recent = recent * .58 + (temps[i] < 32 ? 0 : precip[i]);
        return Clamp((today + recent + rate * .4) / 1.4);
    }
}
