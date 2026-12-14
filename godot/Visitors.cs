using Godot;
using System;
using System.Collections.Generic;

public sealed class Visitors
{
    private const uint BirdsLayer = 4;
    private const uint Black = 0x16171e;
    private static readonly SphereMesh Sphere = new() { Radius = 1, Height = 2, RadialSegments = 12, Rings = 8 };
    private readonly Dictionary<uint, StandardMaterial3D> colors = new();
    private readonly Traffic traffic = new();
    private readonly Dictionary<VisitorCraft, VisitorModel> fleet = new();
    private readonly (Node3D Body, Node3D Left, Node3D Right)[] bathers = new (Node3D, Node3D, Node3D)[3];
    private readonly (Node3D Body, Node3D Left, Node3D Right)[] geese = new (Node3D, Node3D, Node3D)[Traffic.FlockSize];
    private readonly Node3D root, rope, bathing, flock;
    private VisitorConditions conditions;
    private double time;
    public Vector3? NearestGoose { get; private set; }
    public BoatVisitor? Boat { get; private set; }

    private sealed record VisitorModel(Node3D Hull, Node3D Person, Node3D Tool);

    public Visitors(Node3D scene)
    {
        root = Group(scene, "Visitors");
        rope = Group(root, "Beach boundary");
        bathing = Group(root, "Bathers");
        flock = Group(root, "Canada geese");
        BuildBoundary();

        uint[] skin = [0xbf8965, 0x814c38, 0xd69772], caps = [0x45bad8, 0xf47355, 0xffca56];
        for (int i = 0; i < bathers.Length; i++)
        {
            var body = Group(bathing, "Swimmer " + (i + 1));
            Ball(body, skin[i], new(0, .096f, 0), Vector3.One * .123f);
            Ball(body, caps[i], new(0, .172f, 0), new(.129f, .089f, .129f));
            Ball(body, 0x314650, new(0, -.069f, .32f), new(.212f, .135f, .315f));
            Ball(body, 0x19343f, new(-.053f, .116f, -.1f), new(.043f, .026f, .043f));
            Ball(body, 0x19343f, new(.053f, .116f, -.1f), new(.043f, .026f, .043f));
            bathers[i] = (body,
                Ball(body, 0xb78060, new(-.24f, 0, 0), new(.204f, .06f, .06f)),
                Ball(body, 0xb78060, new(.24f, 0, 0), new(.204f, .06f, .06f)));
        }

        var prototype = Group(flock, "Goose 1");
        Ball(prototype, 0x52483e, Vector3.Zero, new(.155f, .14f, .414f));
        Tube(prototype, Black, new(0, 0, -.25f), new(0, .16f, -.61f), .087f, .051f);
        Ball(prototype, Black, new(0, .16f, -.65f), new(.078f, .077f, .15f));
        Ball(prototype, 0xf4eee1, new(0, .128f, -.64f), new(.081f, .041f, .05f));
        Ball(prototype, 0xefe7d3, new(0, -.053f, .19f), new(.14f, .09f, .244f));
        Ball(prototype, Black, new(0, .005f, .365f), new(.123f, .039f, .146f));
        Ball(prototype, 0x242125, new(0, .149f, -.786f), new(.045f, .026f, .067f));
        MergeBird(prototype);
        var left = Wing(prototype, -1);
        var right = Wing(prototype, 1);
        geese[0] = (prototype, left, right);
        for (int i = 1; i < geese.Length; i++)
        {
            var bird = (Node3D)prototype.Duplicate();
            bird.Name = "Goose " + (i + 1);
            flock.AddChild(bird);
            geese[i] = (bird, bird.GetNode<Node3D>("Left wing"), bird.GetNode<Node3D>("Right wing"));
        }
        rope.Hide();
        bathing.Hide();
        flock.Hide();
    }

    public void Conditions(int month, double altitude, WeatherState weather)
    {
        conditions = Traffic.Conditions(month, altitude, weather);
        rope.Visible = conditions.Summer;
        bathing.Visible = conditions.Bathing;
        flock.Visible = conditions.Geese;
    }

    public void Frame(double delta, Vector3 viewer)
    {
        float dt = (float)Math.Clamp(delta, 0, .08);
        time += dt;
        var previous = Boat;
        Boat = traffic.Tick(conditions, dt, time, viewer.X, viewer.Y, viewer.Z);
        if (previous is BoatVisitor old && old.Kind != Boat?.Kind)
            fleet[old.Kind].Hull.Hide();
        if (Boat is BoatVisitor boat)
        {
            if (!fleet.TryGetValue(boat.Kind, out var model))
                fleet.Add(boat.Kind, model = BuildBoat(boat.Kind));
            model.Hull.Show();
            Place(model.Hull, boat.Pose);
            bool board = boat.Kind == VisitorCraft.Board, kayak = boat.Kind == VisitorCraft.Kayak;
            model.Tool.Position = new(board ? .36f : 0, .305f, -.296f);
            model.Tool.Rotation = new(0, 0, board ? -1.07f + .14f * (float)Math.Sin(time * 2) :
                kayak ? .65f * (float)Math.Sin(time * 3) : 0);
            model.Person.Rotation = new(0, board || kayak ? .24f * (float)Math.Cos(time * (kayak ? 3 : 2)) : 0, 0);
        }

        if (conditions.Bathing)
        {
            for (int i = 0; i < bathers.Length; i++)
            {
                var (body, left, right) = bathers[i];
                Place(body, Traffic.Bather(i, time));
                Arm(left, -1, 4 * time + i);
                Arm(right, 1, 4 * time + i + Math.PI);
            }
        }

        NearestGoose = null;
        if (!conditions.Geese) return;
        float closest = float.PositiveInfinity;
        for (int i = 0; i < geese.Length; i++)
        {
            var (body, left, right) = geese[i];
            Place(body, Traffic.Goose(i, time));
            float stroke = .13f + .48f * (float)Math.Sin(time * 5 + i);
            left.Rotation = new(0, 0, stroke);
            right.Rotation = new(0, 0, -stroke);
            float distance = body.Position.DistanceSquaredTo(viewer);
            if (distance < closest)
            {
                closest = distance;
                NearestGoose = body.Position;
            }
        }
    }

    private static void Place(Node3D node, VisitorPose pose)
    {
        node.Position = new((float)pose.X, (float)pose.Y, (float)pose.Z);
        node.Rotation = new(0, (float)pose.Yaw, (float)pose.Roll);
    }

    private static void Arm(Node3D arm, int side, double phase)
    {
        float sin = (float)Math.Sin(phase), cos = (float)Math.Cos(phase);
        arm.Position = new(side * .24f, .09f * sin - .04f, .14f - .22f * cos);
        arm.Rotation = new(0, side * 1.3f * cos, side * .64f * sin);
    }

    private void BuildBoundary()
    {
        var points = new List<Transform3D>[2] { new(), new() };
        var line = new List<Vector3>();
        (int X0, int Z0, int X1, int Z1, int Count)[] sides =
            [(0, -9, 28, -9, 12), (28, -9, 28, 9, 9), (28, 9, 0, 9, 12)];
        foreach (var (x0, z0, x1, z1, count) in sides)
        {
            for (int i = 0; i <= count; i++)
            {
                double t = (double)i / count;
                var (x, z) = Traffic.BuoyPoint(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
                var point = new Vector3((float)x, .06f, (float)z);
                if (i > 0)
                {
                    var middle = (line[^1] + point) * .5f;
                    middle.Y = -.019f;
                    line.Add(middle);
                }
                if (line.Count == 0 || (line[^1] - point).LengthSquared() > .0001f)
                    line.Add(point);
                if (i == 0 && x0 == 28) continue;
                points[i % 2].Add(new Transform3D(Basis.FromScale(Vector3.One * (i == count ? .26f : .12f)), point));
            }
        }

        for (int i = 0; i < points.Length; i++)
        {
            var buoys = new MultiMesh { TransformFormat = MultiMesh.TransformFormatEnum.Transform3D,
                Mesh = Sphere, InstanceCount = points[i].Count };
            for (int j = 0; j < points[i].Count; j++) buoys.SetInstanceTransform(j, points[i][j]);
            rope.AddChild(new MultiMeshInstance3D { Multimesh = buoys, MaterialOverride = Material(i == 0 ? 0xfff7e2u : 0xff7140u),
                CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });
        }

        var mesh = new ImmediateMesh();
        mesh.SurfaceBegin(Mesh.PrimitiveType.LineStrip);
        foreach (var point in line) mesh.SurfaceAddVertex(point);
        mesh.SurfaceEnd();
        Part(rope, mesh, 0xeedfc8, Vector3.Zero);
    }

    private Node3D Wing(Node3D body, int side)
    {
        var wing = Group(body, side < 0 ? "Left wing" : "Right wing");
        Ball(wing, 0x383631, new(side * .41f, 0, .04f), new(.55f, .044f, .227f));
        Ball(wing, 0x242428, new(side * .85f, 0, .21f), new(.39f, .027f, .16f)).Rotation = new(0, -side * .58f, 0);
        for (int i = 0; i < 7; i++)
        {
            var feather = Ball(wing, i % 2 != 0 ? 0x252529u : 0x302e2du,
                new(side * (1.064f - .048f * i), -.002f, .149f + .051f * i), new(.242f, .016f, .054f));
            feather.Rotation = new(0, -side * (.04f + .143f * i), 0);
        }
        MergeBird(wing);
        return wing;
    }

    // Bake the static pieces once, so only three meshes per bird animate.
    private static void MergeBird(Node3D group)
    {
        var positions = new List<Vector3>();
        var normals = new List<Vector3>();
        var tint = new List<Color>();
        var triangles = new List<int>();
        foreach (var child in group.GetChildren())
        {
            if (child is not MeshInstance3D part) continue;
            using var geometry = part.Mesh.SurfaceGetArrays(0);
            var normalTransform = part.Transform.Basis.Inverse().Transposed();
            foreach (int index in geometry[(int)Mesh.ArrayType.Index].AsInt32Array())
                triangles.Add(index + positions.Count);
            foreach (var vertex in geometry[(int)Mesh.ArrayType.Vertex].AsVector3Array())
            {
                positions.Add(part.Transform * vertex);
                tint.Add(((StandardMaterial3D)part.MaterialOverride).AlbedoColor);
            }
            foreach (var normal in geometry[(int)Mesh.ArrayType.Normal].AsVector3Array())
                normals.Add((normalTransform * normal).Normalized());
            group.RemoveChild(part);
            part.QueueFree();
        }

        using var arrays = new Godot.Collections.Array();
        arrays.Resize((int)Mesh.ArrayType.Max);
        arrays[(int)Mesh.ArrayType.Vertex] = positions.ToArray();
        arrays[(int)Mesh.ArrayType.Normal] = normals.ToArray();
        arrays[(int)Mesh.ArrayType.Color] = tint.ToArray();
        arrays[(int)Mesh.ArrayType.Index] = triangles.ToArray();
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arrays);
        group.AddChild(new MeshInstance3D {
            Mesh = mesh, Layers = BirdsLayer, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off,
            MaterialOverride = new StandardMaterial3D { VertexColorUseAsAlbedo = true, VertexColorIsSrgb = true, Roughness = .82f }
        });
    }

    private VisitorModel BuildBoat(VisitorCraft kind)
    {
        var hull = Group(root, kind.ToString());
        bool board = kind == VisitorCraft.Board, kayak = kind == VisitorCraft.Kayak, small = board || kayak;
        float length = small ? 1.72f : 2.52f;
        float height = board ? .1f : kayak ? .19f : .5f;
        uint color = kind switch {
            VisitorCraft.Board => 0x56a099, VisitorCraft.Kayak => 0xe3902c,
            VisitorCraft.Angler => 0x375447, _ => 0x824338 };
        Ball(hull, color, new(0, .04f, 0), new(small ? .39f : .89f, height, length));
        Ball(hull, 0xf1e3bb, new(0, height * .82f, 0), new(small ? .35f : .86f, height * .29f, length * .94f));
        if (!small) Part(hull, new BoxMesh { Size = new(.4f, .72f, .43f) }, Black, new(0, .32f, 2.39f));

        var person = Group(hull, "Passenger", new(0, height + (board ? .82f : .11f), 0));
        Ball(person, kind == VisitorCraft.Angler ? 0xb09653u : 0xd9642au, new(0, .29f, 0), new(.22f, .36f, .159f));
        Ball(person, 0xad6d49, new(0, .76f, -.023f), new(.119f, .155f, .115f));
        Ball(person, 0x31405a, new(0, .861f, -.05f), new(.147f, .082f, .15f));
        var tool = Group(person, "Gear");
        for (int side = -1; side <= 1; side += 2)
        {
            Tube(person, 0x303e50, new(side * .103f, .04f, 0),
                new(side * .145f, board ? -.8f : -.024f, board ? .06f * side : -.5f), .105f, .07f);
            Tube(person, 0x262731, new(side * .192f, .49f, 0),
                new(side * .145f, .305f, -.296f), .077f, .055f);
            if (small) Ball(tool, 0xf0ad33, new(side * 1.08f, 0, 0), new(.265f, .106f, .044f));
        }
        if (small) Tube(tool, 0x373f43, new(-1.16f, 0, 0), new(1.16f, 0, 0), .023f, .023f);
        else if (kind == VisitorCraft.Angler) Tube(tool, Black, Vector3.Zero, new(1.3f, 1.05f, -1.75f), .021f, .006f);
        else Part(hull, new BoxMesh { Size = new(1.26f, .49f, .09f) }, 0x738787, new(0, .67f, -.8f));
        return new(hull, person, tool);
    }

    private static Node3D Group(Node3D parent, string name, Vector3 position = default)
    {
        var node = new Node3D { Name = name, Position = position };
        parent.AddChild(node);
        return node;
    }

    private StandardMaterial3D Material(uint hex)
    {
        if (!colors.TryGetValue(hex, out var material))
            colors.Add(hex, material = new StandardMaterial3D { AlbedoColor = new Color((hex << 8) | 255), Roughness = .82f });
        return material;
    }

    private MeshInstance3D Part(Node3D parent, Mesh mesh, uint color, Vector3 position)
    {
        var node = new MeshInstance3D { Mesh = mesh, MaterialOverride = Material(color), Position = position,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
        parent.AddChild(node);
        return node;
    }

    private MeshInstance3D Ball(Node3D parent, uint color, Vector3 position, Vector3 radii)
    {
        var ball = Part(parent, Sphere, color, position);
        ball.Scale = radii;
        return ball;
    }

    private void Tube(Node3D parent, uint color, Vector3 from, Vector3 to, float bottom, float top)
    {
        var axis = to - from;
        var tube = Part(parent, new CylinderMesh { Height = axis.Length(), BottomRadius = bottom, TopRadius = top,
            RadialSegments = 12, Rings = 0 }, color, (from + to) * .5f);
        tube.Quaternion = new Quaternion(Vector3.Up, axis.Normalized());
    }
}
