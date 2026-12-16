using System;
using System.Collections.Generic;
using System.Text.Json;
using Godot;

public sealed class LakeAudio
{
    private const string BankPath = "res://data/sounds.mp3";
    private const string ClipsPath = "res://data/sounds.json";

    private readonly Node parent;
    private readonly Random random = new();
    private readonly Random phoneRandom = new();
    private const string PhoneBus = "Telephone";
    private readonly AudioEffectPanner phonePan = new();
    private AudioStreamPlayer phone = null!;
    private readonly Shot[] shots = new Shot[8];
    private Dictionary<string, float[]> clips = new();
    private const string LakeBus = "Lake sounds";
    private readonly AudioEffectLowPassFilter filter = new() { CutoffHz = 20500 };
    private bool underwater;
    private Loop submerged = null!, visitorMotor = null!, visitorOutboard = null!;
    private readonly LakeAmbience ambience = new();
    private Loop breeze = null!, waterline = null!, hull = null!;
    private const string ShoreBus = "Waterline";
    private readonly AudioEffectPanner shorePan = new();
    private const string SlapBus = "Tail splash";
    private readonly AudioEffectPanner slapPan = new();
    private Shot slap = null!;
    private Shot woodland = null!, flock = null!;
    private readonly AudioEffectPanner woodlandPan = new(), flockPan = new(), visitorPan = new();
    private const string WoodlandBus = "Woodland calls", FlockBus = "Goose calls", VisitorBus = "Visitor motors";
    private int lastRobin = -1, lastFlock = -1;
    private float nextSong = 1, nextCall = 4, sinceCall;
    private Loop line = null!, reel = null!, bearing = null!, wash = null!;
    private readonly Dictionary<string, (Loop Engine, float Pitch, float Gain)> engines = new();
    private readonly bool[] immersed = new bool[2];
    private int lastPull = -1, lastDrip = -1, lastLap = -1;
    private float nextLap = .6f;
    private int lastBoard = -1, lastSoil = -1, lastSplash = -1;
    private int nextShot;
    private double previousRange;
    private bool enabled;
    private bool ready;
    private bool loadAttempted;

    private sealed class Shot(AudioStreamPlayer player)
    {
        public readonly AudioStreamPlayer Player = player;
        public float End, Gain;
        public bool Fading;
    }

    private sealed class Loop(AudioStreamPlayer player, float start, double fade = 0)
    {
        public readonly AudioStreamPlayer Player = player;
        public readonly double Fade = fade;
        // Start long ambience loops at different points without consuming the effects RNG.
        public float Start => Player.Stream is AudioStreamOggVorbis ambience
            ? Random.Shared.NextSingle() * (float)ambience.GetLength() : start;
        public float Gain;
    }

    private bool focused;

    public LakeAudio(Node parent)
    {
        this.parent = parent;
        var window = parent.GetWindow();
        focused = window.HasFocus();
        window.FocusEntered += () => focused = true;
        window.FocusExited += () =>
        {
            focused = false;
            Silence();
        };
    }

    public bool Enabled
    {
        get => enabled;
        set
        {
            if (enabled == value)
                return;

            if (value) Load();
            enabled = value && ready;
            if (!enabled) Silence();
        }
    }

    private bool Audible => enabled && focused;

    private void Load()
    {
        if (loadAttempted)
            return;
        loadAttempted = true;

        var bank = ResourceLoader.Load<AudioStreamMP3>(BankPath);
        if (bank is null)
            return;

        try
        {
            clips = JsonSerializer.Deserialize<Dictionary<string, float[]>>(
                Godot.FileAccess.GetFileAsString(ClipsPath)) ?? new();
        }
        catch (JsonException)
        {
            GD.PushWarning($"Lake audio could not read {ClipsPath}.");
            return;
        }

        string[] names = [
            "board0", "board1", "board2", "board3", "board4", "board5",
            "soil0", "soil1", "soil2", "soil3", "splash0", "splash1", "splash2", "splash3",
            "pull0", "pull1", "pull2", "pull3", "drip0", "drip1", "drip2", "lap0", "lap1", "wash",
            "flick", "click", "plop", "spool", "reel", "bearing", "twoStroke", "electric", "outboard", "motor",
            "chickadee", "robin0", "robin1", "robin2", "flock0", "flock1", "flock2", "flock3"
        ];
        foreach (string name in names)
        {
            if (!clips.TryGetValue(name, out var bounds) || bounds.Length != 2 ||
                bounds[0] < 0 || bounds[1] <= bounds[0] || bounds[1] > bank.GetLength())
            {
                GD.PushWarning($"Lake audio is missing a valid range for {name}.");
                return;
            }
        }

        var wind = ResourceLoader.Load<AudioStreamOggVorbis>("res://data/breeze.ogg");
        var bankWater = ResourceLoader.Load<AudioStreamOggVorbis>("res://data/waterline.ogg");
        var boatWater = ResourceLoader.Load<AudioStreamOggVorbis>("res://data/hull.ogg");
        if (wind == null || bankWater == null || boatWater == null ||
            wind.GetLength() < 1 || bankWater.GetLength() < 1 || boatWater.GetLength() < 1)
        {
            GD.PushWarning("Missing or incomplete lake ambience.");
            return;
        }

        int bus = AudioServer.BusCount;
        AudioServer.AddBus();
        AudioServer.SetBusName(bus, LakeBus);
        AudioServer.AddBusEffect(bus, filter);
        parent.TreeExiting += () => {
            foreach (string name in new[] { SlapBus, PhoneBus, ShoreBus, VisitorBus, FlockBus, WoodlandBus, LakeBus })
            {
                int index = AudioServer.GetBusIndex(name);
                if (index > 0) AudioServer.RemoveBus(index);
            }
        };
        for (int i = 0; i < shots.Length; i++)
            shots[i] = new Shot(Player(bank));
        line = LoopAt(bank, "spool");
        reel = LoopAt(bank, "reel");
        bearing = LoopAt(bank, "bearing");
        wash = LoopAt(bank, "wash");
        submerged = LoopAt(bank, "wash");
        engines["Utility"] = (LoopAt(bank, "twoStroke"), 1.12f, .21f);
        engines["Bass"] = (LoopAt(bank, "electric"), 1.25f, .077f);
        engines["Dual"] = (LoopAt(bank, "outboard"), 1.43f, .28f);
        engines["Pontoon"] = (LoopAt(bank, "motor"), .83f, .16f);
        AddPanner(SlapBus, slapPan);
        slap = new Shot(Player(bank, SlapBus));
        AddPanner(ShoreBus, shorePan);
        breeze = Bed(wind, .85);
        waterline = Bed(bankWater, .47, ShoreBus);
        hull = Bed(boatWater, .38);
        AddPanner(WoodlandBus, woodlandPan);
        AddPanner(FlockBus, flockPan);
        AddPanner(VisitorBus, visitorPan);
        AddPanner(PhoneBus, phonePan);
        phone = Player(Bells(), PhoneBus);
        woodland = new Shot(Player(bank, WoodlandBus));
        flock = new Shot(Player(bank, FlockBus));
        visitorMotor = LoopAt(bank, "motor", VisitorBus);
        visitorOutboard = LoopAt(bank, "outboard", VisitorBus);
        ready = true;
    }

    private static void AddPanner(string name, AudioEffectPanner effect)
    {
        int bus = AudioServer.BusCount;
        AudioServer.AddBus();
        AudioServer.SetBusName(bus, name);
        AudioServer.SetBusSend(bus, LakeBus);
        AudioServer.AddBusEffect(bus, effect);
    }

    private AudioStreamPlayer Player(AudioStream stream, string bus = LakeBus)
    {
        var player = new AudioStreamPlayer
        {
            Stream = stream, Bus = bus,
            PlaybackType = AudioServer.PlaybackType.Stream
        };
        parent.AddChild(player);
        return player;
    }

    private Loop Bed(AudioStreamOggVorbis stream, double fade, string bus = LakeBus)
    {
        stream.Loop = true;
        return new Loop(Player(stream, bus), 0, fade);
    }

    private Loop LoopAt(AudioStreamMP3 bank, string name, string bus = LakeBus)
    {
        var stream = (AudioStreamMP3)bank.Duplicate();
        var bounds = clips[name];
        stream.Loop = true;
        stream.LoopOffset = bounds[0];
        // Godot uses the beat count to set an absolute MP3 loop endpoint.
        stream.BeatCount = 1;
        stream.Bpm = 60 / (double)bounds[1];
        return new Loop(Player(stream, bus), bounds[0]);
    }

    private float Between(float min, float max) => min + random.NextSingle() * (max - min);

    private string Variant(string name, int count, ref int previous)
    {
        int index = random.Next(count);
        if (index == previous)
            index = (index + 1) % count;
        previous = index;
        return name + index;
    }

    private void Play(string name, float volume, float pitch)
    {
        var shot = shots[nextShot];
        nextShot = (nextShot + 1) % shots.Length;
        Play(shot, name, volume, pitch);
    }

    private void Play(Shot shot, string name, float volume, float pitch)
    {
        var bounds = clips[name];
        shot.Player.Stop();
        shot.End = bounds[1];
        shot.Gain = volume;
        shot.Fading = false;
        shot.Player.VolumeDb = Mathf.LinearToDb(volume);
        shot.Player.PitchScale = pitch;
        shot.Player.Play(bounds[0]);
    }

    public void Slap(float pan)
    {
        if (!ready || !Audible) return;
        slapPan.Pan = pan;
        Play(slap, "splash3", .61f, .64f);
    }

    public void SwimCue(string cue)
    {
        if (!Audible) return;
        if (cue is "pull" or "kick")
        {
            bool pull = cue == "pull";
            Play(Variant("pull", 4, ref lastPull), pull ? .21f : .13f, Between(.78f, .99f) * (pull ? 1 : .8f));
            if (!underwater) Play(Variant("splash", 4, ref lastSplash), pull ? .16f : .23f, Between(.86f, 1.19f));
        }
        else if (cue == "wade") Play(Variant("splash", 4, ref lastSplash), .12f, Between(1, 1.2f));
        else
        {
            Play(Variant("splash", 4, ref lastSplash), cue == "entry" ? .54f : .46f, cue == "surface" ? 1.04f : .72f);
            if (cue != "entry") Play("plop", .22f, .68f);
        }
    }

    // Two bursts of alternating bell strikes. Route through the same
    // submerged low-pass as the rest of the lake.
    private static AudioStreamWav Bells()
    {
        const int rate = 22050;
        var pcm = new byte[rate * 3];
        for (int i = 0; i < pcm.Length / 2; i++)
        {
            double t = (double)i / rate;
            double sample = 0;
            for (int j = 0; j < 12; j++)
            {
                double age = t - j * .061 - (j >= 6 ? .23 : 0);
                if (age < 0) break;
                double phase = Math.Tau * (j % 2 == 0 ? 667 : 838) * age;
                sample += Math.Exp(-10 * age) * (1 - Math.Exp(-900 * age)) *
                    (Math.Sin(phase) + .4 * Math.Sin(2.63 * phase));
            }
            System.Buffers.Binary.BinaryPrimitives.WriteInt16LittleEndian(pcm.AsSpan(2 * i),
                (short)(sample * 9600));
        }
        return new AudioStreamWav { Format = AudioStreamWav.FormatEnum.Format16Bits, MixRate = rate, Data = pcm };
    }

    public void Submerged(bool wet, float dt, Walker player, Vector3 right)
    {
        if (wet != underwater) SwimCue(wet ? "dive" : "surface");
        underwater = wet;
        bool ring = dt > 0 && player.Finds.TryRing(player, wet, phoneRandom);
        if (!Audible) return;
        if (phone.Playing && (!wet || player.Swim.Depth == 0 || player.Swim.Rising)) phone.Stop();
        else if (ring || phone.Playing)
        {
            var booth = player.Finds.Booth;
            var offset = new Vector3((float)(booth.X - player.X), 0, (float)(booth.Z - player.Z));
            phonePan.Pan = .82f * offset.Dot(right) / Math.Max(1, offset.Length());
            phone.VolumeDb = -6 - 1.6f * offset.Length();
            if (ring) phone.Play();
        }
        filter.CutoffHz = Mathf.Lerp(filter.CutoffHz, wet ? 830 : 20500, 1 - Mathf.Exp(-14 * dt));
        Mix(submerged, wet ? .13f : 0, .51f, dt);
    }

    public void Step(bool board, float speed)
    {
        if (!Audible)
            return;

        float run = Mathf.Clamp((speed - 2.65f) / 1.55f, 0, 1);
        float sprint = Mathf.Clamp((speed - 4.2f) / 2.4f, 0, 1);
        float volume = (0.17f + 0.05f * run + 0.04f * sprint) * Between(0.88f, 1.07f);
        float pitch = Between(0.92f, 1.08f) + 0.05f * run + 0.08f * sprint;
        string clip = board ? Variant("board", 6, ref lastBoard) : Variant("soil", 4, ref lastSoil);
        Play(clip, volume, pitch);
    }

    public void Cue(string name)
    {
        if (!Audible)
            return;

        switch (name)
        {
            case "cast":
                Play("flick", 0.21f, Between(0.94f, 1.1f));
                Play("click", 0.095f, 1.1f);
                break;
            case "hook":
            case "snap":
                Play("click", .25f, name == "snap" ? 1.68f : .87f);
                Play("flick", .17f, 1.12f);
                break;
            case "bite":
            case "splash":
                float reach = 1 / (1 + (float)previousRange / 65);
                Play("plop", reach * 0.24f, Between(0.88f, 1.1f));
                Play(Variant("splash", 4, ref lastSplash), reach * (name == "bite" ? .46f : .29f), (name == "bite" ? 1.05f : 1.48f) * Between(0.92f, 1.07f));
                break;
            case "return":
                Play("click", 0.09f, 0.84f);
                break;
        }
    }

    public void Boat(float dt, Rowing row)
    {
        // Hysteresis gives one pull and one drip per immersion, even if
        // the blade skims the surface. Continue tracking while muted.
        for (int i = 0; i < 2; i++)
        {
            float pressure = row.Wash[i].Z;
            if (!immersed[i] && pressure > .19f)
            {
                immersed[i] = true;
                if (Audible)
                {
                    Play(Variant("pull", 4, ref lastPull), .21f, Between(.91f, 1.11f));
                    Play(Variant("splash", 4, ref lastSplash), .13f, 1.3f);
                }
            }
            else if (immersed[i] && pressure < .04f)
            {
                immersed[i] = false;
                if (Audible) Play(Variant("drip", 3, ref lastDrip), .13f, Between(1, 1.25f));
            }
        }
        if (!row.Boat.Aboard) nextLap = .6f;
        if (!Audible) return;
        float speed = (float)row.Boat.Speed;
        string kind = row.Boat.Spec.Kind;
        float load = Math.Min(1, speed / (float)row.Boat.Spec.Boost);
        bool running = row.Boat.Aboard && row.Boat.Travel != 0 && (kind != "Utility" || row.Boat.Boost);
        foreach (var (type, voice) in engines)
            Mix(voice.Engine, running && type == kind ? voice.Gain * (.56f + .44f * load) : 0,
                voice.Pitch * (.55f + .45f * load), dt);
        float waterGain = running && kind == "Utility" ? .68f : 1;
        Mix(wash, speed > .12f ? waterGain * (.066f + .16f * load) : 0, .78f + .55f * load, dt);
        if (row.Boat.Aboard && (nextLap -= dt) <= 0)
        {
            float rush = Math.Min(1, speed / 6);
            float pitch = HullPitch(kind);
            Play(Variant("lap", 2, ref lastLap), waterGain * (.032f + .118f * rush), pitch * Between(.83f, 1.13f));
            nextLap = Between(1.3f, 3.4f) / (.55f + rush + Math.Min(speed, 2) * .675f);
        }
    }

    private static float HullPitch(string kind) => kind switch
    {
        "Canoe" => 1.09f, "Kayak" => 1.2f, "Utility" => 1.04f, "Bass" => .87f,
        "Dual" => .76f, "Pontoon" => .72f, _ => .91f
    };

    public void Environment(float dt, Lake lake, double altitude, WeatherState weather,
        Vector3 listener, Vector3 right, Rowboat boat, Vector3? goose, BoatVisitor? visitor)
    {
        if (!Audible) return;
        bool aboard = boat.Aboard;
        ambience.Update(dt, lake, listener.X, listener.Z, weather.Wind, aboard, boat.Speed, underwater);
        shorePan.Pan = Mathf.Lerp(shorePan.Pan, ambience.Pan(right.X, right.Z), 1 - Mathf.Exp(-5 * dt));
        Mix(breeze, ambience.Breeze, .88f + .008f * (float)Math.Clamp(weather.Wind, 0, 18), dt);
        Mix(waterline, ambience.Shore, .89f, dt);
        Mix(hull, ambience.Hull, HullPitch(boat.Spec.Kind), dt);

        float Pan(Vector3 point)
        {
            var offset = new Vector3(point.X - listener.X, 0, point.Z - listener.Z);
            return .78f * offset.Dot(right) / Math.Max(1, offset.Length());
        }
        float Distance(Vector3 point) => new Vector3(point.X - listener.X, point.Y, point.Z - listener.Z).Length();

        float range = goose is Vector3 bird ? Distance(bird) : float.PositiveInfinity;
        sinceCall += dt;
        if (range < 42 && sinceCall > 4) nextCall = Math.Min(nextCall, 1);
        if (range > 220)
        {
            flock.Fading = true;
            nextCall = 3;
        }
        else if ((nextCall -= dt) <= 0 && goose is Vector3 caller)
        {
            float ratio = range / 76;
            float near = 1 / (1 + ratio * ratio);
            flockPan.Pan = Pan(caller);
            Play(flock, Variant("flock", 4, ref lastFlock), .14f * near, Between(.93f, 1.05f));
            sinceCall = 0;
            nextCall = Between(5, 12) + 13 * (1 - near);
        }

        if (aboard || altitude < -.035 || weather.Rain || weather.Snow ||
            lake.Height(listener.X, listener.Z) <= .65 || lake.OnDock(listener.X, listener.Z) ||
            Shore.Clearing(listener.X, listener.Z) || !(lake.Forest(listener.X, listener.Z) > .34))
        {
            woodland.Fading = true;
            nextSong = 1.2f;
        }
        else if ((nextSong -= dt) <= 0)
        {
            string phrase = random.NextSingle() < .36f ? "chickadee" : Variant("robin", 3, ref lastRobin);
            woodlandPan.Pan = Between(-.8f, .8f);
            Play(woodland, phrase, Between(.063f, .09f), Between(.96f, 1.045f));
            nextSong = Between(6, 16);
        }

        float gain = 0;
        bool cruiser = visitor?.Kind == VisitorCraft.Cruiser;
        if (visitor is BoatVisitor { Kind: VisitorCraft.Angler or VisitorCraft.Cruiser } craft)
        {
            var point = new Vector3((float)craft.Pose.X, (float)craft.Pose.Y, (float)craft.Pose.Z);
            float near = Math.Max(0, 1 - Distance(point) / 125);
            gain = .085f * near * near;
            visitorPan.Pan = Pan(point);
        }
        Mix(visitorMotor, cruiser ? 0 : gain, .61f, dt);
        Mix(visitorOutboard, cruiser ? gain : 0, .86f, dt);
        Retire(woodland, dt);
        Retire(flock, dt);
        Retire(slap, dt);
    }

    private static void Retire(Shot shot, double dt)
    {
        if (!shot.Player.Playing) return;
        if (shot.Fading)
        {
            shot.Gain *= (float)Math.Exp(-dt / .056);
            shot.Player.VolumeDb = Mathf.LinearToDb(Math.Max(.0001f, shot.Gain));
        }
        if (shot.Player.GetPlaybackPosition() >= shot.End || shot.Gain < .001f)
            shot.Player.Stop();
    }

    public void Frame(double dt, Casting cast)
    {
        float speed = dt > 0 ? (float)Math.Max(0, (previousRange - cast.Range) / dt) : 0;
        previousRange = cast.Range;
        if (!Audible)
            return;

        // Stop each one-shot at the end of its clip, within the bank's guard silence.
        foreach (var shot in shots) Retire(shot, dt);

        bool flight = cast.State == CastState.Flight;
        float unwind = flight ? (float)(1 - cast.Progress) : 0;
        Mix(line, flight ? 0.027f + 0.042f * unwind : 0, 0.63f + 0.54f * unwind, dt);
        float rate = 0.64f + 0.66f * Mathf.Clamp(speed / 4, 0, 1);
        bool winding = cast.InWater && cast.Reel;
        Mix(reel, winding ? 0.19f : 0, rate, dt);
        Mix(bearing, winding ? 0.067f : 0, rate * 0.94f, dt);
    }

    private static void Mix(Loop loop, float volume, float pitch, double dt)
    {
        if (!loop.Player.Playing)
        {
            if (volume == 0)
                return;

            loop.Player.VolumeDb = -80;
            loop.Player.PitchScale = pitch;
            loop.Player.Play(loop.Start);
        }

        double response = loop.Fade > 0 ? loop.Fade : volume > 0 ? .04 : .023;
        loop.Gain = Mathf.Lerp(loop.Gain, volume, 1 - (float)Math.Exp(-dt / response));
        if (volume > 0)
            loop.Player.PitchScale = Mathf.Lerp(loop.Player.PitchScale, pitch, 1 - (float)Math.Exp(-dt / 0.06));

        loop.Player.VolumeDb = Mathf.LinearToDb(Math.Max(0.0001f, loop.Gain));
        if (volume == 0 && loop.Gain < 0.001f)
            Stop(loop);
    }

    private static void Stop(Loop loop)
    {
        loop.Player.Stop();
        loop.Gain = 0;
    }

    public void Silence()
    {
        if (!ready)
            return;

        foreach (var shot in shots)
            shot.Player.Stop();
        Stop(line);
        Stop(reel);
        Stop(bearing);
        Stop(wash);
        Stop(submerged);
        Stop(breeze);
        Stop(waterline);
        Stop(hull);
        Stop(visitorMotor);
        Stop(visitorOutboard);
        woodland.Player.Stop();
        flock.Player.Stop();
        slap.Player.Stop();
        phone.Stop();
        foreach (var voice in engines.Values) Stop(voice.Engine);
    }
}
