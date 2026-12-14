using System;
using System.IO;
using System.Security.Cryptography;

internal static class WaterChecks
{
    public static void Run(Lake lake)
    {
        // Complete pixels from browser-baseline, including clamped shore samples
        // and the 5 m cell centers used by the monthly growth texture.
        var maps = new WaterMaps(lake);
        if (WaterMaps.Submerged(5472, -15, 4896) || WaterMaps.Submerged(-150, 0, -100) ||
            !WaterMaps.Submerged(-150, -.002, -100))
            throw new InvalidDataException("Immersion at datum or in a distant dry valley.");
        var depth = maps.DepthPixels();
        foreach (var (x, z) in new[] { (-150, -100), (310, -220), (-362, 720), (-490, -708) })
        {
            int i = 2 * ((750 + z / 2) * 1501 + 750 + x / 2);
            if (Math.Abs((depth[i] * 256 + depth[i + 1]) / 30.48 - lake.Depth(x, z)) > .0001)
                throw new InvalidDataException("Rendered depth disagrees with the chart");
        }
        var column = new WaterColumn(lake);
        var start = lake.DockStart;
        var samples = new (double Bed, double Cover)[WaterColumn.Intervals + 1];
        double limit = column.Sounding(start.X, start.Z, start.Yaw, 44, 7, samples);
        if (samples[^1].Bed != lake.Depth(start.X + 44 * Math.Sin(start.Yaw), start.Z - 44 * Math.Cos(start.Yaw)) ||
            Array.Exists(samples, s => s.Bed > limit))
            throw new InvalidDataException("The cast profile clips the bed or misses the endpoint");
        Check(depth, "713abf01bcbab20b863ea89f7b9f6323fc020fead1066d8d690269a68bdd80c4");
        Check(maps.GrowthPixels(1), "c0778a84170c122f0054929a78ee93bf0335b3a959ef665956e2f11e1b0e559a");
        Check(maps.GrowthPixels(7), "d043206280ba64eb6e18b028f84f24931c3e8df668a6c4ae1793a450ba6a9037");
        Check(maps.GrowthPixels(10), "9038d0173de19315b5cd6d28112cf67164c43bff938389886bff7eb28bac8880");
        Check(maps.GrowthPixels(12), "19b3f2dbc090dbe76951d490d0bd647f17342c51367b45fda492d369cc177f06");
        double plume = WaterMaps.Runoff(.1, .2, [40, 31, 32], [.5, 3, .2]);
        if (Math.Abs(plume - (.1 + .08 + .5 * .58 * .58 + .2) / 1.4) > 1e-12 ||
            WaterMaps.Runoff(3, 0, [], []) != 1 || maps.Plants(55, 939, 7) != 0)
            throw new InvalidDataException("Storm runoff or beach clearance changed.");
        Console.WriteLine("Depth, seasonal growth textures, swim zone and runoff passed.");
    }

    private static void Check(byte[] bytes, string expected)
    {
        string hash = Convert.ToHexStringLower(SHA256.HashData(bytes));
        if (hash != expected) throw new InvalidDataException($"Water texture {hash} differs from {expected}.");
    }
}
