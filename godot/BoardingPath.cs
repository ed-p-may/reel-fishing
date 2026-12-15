using System.Collections.Generic;
using static System.Math;
using static FleetNavigation;

// Metres along the crossing. Each mark is a place to support weight,
// with the time at which the hips pass over that boot.
public sealed class BoardingPath
{
    private readonly record struct Mark(double Along, double Height, bool Hull, double Time);
    private readonly List<Mark> marks = new();
    private readonly int crossing;
    private double phase, elapsed;

    public double Distance => marks[^1].Along;
    public double Duration { get; }
    public double Along { get; private set; }
    public double Height { get; private set; }
    public double Weight { get; private set; }
    public double Start { get; private set; }
    public double Finish { get; private set; }
    public double Stride => Cos(PI * phase);
    public double Crossing => Clamp(phase - crossing, 0, 1);

    public BoardingPath(Walker player, Rowboat boat, double landX, double landZ)
    {
        double distance = double.Hypot(boat.X - landX, boat.Z - landZ);
        double heading = Atan2(boat.X - landX, landZ - boat.Z);
        double deck = boat.Spec.Deck;
        // Work inward from the actual patch of land. Stop before the toe
        // leaves the boards or the bank drops below the water.
        double edge = 0;
        for (double d = .05; d < distance - boat.RailRadius; d += .05)
        {
            var p = Offset(landX, landZ, heading, d);
            if (player.Floor(p.X, p.Z) < .01 || player.Blocked(p.X, p.Z)) break;
            edge = d;
        }
        double bankRun = Max(0, edge - .14);
        double deckRun = Clamp(boat.RailRadius - .14, 0, distance - bankRun);
        int bankSteps = Steps(bankRun), deckSteps = Steps(deckRun);
        for (int i = 0; i <= bankSteps; i++)
        {
            double along = bankSteps == 0 ? 0 : bankRun * i / bankSteps;
            var p = Offset(landX, landZ, heading, along);
            marks.Add(new(along, player.Floor(p.X, p.Z), false, 0));
        }
        for (int i = deckSteps; i >= 0; i--)
            marks.Add(new(distance - (deckSteps == 0 ? 0 : deckRun * i / deckSteps), deck, true, 0));

        if (boat.Leaving) marks.Reverse();
        crossing = boat.Leaving ? deckSteps : bankSteps;
        double time = !boat.Leaving ? .23 : boat.Seated ? .35 : .09;
        for (int i = 0; i < marks.Count; i++)
        {
            var mark = marks[i];
            double along = boat.Leaving ? distance - mark.Along : mark.Along;
            if (i > 0)
            {
                double span = along - marks[i - 1].Along;
                time += i == crossing + 1 ? Max(.24 + .17 * span, .34 * span) : .16 + .18 * span;
            }
            marks[i] = mark with { Along = along, Time = time };
        }
        Duration = time + (!boat.Leaving && boat.Seated ? .38 : .23);
        Advance(0);
    }

    private static int Steps(double run) => run < .22 ? 0 : (int)Ceiling(run / .79);

    private static double Ease(double t)
    {
        t = Clamp(t, 0, 1);
        return t * t * (3 - 2 * t);
    }

    public void Advance(double time)
    {
        elapsed = time;
        int i = 0;
        while (i + 2 < marks.Count && time > marks[i + 1].Time) i++;
        var a = marks[i];
        var b = marks[i + 1];
        double t = Clamp((time - a.Time) / (b.Time - a.Time), 0, 1);
        phase = i + t;
        Start = Clamp(time / Max(.23, marks[0].Time), 0, 1);
        Finish = Ease((time - marks[^1].Time + .12) / (Duration - marks[^1].Time + .12));
        // Ease at rest, carry momentum through intermediate steps.
        double travel = t + t * (1 - t) * ((i + 2 == marks.Count ? t : 0) - (i == 0 ? 1 - t : 0));
        Along = a.Along + (b.Along - a.Along) * travel;
        Height = a.Height + (b.Height - a.Height) * Ease(t);
        Weight = marks[0].Hull ? 1 - Ease(Crossing) : Ease(Crossing);
        // Only a gap too wide to straddle calls for a short hop.
        if (i == crossing) Height += Min(.22, Max(0, b.Along - a.Along - 1.1) * .16) * 4 * t * (1 - t);
    }

    public (double Along, double Height, double Hull, double Pitch) Foot(int side)
    {
        // Alternate supporting legs. The other foot swings past it with
        // a toe-off, a higher arc over the gunwale and a heel-first landing.
        int next = side;
        int last = marks.Count - 1;
        while (next < last && elapsed > Release(next)) next += 2;
        var a = marks[Clamp(next - 2, 0, last)];
        var b = marks[Min(next, last)];
        if (next == 0) return (a.Along, a.Height, a.Hull ? 1 : 0, 0);
        double off = next == 1 ? marks[0].Time * .55 : Release(next - 2);
        double down = next > last ? marks[last].Time + .14 : Plant(next - 1);
        double t = Ease((elapsed - off) / (down - off));
        double lift = Sin(PI * t);
        double hull = (a.Hull ? 1 - t : 0) + (b.Hull ? t : 0);
        return (a.Along + (b.Along - a.Along) * t,
            a.Height + (b.Height - a.Height) * t + lift * (a.Hull == b.Hull ? .115 : .255),
            hull, lift * (1.1 * t - .74));
    }

    // Anchor each foot in seconds, even when adjacent steps differ in length.
    private double HoldTime(int i)
    {
        double span = marks[i + 1].Along - marks[i].Along;
        double hold = i == crossing && span > 1 ? .5 / span : .5;
        return (marks[i + 1].Time - marks[i].Time) * hold;
    }

    private double Release(int i) => marks[i].Time + HoldTime(i);
    private double Plant(int i) => marks[i + 1].Time - HoldTime(i);
}
