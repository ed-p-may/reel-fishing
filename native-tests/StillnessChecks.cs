using System;
using System.IO;
using System.Linq;
using System.Numerics;

internal static class StillnessChecks
{
    private static void CheckRearFeet(MonarchMotion p)
    {
        // Mirror both sides into the right wing frame. Millimetres from the
        // leg pivot to each rear toe centre in tools/monarch.py, then Z, X
        // rotations in Godot order and translation to the wing pivot.
        foreach (float toeY in new[] { -6.08f, -6.85f })
        {
            var toe = Vector3.Transform(new Vector3(4.5f, toeY, 12),
                Matrix4x4.CreateRotationZ(p.LegRoll) * Matrix4x4.CreateRotationX(p.LegPitch));
            var local = Vector3.Transform(toe - new Vector3(1, 2, 0), Matrix4x4.CreateRotationZ(-p.Wing));
            float membrane = -p.Flex * local.X * local.X / 57;
            if (local.X > 0 && membrane - local.Y < .8f)
                throw new InvalidDataException("Keep tucked monarch toes below the flexing hindwings");
        }
    }

    private static void DragonflyVisit()
    {
        var goal = DragonflyMotion.At(3.2f, 0);
        if (goal.Fore != .1f || goal.Hind != .1f || goal.Look != 0 || goal.Tail != 0 ||
            DragonflyMotion.At(2.4f, 0).Look < .3f || DragonflyMotion.At(4, 0).Look > -.3f)
            throw new InvalidDataException("Check the Pond Blue pose and both head turns");

        // Sample the stroke above its Nyquist rate, separately from game ticks.
        int beats = 0;
        float hover = 0, launch = 0;
        for (int f = 0; f < 240; f++)
        {
            float t = f / 240f;
            var p = DragonflyMotion.At(t, 0);
            if (p.Fore < .24f && DragonflyMotion.At(t + 1f / 240, 0).Fore >= .24f) beats++;
            if (t >= .7f) hover = Math.Max(hover, Math.Abs(p.Fore - p.Hind));
            if (t is >= .06f and < .12f)
            {
                var q = DragonflyMotion.At(7, t);
                launch = Math.Max(launch, Math.Abs(q.Fore - q.Hind));
            }
        }
        if (beats is < 24 or > 28 || hover < 1.25f || launch > .22f)
            throw new InvalidDataException("Separate the wing pairs in hover and synchronize them for lift");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            for (int i = 0; i < 7 * hz; i++)
            {
                float t = i / (float)hz;
                var p = DragonflyMotion.At(t, 0);
                if (p.Height < 0 || (t >= 1.53f && p.Tuck != 0))
                    throw new InvalidDataException("Reach with all six feet before contact");
                if (t >= DragonflyMotion.Contact &&
                    (p.Height != 0 || p.Forward != 0 || p.Across != 0 || p.Yaw != 0 ||
                     p.Pitch != 0 || p.Bank != 0 || p.Flight != 0 || p.Coverage != 1))
                    throw new InvalidDataException("Keep the perched dragonfly in the moving rod frame");
            }
            foreach (float age in new[] { .5f, 1.39f, 1.59f, 1.65f, 2.3f, 3.2f, 4.76f, 7 })
            {
                var prev = DragonflyMotion.At(age, 0);
                for (int i = 1; i <= Math.Ceiling(hz * DragonflyMotion.Departure); i++)
                {
                    float exit = i / (float)hz;
                    var p = DragonflyMotion.At(age, exit);
                    if (p.Height < 0 || p.Forward < 0 || p.Coverage > prev.Coverage ||
                        (exit > .14f && p.Tuck != 1) || (exit < .04f && age >= 1.65f && p.Tuck != 0))
                        throw new InvalidDataException($"Check dragonfly release at {age} + {exit}");
                    prev = p;
                }
                if (prev.Coverage != 0 || prev.Forward < 3 || prev.Height < 1)
                    throw new InvalidDataException("Complete the dragonfly escape before hiding the mesh");
            }
        }
    }

    private static void MonarchVisit()
    {
        var goal = MonarchMotion.At(2.95f, 0);
        if (goal.Wing is < .53f or > .64f || MonarchMotion.At(3.6f, 0).Wing > .25f ||
            MonarchMotion.At(4.7f, 0).Wing < 1.3f || MonarchMotion.At(5.35f, 0).Wing > .94f)
            throw new InvalidDataException("Check Milkweed opening, bask, fold and short fan");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            int beats = 0;
            for (int f = 0; f <= 7 * hz; f++)
            {
                float age = f / (float)hz;
                var p = MonarchMotion.At(age, 0);
                CheckRearFeet(p);
                if (age < 1.25f && p.Wing < .48f && MonarchMotion.At(age + 1f / hz, 0).Wing >= .48f)
                    beats++;
                if (age < MonarchMotion.Contact)
                {
                    if (p.Height < 0 || (age > 1.54f && p.Tuck > 0))
                        throw new InvalidDataException("Extend monarch feet before brim contact");
                }
                else if (p.Across != 0 || p.Forward != 0 || p.Height != 0 || p.Tuck != 0 ||
                    p.Pitch != 0 || p.Bank != 0 || p.Yaw != 0 || p.Flex != 0)
                    throw new InvalidDataException("Keep the perched monarch in the moving brim frame");
            }
            if (beats is < 8 or > 12) throw new InvalidDataException("Check approach wingbeat timing");

            foreach (float age in new[] { .45f, 1.48f, 1.6f, 2.95f, 3.55f, 5.2f, 7 })
            {
                var prior = MonarchMotion.At(age, 0);
                for (int f = 1; f <= Math.Ceiling(hz * MonarchMotion.Departure); f++)
                {
                    var next = MonarchMotion.At(age, f / (float)hz);
                    CheckRearFeet(next);
                    if (next.Height <= 0 || next.Forward < 0 || next.Coverage > prior.Coverage ||
                        next.Wing is < -.45f or > 1.41f || Math.Abs(next.Wing - prior.Wing) * hz > 70 ||
                        (f > .18f * hz && next.Tuck < .99f))
                        throw new InvalidDataException($"Check monarch lift and stroke at {age} + {f}/{hz}");
                    prior = next;
                }
                if (prior.Coverage != 0 || prior.Forward < 2 || prior.Height < .9f)
                    throw new InvalidDataException("Complete monarch departure before the visit ends");
            }
        }
    }

    private static void MinnowVisit()
    {
        var school = new MinnowMotion[MinnowMotion.Count];
        void Sample(float age, float exit)
        {
            for (int i = 0; i < school.Length; i++)
            {
                var p = school[i] = MinnowMotion.At(i, age, exit);
                if (!float.IsFinite(p.Heading.X + p.Heading.Y + p.Bank + p.Phase + p.Bend) ||
                    Math.Abs(p.Heading.Length() - 1) > .001f || p.Height is < -.15f or > -.045f ||
                    p.Offset.Length() < .41f || p.Coverage is < 0 or > 1)
                    throw new InvalidDataException($"Minnow {i} lost direction, depth or boot clearance at {age} + {exit}");
                if (p.Coverage == 0) continue;
                for (int j = 0; j < i; j++)
                    if (school[j].Coverage > 0 && Vector2.Distance(p.Offset, school[j].Offset) < .115f)
                        throw new InvalidDataException($"Minnows {i} and {j} pass too close at {age} + {exit}");
            }
        }

        foreach (int hz in new[] { 30, 60, 144 })
        {
            for (int f = 0; f <= 7 * hz; f++)
            {
                float t = f / (float)hz;
                Sample(t, 0);
                for (int i = 0; i < school.Length; i++)
                {
                    var next = MinnowMotion.At(i, t + 1f / hz, 0);
                    var step = next.Offset - school[i].Offset;
                    if (Vector2.Dot(Vector2.Normalize(step), school[i].Heading) < .98f ||
                        next.Phase <= school[i].Phase || (t >= 1 && school[i].Coverage < 1))
                        throw new InvalidDataException($"Check minnow {i} heading, stroke and arrival at {t}");
                }
            }
            // A brief step west overtakes fish 3. It swims back out of
            // the exclusion radius before the scheduled fade finishes.
            float prior = 1;
            for (int f = 1; f <= .6f * hz; f++)
            {
                float t = f / (float)hz;
                var offset = MinnowMotion.At(3, 5.2f, t).Offset;
                var player = new Vector2(-Math.Min(t, .25f) * 1.25f, 0);
                float gap = Vector2.Distance(offset, player);
                float next = MinnowMotion.DepartingCoverage(prior, gap, 1);
                if (next > prior || (t >= .3f && next > 0))
                    throw new InvalidDataException("Keep a hidden minnow hidden after the wader stops");
                prior = next;
            }
            if (MinnowMotion.DepartingCoverage(1, .371f, .004f) != 0 ||
                MinnowMotion.DepartingCoverage(1, .48f, .16f) != 0 ||
                MinnowMotion.DepartingCoverage(1, .48f, .32f) != 1)
                throw new InvalidDataException("Check ankle and toe reach during a wading stride");

            foreach (float age in new[] { .18f, .9f, 2.7f, 4.25f, 5.2f, 7 })
            {
                for (int f = 0; f <= MinnowMotion.Departure * hz; f++)
                {
                    float exit = f / (float)hz;
                    Sample(age, exit);
                    if (exit > .25f && school.Any(p => Vector2.Dot(p.Heading, p.Offset) <= 0))
                        throw new InvalidDataException("Turn away from the boots before the escape stroke");
                }
                Sample(age, MinnowMotion.Departure);
                if (school.Any(p => p.Coverage != 0))
                    throw new InvalidDataException("Finish dispersing before the minnow visit ends");
            }
        }
    }

    private static void KayakOtterVisit()
    {
        // Trace the centreline through the neck, head and nose of the Blender rig.
        static float Nose(KayakOtterMotion p)
        {
            static float Rise(float forward, float up, float a) => forward * MathF.Sin(a) + up * MathF.Cos(a);
            return p.Height + KayakOtterMotion.Scale * (Rise(.107f, .024f, p.Pitch)
                + Rise(.113f, .051f, p.Pitch + p.Neck) + Rise(.17f, .023f, p.Pitch + p.Neck + p.Nod));
        }

        var watch = KayakOtterMotion.At(2.6f, 0);
        if (Nose(KayakOtterMotion.At(0, 0)) >= -.1f || Nose(watch) is < .05f or > .14f ||
            watch.Eye < .99f || KayakOtterMotion.At(1.63f, 0).Eye > .1f ||
            KayakOtterMotion.At(3.5f, 0).Look > -.25f || watch.Wake >= KayakOtterMotion.At(.95f, 0).Wake)
            throw new InvalidDataException("Check the kayak otter's lift, blink, head turn and settling wake");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            int kicks = 0;
            var previous = KayakOtterMotion.At(0, 0);
            for (int frame = 1; frame <= 5 * hz; frame++)
            {
                float t = frame / (float)hz;
                var p = KayakOtterMotion.At(t, 0);
                if (p.Advance < previous.Advance || Math.Abs(Nose(p) - Nose(previous)) * hz > .8f ||
                    (t > 1 && Nose(p) < .012f))
                    throw new InvalidDataException($"Kayak otter lost the waterline at {t}s");
                float kick = p.Paw(2).Swing - p.Paw(3).Swing;
                if (kick > 0 && previous.Paw(2).Swing <= previous.Paw(3).Swing) kicks++;
                previous = p;
            }
            if (kicks is < 6 or > 8) throw new InvalidDataException("Check alternating otter kicks");
            foreach (float age in new[] { 0, .24f, .79f, 1.63f, 2.6f, 3.4f, 5 })
            {
                previous = KayakOtterMotion.At(age, 0);
                for (int frame = 1; frame < KayakOtterMotion.Duration * hz; frame++)
                {
                    float exit = frame / (float)hz;
                    var p = KayakOtterMotion.At(age, exit);
                    if (Math.Abs(Nose(p) - Nose(previous)) * hz > 3 || p.Advance < previous.Advance ||
                        (exit > .31f && Nose(p) > -.08f) || (exit > .7f && p.Wake > 0))
                        throw new InvalidDataException($"Check interrupted otter dive at {age}s + {exit}s");
                    previous = p;
                }
                var gone = KayakOtterMotion.At(age, KayakOtterMotion.Duration);
                if (gone.Coverage != 0 || gone.Height > -.46f || gone.Wake != 0)
                    throw new InvalidDataException("End the kayak visit fully submerged with no wake");
            }
        }
    }

    private static void PierTurtleVisit()
    {
        var bask = PierTurtleMotion.At(5.56f, 0);
        if (Math.Abs(bask.Along - 10.65f) > .0001f || Math.Abs(bask.Height - Stillness.Deck) > .0001f ||
            bask.Pitch != 0 || bask.Reach != 1 || PierTurtleMotion.At(7, 0).Look >= 0 ||
            PierTurtleMotion.At(7.64f, 0).Blink > .05f || PierTurtleMotion.At(9, 0).Raise > -.2f)
            throw new InvalidDataException("Check Copperleaf's deck position, glance, blink and neck dip");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            var prior = PierTurtleMotion.At(0, 0);
            int steps = 0;
            for (int frame = 1; frame <= 12 * hz; frame++)
            {
                float age = frame / (float)hz;
                var p = PierTurtleMotion.At(age, 0);
                if (p.Along > prior.Along || p.Swim > prior.Swim || (prior.Along - p.Along) * hz > 1.25f)
                    throw new InvalidDataException($"Pier turtle approach jumped at {age}s");
                int planted = 0;
                for (int leg = 0; leg < 4; leg++)
                {
                    var a = prior.Step(leg);
                    var b = p.Step(leg);
                    if (p.Swim > 0 || b.Lift != 0) continue;
                    planted++;
                    if (a.Lift > 0) steps++;
                    else if (Math.Abs(a.Plant - b.Plant) > .0001f)
                        throw new InvalidDataException($"Turtle foot {leg} slipped at {age}s, {hz} Hz");
                    float along = PierTurtleMotion.Station(b.Plant);
                    double board = Stillness.Deck - Math.Max(0, along - Stillness.RampTop) * Stillness.Drop / Stillness.RampRun;
                    if (Math.Abs(PierTurtleMotion.Board(b.Plant) - board) > .0001f)
                        throw new InvalidDataException("Turtle contacts must follow the sloping ramp onto the deck");
                }
                if (p.Swim == 0 && (planted < 2 || (age > 5.2f && planted != 4)))
                    throw new InvalidDataException($"Turtle lost support at {age}s");
                prior = p;
            }
            if (steps < 36) throw new InvalidDataException("Turtle should step up the board");

            foreach (float age in new[] { 0, .3f, 1.2f, 2.4f, 4.13f, 5.56f, 9, 12 })
            {
                prior = PierTurtleMotion.At(age, 0);
                for (int frame = 1; frame < 4.4f * hz; frame++)
                {
                    float exit = frame / (float)hz;
                    var p = PierTurtleMotion.At(age, exit);
                    if (p.Along < prior.Along || (p.Along - prior.Along) * hz > 2.6f ||
                        (Math.Abs(p.Yaw) > .15f && p.Along < 12.55f) ||
                        (exit >= .19f && exit <= 3.8f && p.Coverage != 1))
                        throw new InvalidDataException($"Check turtle slide and swim at {age}s + {exit}s");
                    if (p.Release == 1 && p.Swim == 0)
                    {
                        // Sample the bottom of the shell in dock coordinates, including
                        // the spaces between the five low plates as they cross the lip.
                        double gap = double.PositiveInfinity;
                        for (int mm = -90; mm <= 90; mm++)
                        {
                            double offset = mm * .001;
                            double station = p.Along - offset * Math.Cos(p.Pitch) + .0096 * Math.Sin(p.Pitch);
                            double bottom = p.Height + offset * Math.Sin(p.Pitch) + .0096 * Math.Cos(p.Pitch);
                            double plank = Stillness.Deck - Math.Max(0, station - Stillness.RampTop) * Stillness.Drop / Stillness.RampRun;
                            gap = Math.Min(gap, bottom - plank);
                        }
                        if (gap is < -.0002 or > .001)
                            throw new InvalidDataException($"Turtle slide clearance {gap} m at {age}s + {exit}s, {hz} Hz");
                    }
                    prior = p;
                }
                var gone = PierTurtleMotion.At(age, 4.4f);
                if (PierTurtleMotion.At(age, .23f).Reach > .28f || gone.Along < 16 || gone.Along > 17 ||
                    gone.Height > -.4f || gone.Coverage != 0 || gone.Swim != 1)
                    throw new InvalidDataException("Turtle should retract and return through the clear swim lane");
            }
        }
    }

    private static void ChickadeeVisit()
    {
        var flare = ChickadeeMotion.At(1.56f, 0);
        var land = ChickadeeMotion.At(1.65f, 0);
        if (flare.Fan < .95f || flare.Tuck != 0 || flare.Pitch <= 0 || land.Compression < .005f ||
            ChickadeeMotion.At(2, 0).Look < .5f || ChickadeeMotion.At(3, 0).Nod > -.35f ||
            ChickadeeMotion.At(3.39f, 0).Blink > .04f || ChickadeeMotion.At(4.06f, 0).Look >= 0)
            throw new InvalidDataException("Check chickadee flare, landing, glance, dip and blink");

        foreach (int hz in new[] { 30, 60, 144 })
        {
            var prior = ChickadeeMotion.At(0, 0);
            int beats = 0;
            for (int frame = 1; frame <= 7 * hz; frame++)
            {
                float t = frame / (float)hz;
                var p = ChickadeeMotion.At(t, 0);
                if (p.Approach > prior.Approach || p.Height > prior.Height || p.Tuck > prior.Tuck ||
                    (t < ChickadeeMotion.Touch) != (p.Height > 0) || p.Open > prior.Open)
                    throw new InvalidDataException($"Chickadee missed the rail approach at {t}s");
                if (t >= ChickadeeMotion.Touch && (p.Approach != 0 || p.Tuck != 0 ||
                    (p.Open > 0 && p.Stroke < .9f) || (t >= 1.8f && (p.Open != 0 || p.Fan != 0))))
                    throw new InvalidDataException($"Check chickadee wing clearance and grip at {t}s");
                if (p.Stroke > 0 && prior.Stroke <= 0 && t <= 1) beats++;
                prior = p;
            }
            if (beats < 12) throw new InvalidDataException("Chickadee wingbeats lost during approach");

            foreach (float age in new[] { 0f, .05f, 1.3f, 1.59f, 1.61f, 4.06f, 7f })
            {
                prior = ChickadeeMotion.At(age, 0);
                for (int frame = 1; frame < 1.45f * hz; frame++)
                {
                    float exit = frame / (float)hz;
                    var p = ChickadeeMotion.At(age, exit);
                    bool planted = age >= ChickadeeMotion.Touch && exit <= .095f;
                    if ((p.Flight == 0) != planted || (planted && (p.Tuck != 0 || p.Stroke < .9f)) ||
                        p.Flight < prior.Flight || p.Open < prior.Open || (exit >= .12f && p.Open != 1) ||
                        (exit >= .45f && (p.Fan > .4f || p.Tuck != 1 || p.Compression != 0)) ||
                        (exit >= .1f && exit <= 1.24f && p.Coverage != 1))
                        throw new InvalidDataException($"Chickadee release failed at {age}s + {exit}s, {hz} Hz");
                    prior = p;
                }
                var gone = ChickadeeMotion.At(age, 1.45f);
                if (gone.Coverage != 0 || Math.Abs(gone.Flight - 1) > .001f)
                    throw new InvalidDataException("Chickadee must complete its flight toward shore");
            }
        }
    }

    private static (float X, float Z, bool Down) Plant(RaccoonMotion p, int side, bool fore)
    {
        var paw = p.Step(side, fore);
        float z = paw.Back - (fore ? .34f : 0);
        var (sin, cos) = MathF.SinCos(p.Turn);
        return (paw.X * cos + z * sin, p.Back + z * cos - paw.X * sin,
            paw.Lift == 0 && (!fore || p.Reach(side) == 0));
    }

    private static void RaccoonVisit()
    {
        foreach (int hz in new[] { 30, 60, 144 })
        {
            var first = RaccoonMotion.At(0, 0);
            var hold = RaccoonMotion.At(3.73f, 0);
            if (first.Back != 4 || first.Visibility != 0 || hold.Back != 0 || hold.Look < .5f ||
                hold.Reach(0) != 1 || hold.Reach(1) != 1 || RaccoonMotion.At(4.42f, 0).Blink > .03f)
                throw new InvalidDataException("Check the raccoon approach, rail grip, glance and blink");
            var previous = first;
            int strides = 0;
            for (int frame = 1; frame <= 10 * hz; frame++)
            {
                float t = frame / (float)hz;
                var pose = RaccoonMotion.At(t, 0);
                if (pose.Back > previous.Back + .00001f || (previous.Back - pose.Back) * hz > 2.5f ||
                    pose.Rise < previous.Rise || pose.Reach(0) < pose.Reach(1))
                    throw new InvalidDataException($"Discontinuous raccoon approach or reach at {t}s");
                for (int i = 0; i < 2; i++)
                {
                    var step = pose.Step(i, false);
                    var old = previous.Step(i, false);
                    if (step.Lift == 0 && old.Lift > 0) strides++;
                    if (pose.Speed == 1 && step.Lift == 0 && old.Lift == 0 &&
                        Math.Abs(pose.Back + step.Back - previous.Back - old.Back) > .0001f)
                        throw new InvalidDataException($"Raccoon foot {i} slid in stance at {t}s");
                    if (t >= 2.56f && (step.Back != 0 || step.Lift != 0 || pose.Reach(i) != 1))
                        throw new InvalidDataException($"Raccoon lost support at {t}s");
                }
                previous = pose;
            }
            if (strides < 12) throw new InvalidDataException("Check raccoon run and final short steps");
            foreach (float age in new[] { 0f, .05f, .4f, 1.8f, 2.19f, 2.49f, 6f, 10f })
            {
                var prior = RaccoonMotion.At(age, 0);
                for (int frame = 1; frame < 2.4f * hz; frame++)
                {
                    float exit = frame / (float)hz;
                    var pose = RaccoonMotion.At(age, exit);
                    if (pose.Turn < prior.Turn || pose.Back < prior.Back - .00001f ||
                        (pose.Back - prior.Back) * hz > 3.4f || pose.Rise > prior.Rise ||
                        pose.Turn > .1f && pose.Reach(0) > .12f)
                        throw new InvalidDataException($"Check raccoon release before turning at {age}s + {exit}s");
                    if (exit >= .13f && exit < 2.17f && pose.Visibility != 1)
                        throw new InvalidDataException("Raccoon entrance fade froze on interruption");
                    for (int leg = 0; leg < 4; leg++)
                    {
                        var a = Plant(prior, leg % 2, leg >= 2);
                        var b = Plant(pose, leg % 2, leg >= 2);
                        if (a.Down && b.Down && (Math.Abs(a.X - b.X) > .0001f || Math.Abs(a.Z - b.Z) > .0001f))
                            throw new InvalidDataException($"Raccoon paw {leg} slid at {age}s + {exit}s, {hz} Hz");
                    }
                    prior = pose;
                }
                var gone = RaccoonMotion.At(age, 2.4f);
                if (gone.Visibility != 0 || Math.Abs(gone.Back - 4) > .001f || gone.Turn != MathF.PI)
                    throw new InvalidDataException("Raccoon should retreat up the bank and disappear");
            }
        }
    }

    private sealed class Rolls(int first = 0, int later = 0) : Random
    {
        public int Count { get; private set; }
        public override int Next(int max) => Count++ == 0 ? first : later;
        public override double NextDouble() => .5;
    }

    public static void Run(Lake lake, Shore shore)
    {
        static void Check(bool ok, string message)
        {
            if (!ok) throw new InvalidDataException(message);
        }

        RaccoonVisit();
        ChickadeeVisit();
        PierTurtleVisit();
        KayakOtterVisit();
        MonarchVisit();
        DragonflyVisit();
        MinnowVisit();
        var maps = new WaterMaps(lake);
        var cast = new Casting(lake);
        var player = new Walker(lake, cast, shore);
        var boat = new Rowboat(lake, cast, player, 42);
        var clear = new WeatherState(null, 73, 3, 0, 0, .2, false, false, false, "", 0, null, [], [], [], 0, 0, "");
        var miss = new Rolls(1);
        var visit = new Stillness(miss);

        void Wait(double seconds, bool input = false, bool cap = true, bool rod = true,
            WeatherState? weather = null, int month = 7, double sun = .7)
        {
            for (int i = 0; i < seconds * 60; i++)
                visit.Tick(1f / 60, lake, maps, player, boat, cast, month, sun, weather ?? clear, cap, rod, input);
        }

        void Transfer()
        {
            Check(boat.Transfer() == "" && boat.Transferring, "Reachable transfer");
            for (int i = 0; i < 240 && boat.Transferring; i++) boat.Tick(1d / 60, 0, 0, false, 7);
            Check(!boat.Transferring, "Transfer finishes");
        }

        void Board(string kind, double x, double z, double yaw)
        {
            boat.LeaveForTravel();
            var hull = boat.Fleet.First(h => h.Spec.Kind == kind);
            hull.X = x;
            hull.Z = z;
            hull.Yaw = yaw;
            player.Rescue();
            player.Ride(x, z, 0);
            Transfer();
            Check(boat.Aboard && boat.Current == hull && boat.CanSail(x, z, yaw, 7), "Legal " + kind + " site");
        }

        Wait(90);
        Check(visit.Kind == Guest.None && miss.Count == 1, "Quiet outing cannot reroll");
        visit = new(new Rolls());
        Wait(12);
        Wait(1, input: true);
        Wait(12);
        Check(visit.Kind == Guest.None, "Stillness must be continuous");
        Wait(2);
        Check(visit.Kind == Guest.Turtle, "Public dock has a clear approach");
        Wait(.1, input: true);
        Check(visit.Exit > 0, "Turtle slips away on approach");
        Wait(19);
        Check(visit.Kind == Guest.None, "No second visitor after settling again");

        var parked = boat.Current;
        var berth = (parked.X, parked.Z);
        (parked.X, parked.Z) = lake.Docks[0].Offset(13, Stillness.RampX);
        visit = new(new Rolls());
        Wait(17, cap: false, rod: false);
        Check(visit.Kind == Guest.None, "No turtle under a parked boat");
        (parked.X, parked.Z) = berth;

        player.Rescue();
        visit = new(new Rolls());
        Wait(17, cap: false, rod: false);
        Wait(17, month: 1);
        Wait(17, weather: clear with { Rain = true });
        Wait(17, weather: clear with { Temp = null });
        Check(visit.Kind == Guest.None, "No insect without a perch or suitable weather");
        Wait(3, rod: false);
        Check(visit.Kind == Guest.Monarch, "Summer cap");
        Wait(.1, cap: false);
        Check(visit.Exit > 0, "Hat toggle releases butterfly");

        visit = new(new Rolls());
        Wait(15, cap: false, weather: clear with { Wind = 15 });
        Check(visit.Kind == Guest.None, "Wind excludes dragonfly");
        Wait(3, cap: false);
        Check(visit.Kind == Guest.Dragonfly, "Warm calm guide perch");
        cast.Press();
        Wait(.1);
        Check(visit.Exit > 0 && cast.State == CastState.Charge, "Cast takes priority over perch");
        cast.Reset();

        visit = new(new Rolls());
        player.Ride(648.92656, -165.92433, 0);
        player.UpdateWater(0);
        Wait(14);
        Check(visit.Kind == Guest.Minnow, "School at clear wading patch");
        player.Tick(.1, 1, 0, false, false);
        Wait(.1);
        Check(visit.Exit > 0, "One step scatters minnows");
        visit = new(new Rolls());
        player.Ride(0, 0, 0);
        player.UpdateWater(0);
        Wait(20);
        Check(visit.Kind == Guest.None, "No visitors while swimming");

        Board("Kayak", 0, 0, 0);
        foreach (int roll in new[] { 0, 1 })
        {
            visit = new(new Rolls(0, roll));
            Wait(14, rod: false);
            Check(visit.Kind == Guest.Otter && visit.Side == 1 - 2 * roll, "Clear kayak bow on either side");
            Wait(.1, input: true);
            Check(visit.Exit > 0, "Otter ducks on first stroke");
            Wait(.85);
            Check(visit.Finished, "Diving otter clears the kayak on both sides");
        }

        // A second kayak can miss the face but overlap the trailing body.
        var neighbor = boat.Fleet.First(b => b.Spec.Kind == "Kayak" && b != boat.Current);
        var saved = (neighbor.X, neighbor.Z);
        (neighbor.X, neighbor.Z) = FleetNavigation.Offset(boat.X, boat.Z, boat.Yaw, 3.55, 3.04);
        visit = new(new Rolls());
        Wait(14, rod: false);
        Check(visit.Kind == Guest.Otter && visit.Side == -1, "Reserve the full otter lane on the clear side");
        (neighbor.X, neighbor.Z) = saved;

        // The right approach runs parallel to the outer row of piles at dock 3.
        Board("Kayak", -420.018400, -189.233296, 3.984248);
        visit = new(new Rolls());
        Wait(14, rod: false);
        Check(visit.Kind == Guest.Otter && visit.Side == -1, "Keep the otter's flank clear of submerged piles");

        foreach (int hz in new[] { 30, 60, 144 })
        foreach (int side in new[] { -1, 1 })
        {
            Board("Kayak", 0, 0, 0);
            visit = new(new Rolls(0, side < 0 ? 1 : 0));
            Wait(15.6, rod: false);
            Check(visit.Kind == Guest.Otter && visit.Side == side, "Otter watching beside the bow");
            for (int frame = 1; frame <= hz / 2; frame++)
            {
                boat.Tick(1d / hz, 1, side, true, 7);
                visit.Tick(1f / hz, lake, maps, player, boat, cast, 7, .7, clear, false, false, true);
                var bow = FleetNavigation.Offset(boat.X, boat.Z, boat.Yaw, boat.Spec.Length / 2);
                double gap = double.Hypot(bow.X - side * KayakOtterMotion.Side, bow.Z + KayakOtterMotion.Bow);
                var swim = KayakOtterMotion.At(visit.Age, visit.Exit, visit.OtterEscape);
                if (gap < .7) Check(swim.Height < -.65f, "Submerge before a boosted turn reaches the otter");
            }
            Check(boat.Speed > 4, "Exercise the moving kayak at boost speed");
        }

        Board("Row", -436, -740, 1.855);
        visit = new(new Rolls());
        Wait(14, rod: false);
        Check(visit.Kind == Guest.Chickadee, "Wooded shore near clear rail");
        boat.Tick(.1, 1, 0, false, 7);
        Wait(.1);
        Check(visit.Exit > 0, "Moving hull releases bird");

        Board("Row", -466.313956, -759.754396, 1.855);
        Transfer();
        var here = (boat.X, boat.Z, boat.Yaw, boat.Seated, boat.Moored);
        var bank = FleetNavigation.Offset(boat.X, boat.Z, boat.Yaw, -9, 3);
        player.Ride(bank.X, bank.Z, player.Floor(bank.X, bank.Z));
        player.UpdateWater(0);
        visit = new(new Rolls());
        Wait(14, sun: .03);
        Check(visit.Kind == Guest.Raccoon && here == (boat.X, boat.Z, boat.Yaw, boat.Seated, boat.Moored),
            "Raccoon visits an abandoned boat without moving it");
        player.Yaw += 1;
        Wait(.5, input: true, sun: .03);
        Check(visit.Exit == 0, "Looking back from the bank leaves the raccoon in place");
        var landing = FleetNavigation.Offset(boat.X, boat.Z, boat.Yaw, -3);
        player.Ride(landing.X, landing.Z, player.Floor(landing.X, landing.Z));
        Wait(.1, sun: .03);
        Check(visit.Exit > 0, "Raccoon retreats on return");
        Transfer();
        Check(boat.Aboard, "Boarding works during retreat");

        // Fixed July worm cast. Replay the same fish rolls with and without
        // the insect. Delay the first possible bite until it has landed.
        var sky = new EcologyConditions(7, 25, clear, 1);
        var (x, z, yaw, _) = lake.DockStart;
        foreach (int outing in new[] { 1, 0 })
        {
            var population = new Population(lake);
            int tick = 0;
            cast = new Casting(lake, population, () => tick < 207 ? .999 : 0) { Lure = 3 };
            player = new Walker(lake, cast, shore);
            boat = new Rowboat(lake, cast, player, 42);
            visit = new(new Rolls(outing, 1));
            cast.Press();
            population.Advance(sky, x, z, 1);
            cast.Tick(1, x, z, false);
            cast.Release(x, z, yaw - .1);
            for (tick = 1; tick <= 217; tick++)
            {
                population.Advance(sky, x, z, .08);
                cast.Tick(.08, x, z, false);
                visit.Tick(.08f, lake, maps, player, boat, cast, 7, .7, clear, false, true, false);
                if (tick == 216)
                    Check(cast.State == CastState.Fish && visit.Kind == (outing == 0 ? Guest.Dragonfly : Guest.None)
                        && visit.Exit == 0, "Expected guide occupancy immediately before bite");
            }
            Check(cast.State == CastState.Bite && Math.Abs(cast.StrikeDepth - 20.2) < 1e-6
                && (outing == 1 || visit.Exit > 0), "Same bite and immediate departure on frame 217");
            cast.Press();
            Check(cast.State == CastState.Fight, "Hook remains responsive");
        }
        Console.WriteLine("Seven stillness visits, shared odds, interruptions and boarding passed.");
    }
}
