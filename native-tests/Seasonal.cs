using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using static System.Math;
using static Season;

// Reference survey only. Never advance the player's resident population for an illustration.
static class Seasonal
{
    private sealed class Sample
    {
        public readonly List<double> Depths = [];
        public readonly double[] Density = new double[Width * Height];
        public void Add(double col, double row, double depth)
        {
            Depths.Add(depth);
            for (int j = Max(0, (int)row - 3); j <= Min(Height - 1, (int)row + 3); j++)
                for (int i = Max(0, (int)col - 3); i <= Min(Width - 1, (int)col + 3); i++)
                {
                    double x = i + .5 - col, z = j + .5 - row;
                    Density[j * Width + i] += Exp(-(x * x + z * z) / 3);
                }
        }

        public void Write(Stream stream)
        {
            if (Depths.Count == 0) throw new InvalidDataException("Empty seasonal survey");
            Depths.Sort();
            byte Rounded(double value) => checked((byte)Floor(value + .5));
            stream.WriteByte(Rounded(Depths[Depths.Count / 4]));
            stream.WriteByte(Rounded(Depths[3 * Depths.Count / 4]));
            double peak = Density.Max();
            foreach (double d in Density) stream.WriteByte(Rounded(255 * Sqrt(d / peak)));
        }
    }

    private static byte[] Survey(Lake lake)
    {
        var samples = Enumerable.Range(0, 24).Select(_ => new Sample()).ToArray();
        var dry = new WeatherState(null, null, 3, null, 0, .25, false, false, false, "", 0, null, [], [], [], 0, 0, "");
        for (int m = 0; m < 12; m++)
        {
            int month = (m + 2) % 12 + 1;
            var noon = new DateTimeOffset(2026, month, 15, month is >= 3 and <= 10 ? 16 : 17, 0, 0, TimeSpan.Zero);
            var conditions = EcologyConditions.At(noon, dry, Solar.At(noon));
            var population = new Population(lake);
            // Non-overlapping 19 x 19 blocks of 12 m home cells, sampled at a fixed instant.
            for (int x = -684; x <= 684; x += 228)
                for (int z = -1140; z <= 1140; z += 228)
                {
                    population.Advance(conditions, x, z, 0);
                    foreach (var f in population.Fish)
                    {
                        double col = f.X / Step + Width / 2, row = f.Z / Step + Height / 2;
                        if (col >= 0 && col < Width && row >= 0 && row < Height)
                            samples[f.Id * 4 + m / 3].Add(col, row, f.Depth);
                    }
                }
        }
        using var stream = new MemoryStream();
        foreach (var sample in samples) sample.Write(stream);
        return stream.ToArray();
    }

    // Displayed °F and mg/L at 1, 21 and 40 feet, sampled from the browser table.
    private static void BasinRows(EcologyConditions now, (int, int) band, (int, double)[] rows)
    {
        var state = WaterColumn.State(now);
        if (Ecology.Refuge(state) != band) throw new InvalidDataException("Trout band");
        int i = 0;
        foreach (int feet in new[] { 1, 21, 40 })
        {
            var water = WaterColumn.Sample(state, WaterColumn.Basin(state), feet);
            if ((Floor(32.5 + 1.8 * water.Temp), Round(water.Oxygen, 1)) != rows[i++])
                throw new InvalidDataException($"Basin row at {feet} ft");
        }
    }

    public static void Run(Lake lake, string? stage)
    {
        BasinRows(new(1, 15, FieldChecks.Weather, .1), (1, 23), [(33, 13.8), (39, 6.2), (39, 1)]);
        BasinRows(new(7, 25, FieldChecks.Weather with { Wind = 3, Cloud = .1 }, 1),
            (20, 24), [(77, 8), (64, 9.5), (46, .3)]);
        var pages = Chapter.Read(File.ReadAllText("godot/reader/articles.json"));
        if (!pages.Single(p => p.Id == "layers").Blocks.Any(b => b.Kind == "basin") ||
            !pages.Single(p => p.Id == "bowl").Blocks.Any(b => b.Kind == "image"))
            throw new InvalidDataException("Historical section or current basin table missing");
        if (pages.Select(p => p.Id).Distinct().Count() != 15 ||
            Chapter.Search(pages, "  trout ")[0].Id != "trout" || Chapter.Search(pages, "LYCOTT").Length == 0 ||
            Chapter.Search(pages, "icecream").Length != 0) throw new InvalidDataException("Ecology search");
        foreach (var page in pages)
            foreach (var block in page.Blocks)
            {
                if (Regex.IsMatch(block.Text, "NaN|undefined|https?://|<[^>]+>"))
                    throw new InvalidDataException("Non-local or unconverted content in " + page.Id);
                foreach (Match m in Regex.Matches(block.Text, @"\[url=(\w+)\]"))
                    _ = pages.Single(p => p.Id == m.Groups[1].Value);
                if (block.Kind == "image" && !File.Exists($"godot/reader/{page.Id}.webp"))
                    throw new InvalidDataException(page.Id);
            }
        var bytes = Survey(lake);
        for (int id = 0; id < 6; id++)
        {
            var article = pages.Single(p => p.Fish == id);
            if (article.Title != CatchRecord.Species[id] || article.Locations?.Length != 4 ||
                article.Blocks.Count(b => b.Kind == "portrait") != 1 || article.Blocks.Count(b => b.Kind == "maps") != 1)
                throw new InvalidDataException(article.Title);
            for (int q = 0; q < 4; q++)
            {
                var map = Season.Read(bytes, id, q);
                if (map.Lo >= map.Hi || map.Hi > 40 || map.Density[0] != 0 || map.Density.Max() != 255)
                    throw new InvalidDataException($"{article.Id} {Names[q]}");
            }
        }
        // Browser tools/seasonal.mjs, [lo, hi, ...pixels] per map, species first.
        string hash = Convert.ToHexStringLower(SHA256.HashData(bytes));
        if (hash != "3661abf2f57b447588bb0f4b55f3a7f0c9715fd2fec98d5d85fe4da5f942341a")
            throw new InvalidDataException("Seasonal survey changed: " + hash);
        if (stage != null) File.WriteAllBytes(Path.Combine(stage, "seasons.bin"), bytes);
        Console.WriteLine("Verified 15 offline articles, links, search and all 24 seasonal surveys.");
    }
}
