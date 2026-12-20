using Godot;
using static Godot.Mathf;

// One shared surface, in metres, facing -Z. UV.x selects the region in
// Goose.gdshader. UV.y runs around the section from leading to trailing edge.
internal static class GooseMesh
{
    private enum Region { Plain, Body, Neck, Mantle, Flight, Tail }

    internal static ArrayMesh Build()
    {
        using var tool = new SurfaceTool();
        tool.Begin(Mesh.PrimitiveType.Triangles);
        int count = 0;
        // Each section gives centre, half-width and half-height. Across points
        // right along the body, and across the chord for the wing and feathers.
        void Loft(Region region, string color, Vector3 across, int sides,
            params (float X, float Y, float Z, float Width, float Height)[] sections)
        {
            tool.SetColor(new Color(color));
            int start = count;
            // The left mantle reverses its section axis for winding. Keep
            // the shader's chord running from front to back on both wings.
            float direction = region == Region.Mantle ? across.Z : 1;
            foreach (var (x, y, z, width, height) in sections)
            {
                for (int j = 0; j < sides; j++)
                {
                    float angle = Tau * j / sides, u = Cos(angle);
                    tool.SetUV(new((int)region, direction * u * .5f + .5f));
                    tool.AddVertex(new Vector3(x, y, z) + across * (width * u) + Vector3.Up * (height * Sin(angle)));
                    count++;
                }
            }
            void Triangle(int a, int b, int c)
            {
                tool.AddIndex(a);
                tool.AddIndex(b);
                tool.AddIndex(c);
            }
            for (int ring = start; ring < count; ring += sides)
                for (int j = 0; j < sides; j++)
                {
                    int a = ring + j, b = ring + (j + 1) % sides;
                    if (ring + sides < count)
                    {
                        Triangle(a, b, a + sides);
                        Triangle(b, b + sides, a + sides);
                    }
                    if (j > 0 && j < sides - 1)
                    {
                        if (ring == start) Triangle(ring, b, a);
                        if (ring + sides == count) Triangle(ring, a, b);
                    }
                }
        }

        var right = Vector3.Right;
        Loft(Region.Body, "d6b691", right, 24,
            (0, .004f, .535f, .021f, .016f), (0, -.035f, .461f, .094f, .074f),
            (0, -.034f, .327f, .144f, .114f), (0, -.019f, .16f, .176f, .143f),
            (0, -.016f, .01f, .19f, .153f), (0, -.008f, -.12f, .184f, .156f),
            (0, .004f, -.23f, .158f, .142f), (0, .022f, -.32f, .114f, .111f),
            (0, .041f, -.388f, .065f, .068f), (0, .05f, -.434f, .014f, .014f));
        Loft(Region.Neck, "272521", right, 24,
            (0, .049f, -.235f, .084f, .076f), (0, .055f, -.296f, .094f, .087f),
            (0, .066f, -.368f, .083f, .074f), (0, .081f, -.425f, .067f, .064f),
            (0, .109f, -.515f, .06f, .058f), (0, .139f, -.61f, .053f, .052f),
            (0, .156f, -.675f, .055f, .054f), (0, .166f, -.72f, .066f, .067f),
            (0, .175f, -.767f, .079f, .078f), (0, .18f, -.801f, .081f, .078f),
            (0, .18f, -.842f, .072f, .069f), (0, .173f, -.88f, .055f, .047f),
            (0, .163f, -.91f, .036f, .026f));
        Loft(Region.Plain, "433b34", right, 14,
            (0, .163f, -.849f, .051f, .042f), (0, .163f, -.887f, .047f, .034f),
            (0, .156f, -.928f, .038f, .024f), (0, .151f, -.982f, .032f, .015f),
            (0, .15f, -1.004f, .023f, .012f), (0, .149f, -1.013f, .005f, .005f));

        for (int i = -3; i <= 3; i++)
        {
            float f = i / 3f;
            Loft(Region.Tail, "342e2d", right, 8,
                (.145f * f, -.066f - .039f * f * f, .672f - .052f * f * f, .015f, .007f),
                (.137f * f, -.058f - .034f * f * f, .637f - .052f * f * f, .037f, .015f),
                (.107f * f, -.02f, .455f, .04f, .016f), (.068f * f, .027f, .246f, .038f, .018f));
        }
        foreach (int side in new[] { -1, 1 })
        {
            void Spot(string color, float x, float y, float z, float r, float h, float depth)
            {
                x *= side;
                Loft(Region.Plain, color, right, 10, (x, y, z + depth, .001f, .001f),
                    (x, y, z + .71f * depth, .71f * r, .71f * h), (x, y, z, r, h),
                    (x, y, z - .71f * depth, .71f * r, .71f * h), (x, y, z - depth, .001f, .001f));
            }
            Spot("633e24", .076f, .197f, -.815f, .009f, .017f, .018f);
            Spot("130f10", .081f, .198f, -.816f, .008f, .013f, .014f);
            Spot("ffffff", .088f, .203f, -.82f, .002f, .0037f, .0037f);
            Spot("161418", .040f, .168f, -.916f, .003f, .004f, .013f);
            Loft(Region.Plain, "141218", right, 8, (side * .046f, .151f, -.865f, .002f, .002f),
                (side * .039f, .147f, -.915f, .002f, .0024f), (side * .03f, .147f, -.982f, .001f, .001f));
            Loft(Region.Tail, "262328", right, 8, (side * .061f, -.015f, .503f, .004f, .004f),
                (side * .057f, -.024f, .466f, .032f, .01f), (side * .047f, -.042f, .351f, .02f, .012f));

            // Cambered leading edge and overlapping secondary and primary groups.
            Loft(Region.Mantle, "805f49", Vector3.Back * side, 16,
                (side * .028f, .05f, -.034f, .12f, .048f), (side * .145f, .068f, -.046f, .17f, .071f),
                (side * .28f, .112f, -.052f, .16f, .061f), (side * .44f, .153f, -.091f, .15f, .047f),
                (side * .575f, .174f, -.115f, .137f, .036f), (side * .697f, .165f, -.119f, .107f, .026f),
                (side * .81f, .136f, -.10f, .067f, .017f), (side * .96f, .12f, -.077f, .003f, .003f));
            void Feather(Vector3 start, Vector3 tip, float width, string color)
            {
                start.X *= side;
                tip.X *= side;
                var axis = tip - start;
                var across = new Vector3(-axis.Z, 0, axis.X).Normalized();
                (float, float, float, float, float) Section(float t, float w, float h)
                {
                    Vector3 p = start.Lerp(tip, t) + across * (side * .022f * Sin(Pi * t));
                    return (p.X, p.Y, p.Z, width * w, h);
                }
                Loft(Region.Flight, color, across, 8, Section(0, .55f, .008f), Section(.4f, 1, .018f),
                    Section(.72f, 1, .014f), Section(.91f, .85f, .009f), Section(.975f, .54f, .005f), Section(1, .16f, .001f));
            }
            for (int i = 0; i < 9; i++)
            {
                float f = i / 8f;
                Feather(new(.105f + .415f * f, .067f + .085f * f, -.048f - .038f * f),
                    new(.134f + .46f * f, -.009f - .016f * Sin(Pi * f), .284f + .037f * Sin(Pi * f) - .020f * f),
                    .084f, i % 2 == 0 ? "483931" : "44352e");
            }
            (float X, float Z)[] tips = [(.674f,.253f),(.773f,.237f),(.888f,.216f),(1.023f,.158f),
                (1.144f,.097f),(1.179f,.016f),(1.15f,-.076f),(1.039f,-.148f)];
            for (int i = 0; i < tips.Length; i++)
            {
                float f = i / 7f;
                Feather(new(.49f + .08f * f, .078f + .078f * f, .083f - .238f * f),
                    new(tips[i].X, -.025f + .150f * f, tips[i].Z), .103f - .034f * f, i % 2 == 0 ? "392e2b" : "40332e");
            }
        }
        tool.GenerateNormals();
        var mesh = tool.Commit();
        // Include both extremes of the GPU wing stroke in the culling bounds.
        mesh.CustomAabb = new Aabb(new(-1.35f, -1.2f, -1.1f), new(2.7f, 2.5f, 2.2f));
        return mesh;
    }
}
