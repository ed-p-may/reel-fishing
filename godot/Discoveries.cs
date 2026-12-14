using System;
using System.Collections.Generic;
using static System.Math;

public readonly record struct DiscoverySite(string Name, double X, double Y, double Z, double Angle);

public sealed class Discoveries
{
    private readonly record struct Box(double X0, double Y0, double Z0, double X1, double Y1, double Z1)
    {
        public bool Within(double x, double z) =>
            x > X0 - .39 && x < X1 + .39 && z > Z0 - .39 && z < Z1 + .39;

        public bool Intersects(double x, double y, double z, double eyeX, double eyeY, double eyeZ)
        {
            double begin = 0, end = 1;
            return Clip(x, eyeX - x, X0, X1, ref begin, ref end)
                && Clip(y, eyeY - y, Y0, Y1, ref begin, ref end)
                && Clip(z, eyeZ - z, Z0, Z1, ref begin, ref end) && begin < 1;
        }

        private static bool Clip(double origin, double direction, double min, double max, ref double begin, ref double end)
        {
            if (direction == 0) return origin >= min && origin <= max;
            double a = (min - origin) / direction, b = (max - origin) / direction;
            begin = Max(begin, Min(a, b));
            end = Min(end, Max(a, b));
            return begin <= end;
        }
    }

    private static readonly (string Name, double X, double Z, double Angle, double Burial)[] Locations =
    [
        ("Wreck", -160, -82, 0, .71),
        ("Grotto", -419, -729, 0, 0),
        ("Rootwood", -87, 831, 0, 0),
        ("Icefall", 404, -383, 0, 0),
        ("Bronco", -433, -731, 1.22, .28),
        ("Sled", -113, 882, 2.57, .071),
        ("Sled", 506, -460, .39, .071),
        ("Quad", -260, 812, 3.75, .17),
        ("Quad", 22, -901, -2.4, .17),
    ];

    private readonly List<Box> boxes = [];
    private readonly (double X, double Y, double Z) chest;
    public IReadOnlyList<DiscoverySite> Sites { get; }
    public bool Opened { get; private set; }

    public Discoveries(Lake lake)
    {
        var sites = Array.ConvertAll(Locations, p =>
            new DiscoverySite(p.Name, p.X, lake.Height(p.X, p.Z) - p.Burial, p.Z, p.Angle));
        Sites = sites;
        foreach (var site in sites)
        {
            var (name, x, y, z, _) = site;
            if (name == "Wreck")
            {
                Solid(.43, 0, 2.59, 6.49, 2.86);
                Solid(.48, 5, 2.13, 1.56, 4.93);
                Solid(2.04, -1, .5, .71, 3.62);
            }
            else if (name is "Grotto" or "Rootwood" or "Icefall")
            {
                Solid(-4.1, 0, 2.55, 4.26, 4.86);
                Solid(4.1, 0, 2.55, 4.26, 4.86);
                Solid(0, 0, 4.6, 3.04, 5.55, 3.66);
            }
            else boxes.Add(VehicleBounds(lake, site));

            void Solid(double u, double v, double width, double length, double top, double bottom = -2) =>
                boxes.Add(new Box(x + u - width, y + bottom, z + v - length, x + u + width, y + top, z + v + length));
        }
        // Local chest target after the quarter-turn, heel and pitch of the wreck.
        double chestX = 1.78 * Cos(-.195) - 3.14 * Sin(-.195);
        double chestY = 1.78 * Sin(-.195) + 3.14 * Cos(-.195);
        chest = (sites[0].X + chestX, sites[0].Y + chestY * Cos(.051) + .8 * Sin(.051),
            sites[0].Z + chestY * Sin(.051) - .8 * Cos(.051));
    }

    private static Box VehicleBounds(Lake lake, DiscoverySite site)
    {
        var (name, x, y, z, yaw) = site;
        // Position accessor bounds from data/relics.glb, before burial and tilting to the bed.
        var (x0, x1, height, z0, z1) = name switch
        {
            "Bronco" => (-1.0885, 1.0885, 1.8155, -2.10555, 2.27175),
            "Sled" => (-.565, .60165, 1.18531, -1.601, 1.4745),
            _ => (-.6633, .6633, 1.352, -1.08006, .966),
        };
        double xr = (lake.Height(x, z - 1) - lake.Height(x, z + 1)) / 2;
        double zr = (lake.Height(x + 1, z) - lake.Height(x - 1, z)) / 2;
        var bounds = new Box(double.PositiveInfinity, double.PositiveInfinity, double.PositiveInfinity,
            double.NegativeInfinity, double.NegativeInfinity, double.NegativeInfinity);
        foreach (double localX in new[] { x0, x1 })
        foreach (double localY in new[] { 0, height })
        foreach (double localZ in new[] { z0, z1 })
        {
            double a = localX * Cos(yaw) + localZ * Sin(yaw);
            double b = -localX * Sin(yaw) + localZ * Cos(yaw);
            double c = localY * Cos(xr) - b * Sin(xr);
            double u = x + a * Cos(zr) - c * Sin(zr);
            double v = y + a * Sin(zr) + c * Cos(zr);
            double w = z + localY * Sin(xr) + b * Cos(xr);
            bounds = new Box(Min(bounds.X0, u), Min(bounds.Y0, v), Min(bounds.Z0, w),
                Max(bounds.X1, u), Max(bounds.Y1, v), Max(bounds.Z1, w));
        }
        return bounds;
    }

    public bool Near(Walker player) =>
        !Opened && player.Swim.Depth > 0 && !player.Swim.Rising && player.X > chest.X &&
        double.Hypot(double.Hypot(player.X - chest.X, player.Z - chest.Z), player.Swim.Depth + chest.Y) < 2.85;

    public bool Open(Walker player)
    {
        if (!Near(player)) return false;
        Opened = true;
        return true;
    }

    public bool Occupied(double x, double z, double radius = 0)
    {
        foreach (var site in Sites)
        {
            var (width, length) = site.Name switch
            {
                "Bronco" => (1.22, 2.38),
                "Sled" => (.66, 1.62),
                "Quad" => (.77, 1.19),
                _ => (0d, 0d),
            };
            if (width == 0) continue;
            double dx = x - site.X, dz = z - site.Z;
            if (Abs(dx) > 4 + radius || Abs(dz) > 4 + radius) continue;
            double c = Cos(site.Angle), s = Sin(site.Angle);
            if (Abs(dx * c - dz * s) < width + .27 + radius &&
                Abs(dx * s + dz * c) < length + .21 + radius) return true;
        }
        return false;
    }

    public bool Blocked(double x, double z, double depth)
    {
        foreach (var box in boxes)
            if (box.Within(x, z) && -depth < box.Y1 + .85 && -depth > box.Y0 - .65) return true;
        return false;
    }

    internal double Constrain(double x, double z, Swimmer swim, double oldDepth, double dt)
    {
        foreach (var box in boxes)
        {
            if (!box.Within(x, z)) continue;
            double under = .65 - box.Y0;
            if (oldDepth >= under - 1e-6)
            {
                swim.Depth = Max(swim.Depth, under);
                if (swim.Rising) z += (z >= (box.Z0 + box.Z1) / 2 ? 1 : -1) * dt * 3.6;
            }
            else swim.Depth = Min(swim.Depth, Max(0, -box.Y1 - .85));
        }
        return z;
    }

    public bool Obscured(double x, double y, double z, double eyeX, double eyeY, double eyeZ)
    {
        foreach (var box in boxes)
            if (box.Intersects(x, y, z, eyeX, eyeY, eyeZ)) return true;
        return false;
    }
}
