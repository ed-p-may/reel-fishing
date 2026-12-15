using System;
using System.IO;

internal static class AmbienceChecks
{
    public static void Run(Lake lake)
    {
        static void Check(bool condition, string message)
        {
            if (!condition) throw new InvalidDataException(message);
        }

        var sound = new LakeAmbience();
        var pier = lake.Docks[0];
        var inland = pier.Offset(-38);
        sound.Update(0, lake, inland.X, inland.Z, 0, false, 0, false);
        Check(sound.Breeze > 0 && sound.Hull == 0 && sound.Shore == 0, "Calm inland mix");
        float calm = sound.Breeze;
        sound.Update(0, lake, inland.X, inland.Z, 18, false, 0, false);
        Check(sound.Breeze > calm && sound.Breeze < .18f, "Wind response");

        var edge = pier.Offset(-1);
        sound.Update(.1, lake, edge.X, edge.Z, 6, false, 0, false);
        float bank = sound.Shore;
        var dock = lake.DockStart;
        sound.Update(.1, lake, dock.X, dock.Z, 6, false, 0, false);
        Check(bank > sound.Shore && sound.Shore > 0, "Lapping should recede along the pier");
        float pan = sound.Pan((float)Math.Sin(pier.Yaw), -(float)Math.Cos(pier.Yaw));
        Check(pan < -.1f && pan >= -.55f, "Waterline should lie back toward the bank");
        foreach (var site in lake.Docks)
        {
            sound.Update(.1, lake, site.X, site.Z, 6, false, 0, false);
            Check(sound.Shore > .08f, "Missing waterline at " + site);
        }

        sound.Update(.1, lake, -150, -100, 8, true, 0, false);
        float drift = sound.Hull;
        Check(drift > 0 && sound.Shore == 0, "Open lake should have hull sound without bank wash");
        sound.Update(.1, lake, -150, -100, 8, true, 5, false);
        Check(sound.Hull < drift * .1f, "Hull sound masked the wake");
        sound.Update(.1, lake, dock.X, dock.Z, 8, true, 0, true);
        Check(sound.Hull == 0 && sound.Shore == 0 && sound.Breeze == 0, "Air sounds underwater");
        sound.Update(.1, lake, dock.X, dock.Z, 8, false, 0, false);
        Check(sound.Hull == 0 && sound.Shore > 0 && sound.Breeze > 0, "Sound after surfacing");
        Console.WriteLine("Wind, 43 shoreline sites, pier direction, drift, wake and immersion passed.");
    }
}
