using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

// The mirror and main view share horizontal distance. Keep an extra ring
// resident beyond the fade, including on the first frame after a jump.
public sealed class Grove(Lake lake, Shore paint)
{
    private readonly record struct Tree(Vector3 Base, int Variety, float Height, float Span, float Angle, Color Tint);
    private readonly Dictionary<Vector2I, List<Tree>> trees = new();
    private readonly Dictionary<Vector2I, (List<Herb> Herbs, List<Shore.ClusterMember> Edge)> patches = new();
    private readonly record struct Herb(int Kind, Vector3 Point, float Size, float Angle, Color Tint);
    private readonly Dictionary<(string, int), Batch> batches = new();
    private Vector2I last = new(int.MaxValue, 0);
    private int season;

    private sealed class Batch(MultiMesh target)
    {
        private float[] buffer = [];
        private int count;
        public void Put(Vector3 p, float angle, float w, float h, Color color, float dx = 0, float dz = 0)
        {
            int i = count++ * 16;
            if (i == buffer.Length) Array.Resize(ref buffer, Math.Max(256, buffer.Length * 2));
            float x = Cos(angle) * w, z = Sin(angle) * w;
            buffer[i] = x; buffer[i+1] = 0; buffer[i+2] = z; buffer[i+3] = p.X;
            buffer[i+4] = dx*x-dz*z; buffer[i+5] = h; buffer[i+6] = dx*z+dz*x; buffer[i+7] = p.Y;
            buffer[i+8] = -z; buffer[i+9] = 0; buffer[i+10] = x; buffer[i+11] = p.Z;
            buffer[i+12] = color.R; buffer[i+13] = color.G; buffer[i+14] = color.B; buffer[i+15] = 1;
        }

        public void Upload()
        {
            if (target.InstanceCount != buffer.Length / 16) target.InstanceCount = buffer.Length / 16;
            if (count > 0) target.Buffer = buffer;
            target.VisibleInstanceCount = count;
            count = 0;
        }
    }

    public void Register(string kind, int id, MultiMesh mesh) => batches.Add((kind, id), new Batch(mesh));

    private static Vector2I Cell(float x, float z, int width) => new(FloorToInt(x / width), FloorToInt(z / width));

    public void Plant(int id, float[] data)
    {
        for (int i = 0; i < data.Length; i += 16)
        {
            float x = data[i+3], z = data[i+11];
            if (Max(Abs(x), Abs(z)) > 1500) continue;
            var key = Cell(x, z, 32);
            if (!trees.TryGetValue(key, out var group)) trees[key] = group = [];
            float span = Sqrt(data[i]*data[i] + data[i+8]*data[i+8]) / (id < 3 ? .72f : 1.04f);
            group.Add(new Tree(new(x, data[i+7], z), id, data[i+5], span,
                Atan2(data[i+2], data[i+10]), new Color(data[i+12], data[i+13], data[i+14]) * 1.28f));
        }
    }

    private float Grade(float x, float z) => (float)lake.Grade(x, z);

    private void Grow(Tree t, bool winter)
    {
        int id = t.Variety;
        var p = t.Base;
        float radius = t.Span * (id < 3 ? .009f : .013f), r = 4 * radius;
        float dx = (Grade(p.X + r, p.Z) - Grade(p.X - r, p.Z)) / (2*r);
        float dz = (Grade(p.X, p.Z + r) - Grade(p.X, p.Z - r)) / (2*r);
        var foot = new Vector3(p.X, Grade(p.X, p.Z) - .29f, p.Z);
        float h = p.Y - foot.Y + t.Height * (id < 3 ? .21f : .26f) + .04f + radius * Sqrt(dx*dx + dz*dz);
        var tint = id == 4 ? new Color(1.4f, 1.29f, 1.19f) : new Color(.94f, .85f, .74f);
        batches[("stem", 0)].Put(foot, t.Angle, radius, h, tint, dx, dz);
        batches[("branch", id)].Put(p, t.Angle, t.Span, t.Height, tint);
        if (id < 3 || !winter) batches[("spray", id)].Put(p, t.Angle, t.Span, t.Height, t.Tint);
    }

    private List<Herb> Patch(Vector2I key, bool winter)
    {
        var list = new List<Herb>();
        var rng = new Random(unchecked(key.X * 73856093 ^ key.Y * 19349663));
        for (int i = 0; i < 215; i++)
        {
            float x = (key.X + rng.NextSingle())*8, z = (key.Y + rng.NextSingle())*8;
            float cover = .48f + .26f*Sin(x*1.19f+z*.43f) + .21f*Cos(z*.95f-x*.8f) + .22f*Sin(z*.61f+x*.36f);
            float chance = rng.NextSingle(), scale = rng.NextSingle(), angle = rng.NextSingle()*Tau, shade = rng.NextSingle();
            if (chance > cover || !paint.OpenGround(x, z) || lake.OnDock(x,z)) continue;
            float y = Grade(x, z);
            if (y < .035f) continue;
            bool lawn = Shore.Clearing(x,z);
            bool fern = !winter && !lawn && lake.Forest(x,z) > .18 && scale > .91f;
            bool bloom = season is >= 5 and <= 9 && cover > .69f && shade > .95f;
            int kind = fern ? 1 : bloom ? 2 : 0;
            float size = fern ? .18f + .31f*shade : lawn ? .046f + .069f*scale : (.05f+.24f*scale)*cover;
            var color = winter ? new Color("a9946b") : fern ? new Color("547838") :
                bloom ? new Color("fff2cd") : new Color(lawn ? "839349" : "718346");
            list.Add(new(kind, new(x,y-.014f,z), size, angle, color.SrgbToLinear() * (.63f + .58f*shade)));
        }
        return list;
    }

    public void Frame(Vector3 eye, int month)
    {
        var here = Cell(eye.X, eye.Z, 4);
        if (here == last && month == season) return;
        last = here;
        if (month != season) patches.Clear();
        season = month;
        bool winter = month is < 4 or >= 11;
        var center = Cell(eye.X, eye.Z, 32);
        for (int x = -3; x <= 3; x++)
        for (int z = -3; z <= 3; z++)
            if (trees.TryGetValue(center + new Vector2I(x,z), out var group))
                foreach (var t in group)
                    if ((new Vector2(eye.X - t.Base.X, eye.Z - t.Base.Z)).LengthSquared() < 69*69)
                        Grow(t, winter);
        center = Cell(eye.X, eye.Z, 8);
        foreach (var key in patches.Keys)
            if (Abs(key.X-center.X) > 4 || Abs(key.Y-center.Y) > 4) patches.Remove(key);
        for (int x = -4; x <= 4; x++)
        for (int z = -4; z <= 4; z++)
        {
            var key = center + new Vector2I(x,z);
            if (!patches.TryGetValue(key, out var patch))
                patches[key] = patch = (Patch(key, winter), Shore.Waterline(lake, key.X, key.Y));
            foreach (var a in patch.Herbs)
                batches[("herb", a.Kind)].Put(a.Point, a.Angle, a.Size * 1.65f, a.Size, a.Tint);
            foreach (var a in patch.Edge)
            {
                // Allow a full 4 m cell diagonal between buffer uploads.
                if (new Vector2(eye.X-a.X,eye.Z-a.Z).LengthSquared() > 36*36) continue;
                var tint = a.Rush ? (winter ? new Color("b79363") :
                    new Color("527346").Lerp(new Color("b3ae53"), a.Shade)) :
                    new Color("727578").Lerp(new Color("9a8067"), a.Shade);
                batches[(a.Rush ? "rush" : "cobble", 0)].Put(new(a.X,a.Y,a.Z), a.Angle, a.Width,
                    a.Height * (winter && a.Rush ? .7f : 1), tint.SrgbToLinear() * (.72f + .35f*a.Shade));
            }
        }
        foreach (var batch in batches.Values) batch.Upload();
    }
}
