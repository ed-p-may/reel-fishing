using Godot;
using static Godot.Mathf;
using Point = System.Numerics.Vector3;

public sealed class Tackle
{
    public readonly Node3D Rod = new() { Name = "Rod" };
    private readonly Node3D crank = new() { Position = new(-.034f, -.093f, -.04f), Name = "Crank" };
    private readonly Node3D bail = new() { Position = new(0, -.09f, -.087f) };
    private readonly Node3D spool = new() { Position = new(0, -.09f, -.127f) };
    private readonly Specimens specimens;
    private const int SectionCount = 32;
    private static readonly int[] GuideSections = [3, 10, 16, 21, 25, 28, 31];
    private readonly Node3D[] sections = new Node3D[SectionCount];
    private readonly Point[] points = new Point[Casting.LinePointCount];
    private readonly ImmediateMesh line = new();
    private readonly StandardMaterial3D filament = new() {
        AlbedoColor = new Color("f5eec893"), Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
        ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, RenderPriority = -1 };
    private readonly StandardMaterial3D leader = new() {
        AlbedoColor = new Color("dce7dc"), ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded,
        CullMode = BaseMaterial3D.CullModeEnum.Disabled };
    private readonly Vector3[] guides = new Vector3[GuideSections.Length];
    private readonly LakeView view;
    private readonly MeshInstance3D marker = new() { Name = "LineEntry", Layers = 2,
        CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
    private readonly StandardMaterial3D gold = new() {
        Transparency = BaseMaterial3D.TransparencyEnum.Alpha,
        ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, RenderPriority = -1 };
    private Vector3 tip;
    // Top of the final brass wrap directly over the eye and clear of the line.
    internal Transform3D GuidePerch => sections[^1].GlobalTransform.TranslatedLocal(new(0, .005f, -Length));
    public const float Butt = .228f;
    private const float CrankRadius = .055f;
    public Vector3 Knob => Rod.Transform * (crank.Transform * new Vector3(-.089f, CrankRadius, 0));
    public Vector3 CrankCenter => Rod.Transform * (crank.Position + Vector3.Left*.089f);

    public Tackle(Node3D scene, Node3D heading, LakeView view, Specimens specimens)
    {
        this.view = view;
        marker.Mesh = new SphereMesh { Radius = .058f, Height = .116f, RadialSegments = 16, Rings = 12, Material = gold };
        scene.AddChild(marker);
        heading.AddChild(Rod);
        Rod.AddChild(crank);
        Rod.AddChild(bail);
        Rod.AddChild(spool);
        this.specimens = specimens;
        scene.AddChild(new MeshInstance3D { Name = "Line", Mesh = line, Layers = 2,
            CastShadow = GeometryInstance3D.ShadowCastingSetting.Off });
        StandardMaterial3D brass = Finish("cd974b"), graphite = Finish("21364a"), rubber = Finish("202227");
        rubber.Metallic = 0;
        rubber.Roughness = .87f;
        var silver = Finish("bec6c9");
        var cork = Finish("bf925f");
        cork.Metallic = 0;
        cork.Roughness = .84f;
        Tube(Rod, cork, new(0, 0, Butt-.024f), new(0, 0, -.16f), .021f, .016f);
        Tube(Rod, graphite, new(0, 0, Butt), new(0, 0, Butt-.032f), .023f);
        Tube(Rod, rubber, new(0, 0, .066f), new(0, 0, -.097f), .022f);
        foreach (float z in new[] { Butt-.031f, .074f, -.095f, -.151f })
            Tube(Rod, brass, new(0, 0, z), new(0, 0, z - .006f), .023f);
        Tube(Rod, graphite, new(0, 0, -.058f), new(0, -.09f, -.069f), .011f);
        Tube(Rod, graphite, new(0, -.09f, .011f), new(0, -.09f, -.087f), .025f, .042f);
        Tube(Rod, brass, new(0, -.09f, -.079f), new(0, -.09f, -.087f), .043f);
        Tube(Rod, silver, new(0, -.09f, -.087f), new(0, -.09f, -.132f), .019f);
        Tube(spool, graphite, new(0, 0, .032f), new(0, 0, .016f), .04f);
        Tube(spool, silver, new(0, 0, .016f), new(0, 0, -.021f), .034f);
        Tube(spool, brass, new(0, 0, -.021f), new(0, 0, -.027f), .041f);
        Tube(spool, rubber, new(0, 0, -.027f), new(0, 0, -.037f), .022f, .017f);
        foreach (int s in new[] { -1, 1 })
        {
            Tube(bail, graphite, new(s * .035f, 0, 0), new(s * .053f, 0, -.058f), .007f);
            Tube(bail, silver, new(s*.053f, 0, -.058f), new(s*.041f, -.042f, -.076f), .0025f);
            Tube(bail, silver, new(s*.041f, -.042f, -.076f), new(0, -.055f, -.093f), .0025f);
        }
        Tube(crank, brass, Vector3.Zero, new(-.025f, 0, 0), .016f);
        Tube(crank, graphite, new(-.024f, 0, 0), new(-.055f, CrankRadius, 0), .01f, .007f);
        Tube(crank, rubber, new(-.055f, CrankRadius, 0), new(-.124f, CrankRadius, 0), .011f, .015f);
        Tube(crank, brass, new(-.124f, CrankRadius, 0), new(-.128f, CrankRadius, 0), .012f);
        for (int i = 0; i < sections.Length; i++)
        {
            var segment = sections[i] = new Node3D();
            Rod.AddChild(segment);
            float r = .013f - i * .00029f;
            Tube(segment, graphite, Vector3.Zero, Vector3.Forward * Length, r, r - .00029f);
            int index = System.Array.IndexOf(GuideSections, i);
            if (index < 0) continue;
            float eye = r*1.22f;
            guides[index] = new(0, -r-eye-.002f, -Length);
            Tube(segment, brass, Vector3.Forward*(Length-.012f), Vector3.Forward*Length, r+.001f);
            segment.AddChild(new MeshInstance3D { Mesh = new TorusMesh { InnerRadius = eye, OuterRadius = eye + .0025f,
                Rings = 12, RingSegments = 6, Material = silver }, Position = guides[index],
                Rotation = new(Pi / 2, 0, 0) });
        }
    }

    private const float Length = 2.44f / SectionCount;
    private static StandardMaterial3D Finish(string color) => new() {
        AlbedoColor = new Color(color), Roughness = .38f, Metallic = .22f };

    private static void Tube(Node3D parent, Material material, Vector3 a, Vector3 b, float r, float? top = null)
    {
        parent.AddChild(new MeshInstance3D { Mesh = new CylinderMesh { Height = a.DistanceTo(b),
            TopRadius = top ?? r, BottomRadius = r, RadialSegments = 12, Rings = 0, Material = material },
            Position = (a + b) / 2, Quaternion = new Quaternion(Vector3.Up, (b - a).Normalized()) });
    }

    internal void Wind(Casting cast, RodMotion motion, float carryLag)
    {
        crank.Rotation = new(motion.Angle, 0, 0);
        bail.Rotation = new(0, 0, motion.Angle*4.7f);
        spool.Position = new(0, -.09f, -.127f + .009f*Sin(motion.Angle*.72f));

        // Project the pull onto the rod's cross section. Keep the butt stiff,
        // then bring the middle of the blank into play as the line loads up.
        var axis = Vector3.Right;
        if (cast.InWater)
        {
            var lure = Rod.ToLocal(new((float)cast.Point.X, (float)(-cast.Depth*Casting.FeetToMetres), (float)cast.Point.Z));
            var pull = new Vector3(-lure.Y, lure.X, 0).Normalized();
            axis = axis.Lerp(pull, .36f*SmoothStep(.05f, .85f, motion.Load)).Normalized();
        }
        float power = 1.93f - .65f*SmoothStep(.18f, 1.9f, motion.Load);
        tip = new(0, 0, -.16f);
        for (int i = 0; i < sections.Length; i++)
        {
            float u = (i + .5f) / sections.Length;
            float angle = Clamp(motion.Load*Pow(u, power) + (motion.Lag*1.8f + carryLag)*u*u, -1.25f, 2.22f);
            var bend = new Basis(Vector3.Up, motion.Sway*u*u) * new Basis(axis, -angle);
            sections[i].Transform = new(bend, tip);
            tip -= bend.Z * Length;
        }
        tip = sections[^1].Transform * guides[^1];
    }

    public void Draw(Casting cast, Walker player, double time, Vector3? jaw, bool attached, Vector3? pinch = null)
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
            player.Yaw, time, player.Pace, player.Phase, (pinch ?? jaw) is Vector3 m ? new Point(m.X, m.Y, m.Z) : null);
        var p = visual.Lure;
        specimens.Bait(cast, visual, time);
        if (pinch is Vector3 fingers && jaw is Vector3 mouth)
        {
            // Give the short leader enough width to survive the catch close-up.
            var edge = (mouth - fingers).Cross(Rod.GetViewport().GetCamera3D().Basis.Z).Normalized() * .00082f;
            line.SurfaceBegin(Mesh.PrimitiveType.TriangleStrip, leader);
            line.SurfaceAddVertex(fingers - edge);
            line.SurfaceAddVertex(fingers + edge);
            line.SurfaceAddVertex(mouth - edge);
            line.SurfaceAddVertex(mouth + edge);
            line.SurfaceEnd();
        }
        if (!attached)
        {
            marker.Visible = false;
            view.LineWake(cast, null);
            return;
        }
        line.SurfaceBegin(Mesh.PrimitiveType.LineStrip, filament);
        line.SurfaceAddVertex(Rod.ToGlobal(bail.Transform * new Vector3(0, -.055f, -.093f)));
        for (int i = 0; i < guides.Length-1; i++)
            line.SurfaceAddVertex(sections[GuideSections[i]].ToGlobal(guides[i]));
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
