using Godot;
using System.Collections.Generic;
using static Godot.Mathf;

public sealed class DiveWorld
{
    private readonly Walker player;
    private readonly WaterMaps maps;
    private readonly Benthos bed;
    private readonly List<(Node3D Find, MultiMeshInstance3D Trail, ShaderMaterial Material)> sites = new();
    private readonly Node3D lid;
    private readonly OmniLight3D treasure;
    private readonly MultiMeshInstance3D motes, breath;
    private readonly ShaderMaterial motesMaterial;
    private float progress;

    public DiveWorld(Node3D scene, Lake lake, Walker player, WaterMaps maps)
    {
        this.player = player;
        this.maps = maps;
        bed = new Benthos(scene, lake, player.Finds, maps);
        var library = GD.Load<PackedScene>("res://data/relics.glb").Instantiate<Node3D>();
        Prepare(library);
        var ship = (Node3D)library.GetNode<Node3D>("Wreck").Duplicate();
        var chest = (Node3D)library.GetNode<Node3D>("Treasure").Duplicate();
        lid = (Node3D)library.GetNode<Node3D>("Lid").Duplicate();
        ship.AddChild(chest);
        chest.Position = new(1.5f, 2.5f, -.8f);
        chest.Rotation = new(0, Pi / 2, 0);
        chest.AddChild(lid);
        lid.Position = new(0, .59f, -.42f);
        treasure = new OmniLight3D { Position = new(0, .84f, .27f), LightColor = new("ffd886"), OmniRange = 4 };
        chest.AddChild(treasure);
        foreach (var (name, x, y, z, angle) in player.Finds.Sites)
        {
            bool wreck = name == "Wreck", cave = name is "Grotto" or "Rootwood" or "Icefall";
            var item = wreck ? ship : (Node3D)library.GetNode<Node3D>(name).Duplicate();
            scene.AddChild(item);
            item.Visible = false;
            item.Position = new((float)x, (float)y, (float)z);
            if (wreck) item.Basis = Basis.FromEuler(new(.051f, 0, -.195f), EulerOrder.Xyz);
            else if (cave)
            {
                item.AddChild(new OmniLight3D { Position = new(0, 2.3f, 0), OmniRange = 5.5f, LightEnergy = .72f,
                    LightColor = new(name == "Rootwood" ? "d5ed92" : "89dfff") });
            }
            else
            {
                float pitch = (float)(lake.Height(x, z - 1) - lake.Height(x, z + 1)) / 2;
                float roll = (float)(lake.Height(x + 1, z) - lake.Height(x - 1, z)) / 2;
                item.Basis = new Basis(Vector3.Back, roll) * new Basis(Vector3.Right, pitch) * new Basis(Vector3.Up, (float)angle);
            }
            var trail = Particles(scene, 72, (float)-y - 1, out var material);
            material.SetShaderParameter("gold", wreck);
            trail.Position = item.Position + new Vector3(wreck ? 3.85f : 0, 1, cave ? 4.7f : 0);
            sites.Add((item, trail, material));
        }
        library.Free();
        motes = Particles(scene, 1800, 0, out motesMaterial);
        breath = Particles(scene, 12, 1, out _);
    }

    private static void Prepare(Node3D library)
    {
        var shader = GD.Load<Shader>("res://Relic.gdshader");
        var lichen = GD.Load<Texture2D>("res://data/lichen_rock.webp");
        var ash = GD.Load<Texture2D>("res://data/ash.webp");
        var finishes = new Dictionary<string, ShaderMaterial>();
        foreach (MeshInstance3D mesh in library.FindChildren("*", "MeshInstance3D", true, false))
        {
            mesh.Layers = 2;
            for (int i = 0; i < mesh.Mesh.GetSurfaceCount(); i++)
            {
                var source = (StandardMaterial3D)mesh.GetActiveMaterial(i);
                string name = source.ResourceName;
                if (name == "Prism" && mesh.Name == "IcefallBody") name = "Ice";
                if (name is "AutoGlass" or "Glazing" or "CabinGlass") continue;
                if (!finishes.TryGetValue(name, out var finish))
                {
                    finish = new ShaderMaterial { Shader = shader };
                    finish.SetShaderParameter("lichen", lichen);
                    finish.SetShaderParameter("ash", ash);
                    finish.SetShaderParameter("ice", name == "Ice");
                    finish.SetShaderParameter("sediment", name == "Sediment");
                    finish.SetShaderParameter("wood", name is "Timber" or "Lacquer" or "Moulding");
                    finish.SetShaderParameter("patina", name switch {
                        "GneissRock" or "RootBark" or "Patina" => 1f, "Coachwork" or "Rubber" or "Alloy" => .49f, _ => 0f });
                    finish.SetShaderParameter("glow", name switch {
                        "Glimmer" or "Fungus" or "Lamplight" => .64f, "Jewel" or "Doubloons" or "Prism" => .23f, _ => 0f });
                    finish.SetShaderParameter("shine", source.Metallic);
                    finish.SetShaderParameter("rough", source.Roughness);
                    finishes.Add(name, finish);
                }
                mesh.SetSurfaceOverrideMaterial(i, finish);
            }
        }
    }

    private static MultiMeshInstance3D Particles(Node3D scene, int count, float height, out ShaderMaterial material)
    {
        material = new ShaderMaterial { Shader = GD.Load<Shader>("res://Bubbles.gdshader"), RenderPriority = 102 };
        material.SetShaderParameter("height", height);
        material.SetShaderParameter("motes", height == 0);
        var mesh = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
            Mesh = new QuadMesh { Size = Vector2.One, Material = material }, InstanceCount = count };
        var random = new System.Random(871);
        float Next() => random.NextSingle() * 14 - 7;
        for (int i = 0; i < count; i++)
            mesh.SetInstanceTransform(i, new(Basis.Identity, height == 0 ? new(Next(), Next(), Next()) : Vector3.Zero));
        var node = new MultiMeshInstance3D { Multimesh = mesh, ExtraCullMargin = 26, Layers = 2,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
        scene.AddChild(node);
        return node;
    }

    public void Frame(Vector3 eye, bool submerged, int month, float dt)
    {
        float silt = (float)maps.Turbidity(eye.X, eye.Z, month);
        progress = player.Finds.Opened ? Min(1, progress + dt / .84f) : 0;
        lid.Rotation = new(-1.95f * SmoothStep(0, 1, progress), 0, 0);
        treasure.LightEnergy = .35f + progress * 2.4f;
        foreach (var (find, trail, material) in sites)
        {
            bool near = eye.DistanceSquaredTo(find.Position) < 2500;
            find.Visible = near && submerged;
            trail.Visible = near;
            if (near) material.SetShaderParameter("murk", submerged ? silt : 0f);
        }
        motes.Visible = submerged;
        if (submerged)
        {
            motes.Position = eye.Snapped(Vector3.One * 14);
            motesMaterial.SetShaderParameter("murk", silt);
        }
        breath.Visible = submerged && player.Swim.Depth > .4 && player.Swim.Phase < .46;
        if (breath.Visible)
            breath.Position = new((float)player.X + .31f * Cos((float)player.SwimHeading),
                -(float)player.Swim.Depth, (float)player.Z + .31f * Sin((float)player.SwimHeading));
        bed.Update(eye, submerged, month);
    }
}
