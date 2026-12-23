using static System.Math;

// Lincoln's body in the water, in metres. Top and Bottom are distances below the surface.
public readonly record struct Intruder(
    double X, double Z, double Heading, double HalfLength, double Top, double Bottom, double Speed)
{
    // Closest point along the body, so a swimmer's hands and feet count as much as his chest.
    internal (double X, double Z) Closest(double x, double z)
    {
        double east = Sin(Heading), south = -Cos(Heading);
        double along = Clamp((x - X) * east + (z - Z) * south, -HalfLength, HalfLength);
        return (X + east * along, Z + south * along);
    }

    internal double Distance(double x, double z, double depth)
    {
        var (cx, cz) = Closest(x, z);
        double above = Max(0, Max(Top - depth, depth - Bottom));
        return Sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz) + above * above);
    }
}

// One frightened fish. It bursts away, stays wary where it stopped, then rejoins its route.
// Distances and times are gameplay estimates. No local study measured them.
internal sealed class Alarm
{
    // Distance in metres that alarms each species when Lincoln swims at an ordinary pace.
    private static readonly double[] Flight = [1.5, 1.25, .85, 1.3, 1.25, 1.1];
    internal static readonly double[] Run = [9, 5, 6, 5, 5, 2.8];
    // Body lengths per second at the start of the burst.
    internal static readonly double[] Burst = [5, 5, 6, 3.2, 4.5, 5];
    private static readonly double[] Settle = [70, 45, 60, 55, 50, 30];
    internal const double TurnRate = 12, Longest = 4;
    private const double OrdinaryPace = 1.1;

    internal double Began, Until, Heading, Length, Left, Speed, Drop;
    // How far the fish ended up from its route.
    internal double AwayX, AwayZ;

    internal bool Bursting(double time) => time >= Began && Left > 0 && time < Began + Longest;

    // A still diver can come about twice as close as a swimming one.
    internal static double Reach(int id, bool nest, double speed) =>
        Flight[id] * (nest ? .7 : 1) * (.5 + .5 * Min(2, speed / OrdinaryPace));

    // A guarding male circles straight back to his nest.
    internal static double Wait(int id, bool nest, double draw) => (nest ? 5 : Settle[id]) * (.7 + .6 * draw);
}
