using Godot;
using static Godot.Mathf;

public sealed partial class Fishing
{
    private readonly DeepPass glimpse = new(new System.Random());
    private readonly ShaderMaterial silhouette = new() {
        Shader = GD.Load<Shader>("res://GreatWhite.gdshader"), RenderPriority = 101 };
    private readonly MeshInstance3D shark = new() {
        Layers = 2, Visible = false, ExtraCullMargin = 1,
        CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };

    private void DeepGlimpse(float dt)
    {
        if (!glimpse.Tried && player.Swim.Depth == 0) return;
        var eye = camera.Position;
        var gaze = -camera.Basis.Z;
        var size = camera.GetViewport().GetVisibleRect().Size;
        float halfWidth = Tan(DegToRad(camera.Fov * .5f)) * size.X / size.Y;
        glimpse.Tick(dt, player, Active, new(eye.X, eye.Y, eye.Z), new(gaze.X, gaze.Y, gaze.Z), halfWidth);
        shark.Visible = glimpse.Opacity > 0;
        if (!shark.Visible) return;
        shark.Position = new(glimpse.Position.X, glimpse.Position.Y, glimpse.Position.Z);
        shark.Rotation = new(0, Atan2(-glimpse.Heading.Z, glimpse.Heading.X), 0);
        silhouette.SetShaderParameter("opacity", glimpse.Opacity);
        silhouette.SetShaderParameter("beat", glimpse.Beat);
    }

    // Nose toward +X. A tapered body, swept pectorals and a tall crescent tail
    // are the only shapes that resolve at the far edge of underwater visibility.
    private void SetupGreatWhite()
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        void Triangle(Vector3 a, Vector3 b, Vector3 c)
        {
            tool.AddVertex(a); tool.AddVertex(b); tool.AddVertex(c);
        }
        (float X, float Y, float Radius)[] sections = [
            (4.45f, .08f, 0), (4, .06f, .22f), (3.1f, .02f, .51f), (2, 0, .72f), (.8f, 0, .77f),
            (-.6f, 0, .66f), (-1.8f, .04f, .39f), (-2.8f, .08f, .23f), (-3.5f, .1f, .13f), (-3.8f, .1f, 0)];
        Vector3 Point(int i, int j)
        {
            var (x, y, r) = sections[i];
            float a = Tau * j / 12;
            return new(x, y + r * Cos(a), r * .84f * Sin(a));
        }
        // Both sides of the body blend into the haze. Fins have one face.
        tool.SetColor(new Color(1, 1, 1, .52f));
        for (int i = 1; i < sections.Length; i++)
        for (int j = 0; j < 12; j++)
        {
            Triangle(Point(i - 1, j), Point(i, j), Point(i, j + 1));
            Triangle(Point(i - 1, j), Point(i, j + 1), Point(i - 1, j + 1));
        }
        tool.SetColor(Colors.White);
        Triangle(new(1.53f, .71f, 0), new(.04f, 1.88f, 0), new(.22f, .72f, 0));
        Triangle(new(.22f, .92f, 0), new(-.22f, .67f, 0), new(.8f, .74f, 0));
        Triangle(new(-2.1f, .36f, 0), new(-2.58f, .64f, 0), new(-2.5f, .33f, 0));
        foreach (int s in new[] { -1, 1 })
        {
            Triangle(new(2, -.43f, .53f * s), new(.12f, -1.19f, 2.03f * s), new(.95f, -.56f, .57f * s));
            Triangle(new(-3.4f, .1f, 0), new(-4.78f, .1f + 1.46f * s, 0), new(-4.09f, .1f + .44f * s, 0));
            Triangle(new(-3.4f, .1f, 0), new(-4.09f, .1f + .44f * s, 0), new(-3.95f, .1f, 0));
        }
        tool.Index();
        shark.Mesh = tool.Commit();
        shark.MaterialOverride = silhouette;
        scene.AddChild(shark);
    }
}
