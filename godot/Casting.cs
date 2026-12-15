using System;
using System.Numerics;

public enum CastState { Idle, Charge, Flight, Fish, Bite, Fight, Caught }

public readonly record struct CastVisual(
    Vector3 Lure, Vector3? WaterEntry, double BedClearance,
    double Yaw, double Roll, double Pitch, double Scale);

public sealed class Casting
{
    // Metres from the pinched line to the mouth. Only a larger largemouth
    // gets a direct lower-lip hold. Pickerel need clearance at every size.
    public static float LeaderDrop(int id, double inches) => id switch {
        2 => .20f,
        3 when inches >= 12 => 0,
        _ => .105f
    };

    public const int LinePointCount = 69;
    public const double FeetToMetres = 0.3048;
    public static readonly string[] Lures = ["Silver spoon", "Perch crankbait", "Minnow jerkbait", "Soft worm", "Surface popper", "Marabou jig"];
    public static readonly string[] Actions = ["Slow reel", "Fast reel", "Twitch", "Jiggle", "Jig"];
    private static readonly double[] Sink = [2.1, -1, 0, 1.25, 0, 2.8];
    public static double SinkRate(int lure) => Math.Max(0, Sink[lure]);
    public static double DiveDepth(int lure, int action) =>
        (lure switch { 1 => 10, 2 => 5, _ => 0 }) * (action == 1 ? 1 : .78);
    private readonly Population? population;
    private readonly Func<double> roll;
    private int lure;
    public int Lure
    {
        get => lure;
        set { if (State == CastState.Idle) lure = Math.Clamp(value, 0, Lures.Length - 1); }
    }
    public double CastDistance { get; private set; }
    public bool Surge { get; private set; }
    public double Tension { get; private set; }
    public Resident? Hooked { get; private set; }
    public double StrikeDepth { get; private set; }
    public string StrikeMove { get; private set; } = "";
    public bool Taut => State is CastState.Bite or CastState.Fight;
    public bool InWater => State == CastState.Fish || Taut;

    private readonly Lake lake;
    private double landing;
    private int action;

    public CastState State { get; private set; }
    public bool Reel { get; private set; }
    public int Action
    {
        get => action;
        set => action = Math.Clamp(value, 0, 4);
    }
    public double Charge { get; private set; }
    public double Range { get; private set; }
    public double Yaw { get; private set; }
    public double Bed { get; private set; }
    public double Depth { get; private set; }
    public double Elapsed { get; private set; }
    public double Lift { get; private set; }
    public double Progress { get; private set; }
    public (double X, double Z) Point { get; private set; }
    public event Action<string>? Cue;

    public Casting(Lake lake, Population? population = null, Func<double>? rng = null)
    {
        this.population = population;
        roll = rng ?? Random.Shared.NextDouble;
        this.lake = lake;
    }

    public static double? ProfileDistance(Resident f, double x, double z, double yaw, double range)
    {
        double dx = f.X - x, dz = f.Z - z;
        double along = dx * Math.Sin(yaw) - dz * Math.Cos(yaw);
        return along >= 0 && along <= range && Math.Abs(dx * Math.Cos(yaw) + dz * Math.Sin(yaw)) <= 2 ? along : null;
    }

    public bool OnDock(double x, double z) => lake.OnDock(x, z);

    private (double X, double Z) Offset(double x, double z, double distance) =>
        (x + Math.Sin(Yaw) * distance, z - Math.Cos(Yaw) * distance);

    public void Reset()
    {
        population?.Release();
        Hooked = null;
        Surge = false;
        Tension = CastDistance = 0;
        State = CastState.Idle;
        Reel = false;
        Charge = Range = Yaw = Bed = Depth = Elapsed = Lift = Progress = 0;
        Point = default;
    }

    public void CancelInput()
    {
        if (State == CastState.Charge)
            Reset();
        Reel = false;
    }

    public void Press()
    {
        if (State == CastState.Idle)
        {
            State = CastState.Charge;
            Charge = 0;
        }
        else if (State == CastState.Bite)
        {
            State = CastState.Fight;
            Reel = true;
            Elapsed = 0;
            Tension = .29;
            Cue?.Invoke("hook");
        }
        else if (State is CastState.Fish or CastState.Fight)
            Reel = true;
    }

    public void Release(double x, double z, double yaw, double boatLength = 0, bool seated = false)
    {
        Reel = false;
        if (State != CastState.Charge)
            return;

        Range = (19 + Charge * 44) * (seated ? .72 : 1);
        Yaw = yaw;
        landing = boatLength > 0 ? Math.Max(2.65, boatLength * .5 + .54) : 1.7;
        bool overWater = false;
        for (int s = 1; s <= Range; s++)
        {
            var point = Offset(x, z, s);
            bool dock = OnDock(point.X, point.Z);
            if (!dock && lake.Depth(point.X, point.Z) > 0)
            {
                overWater = true;
                continue;
            }
            if (overWater)
            {
                Range = s - 1;
                break;
            }
            if (s > 4 && !dock)
            {
                Range = 0;
                break;
            }
            landing = Math.Max(landing, s + 1);
        }

        if (!overWater || Range < landing + 3)
        {
            Finish("land");
            return;
        }
        CastDistance = Range;
        State = CastState.Flight;
        Elapsed = Progress = 0;
        Point = (x, z);
        Cue?.Invoke("cast");
    }

    private void Finish(string cue)
    {
        Reset();
        Cue?.Invoke(cue);
    }

    public void Tick(double dt, double x, double z, bool lift)
    {
        Elapsed += dt;
        switch (State)
        {
            case CastState.Charge:
                Charge = Math.Clamp(Charge + dt * 0.84, 0, 1);
                break;
            case CastState.Flight:
                Progress = Math.Clamp(Elapsed / (0.45 + Range / 78), 0, 1);
                Point = Offset(x, z, Range * Progress);
                if (Progress < 1)
                    break;
                Bed = lake.Depth(Point.X, Point.Z);
                if (Bed == 0 || OnDock(Point.X, Point.Z))
                {
                    Finish("land");
                    break;
                }
                State = CastState.Fish;
                Elapsed = 0;
                Cue?.Invoke("splash");
                break;
            case CastState.Bite:
                if (Elapsed > 3.25)
                {
                    State = CastState.Fish;
                    Elapsed = 0;
                    population?.Release();
                    Hooked = null;
                    Cue?.Invoke("miss");
                }
                break;
            case CastState.Fight:
            case CastState.Fish:
                Retrieve(dt, x, z, lift);
                break;
        }
    }

    private void Retrieve(double dt, double x, double z, bool lift)
    {
        bool fighting = State == CastState.Fight;
        double prior = Range;
        if (fighting)
        {
            Surge = Math.Sin(Elapsed * 2.35 - 1) > .48;
            Tension = Math.Clamp(Tension + dt * (Reel ? Surge ? .53 : .072 : -.64), 0, 1);
            if (Tension >= 1) { Finish("snap"); return; }
            Range += dt * (Surge ? 1.3 : .15);
            if (Range > 85) { Finish("lost"); return; }
        }
        double drop = Sink[Lure];
        Lift = 0;
        if (Reel)
        {
            double pulse = Math.Pow(Math.Max(0, Math.Sin(Elapsed * 5.1)), 6);
            double jiggle = Math.Sin(Elapsed * 17), jig = Math.Sin(Elapsed * 4);
            (double speed, double reelLift, double reelDrop) = Action switch
            {
                0 => (1.6, 0.04, 0.12),
                1 => (3.55, 0.09, -1.9),
                2 => (0.66 + pulse * 3.9, pulse * 0.42, -pulse * 5 + 0.45),
                3 => (0.54, jiggle * 0.09, jiggle * 2),
                _ => (0.8, 0.31 * jig, -5 * jig + 0.31)
            };
            Range = Math.Max(landing, Range - dt * (fighting ? 7.8 : speed));
            Lift = reelLift;
            if (drop > 0) drop = reelDrop;
        }
        Point = Offset(x, z, Range);
        Bed = lake.Depth(Point.X, Point.Z);
        if (Range > prior && (Bed <= 0 || OnDock(Point.X, Point.Z)))
        {
            Range = prior;
            Point = Offset(x, z, Range);
            Bed = lake.Depth(Point.X, Point.Z);
        }
        if (Range <= landing)
        {
            if (fighting)
            {
                Reel = false;
                State = CastState.Caught;
                Cue?.Invoke("catch");
            }
            else Finish("return");
            return;
        }
        double previousDepth = Depth;
        if (fighting) Depth = Range * .12 + Math.Sin(Elapsed * 3);
        else
        {
            if (Reel && Lure is 1 or 2)
                drop = (DiveDepth(Lure, Action) - Depth) * 1.4;
            Depth += dt * (drop - (lift ? 5 : 0));
        }
        Depth = Math.Clamp(Depth, 0, Bed);
        if (fighting || Elapsed < 1.25 || dt <= 0 || population == null) return;
        double verticalSpeed = (Depth - previousDepth) / dt;
        bool lifting = lift && verticalSpeed < -.1;
        Hooked = population.Encounter(Lure, Action, Reel, lifting, Point.X, Point.Z, Depth, Bed, verticalSpeed, dt, roll);
        if (Hooked == null) return;
        StrikeDepth = Depth;
        StrikeMove = Reel ? Actions[Action] + (lifting ? " + rod lift" : "") : lifting ? "Rod lift" : "Pause";
        State = CastState.Bite;
        Reel = false;
        Elapsed = 0;
        Cue?.Invoke("bite");
    }

    // The rendered line, marker and spoon all share the same endpoints and sag.
    public CastVisual SampleLine(Span<Vector3> points, Vector3 tip, double x, double z,
        double yaw, double time, double pace = 0, double stride = 0, Vector3? mouth = null)
    {
        if (points.Length < 2)
            throw new ArgumentException("A line requires at least two vertices.", nameof(points));

        double endX, endY, endZ, sag, roll, pitch;
        double whip = 0, scale = 1, spoonYaw = Yaw, clearance = 0;
        Vector3? entry = null;
        if (State is CastState.Idle or CastState.Charge)
        {
            endX = tip.X + 0.046 * Math.Cos(time * 3.7) + 0.085 * pace * Math.Sin(stride);
            endY = tip.Y - (0.58 - 0.42 * pace);
            endZ = tip.Z + 0.061 * Math.Sin(time * 3.6);
            spoonYaw = yaw;
            roll = 0.2 * Math.Sin(time * 4);
            pitch = -1.55 + Math.Sin(time * 3.7) * 0.12;
            sag = 0.006;
        }
        else if (State == CastState.Flight)
        {
            double p = Progress, k = 1 - p, arc = Math.Sin(p * Math.PI);
            endX = Point.X + (tip.X - x) * k;
            endY = (tip.Y - 0.58) * k + arc * (2.6 + Range * 0.055);
            endZ = Point.Z + (tip.Z - z) * k;
            roll = time * 13;
            pitch = p * 4 - 1.55;
            scale = 1 + 1.7 * p;
            sag = 0.4 * arc;
            whip = 0.052 * Math.Sin(2 * p * Math.PI);
        }
        else
        {
            (endX, endZ) = Point;
            endY = -FeetToMetres * Depth;
            bool fall = !Reel && Depth < Bed;
            double wag = Math.Sin(time * (Reel ? 15 : 5));
            spoonYaw += wag * 0.12 + Lift;
            if (Lure == 2) spoonYaw += wag * .21;
            roll = (Lure == 0 ? (fall ? 1 : .59) : Lure == 1 ? .56 : .16) * wag;
            pitch = Lure == 1 && Reel ? .33 : Lure == 3 ? -.7 + Lift : Lure == 5 ? -.46 + Lift : fall ? .28 * wag : -.09;
            sag = Taut ? .015 : Reel ? .075 : Math.Min(.38, Range * .04);
            if (mouth is { } jaw)
            {
                (endX, endY, endZ) = (jaw.X, jaw.Y, jaw.Z);
                if (State == CastState.Caught) sag = .024;
                else whip = .023 * Math.Sin(time * 6.4);
            }
            clearance = (Bed - Depth) * FeetToMetres;

            double dy = tip.Y - endY + 4 * sag;
            double f = Math.Clamp(2 * tip.Y /
                Math.Max(0.001, dy + Math.Sqrt(Math.Max(0, dy * dy - 16 * sag * tip.Y))), 0.02, 1);
            entry = new Vector3((float)(tip.X + (endX - tip.X) * f),
                (float)(State == CastState.Bite ? .033 + .14 * Math.Sin(Elapsed * 17) : .032 + .016 * Math.Sin(time * 6.4)),
                (float)(tip.Z + (endZ - tip.Z) * f));
        }

        for (int i = 0; i < points.Length; i++)
        {
            double f = (double)i / (points.Length - 1);
            double sway = Math.Sin(Math.PI * f * (2.2 + 1.8 * f)) * (0.3 + 0.7 * f) * whip;
            points[i] = new Vector3(
                (float)(tip.X + (endX - tip.X) * f + sway * Math.Cos(yaw)),
                (float)(tip.Y + (endY - tip.Y) * f - 4 * f * (1 - f) * sag),
                (float)(tip.Z + (endZ - tip.Z) * f + sway * Math.Sin(yaw)));
        }
        return new CastVisual(new Vector3((float)endX, (float)endY, (float)endZ),
            entry, clearance, spoonYaw, roll, pitch, scale);
    }
}
