using System;
using static System.Math;
using static FleetNavigation;

public sealed class Rowboat
{
    private const double Reach = 4.35;
    private static readonly double[] OarStations = [-1.42, -.34, .67];
    private static readonly double[] OarReaches = [1.15, 2.42];
    private readonly Lake lake;
    private readonly Casting cast;
    private readonly Walker player;
    private (double X, double Z, double Feet) from, to;
    private double forwardSpeed, transferDuration;

    public Boat[] Fleet { get; }
    public Boat Current { get; private set; }
    public BoatSpec Spec => Current.Spec;
    public double X => Current.X;
    public double Z => Current.Z;
    public double Yaw => Current.Yaw;
    public bool Seated => Current.Seated;
    public double Speed => Abs(forwardSpeed);
    public double Travel { get; private set; }
    public double Turn { get; private set; }
    public bool Boost { get; private set; }
    public bool Aboard { get; private set; }
    public bool Transferring { get; private set; }
    public bool Leaving { get; private set; }
    public bool Jumping { get; private set; }
    public bool Moored => Current.Moored;
    public double Progress { get; private set; }
    public double TransferYaw => Atan2(to.X - from.X, from.Z - to.Z);
    public double Remaining => Transferring ? Sqrt(Pow(to.X - player.X, 2) + Pow(to.Z - player.Z, 2)) : 0;

    public Rowboat(Lake lake, Casting cast, Walker player, int? seed = null)
    {
        this.lake = lake;
        this.cast = cast;
        this.player = player;
        Fleet = Place(lake, seed);
        Current = Fleet[0];
    }

    private Boat? Nearest()
    {
        if (player.Swim.Depth > 0) return null;
        double reach = Reach;
        Boat? nearest = null;
        foreach (var boat in Fleet)
        {
            double distance = double.Hypot(player.X - boat.X, player.Z - boat.Z);
            if (distance >= reach) continue;
            nearest = boat;
            reach = distance;
        }
        return nearest;
    }

    public string Hint
    {
        get
        {
            if (Transferring || player.Resting > 0) return "";
            if (Aboard) return Shore() is null ? "" : "Step ashore";
            return Nearest() is { } boat ? (player.Swim.Water > 0 ? "Climb into " : "Board ") + boat.Spec.Name : "";
        }
    }

    private (double X, double Z)? Shore()
    {
        // Keep every landing within boarding reach. A longer transfer can
        // strand Lincoln on the pier with no way to get back to the boat.
        for (double distance = 1.2; distance < Reach; distance += .55)
        for (int bearing = 0; bearing < 28; bearing++)
        {
            var p = Offset(X, Z, player.Yaw + bearing * .2244, distance);
            if (cast.OnDock(p.X, p.Z) || (lake.Height(p.X, p.Z) > .03 && !player.Blocked(p.X, p.Z)))
                return p;
        }
        return null;
    }

    public string Transfer()
    {
        if (Transferring || player.Resting > 0) return "";
        if (player.Swim.Depth > 0) return "Surface first to board";
        if (cast.State != CastState.Idle) return "Bring in your line first";
        if (Aboard)
        {
            if (Shore() is not { } shore) return "Move closer to shore";
            to = (shore.X, shore.Z, player.Floor(shore.X, shore.Z));
        }
        else
        {
            if (Nearest() is not { } board) return "Stand beside a boat to board";
            Current = board;
            to = (X, Z, Spec.Deck);
        }

        StartTransfer(.55 + Spec.Beam * .16 + (player.Swim.Swimming ? .18 : 0));
        return "";
    }

    public string Jump()
    {
        if (!Aboard || Transferring) return "";
        if (cast.State != CastState.Idle) return "Bring in your line first";
        double side = Spec.Beam / 2 + 1.08, end = Spec.Length / 2 + .81;
        foreach (var (along, across) in new[] { (0d, side), (0d, -side), (end, 0d), (-end, 0d) })
        {
            var p = Offset(X, Z, Yaw, along, across);
            if (player.WaterAt(p.X, p.Z) <= .1 || Array.Exists(Fleet, b => b != Current &&
                double.Hypot(p.X - b.X, p.Z - b.Z) < 2.4)) continue;
            to = (p.X, p.Z, 0);
            Jumping = true;
            StartTransfer(.64);
            return "";
        }
        return "Move into open water first";
    }

    private void StartTransfer(double duration)
    {
        from = (player.X, player.Z, player.Feet);
        Stop();
        player.Stop();
        Leaving = Aboard;
        Aboard = false;
        Transferring = true;
        transferDuration = duration;
        Progress = 0;
    }

    private void AdvanceTransfer(double dt)
    {
        Progress = Min(1, Progress + dt / transferDuration);
        double start = Leaving && Seated ? .23 : 0;
        double f = Clamp((Progress - start) / (1 - start), 0, 1);
        f = f * f * (3 - 2 * f);
        double arc = Jumping ? .46 : .13 + Spec.Deck * .16;
        player.Ride(from.X + (to.X - from.X) * f, from.Z + (to.Z - from.Z) * f,
            from.Feet + (to.Feet - from.Feet) * f + arc * Sin(f * PI));
        if (Progress < 1) return;

        player.Ride(to.X, to.Z, Jumping && player.WaterAt(to.X, to.Z) <= 1.33 ? player.Floor(to.X, to.Z) : to.Feet);
        Aboard = !Leaving;
        if (Jumping) player.Yaw = TransferYaw;
        Transferring = Leaving = Jumping = false;
        if (Aboard)
        {
            player.Yaw = Yaw;
            Current.Moored = false;
        }
        player.UpdateWater(0, Aboard);
    }

    public bool ToggleSeat()
    {
        if (!Aboard || !Spec.Adjustable || player.Resting > 0 || cast.State != CastState.Idle) return false;
        Current.Seated = !Seated;
        return true;
    }

    public void LeaveForTravel()
    {
        Stop();
        Aboard = Transferring = Leaving = Jumping = false;
        Progress = 0;
    }

    public void Stop()
    {
        forwardSpeed = Travel = Turn = 0;
        Boost = false;
    }

    public void Tick(double dt, int forward, int turn, bool boost, int month)
    {
        if (Transferring)
        {
            AdvanceTransfer(dt);
            return;
        }
        if (!Aboard) return;
        player.UpdateWater(dt, aboard: true);
        if (cast.State != CastState.Idle)
        {
            Stop();
            return;
        }

        double yaw = player.Yaw + turn * dt * Spec.Turn;
        if (yaw != Yaw && CanSail(X, Z, yaw, month)) Current.Yaw = yaw;
        player.Yaw = Yaw;
        Travel = forward;
        Turn = turn;
        Boost = boost && forward != 0;
        double target = forward * (boost ? Spec.Boost : Spec.Speed);
        double response = forward == 0 ? 19 : Spec.Boost > 6 ? 2.3 : 6;
        forwardSpeed = target + (forwardSpeed - target) * Exp(-response * dt);
        if (Speed < .025 || dt == 0) return;
        int steps = (int)Ceiling(Speed * dt / .22);
        for (int step = 0; step < steps; step++)
        {
            var p = Offset(X, Z, Yaw, forwardSpeed * dt / steps);
            if (!CanSail(p.X, p.Z, Yaw, month))
            {
                forwardSpeed = 0;
                break;
            }
            (Current.X, Current.Z) = p;
        }
        player.Ride(X, Z, Spec.Deck);
    }

    internal bool CanSail(double x, double z, double yaw, int month) =>
        FleetNavigation.CanSail(lake, Fleet, Current, x, z, yaw, month);

    public bool BesidePier(int side)
    {
        foreach (double reach in OarReaches)
        foreach (double along in OarStations)
        {
            var p = Offset(X, Z, Yaw, along, side * reach);
            if (cast.OnDock(p.X, p.Z)) return true;
        }
        return false;
    }

    public (double X, double Z, double Delta)? Gunwale(double yaw)
    {
        if (!Aboard) return null;
        double direction = yaw - Yaw;
        int sign = Sin(direction) > 0 ? 1 : -1;
        for (int attempt = 0; attempt < 2; attempt++)
        {
            int side = attempt == 0 ? sign : -sign;
            double angle = side * PI / 2 - direction;
            double delta = Atan2(Sin(angle), Cos(angle));
            var p = Offset(X, Z, yaw + delta, Spec.Beam / 2 + .22);
            if (!cast.OnDock(p.X, p.Z) && lake.Height(p.X, p.Z) < 0)
                return (p.X, p.Z, delta);
        }
        return null;
    }
}
