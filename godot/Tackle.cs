using Godot;
using static Godot.Mathf;
using Point = System.Numerics.Vector3;

public sealed class Tackle
{
    public readonly Node3D Rod = new() { Name = "Rod" };
    private readonly Node3D crank = new() { Position = new(-.034f, -.093f, -.04f), Name = "Crank" };
    private readonly Node3D bail = new() { Position = new(0, -.09f, -.087f) };
    private readonly Specimens specimens;
    private readonly Node3D[] sections = new Node3D[32];
    private readonly Point[] points = new Point[Casting.LinePointCount];
    private readonly ImmediateMesh line = new();
    private readonly StandardMaterial3D filament = new() {
        AlbedoColor = new Color("f5eec893"), Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
        ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, RenderPriority = -1 };
    private static readonly float[] rates = [7, 12, 6, 3, 4];
    private readonly LakeView view;
    private readonly MeshInstance3D marker = new() { Name = "LineEntry", Layers = 2,
        CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
    private readonly StandardMaterial3D gold = new() {
        Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
        ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, RenderPriority = -1 };
    private float speed, angle;
    private Vector3 tip;
    public Vector3 Knob => Rod.Transform * (crank.Transform * new Vector3(-.089f, .069f, 0));

    public Tackle(Node3D scene, Node3D heading, LakeView view, Specimens specimens)
    {
        this.view = view;
        marker.Mesh = new SphereMesh { Radius = .058f, Height = .116f, RadialSegments = 16, Rings = 12, Material = gold };
        scene.AddChild(marker);
        heading.AddChild(Rod);
        Rod.AddChild(crank);
        Rod.AddChild(bail);
        this.specimens = specimens;
        scene.AddChild(new MeshInstance3D { Name = "Line", Mesh = line, Layers = 2,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });
        StandardMaterial3D brass = Finish("d59c47"), graphite = Finish("273444"), rubber = Finish("191c20");
        var silver = Finish("ebe9da");
        Tube(Rod, Finish("c3915d"), new(0, 0, .33f), new(0, 0, -.16f), .021f, .016f);
        Tube(Rod, graphite, new(0, 0, .35f), new(0, 0, .306f), .023f);
        Tube(Rod, rubber, new(0, 0, .066f), new(0, 0, -.097f), .022f);
        foreach (float z in new[] { .307f, .074f, -.095f, -.151f })
            Tube(Rod, brass, new(0, 0, z), new(0, 0, z - .006f), .023f);
        Tube(Rod, graphite, new(0, 0, -.058f), new(0, -.09f, -.069f), .011f);
        Tube(Rod, graphite, new(0, -.09f, -.002f), new(0, -.09f, -.16f), .04f);
        Tube(Rod, silver, new(0, -.09f, -.107f), new(0, -.09f, -.15f), .041f);
        Tube(Rod, brass, new(0, -.09f, -.15f), new(0, -.09f, -.157f), .044f);
        foreach (int s in new[] { -1, 1 })
            Tube(bail, graphite, new(s * .035f, 0, 0), new(s * .053f, 0, -.058f), .007f);
        Tube(bail, brass, new(-.053f, 0, -.058f), new(0, -.055f, -.081f), .003f);
        Tube(bail, brass, new(.053f, 0, -.058f), new(0, -.055f, -.081f), .003f);
        Tube(crank, brass, Vector3.Zero, new(-.025f, 0, 0), .016f);
        Tube(crank, graphite, new(-.024f, 0, 0), new(-.055f, .069f, 0), .009f);
        Tube(crank, rubber, new(-.055f, .069f, 0), new(-.132f, .069f, 0), .011f);
        Tube(crank, brass, new(-.132f, .069f, 0), new(-.136f, .069f, 0), .013f);
        for (int i = 0; i < sections.Length; i++)
        {
            var segment = sections[i] = new Node3D();
            Rod.AddChild(segment);
            float r = .016f - i * .00037f;
            Tube(segment, graphite, Vector3.Zero, Vector3.Forward * Length, r, r - .00037f);
            if (i % 5 != 1) continue;
            Tube(segment, brass, Vector3.Zero, Vector3.Forward * .018f, r + .001f);
            segment.AddChild(new MeshInstance3D { Mesh = new TorusMesh { InnerRadius = r, OuterRadius = r + .003f,
                Rings = 12, RingSegments = 6, Material = graphite }, Position = new(0, -2 * r, 0),
                Rotation = new(Pi / 2, 0, 0) });
        }
    }

    private const float Length = 2.44f / 32;
    private static StandardMaterial3D Finish(string color) => new() {
        AlbedoColor = new Color(color), Roughness = .38f, Metallic = .22f };

    private static void Tube(Node3D parent, Material material, Vector3 a, Vector3 b, float r, float? top = null)
    {
        parent.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { Height = a.DistanceTo(b),
            TopRadius = top ?? r, BottomRadius = r, RadialSegments = 12, Rings = 0, Material = material },
            Position = (a + b) / 2, Quaternion = new Quaternion(Vector3.Up, (b - a).Normalized()) });
    }

    public void Wind(Casting cast, float dt, float load)
    {
        speed = Lerp(speed, cast.Reel ? rates[cast.Action] : 0, 1 - Exp(-18 * dt));
        angle -= dt * speed;
        crank.Rotation = new(angle, 0, 0);
        bail.Rotation = new(0, 0, angle * 4.7f);
        tip = new(0, 0, -.16f);
        for (int i = 0; i < sections.Length; i++)
        {
            var bend = new Basis(Vector3.Right, -load * Pow((i + .5f) / sections.Length, 1.7f));
            sections[i].Transform = new(bend, tip);
            tip -= bend.Z * Length;
        }
    }

    public void Draw(Casting cast, Walker player, double time, Vector3? jaw, bool attached)
    {
        line.ClearSurfaces();
        if (!Rod.Visible)
        {
            marker.Visible = false;
            specimens.HideBait();
            view.LineWake(cast, null);
            return;
        }
        var end = Rod.ToGlobal(tip);
        var visual = cast.SampleLine(points, new(end.X, end.Y, end.Z), player.X, player.Z,
            player.Yaw, time, player.Pace, player.Phase, jaw is Vector3 m ? new Point(m.X, m.Y, m.Z) : null);
        var p = visual.Lure;
        specimens.Bait(cast, visual, time);
        if (!attached)
        {
            marker.Visible = false;
            view.LineWake(cast, null);
            return;
        }
        line.SurfaceBegin(Mesh.PrimitiveType.LineStrip, filament);
        foreach (var point in points) line.SurfaceAddVertex(new(point.X, point.Y, point.Z));
        line.SurfaceEnd();

        // In survey mode the gold dot follows the spoon. Otherwise it sits
        // where this same sagging line intersects the water plane.
        marker.Visible = cast.InWater && visual.WaterEntry.HasValue;
        view.LineWake(cast, marker.Visible ? visual.WaterEntry : null);
        if (!marker.Visible || visual.WaterEntry is not Point entry) return;
        var position = view.Contours ? p : entry;
        marker.Position = new(position.X, position.Y, position.Z);
        marker.Scale = Vector3.One * Max(.68f, (float)cast.Range * (view.Contours ? .09f : .052f));
        gold.AlbedoColor = new Color(cast.State == CastState.Bite ? "ffb629" : cast.Taut ? "95ffd2db" : view.Contours ? "ffd26e" : "f7ca78a3");
        if (!view.Contours || visual.BedClearance <= .15 * Casting.FeetToMetres) return;
        line.SurfaceBegin(Mesh.PrimitiveType.Lines, gold);
        for (float d = 0; d < visual.BedClearance; d += .30f)
        {
            line.SurfaceAddVertex(marker.Position + Vector3.Down * d);
            line.SurfaceAddVertex(marker.Position + Vector3.Down * Min(d + .17f, (float)visual.BedClearance));
        }
        line.SurfaceEnd();
    }
}
