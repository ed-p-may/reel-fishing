using System;
using System.Globalization;
using CosineKitty;

public readonly record struct SkyVector(double X, double Y, double Z)
{
    public static SkyVector operator +(SkyVector a, SkyVector b) => new(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
    public static SkyVector operator *(SkyVector v, double scale) => new(v.X * scale, v.Y * scale, v.Z * scale);
    public double Dot(SkyVector v) => X * v.X + Y * v.Y + Z * v.Z;
    public SkyVector Cross(SkyVector v) => new(Y * v.Z - Z * v.Y, Z * v.X - X * v.Z, X * v.Y - Y * v.X);

    public SkyVector Rotate(SkyVector axis, double angle)
    {
        double cosine = Math.Cos(angle);
        return this * cosine + axis.Cross(this) * Math.Sin(angle) + axis * (axis.Dot(this) * (1 - cosine));
    }
}

// Angles are radians, distance is AU. Azimuth is true north clockwise; bearing
// is grid north clockwise. Direction is +east, +up, −north on the lake grid.
public readonly record struct SkyBody(
    double Azimuth, double Bearing, double Altitude, double Geometric, SkyVector Direction, double Radius, double Distance);

public readonly record struct SkyState(
    SkyBody Sun, SkyBody Moon, SkyVector MoonLight, double MoonFraction, double MoonStrength,
    SkyVector StarPole, double Sidereal);

public static class Solar
{
    private const double Radians = Math.PI / 180;
    private const double GridCorrection = 1.2212 * Radians;
    private static readonly Observer Site = new(42.335, -73.318, 277.97);
    private static readonly TimeZoneInfo Eastern = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
    private static readonly SkyVector Pole = Direction(GridCorrection, Site.latitude * Radians);

    public static DateTime LakeTime(DateTimeOffset instant) =>
        TimeZoneInfo.ConvertTime(instant, Eastern).DateTime;

    public static string Clock(DateTimeOffset instant) =>
        LakeTime(instant).ToString("h:mm tt", CultureInfo.InvariantCulture);

    // Degrees, true north clockwise and geometric elevation, before atmospheric refraction.
    public static (double Azimuth, double Elevation) Position(DateTimeOffset instant)
    {
        var sun = Position(Body.Sun, new AstroTime(instant.UtcDateTime), 695700);
        return (sun.Azimuth / Radians, sun.Geometric / Radians);
    }

    public static SkyState At(DateTimeOffset instant)
    {
        var time = new AstroTime(instant.UtcDateTime);
        var sun = Position(Body.Sun, time, 695700);
        var moon = Position(Body.Moon, time, 1737.4);
        var sight = Direction(moon.Bearing, moon.Geometric);
        // Calculate illumination in vacuum, then refract the terminator and disc together.
        var light = Direction(sun.Bearing, sun.Geometric) * sun.Distance + sight * -moon.Distance;
        light *= 1 / Math.Sqrt(light.Dot(light));
        double fraction = (1 - light.Dot(sight)) / 2;
        double strength = fraction * fraction * Math.Sqrt(Math.Max(0, moon.Direction.Y));
        light = light.Rotate(Direction(moon.Bearing + Math.PI / 2, 0), moon.Altitude - moon.Geometric);
        double sidereal = (15 * Astronomy.SiderealTime(time) + Site.longitude) * Radians;
        return new(sun, moon, light, fraction, strength, Pole, sidereal);
    }

    private static SkyBody Position(Body body, AstroTime time, double radiusKm)
    {
        var eq = Astronomy.Equator(body, time, Site, EquatorEpoch.OfDate, Aberration.Corrected);
        var horizontal = Astronomy.Horizon(time, Site, eq.ra, eq.dec, Refraction.None);
        double azimuth = horizontal.azimuth * Radians;
        double bearing = azimuth + GridCorrection;
        double geometric = horizontal.altitude * Radians;
        double altitude = (horizontal.altitude + Astronomy.RefractionAngle(Refraction.Normal, horizontal.altitude)) * Radians;
        double radius = Math.Asin(radiusKm / (eq.dist * Astronomy.KM_PER_AU));
        return new(azimuth, bearing, altitude, geometric, Direction(bearing, altitude), radius, eq.dist);
    }

    private static SkyVector Direction(double bearing, double altitude) =>
        new(Math.Sin(bearing) * Math.Cos(altitude), Math.Sin(altitude), -Math.Cos(bearing) * Math.Cos(altitude));
}
