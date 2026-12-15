using static System.Math;

// Sample the bank on either side of the waterline, including under docks.
// Gains are linear. Direction stays in world space until the camera turns.
public sealed class LakeAmbience
{
    private double x = double.NegativeInfinity, z, bank, canopy, elapsed;
    private double east, south;
    public float Breeze { get; private set; }
    public float Shore { get; private set; }
    public float Hull { get; private set; }
    public float Pan(float rightX, float rightZ) => (float)(east * rightX + south * rightZ);

    public void Update(double dt, Lake lake, double listenerX, double listenerZ, double windMph,
        bool aboard, double speed, bool submerged)
    {
        // Retain the last sample while standing still. A chart jump updates immediately.
        if (Abs(x - listenerX) + Abs(z - listenerZ) >= .6)
            Locate(lake, listenerX, listenerZ);

        elapsed += dt;
        double wind = Clamp(windMph / 18, 0, 1);
        double gust = 1 + .14 * Sin(elapsed * .61) + .09 * Sin(elapsed * 1.07 + 2);
        double chop = 1 + .52 * wind;
        Breeze = submerged ? 0 : (float)((.047 + .065 * wind) * (1 + .26 * canopy) * gust);
        Shore = submerged ? 0 : (float)(.086 * bank * chop * (aboard ? .55 : 1));
        // Let the existing bow wash take over as the boat gets underway.
        Hull = submerged || !aboard ? 0 : (float)(.088 * chop / (1 + .55 * speed * speed));
    }

    private void Locate(Lake lake, double listenerX, double listenerZ)
    {
        x = listenerX;
        z = listenerZ;
        double height = lake.Height(x, z);
        bool afloat = height < 0;
        canopy = afloat ? 0 : lake.Forest(x, z);
        double nearest = 20, weight = 0;
        east = south = 0;
        // A single depth reading cannot distinguish a shallow flat from the
        // edge. Blend the nearby crossings so coves don't flip between ears.
        for (int i = 0; i < 12; i++)
        {
            var (dx, dz) = SinCos(i * Tau / 12);
            double previous = height;
            for (int r = 2; r <= 20; r += 2)
            {
                double h = lake.Height(x + dx * r, z + dz * r);
                if ((h < 0) == afloat)
                {
                    previous = h;
                    continue;
                }
                double crossing = r - 2 * h / (h - previous);
                double w = 1 / (1 + crossing * crossing);
                east += w * dx;
                south += w * dz;
                weight += w;
                nearest = Min(nearest, crossing);
                break;
            }
        }
        double distance = Clamp((nearest - 2) / 18, 0, 1);
        bank = 1 - distance * distance * (3 - 2 * distance);
        // At the water's edge the sound fills both ears.
        if (weight > 0)
        {
            double spread = .55 * Min(1, nearest / 5) / weight;
            east *= spread;
            south *= spread;
        }
    }
}
