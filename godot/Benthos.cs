using Godot;
using System;
using System.Collections.Generic;
using static Godot.Mathf;

// Seed each 8 m square independently. Adjacent squares stay fixed as the
// camera crosses a seam. The surveyed floor and fishing habitat are read-only.
public sealed class Benthos
{
    private const int Reach = 4, Side = 20, Nodes = 5;
    private const float Tile = 8, Far = 30;
    // Knee-high carpets hand over sooner than the tall plants and vanish into the haze first.
    private static (float Near, float Far) Range(bool carpet) => carpet ? (6, 22) : (9.5f, Far);
    // Clumps per 40 cm cell in a full stand. A lily's rhizome serves several square metres.
    private static readonly float[] Crowd = [1, 1, .85f, .8f, 1, .55f, .85f, .62f, .85f, .7f, .1f, .085f];

    private readonly Node3D root = new() { Name = "Lakebed" };
    private readonly Dictionary<Vector2I, Node3D> patches = new();
    private readonly Lake lake;
    private readonly Discoveries sites;
    private readonly Flora flora;
    private readonly Mesh[] stones;
    private readonly Mesh log, shell, leaf;
    private readonly Dictionary<(int Plant, int Variant, bool Tall, bool Far), Mesh> clumps = new();
    private readonly ShaderMaterial[] plants = new ShaderMaterial[Flora.Count];
    private Vector2I center;
    private int season;

    public Benthos(Node3D scene, Lake lake, Discoveries sites, Flora flora)
    {
        this.lake = lake;
        this.sites = sites;
        this.flora = flora;
        scene.AddChild(root);
        var shader = GD.Load<Shader>("res://Weeds.gdshader");
        for (int i = 0; i < plants.Length; i++) plants[i] = Finish((Plant)i, shader);
        var rock = new ShaderMaterial { Shader = GD.Load<Shader>("res://Stone.gdshader") };
        rock.SetShaderParameter("grain", GD.Load<Texture2D>("res://data/lichen_rock.webp"));
        var bark = new ShaderMaterial { Shader = rock.Shader };
        bark.SetShaderParameter("grain", GD.Load<Texture2D>("res://data/bark_brown_02.webp"));
        bark.SetShaderParameter("wood", true);
        stones = [Debris.Stone(3, rock), Debris.Stone(11, rock), Debris.Stone(29, rock)];
        log = Debris.Log(bark);
        var matte = new StandardMaterial3D { VertexColorUseAsAlbedo = true, VertexColorIsSrgb = true, Roughness = .8f,
            CullMode = BaseMaterial3D.CullModeEnum.Disabled };
        shell = Debris.Shell(matte);
        leaf = Debris.Leaf(matte);
        // Build every clump once at startup, away from the first dive.
        for (int i = 0; i < Flora.Count; i++)
        for (int variant = 0; variant < 3; variant++)
        for (int tall = 0; tall < 2; tall++)
        {
            Clump(i, variant, tall == 1, false);
            if (variant == 0) Clump(i, 0, tall == 1, true);
        }
    }

    private static ShaderMaterial Finish(Plant plant, Shader shader)
    {
        // Young, mature and dying leaves, then the stem. Kept in the muted range of a hard-water lake.
        var (pattern, young, mature, old, stem, bloom, whorls, teeth, sway, gloss) = plant switch
        {
            Plant.Muskgrass => (0, "7f8440", "59622f", "7a7350", "5d6236", "c97b36", 7f, 0f, .16f, 0f),
            Plant.Stonewort => (0, "5f8f3c", "33602c", "4c4f2a", "3f6a31", "b06a30", 5f, 0f, .2f, .35f),
            Plant.FernPondweed => (1, "6b7434", "443f22", "4d3220", "5a4026", "7a5a34", 12f, 27f, .3f, .2f),
            Plant.Naiad => (0, "8fae48", "5f8232", "75623a", "7d8644", "9a9a54", 12f, 0f, .5f, .15f),
            Plant.Eelgrass => (2, "7a9440", "4a682c", "6f5f33", "77854a", "b9c07a", 0f, 0f, 1.15f, .55f),
            Plant.LargeLeaf => (3, "a98f3c", "6c6428", "62381d", "7c5a34", "8f8c50", 0f, 0f, .85f, .55f),
            Plant.Milfoil => (1, "a3834e", "4c6236", "66512f", "96523c", "b0584a", 34f, 9f, 1f, .05f),
            Plant.Coontail => (0, "5e8b3a", "2f5a2b", "4d4a29", "4a5e31", "7c8a4c", 26f, 0f, .9f, .1f),
            Plant.Waterweed => (0, "6c9440", "3a622c", "565a30", "6d8248", "d8d4d4", 20f, 0f, .7f, .4f),
            Plant.CurlyLeaf => (5, "8a8a38", "655c26", "6f4226", "8a5a3a", "9a7a4a", 0f, 0f, .9f, .5f),
            Plant.WaterLily => (4, "7ba144", "4c7e33", "8a6a2c", "641f3c", "fbf4ee", 0f, 0f, .35f, .4f),
            _ => (4, "8cae46", "5c8a34", "8d7430", "6d7f3c", "eebf22", 0f, 0f, .35f, .45f),
        };
        var finish = new ShaderMaterial { Shader = shader };
        void Tint(string name, string color) => finish.SetShaderParameter(name, new Color(color));
        finish.SetShaderParameter("pattern", pattern);
        Tint("young", young);
        Tint("mature", mature);
        Tint("old", old);
        Tint("stem_tint", stem);
        Tint("bloom_tint", bloom);
        finish.SetShaderParameter("whorls", whorls);
        finish.SetShaderParameter("teeth", teeth);
        finish.SetShaderParameter("sweep", plant == Plant.FernPondweed ? 3.6f : 1.6f);
        finish.SetShaderParameter("sway", sway);
        finish.SetShaderParameter("gloss", gloss);
        return finish;
    }

    private Mesh Clump(int plant, int variant, bool tall, bool far)
    {
        if (clumps.TryGetValue((plant, variant, tall, far), out var mesh)) return mesh;
        var built = PlantMesh.Build((Plant)plant, variant, tall, far);
        built.SurfaceSetMaterial(0, plants[plant]);
        return clumps[(plant, variant, tall, far)] = built;
    }

    internal void Press(Vector3 contact)
    {
        foreach (var plant in plants) plant.SetShaderParameter("snapper", contact);
    }

    internal void Part(Vector4 swimmer)
    {
        foreach (var plant in plants) plant.SetShaderParameter("swimmer", swimmer);
    }

    // Lay the bed out of sight while Lincoln swims at the surface, so a dive starts on finished ground.
    public void Update(Vector3 eye, bool submerged, bool swimming, int month)
    {
        root.Visible = submerged;
        if (!submerged && !swimming) return;
        if (month != season)
        {
            foreach (var patch in patches.Values) patch.QueueFree();
            patches.Clear();
            season = month;
            // Lilies and wild celery bloom from June into early September.
            float bloom = month switch { 6 => .55f, 7 => 1, 8 => .8f, 9 => .3f, _ => 0 };
            foreach (var plant in plants) plant.SetShaderParameter("bloom", bloom);
        }
        var next = new Vector2I(FloorToInt(eye.X / Tile), FloorToInt(eye.Z / Tile));
        bool complete = next == center && patches.Count == (2 * Reach + 1) * (2 * Reach + 1);
        if (complete) return;
        center = next;
        foreach (var key in new List<Vector2I>(patches.Keys))
        {
            var delta = key - center;
            if (Max(Abs(delta.X), Abs(delta.Y)) <= Reach) continue;
            patches[key].QueueFree();
            patches.Remove(key);
        }
        // Lay the ground around the diver at once. The haze hides the outer
        // rings, so add those over the following frames.
        int spare = 2;
        for (int ring = 0; ring <= Reach; ring++)
        for (int z = -ring; z <= ring; z++)
        for (int x = -ring; x <= ring; x++)
        {
            if (Max(Abs(x), Abs(z)) != ring) continue;
            var key = center + new Vector2I(x, z);
            if (patches.ContainsKey(key) || ((ring > 1 || !submerged) && spare-- <= 0)) continue;
            patches.Add(key, Build(key));
        }
    }

    private float Floor(float x, float z) =>
        (float)(Lake.InPatch(x, z) ? Lake.TriangleHeight(x, z, .5, lake.Grade) : lake.Grade(x, z));

    private readonly record struct Item(Transform3D Pose, Color Custom);

    private Node3D Build(Vector2I key)
    {
        var tile = new Node3D();
        root.AddChild(tile);
        var rng = new Random(unchecked(key.X * 73856093 ^ key.Y * 19349663));
        float Rand() => rng.NextSingle();
        // Sample the habitat every 2 m and interpolate. Neighbouring tiles share their edge samples.
        var bottom = new Bottom[Nodes * Nodes];
        var cover = new double[Nodes * Nodes * Flora.Count];
        var litter = new float[Nodes * Nodes];
        bool wet = false;
        for (int i = 0; i < bottom.Length; i++)
        {
            double x = (key.X + i % Nodes / (Nodes - 1d)) * Tile, z = (key.Y + i / Nodes / (Nodes - 1d)) * Tile;
            bottom[i] = flora.Bed(x, z);
            wet |= bottom[i].Depth > 0;
            flora.Cover(x, z, season, bottom[i], cover.AsSpan(i * Flora.Count, Flora.Count));
            litter[i] = (float)flora.Litter(x, z, bottom[i], season);
        }
        if (!wet) return tile;
        var items = new Dictionary<Mesh, List<Item>>();
        void Add(Mesh mesh, Basis axes, Vector3 point, Color custom)
        {
            if (!items.TryGetValue(mesh, out var batch)) items[mesh] = batch = new();
            batch.Add(new(new(axes, point), custom));
        }
        // Lean each piece onto the slope it rests on.
        Basis Rest(Vector3 p, float turn)
        {
            var up = new Vector3(Floor(p.X - .3f, p.Z) - Floor(p.X + .3f, p.Z), .6f, Floor(p.X, p.Z - .3f) - Floor(p.X, p.Z + .3f)).Normalized();
            return new Basis(new Quaternion(Vector3.Up, up)) * new Basis(Vector3.Up, turn);
        }
        (int A, int B, int C, int D, float U, float V) Cell(float u, float v)
        {
            float a = u * (Nodes - 1), b = v * (Nodes - 1);
            int i = Min((int)a, Nodes - 2), j = Min((int)b, Nodes - 2), n = j * Nodes + i;
            return (n, n + 1, n + Nodes, n + Nodes + 1, a - i, b - j);
        }

        float lowest = 0;
        for (int row = 0; row < Side; row++)
        for (int col = 0; col < Side; col++)
        {
            float u = (col + Rand()) / Side, v = (row + Rand()) / Side;
            float pick = Rand(), size = Rand(), turn = Rand() * Tau, seed = Rand(), age = Rand();
            var c = Cell(u, v);
            float Mix(double a, double b, double d, double e) =>
                Lerp(Lerp((float)a, (float)b, c.U), Lerp((float)d, (float)e, c.U), c.V);
            int species = -1;
            for (int s = 0; s < Flora.Count && pick >= 0; s++)
            {
                pick -= Crowd[s] * Mix(cover[c.A * Flora.Count + s], cover[c.B * Flora.Count + s],
                    cover[c.C * Flora.Count + s], cover[c.D * Flora.Count + s]);
                if (pick < 0) species = s;
            }
            if (species < 0) continue;
            float x = (key.X + u) * Tile, z = (key.Y + v) * Tile, y = Floor(x, z);
            if (y > -.15f || sites.Occupied(x, z, .22) || (lake.OnDock(x, z) && seed < .8f)) continue;
            lowest = Min(lowest, y);
            var plant = Flora.Species[species];
            float growth = (float)plant.Growth[season - 1], height = Stature(plant, -y, growth, size);
            if (height < .04f) continue;
            float girth = Lerp(.78f, 1.28f, age) * Lerp(.72f, 1, growth);
            float marl = Mix(bottom[c.A].Muck, bottom[c.B].Muck, bottom[c.C].Muck, bottom[c.D].Muck);
            float crust = (plant.Id == Plant.Muskgrass ? .95f : .5f) * (1 - .75f * marl) * Lerp(.6f, 1.2f, seed);
            var custom = new Color(height, seed, Clamp((float)plant.Senescence[season - 1] + .3f * (age - .5f), 0, 1), crust);
            Add(Clump(species, (int)(seed * 2.999f), height > (plant.Id == Plant.Waterweed ? .6f : 1.15f), false),
                new Basis(Vector3.Up, turn) * Basis.FromScale(Vector3.One * girth), new(x, y, z), custom);
        }

        for (int i = 0; i < 150; i++)
        {
            float u = Rand(), v = Rand(), chance = Rand(), size = Rand(), turn = Rand() * Tau, hue = Rand();
            float x = (key.X + u) * Tile, z = (key.Y + v) * Tile, y = Floor(x, z);
            if (y > -.12f) continue;
            var c = Cell(u, v);
            var bed = bottom[c.V < .5f ? (c.U < .5f ? c.A : c.B) : (c.U < .5f ? c.C : c.D)];
            float leaves = litter[c.V < .5f ? (c.U < .5f ? c.A : c.B) : (c.U < .5f ? c.C : c.D)];
            float rock = (float)bed.Rock, muck = (float)bed.Muck;
            var point = new Vector3(x, y, z);
            lowest = Min(lowest, y);
            if (i < 84)
            {
                // Cobble bars on the washed margin, a few erratics everywhere else.
                if (chance > .07f + 1.05f * rock - .04f * muck) continue;
                float r = .026f + (.1f + .19f * rock) * Pow(size, 3) + (i < 3 ? (.18f + .5f * rock) * size : 0);
                if (sites.Occupied(x, z, r)) continue;
                float sunk = r * (.12f + .22f * muck);
                Add(stones[i % 3], Rest(point, turn) * Basis.FromScale(new(r, r * (.5f + .34f * hue), r * (.72f + .3f * chance))),
                    point - Vector3.Up * sunk, new(hue, muck, r, 0));
            }
            else if (i < 88)
            {
                float length = .5f + 2.6f * size * size;
                if (chance > .1f + .8f * leaves || sites.Occupied(x, z, length)) continue;
                var end = point + new Vector3(Cos(turn), 0, Sin(turn)) * length;
                end.Y = Floor(end.X, end.Z);
                if (end.Y > -.1f) continue;
                var delta = end - point;
                float girth = length * (.028f + .022f * hue);
                Add(log, new Basis(new Quaternion(Vector3.Up, delta.Normalized())) *
                    Basis.FromScale(new(girth, delta.Length(), girth)), (point + end) / 2 + Vector3.Up * girth * .35f, new(hue, muck, girth, 0));
            }
            else if (i < 98)
            {
                // Empty mussel and snail shells wash onto firm marl and sand.
                if (chance > .55f * (1 - muck) || y < -5 || sites.Occupied(x, z, .06)) continue;
                float r = Lerp(.022f, .052f, size);
                Add(shell, Rest(point, turn) * new Basis(Vector3.Right, hue > .5f ? Pi : 0) * Basis.FromScale(new(r, r, r)),
                    point + Vector3.Up * (hue > .5f ? r * .34f : .002f), new Color("cfc6b2").Lerp(new("8d8266"), size));
            }
            else
            {
                if (chance > leaves * 1.1f || sites.Occupied(x, z, .06)) continue;
                float r = Lerp(.035f, .068f, size);
                // Fresh leaves keep their fall colour until the water leaches it.
                var fresh = new Color("a8772c").Lerp(new("7d3322"), hue);
                Add(leaf, Rest(point, turn) * new Basis(Vector3.Right, .5f * (size - .5f)) * Basis.FromScale(Vector3.One * r),
                    point + Vector3.Up * .009f, new Color("4a3520").Lerp(new("2b2015"), hue).Lerp(fresh, season is 10 or 11 ? .75f : 0));
            }
        }

        var bounds = new Aabb(new(key.X * Tile - .8f, lowest - .4f, key.Y * Tile - .8f), new(Tile + 1.6f, .4f - lowest, Tile + 1.6f));
        var sparse = new Dictionary<Mesh, List<Item>>();
        foreach (var (mesh, list) in items)
        {
            int species = Species(mesh);
            bool grown = species >= 0;
            tile.AddChild(Batch(mesh, list, bounds, 0, grown ? Range(Flora.Species[species].Carpet).Near : Far));
            if (!grown) continue;
            foreach (var id in clumps)
            {
                if (id.Value != mesh) continue;
                var simple = Clump(id.Key.Plant, 0, id.Key.Tall, true);
                if (!sparse.TryGetValue(simple, out var all)) sparse[simple] = all = new();
                all.AddRange(list);
                break;
            }
        }
        foreach (var (mesh, list) in sparse)
        {
            bool carpet = Flora.Species[Species(mesh)].Carpet;
            var (near, far) = Range(carpet);
            tile.AddChild(Batch(mesh, list, bounds, near, far));
            // The simple clumps also cast the soft shade beneath the detailed ones.
            if (!carpet) tile.AddChild(Shade(mesh, list, bounds, near));
        }
        return tile;
    }

    private int Species(Mesh mesh) => mesh.SurfaceGetMaterial(0) is ShaderMaterial material ? Array.IndexOf(plants, material) : -1;

    private static MultiMeshInstance3D Shade(Mesh mesh, List<Item> list, Aabb bounds, float end)
    {
        var shade = Batch(mesh, list, bounds, 0, end);
        shade.CastShadow = GeometryInstance3D.ShadowCastingSetting.ShadowsOnly;
        return shade;
    }

    // One of every kind of draw on the bed, for LakeView to prepare before the first dive.
    internal Node3D Samples()
    {
        var set = new Node3D();
        var box = new Aabb(-Vector3.One, Vector3.One * 2);
        List<Item> one = [new(new(Basis.Identity, new(0, -.8f, 0)), new Color(.6f, .5f, .2f, .3f))];
        foreach (var mesh in (Mesh[])[stones[0], log, shell, leaf, Clump(0, 0, false, false), Clump(0, 0, false, true)])
            set.AddChild(Batch(mesh, one, box, 0, Far));
        set.AddChild(Shade(Clump(0, 0, false, true), one, box, Far));
        return set;
    }

    // Canopy species reach for the light. Lily stalks match the depth, with some slack.
    private static float Stature(PlantHabit plant, float depth, float growth, float size)
    {
        if (plant.Id is Plant.WaterLily or Plant.SpatterDock)
            return depth > plant.Tallest ? 0 : depth * Lerp(.35f, 1, Clamp(growth * 1.15f, 0, 1)) + (growth > .85f ? .06f + .22f * size : 0);
        float usual = (float)plant.Usual, tallest = (float)plant.Tallest;
        if (plant.Carpet) return Min(tallest, usual * Lerp(.55f, 1.55f, size)) * Lerp(.7f, 1, growth);
        float reach = Lerp(usual, Max(usual, depth * .82f), .62f);
        return Min(tallest, reach * Lerp(.5f, 1.32f, Pow(size, .8f))) * Pow(growth, .8f);
    }

    private static MultiMeshInstance3D Batch(Mesh mesh, List<Item> list, Aabb bounds, float begin, float end)
    {
        var batch = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
            UseCustomData = mesh.SurfaceGetMaterial(0) is ShaderMaterial, UseColors = mesh.SurfaceGetMaterial(0) is not ShaderMaterial,
            Mesh = mesh, InstanceCount = list.Count };
        for (int i = 0; i < list.Count; i++)
        {
            batch.SetInstanceTransform(i, list[i].Pose);
            if (batch.UseCustomData) batch.SetInstanceCustomData(i, list[i].Custom);
            else batch.SetInstanceColor(i, list[i].Custom);
        }
        // The shader changes plant heights, so state the bounds instead of using the mesh's.
        return new MultiMeshInstance3D { Multimesh = batch, Layers = 2, CustomAabb = bounds,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            VisibilityRangeBegin = begin, VisibilityRangeEnd = end };
    }
}
