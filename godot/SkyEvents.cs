using System;
using System.IO;
using static System.Math;

internal enum Sighting { None, Balloon, Aurora, Rainbow, Shower, Star, Fireflies, Triangle }

// One opportunity across the whole group. Waiting for the weather or
// turning the camera never changes the roll. All clocks here are local to play.
internal sealed class SkyEvents
{
    private readonly string history;
    private readonly bool ordinary;
    private readonly Random random;
    private double delay, ending, lastRain = double.NegativeInfinity;
    private long now, previousTime;
    private Sighting previous, rare;
    private DateTime night;
    private bool morning, summer, dry, spent;
    private double sun, moon, cloud, breeze;
    public Sighting Kind { get; private set; }
    public double Age { get; private set; }
    public double WindFrom { get; private set; }
    public float Drift { get; private set; }
    public double Duration { get; private set; }
    public double[] Trails { get; private set; } = [];
    public bool Finished => spent && Kind == Sighting.None;

    public SkyEvents(Random random, string history)
    {
        this.random = random;
        this.history = history;
        ordinary = random.Next(7) == 0;
        delay = 16 + random.NextDouble() * 38;
        try
        {
            if (File.Exists(history) && File.ReadAllText(history).Split(' ') is [var name, var stamp] &&
                Enum.TryParse(name, out Sighting kind) && long.TryParse(stamp, out long time))
                (previous, previousTime) = (kind, time);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    // The same lottery applies on either side of midnight, even after a restart.
    internal static Sighting Night(DateTime local)
    {
        int day = DateOnly.FromDateTime(local.AddHours(-12)).DayNumber;
        return new Random(unchecked(day * 7919)).Next(120) switch
        {
            0 => Sighting.Aurora,
            1 => Sighting.Shower,
            2 => Sighting.Triangle,
            _ => Sighting.None
        };
    }

    public void Observe(DateTimeOffset instant, SkyState sky, WeatherState weather)
    {
        var local = Solar.LakeTime(instant);
        now = instant.ToUnixTimeSeconds();
        var date = local.AddHours(-12).Date;
        if (date != night)
        {
            night = date;
            rare = Night(local);
        }
        morning = local.Hour < 12;
        summer = local.Month is >= 6 and <= 8 && weather.Temp >= 64;
        sun = sky.Sun.Altitude;
        moon = sky.MoonStrength;
        cloud = weather.Cloud;
        breeze = weather.Wind;
        dry = !weather.Rain && !weather.Snow && !weather.Fog;
        if (Kind == Sighting.None)
        {
            WindFrom = weather.WindFrom ?? 0;
            Drift = (float)Clamp(breeze * .44704, .75, 3.1);
        }
        if (weather.Status == "Live")
        {
            if (weather.Rain && weather.Read is double read) lastRain = read / 1000;
            if (weather.LastRain is double hour) lastRain = Max(hour, lastRain);
        }
        else lastRain = double.NegativeInfinity;
    }

    private bool Eligible(Sighting kind) => dry && kind switch
    {
        Sighting.Balloon => morning && sun is > .065 and < .62 && breeze <= 7 && cloud < .32,
        Sighting.Rainbow => now - lastRain is >= 0 and <= 5400 && sun is > .045 and < .50 && cloud < .73,
        Sighting.Triangle => sun < -PI / 10 && cloud < .18,
        Sighting.Aurora => sun < -.25 && moon < .18 && cloud < .19,
        Sighting.Shower => sun < -.21 && cloud < .21,
        Sighting.Star => sun < -.18 && cloud < .32,
        Sighting.Fireflies => summer && !morning && sun is < -.04 and > -.24 && breeze < 10,
        _ => false
    };

    private Sighting Choose(bool openSky, bool nearReeds)
    {
        if (Eligible(rare) && (rare == Sighting.Aurora || openSky)) return rare;
        if (!ordinary) return Sighting.None;
        if (Eligible(Sighting.Rainbow)) return Sighting.Rainbow;
        if (Eligible(Sighting.Balloon)) return Sighting.Balloon;
        if (nearReeds && Eligible(Sighting.Fireflies)) return Sighting.Fireflies;
        if (openSky && Eligible(Sighting.Star)) return Sighting.Star;
        return Sighting.None;
    }

    public bool Checking(double dt) => Kind == Sighting.None && delay <= dt && !spent;

    public void Tick(double dt, bool playing, bool openSky, bool nearReeds)
    {
        if (Finished || dt <= 0) return;
        if (Kind == Sighting.None)
        {
            if (!playing || (delay -= dt) > 0) return;
            delay = 1;
            var choice = Choose(openSky, nearReeds);
            if (choice == Sighting.None || (choice == previous && now - previousTime is >= 0 and < 172800)) return;
            Begin(choice);
            if (choice == Sighting.Triangle) return;
            try { File.WriteAllText(history, $"{Kind} {now}"); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
            return;
        }

        // A sky change removes the whole formation on this frame, even at dawn.
        if (Kind == Sighting.Triangle && (!playing || !Eligible(Kind)))
        {
            Kind = Sighting.None;
            return;
        }
        Age += dt;
        if (ending > 0 || !Eligible(Kind)) ending += dt;
        if (Age >= Duration || ending >= 4) Kind = Sighting.None;
    }

    private void Begin(Sighting kind)
    {
        spent = true;
        Kind = kind;
        Duration = kind switch
        {
            Sighting.Balloon => 260,
            Sighting.Aurora => 210,
            Sighting.Rainbow => 110,
            Sighting.Fireflies => 150,
            Sighting.Triangle => 7,
            Sighting.Star => 1,
            _ => 200
        };
        if (kind == Sighting.Star) Trails = [0];
        if (kind == Sighting.Shower)
        {
            Trails = new double[7];
            for (int i = 1; i < Trails.Length; i++)
                Trails[i] = Trails[i - 1] + 15 + random.NextDouble() * 30;
            Duration = Trails[^1] + 1;
        }
    }

    public float Strength
    {
        get
        {
            if (Kind == Sighting.None) return 0;
            if (Kind is Sighting.Star or Sighting.Shower) return ending > 0 ? 0 : 1;
            double seconds = Kind switch { Sighting.Triangle => .48, Sighting.Aurora => 45, Sighting.Fireflies => 24, _ => 10 };
            double t = Min(1 - ending / 4, Min(Age, Duration - Age) / seconds);
            return (float)(t * t * (3 - 2 * t));
        }
    }
}
