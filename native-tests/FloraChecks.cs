using System;
using System.IO;
using System.Linq;

internal static class FloraChecks
{
    public static void Run(Lake lake)
    {
        static void Check(bool passes, string message)
        {
            if (!passes) throw new InvalidDataException(message);
        }

        var maps = new WaterMaps(lake);
        var flora = new Flora(lake, maps);
        int count = Flora.Count;
        for (int i = 0; i < count; i++)
        {
            var habit = Flora.Species[i];
            Check((int)habit.Id == i && habit.Growth.Length == 12 && habit.Senescence.Length == 12 &&
                habit.Growth.Concat(habit.Senescence).All(v => v is >= 0 and <= 1), $"{habit.Name} table");
        }

        // Survey the whole lake on a 12 m grid. Area per species and month, deepest plant, July cover by depth.
        var area = new double[count, 13];
        var deepest = new double[count];
        double shallowCarpet = 0, deepCarpet = 0, northCurly = 0, southCurly = 0, milfoilBeds = 0, milfoilElsewhere = 0;
        int inBeds = 0, elsewhere = 0;
        var cover = new double[count];
        var again = new double[count];
        for (double x = -1044; x <= 1044; x += 12)
        for (double z = -1416; z <= 1416; z += 12)
        {
            double depth = lake.Depth(x, z) * .3048;
            if (depth <= .1) continue;
            var bed = flora.Bed(x, z);
            Check(bed.Muck is >= 0 and <= 1 && bed.Rock is >= 0 and <= 1 && bed.Marl is >= 0 and <= 1 &&
                Math.Abs(bed.Depth - depth) < 1e-9 && bed.Light is > 0 and <= 1, $"Sediment at {x}, {z}");
            foreach (int month in new[] { 1, 5, 7, 8, 10 })
            {
                flora.Cover(x, z, month, cover);
                double canopy = 0, carpet = 0;
                for (int i = 0; i < count; i++)
                {
                    Check(cover[i] is >= 0 and <= 1, $"{Flora.Species[i].Name} cover at {x}, {z}");
                    area[i, month] += cover[i];
                    if (cover[i] > .02) deepest[i] = Math.Max(deepest[i], depth);
                    if (Flora.Species[i].Carpet) carpet += cover[i]; else canopy += cover[i];
                }
                // The tall plants on screen never exceed the weeds the fish and cast profile use.
                Check(canopy <= maps.Plants(x, z, month) + 1e-9 && carpet <= 1 + 1e-9, $"Cover total at {x}, {z}");
                if (month != 7) continue;
                if (depth < 2) shallowCarpet += cover[(int)Plant.Muskgrass];
                if (depth > 5) deepCarpet += cover[(int)Plant.Stonewort];
                if (maps.Milfoil(x, z) > .3) { milfoilBeds += cover[(int)Plant.Milfoil]; inBeds++; }
                else if (depth is > 1 and < 5) { milfoilElsewhere += cover[(int)Plant.Milfoil]; elsewhere++; }
            }
            flora.Cover(x, z, 5, cover);
            if (z < -600) northCurly += cover[(int)Plant.CurlyLeaf]; else southCurly += cover[(int)Plant.CurlyLeaf];
        }
        double Area(Plant plant, int month) => area[(int)plant, month];
        double Deepest(Plant plant) => deepest[(int)plant];

        Check(Enumerable.Range(0, count).All(i => Enumerable.Range(1, 12).Any(m => area[i, m] > 0)), "A species never grows");
        // Order of depth limits follows Lake George. The littoral edge sits near 20 ft in the watershed plan.
        Check(Deepest(Plant.WaterLily) < 2.2 && Deepest(Plant.WaterLily) < Deepest(Plant.Eelgrass) &&
            Deepest(Plant.Eelgrass) < Deepest(Plant.FernPondweed) && Deepest(Plant.FernPondweed) <= Deepest(Plant.Stonewort),
            "Depth zones out of order");
        Check(Deepest(Plant.Milfoil) is > 4 and < 6.6 && Deepest(Plant.Stonewort) is > 6.5 and < 9, "Edge of the plant zone");
        Check(shallowCarpet > 0 && deepCarpet > 0, "A carpet lost its depth zone");
        // Annuals and lilies vanish in January, evergreens hold on, curly-leaf peaks before summer.
        foreach (var plant in new[] { Plant.Eelgrass, Plant.Naiad, Plant.WaterLily })
            Check(Area(plant, 1) == 0 && Area(plant, 7) > 0, $"{plant} in January");
        foreach (var plant in new[] { Plant.Muskgrass, Plant.FernPondweed, Plant.Stonewort })
            Check(Area(plant, 1) > .35 * Area(plant, 7), $"{plant} died back");
        Check(Area(Plant.CurlyLeaf, 5) > 0 && Area(Plant.CurlyLeaf, 8) == 0 && northCurly > 0 && southCurly == 0, "Curly-leaf season or range");
        Check(milfoilBeds / inBeds > 3 * milfoilElsewhere / elsewhere, "Milfoil ignores the mapped beds");
        // Oxygen runs out in the deep basin by August. Nothing roots there.
        flora.Cover(-150, -100, 7, cover);
        var abyss = flora.Bed(-150, -100);
        Check(abyss.Oxygen < 1 && abyss.Muck > .5 && cover.All(c => c == 0), "Plants in the anoxic basin");
        flora.Cover(55, 939, 7, cover);
        Check(cover.All(c => c == 0), "Plants in the swim area");
        flora.Cover(295, 17, 7, cover);
        new Flora(lake, maps).Cover(295, 17, 7, again);
        Check(cover.SequenceEqual(again) && cover[(int)Plant.Milfoil] > .5, "Cover changed on a revisit");

        var ground = flora.GroundPixels(7);
        Check(ground.Length == Flora.GroundSize * Flora.GroundSize * 4 && ground.Any(b => b > 200), "Ground texture");
        Console.WriteLine("Twelve plant species, depth zones, seasons, sediment and fishing cover passed.");
    }
}
