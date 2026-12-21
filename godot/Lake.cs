using System;
using System.Buffers.Binary;
using System.IO;
using System.Text.Json;

public readonly record struct Dock(double X, double Z, double Yaw)
{
    private double Sin => Math.Sin(Yaw);
    private double Cos => Math.Cos(Yaw);

    public (double X, double Z) Offset(double along, double side = 0) =>
        (X + Sin * along + Cos * side, Z - Cos * along + Sin * side);

    public bool Contains(double x, double z) => Contains(x, z, 0);

    internal bool Contains(double x, double z, double margin)
    {
        double u = x - X, v = z - Z;
        if (Math.Abs(u) > 12 + margin || Math.Abs(v) > 12 + margin) return false;
        double sin = Sin, cos = Cos;
        double along = u * sin - v * cos;
        return along >= -3 - margin && along <= 11 + margin && Math.Abs(v * sin + u * cos) < 1.32 + margin;
    }
}

public sealed class Lake
{
    public const int SurveyEdge = 1500;
    public const int HillEdge = 1536;
    public const int HillStep = 64;

    public static readonly (int Left, int Top, int Right, int Bottom)[] Patches =
        { (-664, -792, -464, -696), (32, 904, 184, 1028) };

    public static bool InPatch(double x, double z)
    {
        foreach (var (left, top, right, bottom) in Patches)
            if (x >= left && x < right && z >= top && z < bottom) return true;
        return false;
    }

    private const int BowlSize = 1501, HillsSize = 501, CoverSize = 400, SentinelSize = 500;
    private const double RampYaw = 1.855;
    private static readonly double RampSin = Math.Sin(RampYaw), RampCos = Math.Cos(RampYaw);
    private static readonly Dock[] DockSeeds =
    [
        // Public launch and established piers, then the residential gameplay sites.
        new(-480, -745, RampYaw), new(650, -160, 4.45), new(10, 990, 0),
        new(-450, -190, 1.55), new(80, -1000, 3.14),
        // Residential sites run clockwise from the north shore.
        new(150, -846, -2.44), new(579, -512, -2.16), new(629, -383, -2.01),
        new(647, -303, -1.96), new(485, 14, -0.66), new(425, 57, -0.53),
        new(332, 86, -0.15), new(220, 179, -1.19), new(190, 268, -1.4),
        new(181, 410, -1.46), new(175, 515, -1.52), new(170, 586, -1.6),
        new(127, 689, -1.15), new(92, 800, -1.4), new(-50, 984, -0.17),
        new(-262, 974, -0.46), new(-336, 994, 0.4), new(-358, 883, 1.27),
        new(-437, 927, 0.8), new(-508, 885, 0.27), new(-618, 877, 0.33),
        new(-703, 843, 2.32), new(-571, 812, 2.56), new(-531, 740, 2.02),
        new(-521, 634, 1.78), new(-511, 536, 1.89), new(-445, 358, 1.79),
        new(-450, 270, 1.79), new(-438, 186, 1.52), new(-436, 81, 1.49),
        new(-446, -67, 1.6), new(-447, -250, 1.38), new(-463, -347, 1.36),
        new(-483, -429, 1.36), new(-513, -584, 1.24), new(-509, -683, 1.89),
        new(-420, -803, 2.46), new(-323, -900, 2.24),
    ];
    private readonly byte[] bowl, hills, cover, sentinel;

    public JsonElement Gis { get; }
    public Dock[] Docks { get; }

    // Local X follows the pier's right side, +Z runs inland. The floor and
    // camera use the same opening and footprint as the cabin in places.py.
    public const double BunkFloor = 5.78;
    public (double X, double Z) BunkLocal(double x, double z)
    {
        var pier = Docks[1];
        double dx = x - pier.X, dz = z - pier.Z;
        double s = Math.Sin(pier.Yaw), c = Math.Cos(pier.Yaw);
        return (dx * c + dz * s + 9, -dx * s + dz * c - 17);
    }

    public static bool NearCamp(double x, double z) => Math.Abs(x - 670) <= 36 && Math.Abs(z + 160) <= 40;

    public bool CabinSolid(double x, double z)
    {
        if (!NearCamp(x, z)) return false;
        var (u, v) = BunkLocal(x, z);
        foreach (double offset in CabinOffsets)
        {
            double side = Math.Abs(u - offset);
            if (side > 3.44 || Math.Abs(v) > 3.32) continue;
            if (side > 2.84 || v > 2.77 || (v < -2.77 && side > .79) ||
                (v is > 1 and < 2.56 && side is > .34 and < 3)) return true;
        }
        return false;
    }

    public static readonly double[] CabinOffsets = [0, -9];

    public (double X, double Z, double Yaw, double Feet) DockStart { get; }
    public (double X, double Z, double Yaw, double Feet) RampStart => (-519, -737.2, RampYaw, Height(-519, -737.2));
    public (double X, double Z, double Yaw, double Feet) BeachStart => (84, 954, -1.15, Height(84, 954));

    public Lake(Func<string, byte[]> read)
    {
        ArgumentNullException.ThrowIfNull(read);
        bowl = Load(read, "bowl.bin", BowlSize * BowlSize * sizeof(short));
        hills = Load(read, "hills.bin", HillsSize * HillsSize * sizeof(short));
        cover = Load(read, "cover.bin", CoverSize * CoverSize);
        sentinel = Load(read, "sentinel.bin", SentinelSize * SentinelSize);
        Gis = LoadGis(read);
        Docks = Array.ConvertAll(DockSeeds, SiteDock);
        var start = Docks[0].Offset(7);
        DockStart = (start.X, start.Z, Docks[0].Yaw, .52);
    }

    private static byte[] Load(Func<string, byte[]> read, string name, int? expected = null)
    {
        byte[] data;
        try
        {
            data = read(name) ?? throw new FileNotFoundException("Reader returned no data.", name);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            throw new IOException($"Could not read terrain input {name}: {error.Message}", error);
        }
        if (expected.HasValue && data.Length != expected.Value)
            throw new InvalidDataException($"Terrain input {name} has {data.Length} bytes, expected {expected.Value}.");
        return data;
    }

    private static JsonElement LoadGis(Func<string, byte[]> read)
    {
        var data = Load(read, "gis.json");
        try
        {
            using var document = JsonDocument.Parse(data);
            var root = document.RootElement;
            foreach (var house in root.GetProperty("houses").EnumerateArray())
                RequireNumbers(house, 5);
            foreach (var road in root.GetProperty("roads").EnumerateArray())
                RequirePath(road);
            foreach (var contour in root.GetProperty("lines").EnumerateArray())
            {
                if (contour.GetArrayLength() != 2)
                    throw new FormatException("Expected a contour depth and path.");
                ReadNumber(contour[0]);
                RequirePath(contour[1]);
            }
            return root.Clone();
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException or FormatException
            or System.Collections.Generic.KeyNotFoundException)
        {
            throw new InvalidDataException($"Terrain input gis.json is malformed: {error.Message}", error);
        }
    }

    private static void RequirePath(JsonElement path)
    {
        if (path.GetArrayLength() < 2)
            throw new FormatException("Expected at least two points per path.");
        foreach (var point in path.EnumerateArray())
            RequireNumbers(point, 2);
    }

    private static void RequireNumbers(JsonElement samples, int size)
    {
        if (samples.GetArrayLength() != size)
            throw new FormatException($"Expected {size} numbers per sample.");
        foreach (var sample in samples.EnumerateArray())
            ReadNumber(sample);
    }

    private static void ReadNumber(JsonElement sample)
    {
        if (!double.IsFinite(sample.GetDouble()))
            throw new FormatException("Expected a finite number.");
    }

    private static int Index(int column, int row, int size)
    {
        if (column < 0 || column >= size)
            throw new ArgumentOutOfRangeException(nameof(column));
        if (row < 0 || row >= size)
            throw new ArgumentOutOfRangeException(nameof(row));
        return row * size + column;
    }

    private static short SignedSample(byte[] data, int index) =>
        BinaryPrimitives.ReadInt16LittleEndian(data.AsSpan(index * sizeof(short), sizeof(short)));

    public short BowlSample(int column, int row) => SignedSample(bowl, Index(column, row, BowlSize));
    public short HillSample(int column, int row) => SignedSample(hills, Index(column, row, HillsSize));
    public byte CoverSample(int column, int row) => cover[Index(column, row, CoverSize)];
    public byte SentinelSample(int column, int row) => sentinel[Index(column, row, SentinelSize)];

    public double RawHeight(double x, double z)
    {
        bool far = Math.Max(Math.Abs(x), Math.Abs(z)) >= SurveyEdge;
        var data = far ? hills : bowl;
        int size = far ? HillsSize : BowlSize, step = far ? 32 : 2;
        double u = Math.Clamp(x / step + (size - 1) / 2, 0, size - 1.001);
        double v = Math.Clamp(z / step + (size - 1) / 2, 0, size - 1.001);
        int i = (int)u + (int)v * size;
        double s = u % 1, t = v % 1;
        double near = SignedSample(data, i) * (1 - s) + SignedSample(data, i + 1) * s;
        double next = SignedSample(data, i + size) * (1 - s) + SignedSample(data, i + size + 1) * s;
        return (near * (1 - t) + next * t) / (far ? 10 : 100);
    }

    public bool OnDock(double x, double z)
    {
        foreach (var dock in Docks)
            if (dock.Contains(x, z)) return true;
        return false;
    }

    public double Height(double x, double z) => AccessHeight(x, z, RawHeight(x, z));
    public double Depth(double x, double z) => Math.Max(0, -Height(x, z) / 0.3048);

    private static double Smooth(double t)
    {
        t = Math.Clamp(t, 0, 1);
        return t * t * (3 - 2 * t);
    }

    internal static double AccessHeight(double x, double z, double h)
    {
        if (h <= 0)
            return h;
        if (x > -664 && x < -464 && z > -792 && z < -696)
        {
            double u = -(x + 489) * RampSin + (z + 728.4) * RampCos;
            double r = (x + 489) * RampCos + (z + 728.4) * RampSin;
            double mix = Smooth((44 - Math.Abs(r)) / 19) * Smooth((175 - u) / 38)
                * Smooth((x + 664) / 12) * Smooth((-464 - x) / 14)
                * Smooth((z + 792) / 14) * Smooth((-696 - z) / 12);
            double lane = Smooth((Math.Abs(r) - 5.6) / 1.8);
            double toe = Math.Max(0, u - 0.19 * r);
            double grade = 0.12 * Math.Min(12, toe) + 0.022 * Math.Max(0, u - 12)
                + 0.023 * Math.Max(0, u - 70) + 0.021 * Math.Max(0, u - 118);
            double verge = 0.55 * lane * Smooth((23 - u) / 14);
            return h + mix * (Math.Min(h * (0.42 + 0.56 * Smooth((u - 22) / 72)),
                0.04 + grade + verge + 0.012 * Math.Abs(r)) - h);
        }
        if (x > 32 && x < 184 && z > 904 && z < 1028)
        {
            double mix = Smooth((x - 32) / 16) * Smooth((184 - x) / 32)
                * Smooth((z - 904) / 17) * Smooth((1028 - z) / 29);
            double v = Math.Max(0, 0.51 * (x - 60) + 0.86 * (z - 942));
            double grade = 0.065 + 0.045 * v + 0.06 * Math.Max(0, x - 73) + 0.032 * Math.Max(0, v - 11);
            double lawn = Math.Min(0.39 * h, grade);
            double upland = Math.Max(0.34, h - 5.6);
            double k = Smooth(Math.Max((x - 80) / 44, (z - 963) / 30));
            return h + mix * (Math.Min(h, lawn + (upland - lawn) * k) - h);
        }
        return h;
    }

    internal static double TriangleHeight(double x, double z, double step, Func<double, double, double> height)
    {
        double a = Math.Floor(x / step) * step, b = Math.Floor(z / step) * step;
        double s = (x - a) / step, t = (z - b) / step;
        return s + t < 1
            ? height(a, b) * (1 - s - t) + height(a + step, b) * s + height(a, b + step) * t
            : height(a + step, b + step) * (s + t - 1) + height(a + step, b) * (1 - t)
                + height(a, b + step) * (1 - s);
    }

    public double PatchHeight(double x, double z) => TriangleHeight(x, z, 0.5, Height);

    public double Grade(double x, double z)
    {
        double coarse = TriangleHeight(x, z, 4, Height);
        double rim = 0;
        foreach (var (left, top, right, bottom) in Patches)
            rim = Math.Max(rim, PatchRim(x, z, left, top, right, bottom));
        if (rim <= 0)
            return coarse;
        double mix = Math.Min(rim * 0.5, 1);
        return (1 - mix) * coarse + mix * Height(x, z);
    }

    private static double PatchRim(double x, double z, int left, int top, int right, int bottom) =>
        Math.Min(Math.Min(x - left, right - x), Math.Min(z - top, bottom - z));

    public double HillHeight(double x, double z)
    {
        double t = Math.Clamp((Math.Max(Math.Abs(x), Math.Abs(z)) - 1730) / 610, 0, 1);
        return Height(x, z) + 11 * t * t * (3 - 2 * t);
    }

    public double Forest(double x, double z)
    {
        double index = Math.Floor(x / 8 + 200) + CoverSize * Math.Floor(z / 8 + 200);
        return index >= 0 && index < cover.Length ? cover[(int)index] / 255.0 : double.NaN;
    }

    public double Brightness(double x, double z)
    {
        int u = (int)Math.Clamp(Math.Floor(x / 32 + 250), 0, SentinelSize - 1);
        int v = (int)Math.Clamp(Math.Floor(z / 32 + 250), 0, SentinelSize - 1);
        return Math.Clamp(SentinelSample(u, v) / 51.0, 0.63, 1.55);
    }

    private Dock SiteDock(Dock site)
    {
        // Follow the browser shoreline search, nearest candidate first.
        for (double distance = 0; distance <= 300; distance += .5)
        for (int side = -1; side <= 1; side += 2)
        {
            var p = site.Offset(side * distance);
            var q = site.Offset(side * distance + 1);
            if (Height(p.X, p.Z) >= 0 && Height(q.X, q.Z) < 0)
                return new Dock(p.X, p.Z, site.Yaw);
        }
        throw new InvalidDataException($"No shoreline in bowl.bin for dock near ({site.X}, {site.Z}).");
    }
}
