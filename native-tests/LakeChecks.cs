using System;
using System.IO;
using System.Text;
using System.Text.Json;

public static class LakeChecks
{
    public static void Run(string dataDir, string fixturePath)
    {
        byte[] Read(string name) => File.ReadAllBytes(Path.Combine(dataDir, name));
        var lake = new Lake(Read);
        using var fixture = JsonDocument.Parse(File.ReadAllBytes(fixturePath));

        foreach (var sample in fixture.RootElement.GetProperty("raw").EnumerateArray())
        {
            int column = sample.GetProperty("column").GetInt32(), row = sample.GetProperty("row").GetInt32();
            int grid = sample.GetProperty("grid").GetInt32();
            int actual = grid switch
            {
                0 => lake.BowlSample(column, row),
                1 => lake.HillSample(column, row),
                2 => lake.CoverSample(column, row),
                3 => lake.SentinelSample(column, row),
                _ => throw new InvalidDataException($"Unknown terrain grid {grid}."),
            };
            Near(sample, "value", actual, 0, $"grid {grid}, column {column}, row {row}");
        }

        foreach (var sample in fixture.RootElement.GetProperty("samples").EnumerateArray())
        {
            double x = sample.GetProperty("x").GetDouble(), z = sample.GetProperty("z").GetDouble();
            var context = $"{sample.GetProperty("name").GetString()} ({x:R}, {z:R})";
            double height = lake.Height(x, z);
            Near(sample, "height", height, 0.01, context);
            Near(sample, "grade", lake.Grade(x, z), 0.01, context);
            Near(sample, "patch", lake.PatchHeight(x, z), 0.01, context);
            Near(sample, "hill", lake.HillHeight(x, z), 0.01, context);
            Near(sample, "forest", lake.Forest(x, z), 1e-12, context);
            Near(sample, "brightness", lake.Brightness(x, z), 1e-12, context);
            if ((height < 0) != (sample.GetProperty("height").GetDouble() < 0))
                throw new InvalidDataException($"Incorrect side of the waterline at {context}.");
        }

        foreach (var sample in fixture.RootElement.GetProperty("starts").EnumerateArray())
        {
            string name = sample.GetProperty("name").GetString()!;
            var position = name switch
            {
                "Dock" => lake.DockStart,
                "Ramp" => lake.RampStart,
                "Beach" => lake.BeachStart,
                _ => throw new InvalidDataException($"Unknown terrain start {name}."),
            };
            Near(sample, "x", position.X, 1e-8, name);
            Near(sample, "z", position.Z, 1e-8, name);
            Near(sample, "yaw", position.Yaw, 1e-12, name);
            Near(sample, "feet", position.Feet, 0.01, name);
        }

        foreach (var name in new[] { "bowl.bin", "hills.bin", "cover.bin", "sentinel.bin", "gis.json" })
            Reject(n => n == name ? throw new FileNotFoundException() : Read(n), name, "Could not read");
        foreach (var name in new[] { "bowl.bin", "hills.bin", "cover.bin", "sentinel.bin" })
        {
            var truncated = Read(name)[..^1];
            Reject(n => n == name ? truncated : Read(n), name, "expected");
        }
        foreach (var json in new[] { "{", "{}", """{"houses":[[0,0,3,2,"bad"]],"roads":[],"lines":[]}""" })
        {
            var malformed = Encoding.UTF8.GetBytes(json);
            Reject(n => n == "gis.json" ? malformed : Read(n), "gis.json", "malformed");
        }
    }

    private static void Near(JsonElement sample, string property, double actual, double tolerance, string context)
    {
        var item = sample.GetProperty(property);
        double expected = item.ValueKind == JsonValueKind.Null ? double.NaN : item.GetDouble();
        if (double.IsNaN(expected) ? !double.IsNaN(actual) : !(Math.Abs(actual - expected) <= tolerance))
            throw new InvalidDataException($"{context}, {property}: expected {expected:R}, got {actual:R}.");
    }

    private static void Reject(Func<string, byte[]> read, string name, string reason)
    {
        try
        {
            _ = new Lake(read);
        }
        catch (Exception error) when (error is IOException or InvalidDataException)
        {
            if (error.Message.Contains(name, StringComparison.Ordinal) &&
                error.Message.Contains(reason, StringComparison.Ordinal))
                return;
            throw;
        }
        throw new InvalidDataException($"Expected terrain loader to reject {name} ({reason}).");
    }
}
