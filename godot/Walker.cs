using System;
using static System.Math;

// Player coordinates stay double precision even on the far side of the bowl.
public sealed class Walker(Lake lake, Casting cast, Shore? shore = null)
{
    public double X { get; private set; } = lake.DockStart.X;
    public double Z { get; private set; } = lake.DockStart.Z;
    public double Feet { get; private set; } = lake.DockStart.Feet;
    public double Yaw = lake.DockStart.Yaw;
    public double Facing, Phase, Pace, Run, Sprint;
    public double Stamina { get; private set; } = 20;
    public double Resting { get; private set; }
    public Swimmer Swim { get; private set; } = new();
    public Discoveries Finds { get; } = new(lake);
    public double SwimHeading { get; private set; }
    public event Action<bool, float>? Step;
    private double vx, vz;
    private int contact;

    public bool Blocked(double x, double z) => shore != null && !cast.OnDock(x, z) && (shore.Blocked(x, z) || lake.CabinSolid(x, z));
    public double Floor(double x, double z)
    {
        double ground = lake.Height(x, z);
        if (cast.OnDock(x, z)) return Max(.52, ground);
        if (shore == null || !Lake.NearCamp(x, z)) return ground;
        var (u, v) = lake.BunkLocal(x, z);
        foreach (double offset in Lake.CabinOffsets)
        {
            double side = Abs(u - offset);
            if (side < 3.31 && Abs(v) <= 3.6) return Lake.BunkFloor;
            if (side < 1.22 && v is > -7.2 and < -3.6)
                return Max(ground, Lake.BunkFloor - .18 * Ceiling((-v - 3.6) / .36));
        }
        return ground;
    }
    public static double Stride(double run, double sprint) => 1.82 + (1.18 + sprint) * run;
    // What nearby fish notice. Null on land and on a dock.
    public Intruder? Wake(bool splash)
    {
        double speed = splash ? 2.5 : Swim.Rising ? 2 : double.Hypot(vx, vz);
        if (Swim.Swimming) return new(X, Z, SwimHeading, .8, Max(0, Swim.Depth - .25), Swim.Depth + .35, speed);
        double water = WaterAt(X, Z);
        return water > .1 ? new(X, Z, Yaw, 0, 0, water, speed) : null;
    }
    internal double WaterAt(double x, double z) => cast.OnDock(x, z) ? 0 : Max(0, -lake.Height(x, z));
    private static double Approach(double a, double b, double rate, double dt) =>
        b + (a - b) * Exp(-rate * dt);

    private double GaitStride
    {
        get
        {
            double wade = Clamp(Swim.Water / .85, 0, 1);
            return Stride(Run, Sprint) * (1 - .27 * wade * wade * (3 - 2 * wade));
        }
    }

    public void StepToEdge(double yaw, double distance, double dt)
    {
        Yaw = yaw;
        Facing = 0;
        X += Sin(yaw) * distance;
        Z -= Cos(yaw) * distance;
        Feet = Approach(Feet, Floor(X, Z), 15, dt);
        Pace = Approach(Pace, Min(1, distance / Max(.0001, dt)), 17, dt);
        Phase += distance * Tau / 1.82;
        int next = (int)Math.Floor(Phase / PI + .396);
        if (next > contact) Step?.Invoke(true, (float)(distance / Max(.0001, dt)));
        contact = next;
    }

    public void Ride(double x, double z, double feet)
    {
        X = x;
        Z = z;
        Feet = feet;
        vx = vz = Pace = Run = Sprint = Facing = 0;
    }

    public void Stop()
    {
        vx = vz = Pace = Run = Sprint = 0;
        cast.CancelInput();
    }

    public void Rescue()
    {
        var start = lake.RampStart;
        Ride(start.X, start.Z, start.Feet);
        Yaw = SwimHeading = start.Yaw;
        Swim = new Swimmer { Scuba = Swim.Scuba };
        Stamina = 20;
        Resting = Phase = 0;
        contact = 0;
        cast.Reset();
    }

    internal void UpdateWater(double dt, bool aboard = false, double pitch = 0, double orbit = 0)
    {
        bool prior = Swim.Swimming;
        double oldDepth = Swim.Depth;
        SwimHeading = Yaw + orbit;
        double heading = prior ? SwimHeading : Yaw;
        Swim.Tick(dt, aboard ? 0 : WaterAt(X, Z), vx * Sin(heading) - vz * Cos(heading),
            pitch, double.Hypot(vx, vz));
        if (Swim.Swimming)
        {
            if (!prior) cast.Reset();
            if (Swim.Depth > 0) Z = Finds.Constrain(X, Z, Swim, oldDepth, dt);
            Feet = -Swim.Depth;
        }
        else if (!aboard)
            Feet = prior ? Floor(X, Z) : Approach(Feet, Floor(X, Z), 15, dt);
    }

    public void Tick(double dt, double forward, double side, bool jog, bool sprint, double pitch = 0, double orbit = 0)
    {
        bool free = cast.State == CastState.Idle && Resting == 0 && !Swim.Rising && !Swim.CatchingBreath;
        if (!free) vx = vz = forward = side = 0;
        double length = Sqrt(forward * forward + side * side);
        sprint &= forward > 0 && Swim.Water == 0;
        double scale = Swim.Speed(jog, sprint) / Max(1, length);
        double heading = Swim.Swimming ? Yaw + orbit : Yaw;
        double s = Sin(heading), c = Cos(heading), response = length > 0 ? 11 : Swim.Scuba && Swim.Swimming ? 4 : 19;
        vx = Approach(vx, (forward * s + side * c) * scale, response, dt);
        vz = Approach(vz, (side * s - forward * c) * scale, response, dt);
        double ahead = vx * s - vz * c;
        double dive = ahead > 0 ? ahead * (1 - Cos(Swim.Angle(pitch))) : 0;
        double dx = vx - dive * s, dz = vz + dive * c;
        double startX = X, startZ = Z;
        int steps = Max(1, (int)Ceiling(double.Hypot(dx, dz) * dt / .22));
        for (int i = 0; i < steps; i++)
        {
            double x = X + dx * dt / steps;
            double z = Z + dz * dt / steps;
            if (Abs(x) > 1380 || Abs(z) > 1390 || Blocked(x, z) ||
                (Swim.Depth > 0 && (cast.OnDock(x, z) || Finds.Blocked(x, z, Swim.Depth)))) break;
            X = x;
            Z = z;
        }
        if (dt > 0 && X == startX && Z == startZ) vx = vz = 0;
        double distance = Sqrt(Pow(X - startX, 2) + Pow(Z - startZ, 2));
        UpdateWater(dt, pitch: pitch, orbit: orbit);
        if (Resting > 0)
        {
            Resting = Max(0, Resting - dt);
            if (Resting < 1e-8) Resting = 0;
            Stamina = 20 - Resting * 4;
        }
        else if (sprint && Swim.Water == 0 && distance > 0)
        {
            Stamina -= dt;
            if (Stamina < 1e-8)
            {
                Stamina = 0;
                Resting = 5;
            }
        }
        else Stamina = Min(20, Stamina + 2 * dt);

        if (length > 0 || !free || Swim.Swimming)
        {
            double target = free && !Swim.Swimming ? -Atan2(side, forward) : 0;
            Facing += IEEERemainder(target - Facing, Tau) * (1 - Exp(-14 * dt));
        }
        double actual = distance / Max(1e-6, dt);
        double walk = Swim.Speed(false), jogSpeed = Swim.Speed(true), sprintSpeed = Swim.Speed(true, true);
        double run = Swim.Water == 0 ? Clamp((actual - walk) / (jogSpeed - walk), 0, 1) : 0;
        double full = Swim.Water == 0 ? Clamp((actual - jogSpeed) / (sprintSpeed - jogSpeed), 0, 1) : 0;
        Run = Approach(Run, run, 13, dt);
        Sprint = Approach(Sprint, full, 13, dt);
        Pace = Approach(Pace, Swim.Swimming ? 0 : Min(1, actual / Min(walk, 1.7)), 17, dt);
        if (Swim.Swimming) return;
        Phase += distance * Tau / GaitStride;
        int next = (int)Math.Floor(Phase / PI + 2 * (.198 - (.098 + .034 * Sprint) * Run));
        if (next > contact && actual > .3) Step?.Invoke(cast.OnDock(X, Z), (float)actual);
        contact = next;
    }

    public (float Z, float Lift, float Pitch, float Flex) Foot(bool left)
    {
        double p = Phase / Tau + (left ? .5 : 0);
        p -= Round(p);
        double edge = .198 - (.098 + .034 * Sprint) * Run, length = GaitStride;
        static double Ease(double x)
        {
            x = Clamp(x, 0, 1);
            return x * x * (3 - 2 * x);
        }

        // Roll around the contacting end of the sole. The heel and toe
        // are 6 and 23 cm from the ankle, 9 cm below it in the boot mesh.
        double toeOff = .55 + .12 * Run, heelStrike = .31 - .06 * Run;
        double z = length * p, lift = 0, roll, contactWeight = 1, toeLoad = 1;
        if (Abs(p) <= edge)
        {
            roll = heelStrike * Ease((-p / edge - .48) / .52) - toeOff * Ease((p / edge - .26) / .74);
        }
        else
        {
            double swing = 1 - 2 * edge, u = ((p < 0 ? p + 1 : p) - edge) / swing;
            double arc = Max(0, Sin(PI * u));
            z = length * (edge * (1 - 2 * Ease(u)) +
                swing * u * (1 - u) * (1 - 2 * u) * (1 - (.61 - .19 * Sprint) * Run * arc)) +
                (.076 + .045 * Sprint) * Run * Pow(arc, 4);
            lift = Pow(arc, 1.6) * (.155 + (.114 + .078 * Sprint) * Run) *
                (1 + (.29 + .28 * Run) * Cos(PI * u));
            contactWeight = 1 - Ease(arc);
            toeLoad = 1 - Ease(u / .31);
            // Let the boot trail the bent shin, then unfold before landing.
            double trail = .79 + .35 * Run + .14 * Sprint;
            roll = -toeOff - (trail - toeOff) * Ease(u / .31) + (trail + heelStrike) * Ease((u - .31) / .51);
        }
        // The ball joint is 127 mm forward and 65 mm below the ankle.
        // Keep the forefoot down as the heel rises, then release it in flight.
        double flex = Min(.42, Max(0, -roll)) * toeLoad;
        double toe = roll + flex;
        double rise = .09 * (Cos(roll) - 1) + .06 * Sin(roll);
        double pivot = .06 * (1 - Cos(roll)) + .09 * Sin(roll);
        if (roll < 0)
        {
            rise = .065 * Cos(roll) - .127 * Sin(roll) + .025 * Cos(toe) - .103 * Sin(toe) - .09;
            pivot = .065 * Sin(roll) + .127 * Cos(roll) + .025 * Sin(toe) + .103 * Cos(toe) - .23;
        }
        z += pivot * contactWeight;
        return ((float)z, (float)Max(lift + rise * contactWeight, rise), (float)roll, (float)flex);
    }
}
