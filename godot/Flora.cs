using System;
using System.Collections.Generic;
using static System.Math;

public enum Plant
{
    Muskgrass, Stonewort, FernPondweed, Naiad, Eelgrass, LargeLeaf, Milfoil, Coontail, Waterweed, CurlyLeaf, WaterLily, SpatterDock
}

// Light is the fraction of surface light that reaches the bed. Depth is in metres.
// Stature gives the usual and the greatest stem length. Muck and Rock run from
// avoidance (-1) to preference (+1). Growth and Colour have one entry per month.
public sealed record PlantHabit(
    Plant Id, string Name, string Latin, bool Surveyed, bool Carpet,
    double LightMin, double LightFull, double Shallow, double Deep, double TempMin,
    double Muck, double Rock, double Shelter, double Share, double Patch,
    double Usual, double Tallest, double[] Growth, double[] Senescence);

// Summer averages at the bed. A stand reflects weeks of growth, not this afternoon's weather.
public readonly record struct Bottom(
    double Depth, double Slope, double Exposure, double Light, double Oxygen, double Temp,
    double Muck, double Rock, double Marl);

// Species composition of the plant beds. WaterMaps.Plants remains the single source
// for weed cover in the fishing model. This splits that cover among the canopy species
// and adds the low carpets that a lure passes over. See context/ecology/plants.md.
public sealed class Flora
{
    private static readonly double[] Evergreen = [.72, .7, .7, .74, .82, .92, 1, 1, 1, .95, .86, .78];
    public static readonly PlantHabit[] Species =
    [
        new(Plant.Muskgrass, "Muskgrass", "Chara", true, true, .042, .13, .15, 7, 0, -.35, -.35, .1, .8, 17,
            .2, .45, [.6, .55, .55, .6, .75, .9, 1, 1, 1, .92, .8, .68], [.45, .5, .5, .35, .15, .05, .1, .15, .25, .3, .4, .45]),
        new(Plant.Stonewort, "Stonewort", "Nitella", false, true, .012, .03, 4.6, 9, 0, .25, -.5, 0, .6, 13,
            .17, .35, [.65, .6, .6, .65, .75, .9, 1, 1, 1, .92, .8, .7], [.25, .3, .3, .2, .1, .05, .05, .1, .15, .2, .2, .25]),
        new(Plant.FernPondweed, "Fern pondweed", "Potamogeton robbinsii", false, true, .032, .08, 2.8, 7.6, 0, .45, -.6, .25, .62, 23,
            .32, .6, Evergreen, [.45, .5, .45, .3, .15, .1, .1, .15, .2, .3, .35, .4]),
        new(Plant.Naiad, "Slender naiad", "Najas flexilis", true, true, .06, .16, .3, 5.6, 14, -.1, -.3, .1, .34, 9,
            .25, .6, [0, 0, 0, 0, .1, .5, .9, 1, .8, .3, 0, 0], [0, 0, 0, 0, 0, 0, .1, .2, .55, .9, 1, 1]),
        new(Plant.Eelgrass, "Eelgrass", "Vallisneria americana", true, false, .075, .2, .3, 5.2, 14, -.15, -.15, 0, 1, 15,
            .8, 1.9, [0, 0, 0, .02, .2, .6, .95, 1, .9, .45, .08, 0], [1, 1, 1, 0, 0, 0, .05, .15, .4, .8, 1, 1]),
        new(Plant.LargeLeaf, "Large-leaf pondweed", "Potamogeton amplifolius", true, false, .07, .17, .9, 5.4, 11, .35, -.4, .2, .85, 14,
            1.5, 3.8, [.15, .12, .15, .25, .55, .9, 1, 1, .85, .6, .35, .2], [.7, .75, .6, .3, .1, .05, .1, .25, .5, .7, .75, .7]),
        new(Plant.Milfoil, "Eurasian milfoil", "Myriophyllum spicatum", true, false, .045, .14, .5, 6.3, 7, .3, -.3, .05, .5, 19,
            2.1, 4.8, [.2, .18, .22, .4, .7, 1, 1, .85, .8, .6, .4, .25], [.4, .45, .3, .1, 0, .05, .2, .35, .35, .4, .4, .4]),
        new(Plant.Coontail, "Coontail", "Ceratophyllum demersum", true, false, .04, .1, .4, 6.6, 10, .7, -.5, .75, .62, 11,
            .8, 2, [.35, .3, .3, .35, .5, .8, 1, 1, .95, .75, .5, .4], [.5, .5, .45, .25, .1, .05, .05, .1, .2, .35, .45, .5]),
        new(Plant.Waterweed, "Waterweed", "Elodea canadensis", false, false, .045, .12, .5, 6.2, 5, .45, -.4, .35, .5, 9,
            .45, 1.1, [.45, .4, .4, .5, .7, .95, 1, 1, .95, .8, .6, .5], [.35, .4, .35, .15, .05, 0, .05, .1, .2, .3, .3, .35]),
        // The summer gap is real. It sprouts in fall, grows under ice and drops its turions by July.
        new(Plant.CurlyLeaf, "Curly-leaf pondweed", "Potamogeton crispus", true, false, .07, .16, .6, 4, 2, .4, -.4, .2, .7, 8,
            .9, 2.2, [.25, .25, .35, .65, 1, .9, .15, 0, .05, .12, .18, .22], [.1, .1, .05, 0, .05, .55, 1, 1, 0, 0, .05, .1]),
        new(Plant.WaterLily, "White water lily", "Nymphaea odorata", true, false, .12, .3, .25, 2.1, 14, .75, -.7, 1, 1.5, 21,
            1.1, 2.1, [0, 0, 0, .06, .5, .95, 1, 1, .8, .3, .02, 0], [1, 1, 1, 0, 0, .02, .08, .2, .5, .85, 1, 1]),
        new(Plant.SpatterDock, "Yellow pond lily", "Nuphar variegata", true, false, .12, .3, .25, 1.9, 11, .8, -.7, .9, .7, 13,
            1, 1.9, [.06, .05, .08, .25, .7, 1, 1, .95, .75, .35, .12, .08], [.5, .5, .3, .05, 0, .02, .1, .25, .5, .8, .8, .6]),
    ];
    public static readonly int Count = Species.Length;

    // MassDEP and Biodrawversity both found 11 ft (3.4 m) of Secchi clarity. 1.7 / Secchi per metre.
    public const double Attenuation = .5;
    private static readonly WaterState Summer = WaterColumn.State(new(8, 20,
        new(null, null, 5, null, 0, .3, false, false, false, "", 0, null, [], [], [], 0, 0, "")));
    private static readonly double[] Fetch = [15, 40, 90, 180, 320];
    private readonly Lake lake;
    private readonly WaterMaps maps;

    public Flora(Lake lake, WaterMaps maps)
    {
        this.lake = lake;
        this.maps = maps;
    }

    private static double Smooth(double a, double b, double x) => WaterColumn.Fade(a, b, x);

    private static double Hash(int x, int z, int seed)
    {
        uint h = unchecked((uint)(x * 374761393 + z * 668265263 + seed * 974711));
        h = (h ^ (h >> 13)) * 1274126177;
        return ((h ^ (h >> 16)) & 0xffffff) / (double)0x1000000;
    }

    internal static double Noise(double x, double z, int seed)
    {
        int i = (int)Floor(x), j = (int)Floor(z);
        double u = x - i, v = z - j;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        double a = Hash(i, j, seed), b = Hash(i + 1, j, seed), c = Hash(i, j + 1, seed), d = Hash(i + 1, j + 1, seed);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    // Mean open water toward eight points. Northwest and south winds count double.
    private double Exposure(double x, double z)
    {
        double sum = 0;
        for (int k = 0; k < 8; k++)
        {
            double east = Sin(k * PI / 4), south = -Cos(k * PI / 4), reach = 480;
            foreach (double m in Fetch)
                if (lake.Depth(x + east * m, z + south * m) == 0) { reach = m; break; }
            sum += reach * (k is 4 or 7 ? 2 : 1);
        }
        return Clamp((sum / 4800 - .15) / .85, 0, 1);
    }

    public Bottom Bed(double x, double z)
    {
        double feet = lake.Depth(x, z), depth = feet * .3048;
        if (feet <= 0) return default;
        double slope = double.Hypot(lake.Depth(x + 4, z) - lake.Depth(x - 4, z),
            lake.Depth(x, z + 4) - lake.Depth(x, z - 4)) * .3048 / 8;
        double exposure = Exposure(x, z);
        // The southern arms run turbid but shallow. Extra attenuation follows the visible silt.
        double light = Exp(-depth * Attenuation * (1 + .5 * maps.Turbidity(x, z, 7)));
        var water = WaterColumn.Sample(Summer, default, feet);
        // Waves winnow the exposed margin down to gravel. Fine marl settles below the
        // wave base, and organic muck collects in the outlet, the inlet and the deep basin.
        double wash = exposure * Smooth(2.6, .5, depth);
        double cove = Smooth(430, 760, z) * Smooth(-150, -330, x);
        double inlet = Exp(-Pow(double.Hypot(x - 580, z + 92) / 75, 2)) + .5 * Exp(-Pow(double.Hypot(x + 315, z + 905) / 60, 2));
        double mottling = Noise(x / 11, z / 11, 71) - .5;
        double muck = Clamp(Max(Max(cove * (1 - .5 * wash), inlet), .92 * Smooth(5.4, 9.5, depth)) +
            .3 * Smooth(.4, .05, exposure) - .4 * Smooth(.12, .35, slope) + .35 * mottling, 0, 1);
        double rock = Clamp((.85 * wash + .75 * Smooth(.14, .42, slope) * Smooth(9, 3, depth) +
            .5 * mottling) * (1 - .8 * muck), 0, 1);
        return new(depth, slope, exposure, light, water.Oxygen, water.Temp, muck, rock, Clamp(1 - muck - rock, 0, 1));
    }

    // The physical limits of one species, before it competes for space.
    public static double Suitability(PlantHabit plant, Bottom bed)
    {
        if (bed.Depth <= 0) return 0;
        double light = Smooth(plant.LightMin, plant.LightFull, bed.Light);
        double depth = Smooth(plant.Shallow * .5, plant.Shallow, bed.Depth) * Smooth(plant.Deep, plant.Deep * .82, bed.Depth);
        double oxygen = Smooth(.6, 3.5, bed.Oxygen);
        double temp = plant.TempMin == 0 ? 1 : Smooth(plant.TempMin - 4, plant.TempMin + 1, bed.Temp);
        double ground = Clamp(1 + plant.Muck * (bed.Muck - .4) + plant.Rock * bed.Rock * 1.4, 0, 1.4);
        double shelter = 1 - plant.Shelter * Smooth(.15, .6, bed.Exposure);
        return light * depth * oxygen * temp * ground * shelter * Smooth(.6, .3, bed.Slope);
    }

    private static double Near(double x, double z, double a, double b, double c, double d, double radius)
    {
        double u = c - a, v = d - b, t = Clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1);
        return Exp(-Pow(double.Hypot(x - a - t * u, z - b - t * v) / radius, 2));
    }

    // Mapped observations that the physical limits cannot predict.
    private double Record(Plant plant, double x, double z) => plant switch
    {
        // Dense beds in the June 2026 survey, light growth around the rest of the shore.
        Plant.Milfoil => .3 + 5 * maps.Milfoil(x, z),
        // Beds between the island and the outlet channel in the watershed plan.
        Plant.Muskgrass => 1 + 1.2 * Near(x, z, -330, 760, -640, 840, 130),
        // Isolated patches at the north end in 2022.
        Plant.CurlyLeaf => Smooth(-620, -780, z) * Smooth(.5, .72, Noise(x / 19, z / 19, 305)),
        // The outlet channel, the cove by the island and Lily Brook.
        Plant.WaterLily or Plant.SpatterDock => .06 + Near(x, z, -400, 830, -720, 840, 120) + Near(x, z, 575, -95, 590, -88, 55),
        _ => 1,
    };

    // Share of the bed held by each species this month.
    public void Cover(double x, double z, int month, Span<double> cover) => Cover(x, z, month, Bed(x, z), cover);

    public void Cover(double x, double z, int month, Bottom bed, Span<double> cover)
    {
        cover[..Count].Clear();
        if (bed.Depth <= .1 || WaterMaps.InSwimArea(x, z)) return;
        double canopy = maps.Plants(x, z, month), total = 0;
        for (int i = 0; i < Count; i++)
        {
            var plant = Species[i];
            double fit = Suitability(plant, bed);
            if (fit <= 0) continue;
            // Clones spread from runners and fragments, so one species holds a patch several metres wide.
            double patch = .7 * Noise(x / plant.Patch, z / plant.Patch, i * 17) + .3 * Noise(x / 3.1, z / 3.1, i * 17 + 5);
            double weight = fit * plant.Share * Record(plant.Id, x, z) * plant.Growth[month - 1];
            if (plant.Carpet) cover[i] = Min(.95, weight * Smooth(.36, .68, patch));
            else total += cover[i] = weight * Exp(9 * (patch - .5));
        }
        // Divide the fishing model's weed cover among the canopy species. A thinning
        // stand of only marginal species opens gaps instead of filling with one of them.
        double scale = total <= 0 ? 0 : canopy * Min(1, total * 4) / total;
        double floor = 0;
        for (int i = 0; i < Count; i++)
            if (Species[i].Carpet) floor += cover[i];
            else cover[i] *= scale;
        double shade = (1 - .7 * canopy) * Min(1, 1 / Max(floor, .001));
        for (int i = 0; i < Count; i++)
            if (Species[i].Carpet) cover[i] *= shade;
    }

    public const int GroundSize = 400;

    // Four bytes per 7.5 m cell for the ground shader: muck, rock, plant shade and litter.
    public byte[] GroundPixels(int month)
    {
        const int size = GroundSize;
        const double cell = 3000d / size;
        var result = new byte[size * size * 4];
        Span<double> cover = stackalloc double[Count];
        for (int row = 0; row < size; row++)
        {
            for (int col = 0; col < size; col++)
            {
                double x = (col + .5) * cell - 1500, z = (row + .5) * cell - 1500;
                if (Abs(x) > WaterMaps.Width / 2 || Abs(z) > WaterMaps.Length / 2) continue;
                var bed = Bed(x, z);
                if (bed.Depth <= 0)
                {
                    // Continue the washed margin through dry cells, so filtering has no seam at the shore.
                    result[4 * (row * size + col) + 1] = 128;
                    continue;
                }
                Cover(x, z, month, bed, cover);
                double plants = 0;
                foreach (double c in cover) plants += c;
                int i = 4 * (row * size + col);
                static byte Pixel(double v) => (byte)Floor(255 * Clamp(v, 0, 1) + .5);
                result[i] = Pixel(bed.Muck);
                result[i + 1] = Pixel(bed.Rock);
                result[i + 2] = Pixel(plants);
                result[i + 3] = Pixel(Litter(x, z, bed, month));
            }
        }
        return result;
    }

    // Leaves sink close to wooded banks and collect where the water is quiet.
    public double Litter(double x, double z, Bottom bed, int month)
    {
        double woods = 0;
        for (int k = 0; k < 4; k++) woods = Max(woods, lake.Forest(x + 22 * Sin(k * PI / 2), z + 22 * Cos(k * PI / 2)));
        double fall = month is >= 10 or <= 4 ? 1 : .55;
        return fall * woods * Smooth(5, 1.2, bed.Depth) * (1 - .6 * bed.Exposure) + .3 * bed.Muck * woods;
    }
}
