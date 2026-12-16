using System;
using System.IO;
using System.Linq;

internal static class SkyEventChecks
{
    private sealed class Roll(int ticket) : Random(47)
    {
        public override int Next(int maxValue) => ticket;
    }

    public static void Run()
    {
        var directory = Directory.CreateTempSubdirectory("reel-sky-");
        try { CheckOutings(Path.Combine(directory.FullName, "last.txt")); }
        finally { directory.Delete(true); }
        Console.WriteLine("Sky and wetland eligibility, replay suppression, rare nights and meteor timing passed.");
    }

    private static void CheckOutings(string path)
    {
        static void Check(bool ok, string label)
        {
            if (!ok) throw new InvalidDataException(label);
        }
        var morning = DateTimeOffset.Parse("2026-07-15T11:30Z");
        var dusk = DateTimeOffset.Parse("2026-07-16T00:56Z");
        var night = DateTimeOffset.Parse("2026-07-16T03:40Z");
        var clear = new WeatherState(morning.ToUnixTimeMilliseconds(), 75, 4, 12, 0, .1,
            false, false, false, "", 0, null, [], [], [], 0, 0, "Live");
        SkyEvents New(int ticket = 0) => new(new Roll(ticket), path);
        var events = New(1);
        void Wait(DateTimeOffset date, WeatherState weather, bool open = true, bool near = false, bool playing = true)
        {
            events.Observe(date, Solar.At(date), weather);
            for (int i = 0; i < 70 && events.Kind == Sighting.None; i++) events.Tick(1, playing, open, near);
        }
        void None(string label) => Check(events.Kind == Sighting.None, label);

        Wait(morning, clear);
        Wait(morning, clear);
        None("A missed outing cannot reroll");
        events = New();
        Wait(morning, clear with { Wind = 16 });
        Wait(morning, clear with { Cloud = .88 });
        Wait(morning, clear, playing: false);
        None("Wind, cloud and inspection block morning flights");
        Wait(morning, clear);
        Check(events.Kind == Sighting.Balloon, "Clear calm morning");
        events.Observe(morning, Solar.At(morning), clear with { Wind = 18 });
        events.Tick(5, true, true, true);
        Wait(dusk, clear, near: true);
        Check(events.Finished, "No second event after a flight");
        events = New();
        Wait(morning.AddDays(1), clear);
        None("A relaunch remembers a recent sighting");
        Wait(morning.AddDays(3), clear);
        Check(events.Kind == Sighting.Balloon, "Repeat window expires");

        events = New();
        var afternoon = DateTimeOffset.Parse("2026-10-01T21:10Z");
        var sunbreak = clear with { Cloud = .52, LastRain = afternoon.ToUnixTimeSeconds() - 600 };
        Wait(afternoon, clear);
        Wait(afternoon, sunbreak with { Cloud = .95 });
        Wait(afternoon, sunbreak with { Status = "Cached · 10m ago" });
        Wait(afternoon, sunbreak with { Status = "Offline" });
        Wait(afternoon, sunbreak with { LastRain = afternoon.ToUnixTimeSeconds() - 7200 });
        None("Dry, overcast, cached, offline or expired observations cannot make a bow");
        Wait(afternoon, sunbreak);
        Check(events.Kind == Sighting.Rainbow, "Low sun after a wet hour");
        events.Tick(12, true, true, false);
        events.Observe(afternoon, Solar.At(afternoon), clear with { Cloud = .92 });
        events.Tick(2, true, true, false);
        Check(events.Strength is > .4f and < .6f, "Cloud fades a bow");

        events = New();
        Wait(dusk, clear);
        Wait(dusk, clear with { Rain = true }, near: true);
        Wait(dusk, clear with { Temp = 51 }, near: true);
        Wait(dusk.AddHours(-5), clear, near: true);
        None("Fireflies require a warm dry summer dusk by the marsh");
        Wait(dusk, clear, near: true);
        Check(events.Kind == Sighting.Fireflies, "Fireflies in the southern marsh");

        var nights = Enumerable.Range(0, 730).Select(i => night.AddDays(i)).ToArray();
        Sighting Draw(DateTimeOffset t) => SkyEvents.Night(Solar.LakeTime(t));
        Check(nights.Count(t => Draw(t) != Sighting.None) is > 2 and < 30, "Most clear nights have no major display");
        events = New();
        var ordinary = nights.First(t => Draw(t) == Sighting.None);
        Wait(ordinary, clear, open: false);
        None("Single streak waits for open sky");
        Wait(ordinary, clear);
        Check(events.Kind == Sighting.Star && events.Trails.SequenceEqual([0d]), "One streak only");
        events.Tick(1, true, true, false);
        Check(events.Finished, "Short trail cannot replay");

        var rareNight = nights.First(t => Draw(t) == Sighting.Triangle);
        var saved = File.Exists(path) ? File.ReadAllText(path) : null;
        events = New(1);
        Wait(rareNight, clear with { Fog = true });
        Wait(rareNight, clear with { Cloud = .4 });
        Wait(rareNight, clear, open: false);
        Wait(rareNight, clear with { Rain = true });
        var twilight = rareNight;
        while (Solar.At(twilight).Sun.Altitude < -Math.PI / 10) twilight = twilight.AddMinutes(-1);
        Wait(twilight, clear);
        None("Triangle waits for a clear view");
        Wait(rareNight, clear);
        Check(events.Kind == Sighting.Triangle && events.Duration == 7, "One formation on a rare night");
        var dawn = rareNight;
        while (Solar.At(dawn).Sun.Altitude < -Math.PI / 10) dawn = dawn.AddMinutes(1);
        events.Observe(dawn.AddMinutes(-1), Solar.At(dawn.AddMinutes(-1)), clear);
        events.Tick(.8, true, true, false);
        Check(events.Strength > 0, "Visible before astronomical twilight");
        events.Observe(dawn, Solar.At(dawn), clear);
        events.Tick(.016, true, true, false);
        Check(events.Finished && events.Strength == 0 && (File.Exists(path) ? File.ReadAllText(path) : null) == saved,
            "First twilight frame clears all lights without saving");
        events = New(1);
        Wait(twilight.AddMinutes(1), clear);
        Check(events.Kind == Sighting.Triangle, "Eligible just after dusk");
        events.Tick(7, true, true, false);
        Wait(rareNight, clear);
        Check(events.Finished && events.Strength == 0, "Formation leaves together without a repeat");
        foreach (var kind in new[] { Sighting.Shower, Sighting.Aurora })
        {
            var t = nights.First(t => Draw(t) == kind && Solar.At(t).MoonStrength < .18);
            Check(Draw(t.AddHours(2)) == kind, "Same rare roll after midnight");
            events = New();
            Wait(t, clear with { Cloud = .95 });
            None("Heavy clouds mask rare displays");
            Wait(t, clear);
            Check(events.Kind == kind, "Rare night takes priority over single star");
            if (kind == Sighting.Shower)
            {
                var gaps = events.Trails.Zip(events.Trails.Skip(1), (a, b) => b - a).ToArray();
                Check(gaps.Length == 6 && gaps.Min() >= 15 && gaps.Max() - gaps.Min() > 5 && events.Duration > 120,
                    "A single shower spans minutes with irregular gaps");
            }
            events.Observe(morning, Solar.At(morning), clear);
            events.Tick(5, true, true, false);
            Check(events.Finished, "Dawn ends night display");
        }
    }
}
