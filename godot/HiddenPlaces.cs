using Godot;
using static Godot.Mathf;

// Ordinary scenery. No interaction, minimap marker or discovery state.
internal sealed class HiddenPlaces
{
    private readonly Node3D camp = new(), board = new();
    private readonly MeshInstance3D boats;
    private readonly SpotLight3D shaft = new();
    private readonly ShaderMaterial timber = new() { Shader = GD.Load<Shader>("res://Timber.gdshader") };

    public HiddenPlaces(Node3D scene, Lake lake)
    {
        timber.SetShaderParameter("ash", GD.Load<Texture2D>("res://data/ash.webp"));
        scene.AddChild(board);
        scene.AddChild(camp);
        var pier = lake.Docks[1];
        camp.Position = new((float)pier.X, 0, (float)pier.Z);
        camp.Rotation = new(0, -(float)pier.Yaw, 0);
        var library = GD.Load<PackedScene>("res://data/places.glb").Instantiate<Node3D>();
        MeshInstance3D Place(string name, float x, float z, float? level = null)
        {
            var p = pier.Offset(-z, x);
            var item = (MeshInstance3D)library.GetNode<MeshInstance3D>(name).Duplicate();
            item.MaterialOverride = timber;
            item.Position = new(x, level ?? (float)lake.Grade(p.X, p.Z), z);
            camp.AddChild(item);
            return item;
        }
        foreach (double offset in Lake.CabinOffsets)
        {
            float x = -9 + (float)offset;
            var house = Place("Cabin", x, 17, (float)Lake.BunkFloor);
            for (int i = 0; i < 10; i++)
            {
                float z = 13.22f - .36f * i;
                var p = pier.Offset(-z, x);
                float y = (float)Lake.BunkFloor - .18f * (i + 1);
                if (lake.Grade(p.X, p.Z) >= y) break;
                Plank(camp, new(x, y - .105f, z), new(2.44f,.21f,.37f));
            }
            if (offset == 0) Carve(house, library);
        }
        var rack = Place("Rack", -3.7f, 4.2f);
        boats = Place("Canoes", -3.7f, 4.2f, rack.Position.Y);
        Place("Bench", -7.2f, 6);
        Place("Bench", -10.5f, 7.5f);
        library.Free();
        var start = lake.RampStart;
        var ramp = new Dock(start.X, start.Z, start.Yaw);
        var post = ramp.Offset(12, 3);
        board.Position = new((float)post.X, (float)lake.Grade(post.X,post.Z), (float)post.Z);
        board.Rotation = new(0, -(float)ramp.Yaw - .47f, 0);
        Poster();
    }

    private void Plank(Node3D parent, Vector3 position, Vector3 size)
    {
        parent.AddChild(new MeshInstance3D {
            Mesh = new BoxMesh { Size = size }, Position = position,
            MaterialOverride = new StandardMaterial3D { AlbedoColor = new Color("95603c"),
                AlbedoTexture = GD.Load<Texture2D>("res://data/ash.webp"), Roughness = .87f } });
    }

    private static void Ink(Node3D parent, string text, Vector3 at, float scale, Color color)
    {
        parent.AddChild(new Label3D { Text = text, FontSize = 80, PixelSize = scale, OutlineSize = 0,
            Modulate = color, Position = at, Shaded = true, DoubleSided = false });
    }

    private void Poster()
    {
        for (int i = -1; i <= 1; i++)
            Plank(board, new(i*.32f,1.51f,0), new(.317f,1.28f,.075f));
        Plank(board, new(0,1,-.086f), new(.15f,2.32f,.14f));
        Plank(board, new(0,2.17f,0), new(1.075f,.062f,.21f));
        var page = (ShaderMaterial)timber.Duplicate();
        page.SetShaderParameter("paper", true);
        board.AddChild(new MeshInstance3D {
            Mesh = new QuadMesh { Size = new(.79f,1.11f), SubdivideWidth = 30, SubdivideDepth = 30 },
            MaterialOverride = page, Position = new(0,1.51f,.047f) });
        board.AddChild(new Sprite3D { Position = new(0,1.575f,.055f), PixelSize = .00104f,
            Texture = GD.Load<Texture2D>("res://data/bronco-memory.png"), Shaded = true,
            Modulate = new Color("f3dfc3"), DoubleSided = false });
        var ink = new Color("382416");
        Ink(board,"MISSING",new(0,1.91f,.056f),.00155f,ink);
        Ink(board,"HAVE YOU SEEN",new(0,1.298f,.057f),.00091f,ink);
        Ink(board,"MY BRONCO?",new(0,1.193f,.07f),.00105f,ink);
        foreach (int side in new[] {-1, 1})
            board.AddChild(new MeshInstance3D { Mesh = new SphereMesh { Radius = .021f, Height = .042f },
                Position = new(side*.345f,2.018f,.058f),
                MaterialOverride = new StandardMaterial3D { AlbedoColor = new Color("8b4424"), Metallic = .55f } });
    }

    private void Carve(Node3D house, Node3D library)
    {
        var rail = library.GetNode<MeshInstance3D>("Inscription");
        library.RemoveChild(rail);
        rail.Position = new(-1.68f, 1.53f, 1.261f);
        rail.MaterialOverride = timber;
        house.AddChild(rail);
        house.AddChild(shaft);
        shaft.Position = new(-2.89f,2.17f,-.65f);
        shaft.LookAt(rail.GlobalPosition);
        shaft.SpotRange = 5;
        shaft.SpotAngle = 16;
        shaft.SpotAngleAttenuation = .34f;
        shaft.LightColor = new Color("ffe0ac");
    }

    public void Season(int month, float sun)
    {
        boats.Visible = month is >= 6 and <= 8;
        shaft.LightEnergy = 3.6f * SmoothStep(.03f,.47f,sun);
    }

    public void Frame(Vector3 eye)
    {
        camp.Visible = eye.DistanceSquaredTo(camp.Position) < 240 * 240;
        board.Visible = eye.DistanceSquaredTo(board.Position) < 90 * 90;
    }
}
