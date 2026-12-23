using System;
using System.Collections.Generic;
using static System.Math;
using static WaterColumn;
using static Ecology;

// Where a school is now and where it is bound. Survives a weather refresh, which rebuilds schools.
internal sealed class Journey
{
    internal Spot Here, From, Bound;
    internal double Length, Gone, Until, Seen;
    internal double Spread = 1; // share of the usual loop, drawn in while travelling
    internal int Leg;
    internal bool Travelling, Homeward;
}

internal readonly record struct Spot(double X, double Z, double Bearing, double Bed, double Depth, double Radius);

// Schools hold at one good spot, then swim to another nearby. The habitat score already
// weighs species, temperature, light, season, plants and runoff. Ranges, stays and speeds
// are gameplay estimates informed by the species briefs.
public sealed partial class Population
{
    // Furthest a school travels from its home in metres, and its usual stay in seconds.
    private static readonly double[] Range = [60, 42, 14, 38, 46, 22];
    private static readonly double[] Stay = [70, 120, 600, 110, 110, 120];
    // Travelling speed in m/s before temperature and light. Pickerel otherwise hardly move.
    private static readonly double[] Transit = [.6, .29, .24, .27, .26, .17];
    // Gain in cruising pace once the water has warmed. Tracked bass swam about 2.6 times
    // as fast in September as in December. See the largemouth bass brief.
    private static readonly double[] Warm = [1.1, 1.1, 1.1, 1.9, 1.35, 1.4];
    // Cells beyond the usual window whose schools may have travelled into it.
    private const int Outer = 5;
    private const int Offers = 7;

    private readonly Dictionary<int, Journey> journeys = [];

    private static double Chill(SpeciesProfile s) => s.Id == 0 ? TroutCold(s.State.Top) / .35 : s.Cold;

    private static double Gait(SpeciesProfile s) => 1 + (Warm[s.Id] - 1) * (1 - Chill(s));

    // Nest guards, perch and pickerel spawning runs and trout in a cool inlet stay put.
    // Bass and sunfish that are ready to breed but hold no nest still roam.
    private static bool Settled(School school) => school.Home.Nest || school.Home.Spawning && school.Species.Id <= 2 ||
        school.Species.Id == 0 && school.Site.Station.Inflow > .08;

    private static Spot HomeOf(School school) => new(school.Site.X, school.Site.Z, school.Site.Bearing,
        school.Site.Station.Bed, school.Home.Depth, school.Radius);

    private double StayFor(SpeciesProfile s, double draw) => Stay[s.Id] * (.5 + draw) *
        (1 + .4 * Chill(s)) * (1 - .4 * s.Twilight);

    // Find the school's journey after it is placed, and read the new conditions where it is.
    private Journey Resume(School school)
    {
        int key = school.Fish[0].Key;
        if (!journeys.TryGetValue(key, out var trip))
        {
            var draw = new RandomDraw(unchecked((uint)key * 2246822519u));
            draw.Next();
            // Schools are already part way through a stay when the player arrives.
            journeys[key] = trip = new() { Here = HomeOf(school), Seen = time, Until = time + StayFor(school.Species, draw.Next()) * (.2 + .8 * draw.Next()) };
        }
        if (trip.Leg == 0) trip.Here = HomeOf(school);
        else if (Settled(school))
        {
            // Spawners swim back to their home bank, or stay where they are if a shoal is in the way.
            if (trip.Travelling && trip.Homeward) return trip;
            trip.Travelling = false;
            if (Passable(school, trip.Here, HomeOf(school))) Send(trip, trip.Here, HomeOf(school), true);
        }
        else if (trip.Travelling)
        {
            if (Hold(school, trip.Bound.X, trip.Bound.Z) is { } bound) trip.Bound = bound.Spot;
        }
        else if (Hold(school, trip.Here.X, trip.Here.Z) is { } here) trip.Here = here.Spot;
        else trip.Until = Min(trip.Until, time); // The spot no longer suits them.
        return trip;
    }

    private (Spot Spot, double Quality)? Hold(School school, double x, double z)
    {
        if (lake.Depth(x, z) < 2) return null;
        var site = Column.Habitat(Environment, x, z);
        return Holding(school.Species, site, school.Size, school.Variety) is { Nest: false } home
            ? (new(x, z, site.Bearing, site.Station.Bed, home.Depth, LoopAt(school, site, home)), home.Quality) : null;
    }

    // Trout need open water all round their loop, so tighten it near a bank.
    private double LoopAt(School school, HabitatSite site, HoldingSite home) => school.Species.Id == 0
        ? TroutRoute(site, home, Max(4, school.Radius), 0).Radius : school.Radius;

    private static void Send(Journey trip, Spot from, Spot bound, bool homeward = false)
    {
        trip.Homeward = homeward;
        trip.From = trip.Here = from;
        trip.Bound = bound;
        trip.Length = Max(.01, double.Hypot(bound.X - trip.Here.X, bound.Z - trip.Here.Z));
        trip.Gone = 0;
        trip.Leg++;
        trip.Travelling = true;
    }

    // Above zero draws a species toward the bank, below zero toward deeper water.
    private static double Shoreward(SpeciesProfile s)
    {
        double front = Max(0, -s.State.Trend) + .5 * s.State.Storm;
        double bright = s.State.Light * (1 - s.Cold);
        return s.Id switch
        {
            0 => .5 * s.Twilight * Fade(21, 17, s.State.Top),
            2 => .4 * s.Twilight - .4 * front,
            3 => 1.1 * s.Twilight * (1 - s.Cold) + .6 * s.Stable * s.State.StoredHeat - .3 * bright - .9 * front,
            4 => .7 * s.Twilight - .3 * bright - .5 * front,
            5 => .4 * s.Twilight * s.Summer - .5 * front,
            _ => 0,
        };
    }

    private void Travel(School school, double daylight, double dt)
    {
        var trip = school.Trip;
        trip.Seen = time;
        var s = school.Species;
        if (trip.Travelling)
        {
            double pace = Transit[s.Id] * Max(.7, rates[s.Id]) * (1 - .85 * trip.Spread);
            // Ease into the new spot.
            trip.Gone = Min(trip.Length, trip.Gone + dt * Min(pace, .08 + .4 * (trip.Length - trip.Gone)));
            double f = trip.Gone / trip.Length;
            var (a, b) = (trip.From, trip.Bound);
            trip.Here = f >= 1 ? b : new(a.X + (b.X - a.X) * f, a.Z + (b.Z - a.Z) * f,
                a.Bearing + IEEERemainder(b.Bearing - a.Bearing, 2 * PI) * f, a.Bed + (b.Bed - a.Bed) * f, a.Depth + (b.Depth - a.Depth) * f,
                a.Radius + (b.Radius - a.Radius) * f);
            if (f >= 1)
            {
                trip.Travelling = false;
                if (trip.Homeward && Settled(school)) trip.Leg = 0;
                var draw = new RandomDraw(unchecked((uint)school.Fish[0].Key * 2246822519u + (uint)trip.Leg * 40503u));
                draw.Next();
                trip.Until = time + StayFor(s, draw.Next());
            }
        }
        else if (time >= trip.Until && !Settled(school)) Depart(school, daylight);
        trip.Spread += ((trip.Travelling ? .15 : 1) - trip.Spread) * (1 - Exp(-dt / 2));
    }

    private void Depart(School school, double daylight)
    {
        var trip = school.Trip;
        var s = school.Species;
        // Let a frightened school settle before it goes anywhere.
        foreach (var fish in school.Fish)
            if (alarms.TryGetValue(fish.Key, out var alarm))
            {
                trip.Until = alarm.Until + 2;
                return;
            }
        var draw = new RandomDraw(unchecked((uint)school.Fish[0].Key * 3266489917u ^ (uint)(trip.Leg + 1) * 668265263u ^ (uint)(long)trip.Until));
        draw.Next();
        double range = Range[s.Id] * (1 - .45 * Chill(s)), shore = Shoreward(s);
        // Some summer trout work a different stretch of the contour by day.
        double shift = school.Commute * daylight;
        double east = school.Site.X + shift * Cos(school.Site.Bearing), south = school.Site.Z + shift * Sin(school.Site.Bearing);
        var start = trip.Leg == 0 ? trip.Here with { X = east, Z = south } : trip.Here;
        Span<double> weights = stackalloc double[Offers];
        var spots = new Spot[Offers];
        double Weigh((Spot Spot, double Quality) offer) => Pow(offer.Quality, 1.4) *
            Exp(shore * Clamp((school.Site.Station.Bed - offer.Spot.Bed) / 6, -1.5, 1.5));
        // Good water holds a school longer.
        double stay = Hold(school, start.X, start.Z) is { } held ? Weigh(held) : 0, total = stay;
        for (int i = 0; i < Offers; i++)
        {
            double angle = 2 * PI * draw.Next(), reach = range * Sqrt(draw.Next());
            double x = east + reach * Cos(angle), z = south + reach * Sin(angle);
            weights[i] = 0;
            if (double.Hypot(x - start.X, z - start.Z) < .25 * range || Hold(school, x, z) is not { } offer) continue;
            spots[i] = offer.Spot;
            weights[i] = Weigh(offer);
            total += weights[i];
        }
        while (total > 1e-9)
        {
            double pick = draw.Next() * total - stay;
            if (pick < 0)
            {
                trip.Until = time + .5 * StayFor(s, draw.Next());
                return;
            }
            int choice = -1;
            for (int i = 0; i < Offers; i++)
            {
                if (weights[i] == 0) continue;
                choice = i;
                if ((pick -= weights[i]) < 0) break;
            }
            if (choice < 0) break;
            if (Passable(school, start, spots[choice]))
            {
                Send(trip, start, spots[choice]);
                return;
            }
            total -= weights[choice];
            weights[choice] = 0;
        }
        trip.Until = time + 20 + 20 * draw.Next();
    }

    // A straight route must keep to usable water.
    private bool Passable(School school, Spot from, Spot to)
    {
        var s = school.Species;
        bool trout = s.Id == 0;
        double length = double.Hypot(to.X - from.X, to.Z - from.Z);
        int steps = Max(1, (int)Ceiling(length / 3));
        for (int i = 1; i <= steps; i++)
        {
            double f = (double)i / steps, x = from.X + (to.X - from.X) * f, z = from.Z + (to.Z - from.Z) * f;
            double depth = from.Depth + (to.Depth - from.Depth) * f, bed = lake.Depth(x, z);
            if (bed < 2 || trout && bed <= depth + .6) return false;
            var water = Column.Station(s.State, x, z, bed, Column.Plants(x, z, s.State.Month));
            if (Viability(s.Id, Sample(s.State, water, Min(depth, bed - .45))) == 0) return false;
        }
        return true;
    }
}
