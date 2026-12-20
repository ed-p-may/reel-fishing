using System;
using System.IO;
using System.Linq;

internal static class EncounterChecks
{
    private sealed class Rolls(int choice = 0, bool miss = false, bool mystery = false) : Random
    {
        public override int Next(int maxValue) => maxValue switch
        {
            20 => mystery ? 19 : 0,
            7 => miss ? 1 : 0,
            _ => choice
        };
        public override double NextDouble() => .5;
    }

    private static void SnapperWalk(Lake lake)
    {
        var route = new Dock(-248.5, 856, -Math.PI / 2);
        var start = SnapperMotion.At(lake, route, 0);
        var alert = SnapperMotion.At(lake, route, SnapperMotion.Start);
        var end = SnapperMotion.At(lake, route, SnapperMotion.Duration);
        if (start.Visibility != 0 || alert.Visibility != 1 || end.Visibility != 0 ||
            alert.Along != 0 || alert.Neck <= start.Neck || Math.Abs(end.Along - 4.945f) > .001f ||
            SnapperMotion.At(lake, route, 2.33f).Eye > .02f)
            throw new InvalidDataException("Keep the snapper's blink, look up, five-metre walk and fades");
        foreach (int hz in new[] { 30, 60, 144 })
        {
            var previous = start;
            int[] steps = new int[4];
            for (int frame = 1; frame <= SnapperMotion.Duration * hz; frame++)
            {
                float t = frame / (float)hz;
                var pose = SnapperMotion.At(lake, route, t);
                if (pose.Along < previous.Along || (pose.Along - previous.Along) * hz > .38f ||
                    !float.IsFinite(pose.Height) || Math.Abs(pose.Height - previous.Height) * hz > .24f)
                    throw new InvalidDataException($"Snapper jumped at {t}s");
                int planted = 0;
                for (int i = 0; i < 4; i++)
                {
                    var pad = pose.Step(lake, route, i);
                    var old = previous.Step(lake, route, i);
                    var p = route.Offset(pad.Along, pad.Side);
                    double clearance = pad.Height - Terrain.Floor(lake, [], p.X, p.Z);
                    if (clearance < .045 || Math.Abs(pad.Along - old.Along) * hz > 1.6f)
                        throw new InvalidDataException($"Check snapper reach and pad clearance on leg {i} at {t}s");
                    if (i >= 2)
                    {
                        float silt = pose.Silt(i).Size;
                        if (t <= SnapperMotion.Start && silt != 0 || pad.Lift > .5f && pose.Visibility == 1 && silt < .5f)
                            throw new InvalidDataException($"Check snapper silt at rear push-off on leg {i} at {t}s");
                    }
                    if (pad.Lift > 0) continue;
                    planted++;
                    if (old.Lift > 0) steps[i]++;
                    else if (Math.Abs(pad.Along - old.Along) > .00001f || pad.Side != old.Side || clearance > .061)
                        throw new InvalidDataException($"Snapper foot {i} slid or floated at {t}s");
                }
                if (planted < 2 || t <= SnapperMotion.Start && planted != 4)
                    throw new InvalidDataException($"Lost snapper support at {t}s");
                previous = pose;
            }
            if (steps.Any(n => n is < 10 or > 11))
                throw new InvalidDataException("Expected alternating front and rear snapper steps");
        }
    }

    private static void BeaverCrossing()
    {
        // Lower edge at the last blade section, including its 4 mm half-thickness.
        static float Tip(BeaverMotion p) => p.Height - .255f * MathF.Sin(p.Pitch)
            - .18f * MathF.Sin(p.Pitch + p.TailPitch)
            - .257f * MathF.Sin(p.Pitch + p.TailPitch + p.PaddlePitch)
            - .004f * MathF.Cos(p.Pitch + p.TailPitch + p.PaddlePitch);

        var entry = BeaverMotion.At(0);
        if (entry.Height > -.32f || entry.Pitch <= 0 || entry.Wake != 0 || entry.Visibility != 0)
            throw new InvalidDataException("Beaver should surface nose first before leaving a wake");
        var lift = BeaverMotion.At(5.75f);
        var top = BeaverMotion.At(5.86f);
        var hit = BeaverMotion.At(BeaverMotion.Impact);
        if (lift.PaddlePitch < .5f || top.PaddlePitch > .1f || Tip(top) < .29f ||
            Tip(hit) is < -.006f or > 0 || MathF.Abs(hit.Along - BeaverMotion.SplashAlong - .52f) > .01f)
            throw new InvalidDataException("Paddle must trail, extend and strike at the waterline");
        if (BeaverMotion.At(.22f).Visibility is <= 0 or >= 1 || top.Visibility != 1 ||
            BeaverMotion.At(6.45f).Visibility is <= 0 or >= 1 || BeaverMotion.At(6.6f).Visibility != 0)
            throw new InvalidDataException("Contour view should reveal and hide the submerged beaver gradually");
        if (top.Wake != 1 || BeaverMotion.At(6.08f).Wake is < .49f or > .51f)
            throw new InvalidDataException("The wake should fade through the dive");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            float previous = 0;
            int kicks = 0;
            for (int i = 1; i <= 7 * hz; i++)
            {
                float t = (float)i / hz;
                var p = BeaverMotion.At(t);
                if (t >= .83f && t < 5.4f)
                {
                    float kick = p.LeftKick - p.RightKick;
                    if (previous < 0 && kick >= 0) kicks++;
                    previous = kick;
                    if (p.Height is < -.14f or > -.12f || Tip(p) > -.09f ||
                        MathF.Abs(p.LeftKick + p.RightKick + 1.88f) > .001f)
                        throw new InvalidDataException("Glide must stay low with alternating kicks");
                }
                if (t >= BeaverMotion.Impact && Tip(p) > 0)
                    throw new InvalidDataException("Paddle tip rebounded out of the water after impact");
                if (t > 6.5f && (Tip(p) > -.18f || p.Wake != 0))
                    throw new InvalidDataException("Dive must clear the surface and release the wake");
            }
            if (kicks < 5) throw new InvalidDataException("Missing hind-foot strokes");
        }
    }

    private static void BearCrossing(Lake lake)
    {
        var route = Encounters.Crossing;
        foreach (int hz in new[] { 30, 60, 144 })
        for (int member = 0; member < 3; member++)
        {
            var previous = default(BearMotion);
            bool swam = false, climbed = false;
            for (int frame = 0; frame <= 42 * hz; frame++)
            {
                var p = BearMotion.At(lake, frame / (float)hz, member);
                if (p.Visibility == 0) { previous = p; continue; }
                if (!float.IsFinite(p.Height) || p.Wake < 0 || p.Wake > p.Visibility ||
                    previous.Visibility > 0 && Math.Abs(p.Height - previous.Height) * hz > 1.8f)
                    throw new InvalidDataException("Bear jumped or left an invalid wake");
                if (p.Swim == 1)
                {
                    swam = true;
                    if (p.Wake < .99f || p.Height / p.Scale is < -.24f or > -.20f ||
                        Math.Abs(p.Step(lake, 0).Aft + p.Step(lake, 1).Aft + .05f) > .001f)
                        throw new InvalidDataException("Keep the bears afloat with alternating forepaws");
                }
                if (p.Along > 43)
                {
                    if (p.Wake != 0 || p.Swim != 0 || p.Pitch <= 0)
                        throw new InvalidDataException("Bear must climb the bank free of the wake");
                    climbed = true;
                }
                for (int i = 0; i < 4; i++)
                {
                    var paw = p.Step(lake, i);
                    float at = p.Along + p.Scale * ((i < 2 ? .313f : -.39f) - paw.Aft);
                    var point = route.Offset(at, p.Side + p.Scale * (i % 2 == 0 ? -.167f : .167f));
                    double gap = p.Height + (paw.Up - .06f) * p.Scale - lake.Grade(point.X, point.Z);
                    if (gap < -.025 || paw.Bend == 0 && p.Swim == 0 && gap > .025)
                        throw new InvalidDataException($"Bear {member} foot {i} missed the bank at {p.Along} m by {gap} m");
                    if (previous.Visibility == 0 || p.Swim > 0 || previous.Swim > 0) continue;
                    var last = previous.Step(lake, i);
                    if (paw.Bend == 0 && last.Bend == 0 &&
                        (p.Side != previous.Side || Math.Abs(p.Along - previous.Along - p.Scale * (paw.Aft - last.Aft)) > .0001))
                        throw new InvalidDataException("Bear paw slid during stance");
                }
                previous = p;
            }
            if (!swam || !climbed || previous.Visibility != 0)
                throw new InvalidDataException("Each bear must swim, climb and leave before the encounter ends");
        }
    }

    private static void OtterVisit(Lake lake)
    {
        var stand = OtterMotion.At(2.75f);
        if (MathF.Abs(stand.Along + .88f) > .001f || MathF.Abs(stand.Height - OtterMotion.Deck - .16f) > .002f ||
            stand.Pitch != 0 || stand.Roll != 0 || stand.Turn != 0 || stand.Wake != 0)
            throw new InvalidDataException("Otter must settle on the dock before rolling");
        var back = OtterMotion.At(4.2f);
        if (MathF.Abs(back.Roll - MathF.PI) > .2f || back.Neck >= 0 ||
            back.Paw(0).Swing >= 0 || back.Paw(2).Swing <= 0 || back.Height > stand.Height - .03f)
            throw new InvalidDataException("Otter should tuck the legs and rest on its back");
        var exit = OtterMotion.At(OtterMotion.Duration);
        if (exit.Visibility != 0 || exit.Wake != 0 || exit.Height > -.3f || exit.Turn != 1 ||
            OtterMotion.At(0).Visibility != 0 || OtterMotion.At(.85f).Wake < .95f)
            throw new InvalidDataException("Otter must surface and disappear below the wake");
        foreach (int hz in new[] { 30, 60, 144 })
        {
            var previous = OtterMotion.At(0);
            int entries = 0;
            for (int frame = 1; frame <= hz * OtterMotion.Duration; frame++)
            {
                float t = (float)frame / hz;
                var p = OtterMotion.At(t);
                if (MathF.Abs(p.Along - previous.Along) * hz > 2.2f ||
                    MathF.Abs(p.Roll - previous.Roll) * hz > 7 || p.Wake is < 0 or > 1.001f)
                    throw new InvalidDataException("Otter jumped between poses or left an invalid wake");
                if (t is >= 1.4f and <= 1.65f)
                {
                    for (int i = 0; i < 2; i++)
                    {
                        var paw = p.Paw(i);
                        float forward = .117f + paw.Forward, up = paw.Lift - .136f;
                        float y = p.Height + forward * MathF.Sin(p.Pitch) + up * MathF.Cos(p.Pitch);
                        float edge = p.Along - forward * MathF.Cos(p.Pitch) + up * MathF.Sin(p.Pitch);
                        if (MathF.Abs(y - OtterMotion.Deck - .025f) > .002f || MathF.Abs(edge + .028f) > .002f ||
                            MathF.Abs(p.Pitch + paw.Ankle + paw.Swing) > .001f)
                            throw new InvalidDataException("Otter forepaws lost their grip at the dock edge");
                    }
                }
                if (t is >= 2.55f and < 2.88f)
                    for (int i = 0; i < 4; i++)
                        if (p.Paw(i) != default) throw new InvalidDataException("Otter skates during the sniff");
                if (OtterMotion.Splash(previous.Time, t))
                {
                    entries++;
                    if (p.Along < .2f || p.Pitch > -.8f || p.Height is < .14f or > .33f || p.Turn != 1)
                        throw new InvalidDataException("Otter must dive head first clear of the dock");
                }
                previous = p;
            }
            if (entries != 1) throw new InvalidDataException("Expected one otter entry splash");
            float age = 4.1f, retreat = 0;
            int splashes = 0;
            while (age < OtterMotion.Duration && retreat < 3)
            {
                float next = OtterMotion.Advance(age, 1f / hz, false, 4, ref retreat);
                if (OtterMotion.Splash(age, next)) splashes++;
                age = next;
            }
            if (age < OtterMotion.Duration || splashes != 1)
                throw new InvalidDataException("An interrupted roll must finish promptly with one splash");

            // Start walking towards the end during the approach, climb or roll.
            foreach (float start in new[] { .5f, 1f, 3f })
            {
                var cast = new Casting(lake);
                var player = new Walker(lake, cast);
                var dock = lake.Docks[0];
                var (x, z) = dock.Offset(11, -.54);
                Dock end = new(x, z, dock.Yaw);
                var from = end.Offset(-4.1);
                player.Ride(from.X, from.Z, .52);
                player.Yaw = dock.Yaw;
                age = start;
                retreat = 0;
                for (int frame = 0; frame < hz * 2; frame++)
                {
                    player.Tick(1d / hz, 1, 0, false, false);
                    double distance = double.Hypot(x - player.X, z - player.Z);
                    float next = OtterMotion.Advance(age, 1f / hz, distance >= 3, distance, ref retreat);
                    if (OtterMotion.Splash(age, next)) throw new InvalidDataException("A cancelled visit splashed");
                    if (next < 0 || next >= OtterMotion.Duration) break;
                    var pose = OtterMotion.At(next);
                    var pos = end.Offset(pose.Along, pose.Side);
                    if (double.Hypot(pos.X - player.X, pos.Z - player.Z) < .9 ||
                        (start < 2 && distance < 3 && next > age))
                        throw new InvalidDataException("The otter must yield the occupied dock");
                    age = next;
                }
            }
        }

        foreach (var dock in lake.Docks)
        {
            var (x, z) = dock.Offset(11, -.54);
            if (lake.Height(x, z) >= -.45) continue;
            Dock end = new(x, z, dock.Yaw);
            float bed = OtterMotion.Bed(lake, end);
            for (int frame = 0; frame < OtterMotion.Duration * 60; frame++)
            {
                var p = OtterMotion.At(frame / 60f, bed);
                if (p.Height > .4f) continue;
                var nose = end.Offset(p.Along + (p.Turn == 0 ? -1 : 1) * .39 * Math.Cos(p.Pitch), p.Side);
                var feet = end.Offset(p.Along, p.Side);
                if (p.Height + .39 * Math.Sin(p.Pitch) <= Terrain.Floor(lake, [], nose.X, nose.Z) ||
                    p.Height - .18 <= Terrain.Floor(lake, [], feet.X, feet.Z))
                    throw new InvalidDataException($"Otter intersects the bed at dock {dock} on frame {frame}");
            }
        }
    }

    private static void MooseFeeding(Lake lake)
    {
        // Use the rig's neck and jaw rest offsets to check the pickup in the lake.
        static float Lip(MooseMotion p) => .14f + p.Bob + .32f + .48f * MathF.Sin(p.Neck)
            + .004f * MathF.Cos(p.Neck) + .32f * MathF.Sin(p.Neck + p.Nod)
            - .248f * MathF.Cos(p.Neck + p.Nod) + .34f * MathF.Sin(p.Neck + p.Nod - .114f * p.Chew)
            - .108f * MathF.Cos(p.Neck + p.Nod - .114f * p.Chew);

        var feet = new System.Numerics.Vector2[4];
        var feeding = MooseMotion.At(5);
        var up = MooseMotion.At(10.6f);
        var exit = MooseMotion.At(26);
        if (Lip(feeding) > -.25f || feeding.Browse != 0 || Lip(up) < .33f || up.Browse != 1 ||
            up.Along != 12 || up.Turn != 0 || exit.Browse != 0 || MathF.Abs(exit.Along) > .001f || exit.Turn != MathF.PI)
            throw new InvalidDataException("Moose must feed, lift the weeds before turning and return to the bank");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            int crossings = 0;
            int turnFeet = 0, walkingFeet = 0;
            for (int i = 1; i <= 26 * hz; i++)
            {
                float t = (float)i / hz;
                var p = MooseMotion.At(t);
                var previous = MooseMotion.At(t - 1f / hz);
                if ((Lip(p) < 0) != (Lip(previous) < 0)) crossings++;
                if (previous.Browse == 0 && p.Browse > 0 && Lip(p) >= 0)
                    throw new InvalidDataException("Moose picked up vegetation above water");
                int planted = 0;
                for (int leg = 0; leg < 4; leg++)
                {
                    float x = leg % 2 == 0 ? -.225f : .225f, z = leg < 2 ? -.59f : .925f;
                    var a = MooseMotion.Hoof(leg, t - 1f / hz, x, z);
                    var b = MooseMotion.Hoof(leg, t, x, z);
                    feet[leg] = new(b.Along, b.Side);
                    for (int j = 0; j < leg; j++)
                        if (System.Numerics.Vector2.Distance(feet[j], feet[leg]) < .18f)
                            throw new InvalidDataException($"Moose hooves {j} and {leg} overlap at {t}s. Check pivot spacing.");
                    var at = Encounters.Shelf.Offset(b.Along, b.Side);
                    float bed = MooseMotion.Bed(lake, (float)at.X, (float)at.Z);
                    if (Math.Abs(bed - Terrain.Floor(lake, [], at.X, at.Z)) > .001)
                        throw new InvalidDataException($"Moose hoof {leg} misses the rendered bed at {t}s. Check the terrain sampler.");
                    float travel = MathF.Abs(a.Along - b.Along) + MathF.Abs(a.Side - b.Side);
                    if (a.Lift == 0 && b.Lift == 0 && travel > .0001f)
                        throw new InvalidDataException("Planted moose hoof slid during the turn or walk");
                    if (b.Lift > .1f && t is > 11 and < 14) turnFeet |= 1 << leg;
                    if (b.Lift > .1f && t is > 16 and < 18) walkingFeet |= 1 << leg;
                    if (leg >= 2 && t >= 15)
                    {
                        float aft = b.Along - p.Along - z;
                        var bend = MooseMotion.HindLeg(b.Lift, aft, b.Lift);
                        float rise = .58f + bend.HockUp - b.Lift, rake = .09f + bend.HockAft - aft;
                        if (MathF.Abs(rise * rise + rake * rake - (.58f * .58f + .09f * .09f)) > .0001f ||
                            .92f + bend.KneeUp <= .58f + bend.HockUp)
                            throw new InvalidDataException("Check the moose hock height and lower leg length");
                    }
                    if (b.Lift == 0) planted++;
                }
                if (planted < 2) throw new InvalidDataException("Moose needs two supporting hooves during a walk");
            }
            if (crossings != 2) throw new InvalidDataException("Expected one muzzle dip and one lift");
            if (turnFeet != 15 || walkingFeet != 15)
                throw new InvalidDataException("All four hooves should step during the pivot and on the way out");
        }
    }

    private static void EagleFlight()
    {
        // Rest offsets in eagle(): hip below spine, fish forward of hip.
        static float FishHeight(EagleMotion p) => p.Height - .08f * MathF.Cos(p.Pitch)
            + .13f * MathF.Sin(p.Pitch + p.Legs) - .224f * MathF.Cos(p.Pitch + p.Legs);

        var reach = EagleMotion.At(3.86f);
        var hit = EagleMotion.At(EagleMotion.Pickup);
        var lift = EagleMotion.At(4.29f);
        float contact = hit.Along + .08f * MathF.Sin(hit.Pitch)
            + .13f * MathF.Cos(hit.Pitch + hit.Legs) + .224f * MathF.Sin(hit.Pitch + hit.Legs);
        if (reach.Carrying || reach.Open < .45f || reach.Legs < .48f || !hit.Carrying ||
            MathF.Abs(contact - EagleMotion.SplashAlong) > .02f || FishHeight(hit) is < -.08f or > 0 ||
            FishHeight(lift) < .05f || lift.Open != 0 || lift.Shoulder < .56f || EagleMotion.At(5).Legs > -.9f)
            throw new InvalidDataException("Eagle must reach, grip at the ripple, lift the fish and tuck its legs");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            int beats = 0, pickups = 0, exits = 0;
            var previous = EagleMotion.At(0);
            for (int i = 1; i <= EagleMotion.Duration * hz; i++)
            {
                float t = (float)i / hz;
                var p = EagleMotion.At(t);
                if (p.Carrying && !previous.Carrying) pickups++;
                if (p.Carrying && FishHeight(p) > 0 && FishHeight(previous) <= 0) exits++;
                if (p.Shoulder < 0 && previous.Shoulder >= 0) beats++;
                if (p.Carrying && p.Legs < -.9f)
                {
                    // Upper tail corner in spine space. Here the belly slopes
                    // up toward the rump and clears the -0.11 m plane.
                    float angle = p.Legs + p.FishPitch;
                    float top = -.08f + .13f * MathF.Sin(p.Legs) - .224f * MathF.Cos(p.Legs)
                        - .255f * MathF.Sin(angle) + .072f * MathF.Cos(angle);
                    if (top > -.11f) throw new InvalidDataException($"Fish tail reaches the eagle's belly at {t}s");
                }
                // Conservative lower edge of the long primary at mid chord.
                float tip = p.Height + .05f + .49f * MathF.Sin(p.Shoulder)
                    + .59f * MathF.Sin(p.Shoulder + p.Wrist);
                if (tip < .02f || p.Along <= previous.Along || p.Carrying != (t >= 4) ||
                    MathF.Abs(p.Shoulder - previous.Shoulder) > 13f / hz)
                    throw new InvalidDataException($"Check eagle flight continuity and wing clearance at {t}s");
                previous = p;
            }
            if (pickups != 1 || exits != 1 || beats < 5 || previous.Along != 45)
                throw new InvalidDataException("Expected one pickup, a clean lift and powered departure");
        }
    }

    public static void Run(Lake lake)
    {
        BeaverCrossing();
        BearCrossing(lake);
        SnapperWalk(lake);
        OtterVisit(lake);
        MooseFeeding(lake);
        EagleFlight();
        static void Check(bool valid, string why)
        {
            if (!valid) throw new InvalidDataException(why);
        }
        var planted = Encounters.Stride(2, .15f, 1.4f);
        var later = Encounters.Stride(2, .45f, 1.4f);
        Check(planted.Lift == 0 && later.Lift == 0 && Math.Abs(later.Aft - planted.Aft - .42f) < .0001f,
            "Stance cancels forward travel");
        Check(Encounters.Stride(0, .06f, 1).Lift > .99f && Encounters.Stride(1, .06f, 1).Lift == 0,
            "Opposite forefoot stays planted during recovery");
        var maps = new WaterMaps(lake);
        var cast = new Casting(lake);
        var player = new Walker(lake, cast);
        var boat = new Rowboat(lake, cast, player, 42);
        var clear = new WeatherState(null, 73, 3, 0, 0, .2, false, false, false, "", 0, null, [], [], [], 0, 0, "");
        string history = Path.GetTempFileName();
        Encounters Try(double yaw = 0, int choice = 0, bool dive = false, long now = 1000000)
        {
            var visit = new Encounters(new Rolls(choice), history);
            void Tick(double dt, double sun) => visit.Tick(dt, lake, maps, player, boat, yaw, 7, sun, clear, now, dive);
            Tick(60, -.4);
            Tick(0, .7);
            Check(visit.Kind == Encounter.None, "Night and pause");
            Tick(5, .7);
            return visit;
        }
        try
        {
            Check(new Encounters(new Rolls(miss: true), history).Finished, "Quiet outing");
            Check(!new Encounters(new Rolls(mystery: true), history).OrdinaryVisit &&
                !new Encounters(new Rolls(miss: true), history).OrdinaryVisit,
                "Quiet and mystery outings must skip the eagle shader");
            long morning = new DateTimeOffset(2026, 7, 14, 8, 0, 0, TimeSpan.FromHours(-4)).ToUnixTimeSeconds();
            Encounters Secret(double yaw, long when, double wind = 2)
            {
                var ticket = new Encounters(new Rolls(miss: true, mystery: true), history);
                ticket.Tick(35, lake, maps, player, boat, yaw, 7, .32, clear with { Wind = wind }, when, false);
                return ticket;
            }
            var bank = Encounters.Hemlocks;
            player.Ride(bank.X + 43, bank.Z, 0);
            Check(Secret(-Math.PI / 2, morning).Kind == Encounter.Sasquatch, "Distant evergreen gap");
            player.Ride(bank.X + 14, bank.Z, 0);
            Check(Secret(-Math.PI / 2, morning).Kind != Encounter.Sasquatch, "No close view");
            player.Ride(bank.X - 3.3, bank.Z + 1.1, 1);
            Check(Secret(Math.PI / 2, morning).Kind == Encounter.Footprint, "Separate wooded mud clue");
            var tip = lake.Docks[0].Offset(10);
            player.Ride(tip.X, tip.Z, .52);
            Check(Secret(lake.Docks[0].Yaw, morning).Kind == Encounter.Humps, "Open water beyond dock");
            player.Ride(0, 0, 0);
            var arcs = Secret(0, morning);
            Check(arcs.Kind == Encounter.Humps && Secret(0, morning, 7).Kind == Encounter.None &&
                Secret(0, morning + 21600).Kind == Encounter.None, "Deep calm morning only");
            arcs.End();
            Check(arcs.Finished, "No repeat");
            var row = boat.Fleet.First(b => b.Spec.Kind == "Row");
            var berth = (row.X, row.Z, row.Yaw);
            row.X = row.Z = row.Yaw = 0;
            boat.Transfer();
            for (int i = 0; i < 240 && boat.Transferring; i++) boat.Tick(1d / 60, 0, 0, false, 7);
            Check(boat.Aboard && Secret(0, morning + 21600).Kind == Encounter.Shadow, "Deep drift");
            var held = new Encounters(new Rolls(mystery: true), history);
            foreach (var (dive, chart) in new[] { (true, false), (false, true) })
            {
                held.Tick(35, lake, maps, player, boat, 0, 7, .32, clear, morning, dive, chart);
                Check(held.Kind == Encounter.None && !held.Finished, "Wait for an unobstructed surface view");
            }
            held.Tick(5, lake, maps, player, boat, 0, 7, .32, clear, morning, false);
            Check(held.Kind == Encounter.Humps && File.ReadAllText(history) == "", "One shared draw, no mystery save");
            boat.LeaveForTravel();
            (row.X, row.Z, row.Yaw) = berth;
            player.Ride(lake.DockStart.X, lake.DockStart.Z, .52);
            var dock = lake.Docks[0];
            var dockVisit = Try(dock.Yaw);
            Check(dockVisit.Kind == Encounter.Otter, "Empty sunny end");
            var end = dockVisit.Route;
            var longBoat = boat.Fleet.MaxBy(b => b.Spec.Length)!;
            var parked = (longBoat.X, longBoat.Z, longBoat.Yaw);
            (longBoat.X, longBoat.Z) = end.Offset(longBoat.Spec.Length / 2 + 1, .36);
            longBoat.Yaw = end.Yaw;
            Check(!Encounters.FreeEnd(end, player, boat), "Bow occupies the slide even with centre clear");
            (longBoat.X, longBoat.Z, longBoat.Yaw) = parked;
            player.Ride(end.X, end.Z, .52);
            Check(!Encounters.FreeEnd(end, player, boat), "Yield to Lincoln");
            dockVisit.End();
            Check(dockVisit.Finished, "No reroll after exit");
            player.Ride(0, 0, 0);
            Check(Try(choice: 1) is { Kind: Encounter.Eagle, OrdinaryVisit: true }, "Open flight");
            Check(Try().Kind == Encounter.Duck, "Open drift");
            Check(Try().Finished && Try(now: 1172800).Kind == Encounter.Duck, "48-hour cooldown");
            Check(Encounters.Reach(1.5, .5, true, false, false, false) &&
                !Encounters.Reach(2, .5, true, false, false, true) &&
                !Encounters.Reach(1, .5, false, false, false, true) &&
                !Encounters.Reach(1, .5, true, true, false, true) &&
                !Encounters.Reach(1, .5, true, false, true, false) &&
                Encounters.Reach(1, .5, true, false, true, true), "Duck reach, line and boarding priority");
            player.Ride(-250, 860, 0);
            player.UpdateWater(.1);
            Check(Try(dive: true).Kind == Encounter.Snapper, "Submerged shelf");
            player.Rescue();
            var kayak = boat.Fleet.First(b => b.Spec.Kind == "Kayak");
            kayak.X = -250; kayak.Z = 860; kayak.Yaw = 0;
            player.Ride(kayak.X, kayak.Z, 0);
            boat.Transfer();
            for (int i = 0; i < 240 && boat.Transferring; i++) boat.Tick(1d / 60, 0, 0, false, 7);
            Check(boat.Aboard && Try().Kind == Encounter.Beaver && Try(choice: 1, now: 1200000).Kind == Encounter.Beaver,
                "Sheltered pass from either side");
            boat.LeaveForTravel();
            player.Ride(-440, -8, 0);
            Check(Try().Kind == Encounter.Moose, "Feeding bank");
            var centre = Encounters.Crossing.Offset(24);
            player.Ride(centre.X + 27, centre.Z, 0);
            Check(Try(-Math.PI / 2).Kind == Encounter.Bears, "Cove crossing");
            foreach (var path in new[] { Encounters.Shelf, Encounters.Crossing })
            {
                int length = path == Encounters.Shelf ? 12 : 49;
                double last = lake.Height(path.X, path.Z);
                Check(last > 0 && lake.Forest(path.X, path.Z) > .34, "Wooded bank");
                for (int i = 1; i <= length; i++)
                {
                    var (x, z) = path.Offset(i);
                    double y = lake.Height(x, z);
                    Check(!lake.OnDock(x, z) && !WaterMaps.InSwimArea(x, z) && Math.Abs(y - last) < .51, "Continuous footing");
                    if (i == length) Check(length == 12 ? y is > -1.35 and < -.95 : y > 0 && lake.Forest(x, z) > .34, "Route endpoint");
                    last = y;
                }
            }
            Console.WriteLine("Seven encounters, three mysteries, routes, boarding priority and cooldown passed.");
        }
        finally { File.Delete(history); }
    }
}
