using static System.Math;

public sealed class Swimmer
{
    public const double SwimSeconds = 90;
    public const double BreathSeconds = 20;
    private const double StrokeSeconds = 1.8, DrySeconds = 75;
    private double riseSpeed;

    public bool Scuba { get; set; }
    public double Stamina { get; private set; } = SwimSeconds;
    public double Wet { get; private set; }
    public bool Swimming { get; private set; }
    public double Water { get; private set; }
    public double Depth { get; internal set; }
    public double Breath { get; private set; } = BreathSeconds;
    public bool Rising { get; private set; }
    public bool Recovering { get; private set; }
    public bool CatchingBreath => Recovering && Breath < 6;
    public double Phase { get; private set; }
    public double Effort { get; private set; }
    public double Tilt { get; private set; }
    public string? Beat { get; private set; }

    public double Angle(double pitch)
    {
        if (!Swimming || Rising || Recovering) return 0;
        // The ordinary chase pitch keeps the swimmer on the surface.
        if (Depth == 0) return pitch > .26 ? pitch : 0;
        return Abs(pitch) < .055 ? 0 : pitch;
    }

    public double Speed(bool jog, bool sprint = false)
    {
        if (Swimming)
        {
            if (CatchingBreath) return 0;
            double cycle = Tau * (Phase - .3);
            return 1.17 + Effort * (.21 * Cos(2 * cycle) - .12 * Cos(cycle));
        }
        if (Water > 0) return 1.68 - .81 * Clamp(Water / 1.33, 0, 1);
        return (sprint ? 6.6 : jog ? 4.2 : 2.65) * (1 - .38 * Wet);
    }

    public void Tick(double dt, double water, double forward = 0, double pitch = 0, double speed = 0)
    {
        Water = water;
        Swimming = water > (Swimming ? 1.21 : 1.33);
        Wet = water > 0 ? Max(Wet, Clamp(.26 + water * .6, 0, 1)) : Max(0, Wet - dt / DrySeconds);
        Stamina = Scuba ? SwimSeconds : Clamp(Stamina + dt * (Swimming ? -1 : 4), 0, SwimSeconds);
        if (Stamina < 1e-8) Stamina = 0;
        Beat = null;
        if (!Swimming)
        {
            Depth = Tilt = Phase = Effort = 0;
            Breath = BreathSeconds;
            Rising = Recovering = false;
            return;
        }

        double angle = Angle(pitch);
        // Allow clearance for the kick and outstretched hands.
        double limit = Depth == 0 && water <= 2.15 ? 0 : Max(0, water - 1.55);
        double thrust = Max(0, forward) * Sin(angle);
        double dive = !Scuba && Depth < .56 && (thrust <= 0 || limit < .56) ? -.92 : thrust;
        Depth = Clamp(Depth + dt * (Rising ? -riseSpeed : dive), 0, limit);
        if (Depth > 0)
        {
            Breath = Scuba ? BreathSeconds : Max(0, Breath - dt);
            if (!Rising && Breath < 1e-8)
            {
                Breath = 0;
                Rising = true;
                riseSpeed = Max(2, Depth / 1.05);
            }
        }
        else
        {
            if (Rising)
            {
                Recovering = true;
                Effort = 0;
            }
            Rising = false;
            Breath = Min(BreathSeconds, Breath + dt * 5);
            if (Breath == BreathSeconds) Recovering = false;
        }

        // As velocity decays, settle level even when the camera still points down.
        double direction = speed > 0 ? Max(0, forward) / (Scuba ? Max(speed, .92) : speed) : 0;
        double tilt = Rising ? -1.05 : Depth < limit ? angle * direction : 0;
        double effort = Rising ? 1 : CatchingBreath ? 0 : Clamp(speed / .92, 0, 1);
        Tilt += (tilt - Tilt) * (1 - Exp(-dt * 6));
        Effort += (effort - Effort) * (1 - Exp(-dt * 5));
        double phase = Phase;
        Phase = (phase + dt * (.62 + .38 * Effort) / StrokeSeconds) % 1;
        if (phase < .23 && Phase >= .23) Beat = "pull";
        if (phase < .63 && Phase >= .63) Beat = "kick";
    }
}
