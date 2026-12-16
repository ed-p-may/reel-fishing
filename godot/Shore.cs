using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using static System.Math;

// Markings follow the 4 m survey grid, then the two fine access meshes.
// They are never used for player height or water depth.
public sealed class Shore
{
    public const int MarkSize = 4096;
    public readonly int Width, Height;
    public readonly float Left, North, ScaleX, ScaleZ;
    public readonly byte[] Roads, Marks, Surface;

    public static BinaryReader Open(byte[] data) =>
        new(new BufferedStream(new BrotliStream(new MemoryStream(data), CompressionMode.Decompress), 65536));

    public static byte[] Block(BinaryReader input, int size)
    {
        var bytes = input.ReadBytes(size);
        if (bytes.Length != size) throw new InvalidDataException("Incomplete shoreline data");
        return bytes;
    }

    private readonly record struct Obstacle(double X, double Z, double Cosine, double Sine, double W, double D)
    {
        public bool Contains(double x, double z)
        {
            double dx = x - X, dz = z - Z;
            return Abs(dx * Cosine - dz * Sine) < W && Abs(dx * Sine + dz * Cosine) < D;
        }
    }
    private readonly Obstacle[] sites, houses;

    public const int ShedX = 98, ShedZ = 971;
    public static bool AtDiveShed(double x, double z) =>
        z <= ShedZ && Abs(x - ShedX) < .86 && double.Hypot(x - ShedX, z - ShedZ) <= 1.4;

    public bool Blocked(double x, double z)
    {
        if (Abs(x - ShedX) < 1.8 && z > ShedZ - .25 && z < ShedZ + 2.65) return true;
        if (Lake.InPatch(x, z))
            foreach (var box in sites) if (box.Contains(x, z)) return true;
        foreach (var box in houses) if (box.Contains(x, z)) return true;
        return false;
    }

    public Shore(BinaryReader input, Lake lake)
    {
        if (input.ReadInt32() != 0x53485232) throw new InvalidDataException("Unsupported shoreline data");
        sites = new Obstacle[input.ReadInt32()];
        for (int i = 0; i < sites.Length; i++)
            sites[i] = new(input.ReadDouble(), input.ReadDouble(), input.ReadDouble(),
                input.ReadDouble(), input.ReadDouble(), input.ReadDouble());
        var footprints = lake.Gis.GetProperty("houses");
        houses = new Obstacle[footprints.GetArrayLength()];
        int house = 0;
        foreach (var h in footprints.EnumerateArray())
        {
            double angle = h[4].GetDouble();
            houses[house++] = new(h[0].GetDouble(), h[1].GetDouble(), Cos(angle), -Sin(angle),
                h[2].GetDouble() / 2 + .2, h[3].GetDouble() / 2 + .2);
        }
        Width = input.ReadInt32();
        Height = input.ReadInt32();
        Left = input.ReadSingle();
        North = input.ReadSingle();
        ScaleX = input.ReadSingle();
        ScaleZ = input.ReadSingle();
        Roads = Block(input, checked(Width * Height));
        Marks = Block(input, MarkSize * MarkSize);
        int count = 751 * 751;
        foreach (var (l, t, r, b) in Lake.Patches) count += (2 * (r - l) + 1) * (2 * (b - t) + 1);
        if (input.ReadInt32() != count) throw new InvalidDataException("Shore paint and terrain grids differ");
        Surface = Block(input, count * 8);
    }

    public static bool Clearing(double x, double z)
    {
        if (x > -664 && x < -464 && z > -792 && z < -696)
        {
            double u = -(x + 489) * Sin(1.855) + (z + 728.4) * Cos(1.855);
            double r = (x + 489) * Cos(1.855) + (z + 728.4) * Sin(1.855);
            return u > -7 && r < 17 && r > (u < 29 ? -32 : u < 52 ? -22 : u < 147 ? -16 : -10);
        }
        return x > 32 && x < 184 && z > 914 && z < 1019 &&
            ((x < 119 && z < 988 + .23 * (x - 60) && x > 39) ||
             (x > 79 && x < 162 && z > 971) || (x > 147 && z > 940 && z < 986));
    }

    public double Road(double x, double z)
    {
        double u = (x - Left) / 2 - .5, v = (z - North) / 2 - .5;
        int a = (int)Floor(u), b = (int)Floor(v);
        if (a < 0 || a >= Width - 1 || b < 0 || b >= Height - 1) return -3;
        int i = b * Width + a;
        double Row(int k) => Roads[k] + (Roads[k + 1] - Roads[k]) * (u - a);
        return (Row(i) * (1 - v + b) + Row(i + Width) * (v - b)) / 42.5 - 3;
    }

    public readonly record struct ClusterMember(bool Rush, float X, float Y, float Z,
        float Width, float Height, float Angle, float Shade);

    // A cluster belongs to its seed's 8 m tile, even where it spills across a seam.
    // Sample each root separately on the rendered triangles, including the two fine patches.
    public static List<ClusterMember> Waterline(Lake lake, int column, int row)
    {
        var items = new List<ClusterMember>();
        var rng = new Random(unchecked(column * 83492791 ^ row * 297121507 ^ 6151));
        float Rand() => rng.NextSingle();
        float Bed(float x, float z) => (float)(Lake.InPatch(x,z)
            ? Lake.TriangleHeight(x,z,.5,lake.Grade) : lake.Grade(x,z));
        for (int i = 0; i < 52; i++)
        {
            float a = (column + Rand()) * 8, b = (row + Rand()) * 8;
            float level = Bed(a,b);
            if (level is < -.54f or > .21f) continue;
            // Long pockets of sedge, broken by cobble bars and open gaps.
            double cover = .45 + .27*Sin(.71*a + .38*b) + .3*Cos(.29*a - .77*b);
            bool rush = Rand() < cover && level > -.36f;
            float size = Rand();
            int count = rush ? 4 : 7;
            for (int j = 0; j < count; j++)
            {
                float direction = MathF.Tau * Rand(), spread = j == 0 ? 0 : .18f + .74f*Rand();
                float x = a + MathF.Cos(direction)*spread, z = b + MathF.Sin(direction)*spread;
                float y = j == 0 ? level : Bed(x,z);
                if (y is < -.54f or > .21f || (rush && y is < -.36f or > .12f)) continue;
                if (lake.OnDock(x,z) || WaterMaps.InSwimArea(x,z) || (z > 900 && Clearing(x,z))) continue;
                if (Math.Abs(x + 489) < 12 && Math.Abs(z + 728.4) < 12 &&
                    Abs((x+489)*Cos(1.855) + (z+728.4)*Sin(1.855)) < 6.1) continue;
                float scale = j == 0 ? 1 : .19f + .63f*Rand();
                float width = rush ? .22f + size*.23f : .057f + .34f*size*size;
                float height = rush ? .29f + .64f*size : width*(.46f + .45f*Rand());
                items.Add(new(rush,x,y,z,width*scale,height*scale,MathF.Tau*Rand(),Rand()));
            }
        }
        return items;
    }

    public bool OpenGround(double x, double z)
    {
        int a = (int)Floor(x * 2) + MarkSize / 2, b = (int)Floor(z * 2) + MarkSize / 2;
        if (a >= 0 && a < MarkSize && b >= 0 && b < MarkSize &&
            Marks[b * MarkSize + a] is > 154 or < 68) return false;
        if (Road(x, z) >= -.4) return false;
        if (x < -464 && z < -696)
        {
            double u = -(x + 489) * Sin(1.855) + (z + 728.4) * Cos(1.855);
            double v = -(x + 489) * Cos(1.855) - (z + 728.4) * Sin(1.855);
            if (u is >= 9.16 and <= 10.84 && v is >= 5.56 and <= 19.64 ||
                u is >= 10.7 and <= 19.07 && v is >= 15.16 and <= 16.84 ||
                u is >= -2 and <= 9.3 && v is >= 17.96 and <= 19.64) return false;
        }
        int start = 751 * 751;
        foreach (var (l, t, r, bottom) in Lake.Patches)
        {
            int width = 2 * (r - l) + 1;
            if (x >= l && x < r && z >= t && z < bottom)
            {
                int i = 8 * (start + (int)Round((z - t) * 2) * width + (int)Round((x - l) * 2));
                return Surface[i + 5] < 128 && Surface[i + 6] < 107 &&
                    (!Clearing(x, z) || Surface[i + 1] > Surface[i]);
            }
            start += width * (2 * (bottom - t) + 1);
        }
        return true;
    }
}

// Only a new interaction after the door finishes swinging can take the kit.
internal sealed class ShedDoor
{
    public float Progress { get; private set; }
    private bool opening;
    public bool Open => Progress == 1;
    public string Hint => Open ? "Take scuba kit" : opening ? "" : "Open door";

    public void Push() => opening = true;

    public bool Tick(float dt, bool nearby)
    {
        if (!nearby) opening = false;
        float previous = Progress;
        Progress = Clamp(Progress + (opening ? dt / .75f : -dt / 1.1f), 0, 1);
        return Progress != previous;
    }
}
