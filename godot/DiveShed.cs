using Godot;

internal sealed class DiveShed
{
    private readonly MeshInstance3D door, tank;

    public void Show(float progress, bool taken)
    {
        door.Rotation = new(0, Mathf.Lerp(.24f, 1.34f, Mathf.SmoothStep(0, 1, progress)), 0);
        tank.Visible = !taken && progress > .25f;
    }

    public DiveShed(Node3D root, Lake lake, ShaderMaterial finish)
    {
        using var mesh = new SurfaceTool();
        mesh.Begin(Mesh.PrimitiveType.Triangles);
        var cube = new BoxMesh().GetMeshArrays();
        var drum = new CylinderMesh { RadialSegments = 24, Rings = 0, Height = 1 }.GetMeshArrays();
        var dome = new SphereMesh { RadialSegments = 24, Rings = 8 }.GetMeshArrays();
        void Part(string tint, Vector3 center, Vector3 size, Godot.Collections.Array? shape = null)
        {
            var source = shape ?? cube;
            var points = source[(int)Mesh.ArrayType.Vertex].AsVector3Array();
            var normals = source[(int)Mesh.ArrayType.Normal].AsVector3Array();
            mesh.SetColor(new Color(tint).SrgbToLinear());
            foreach (int i in source[(int)Mesh.ArrayType.Index].AsInt32Array())
            {
                mesh.SetNormal((normals[i] / size).Normalized());
                mesh.AddVertex(center + size * points[i]);
            }
        }

        const string trim = "cec5a7", siding = "52685b", iron = "303937", wood = "856344";
        Part("6a655b", new(0, -.12f, 1.2f), new(3.1f, .48f, 2.4f));
        Part("28302d", new(0, 1.28f, 2.33f), new(3, 2.4f, .14f));
        Part("252e2c", new(0, 1.29f, 1.48f), new(3, 2.4f, .06f));
        for (int side = -1; side <= 1; side += 2)
        {
            Part(siding, new(side*1.49f, 1.3f, 1.2f), new(.12f, 2.4f, 2.4f));
            for (int i = 0; i < 12; i++)
                Part("65786a", new(side*1.55f, 1.3f, .1f + i*.2f), new(.035f, 2.4f, .04f));
            for (int i = 0; i < 8; i++)
                Part(i%3 == 0 ? "5b7061" : siding, new(side*(.61f+i*.125f),1.3f,.06f), new(.122f,2.4f,.12f));
            foreach (float x in new[] { .55f, 1.5f })
                Part(trim, new(side*x,1.3f,0), new(.11f,2.4f,.1f));
        }
        Part(trim, new(0,2.35f,0), new(3.15f,.29f,.17f));
        Part(iron, new(0,2.53f,1.2f), new(3.52f,.13f,2.96f));
        for (int i = -5; i <= 5; i++)
            Part("46504f", new(i*.32f,2.6f,1.2f), new(.035f,.045f,2.96f));

        // Keep the shelf beyond the swing of the 98 cm door.
        Part(wood,new(-.21f,.46f,1.09f),new(.39f,.68f,.46f));
        Part("ab875c",new(-.21f,.83f,1.09f),new(.43f,.06f,.55f));

        MeshInstance3D Batch(Node3D parent, string name, Vector3 position)
        {
            mesh.Index();
            var part = new MeshInstance3D {
                Name = name, Mesh = mesh.Commit(), MaterialOverride = finish,
                Position = position, VisibilityRangeEnd = 220
            };
            parent.AddChild(part);
            return part;
        }

        var shed = Batch(root, "DiveShed", new(Shore.ShedX, (float)lake.Height(Shore.ShedX, Shore.ShedZ), Shore.ShedZ));
        mesh.Begin(Mesh.PrimitiveType.Triangles);
        Part("735137", new(-.49f,1.16f,0), new(.98f,2.04f,.06f));
        for (int i = 0; i < 7; i++)
            Part(wood, new(-.07f-.14f*i,1.16f,-.03f), new(.136f,2.04f,.035f));
        foreach (float y in new[] { .43f, 1.87f })
            Part(iron, new(-.16f,y,-.06f), new(.36f,.06f,.03f));
        Part(iron, new(-.87f,1.06f,-.085f), new(.055f,.19f,.075f));
        door = Batch(shed, "Door", new(.49f,0,.06f));

        mesh.Begin(Mesh.PrimitiveType.Triangles);
        const string yellow = "ffba32";
        void Tank(string color, float y, float d, float h) =>
            Part(color,new(-.27f,y,.26f),new(d,h,d),shape:drum);
        Tank(yellow,1.12f,.17f,.52f);
        Part(yellow,new(-.27f,1.38f,.26f),new(.17f,.11f,.17f),shape:dome);
        Tank(iron,.89f,.18f,.06f);
        foreach (float y in new[] { .99f, 1.27f }) Tank(iron,y,.178f,.044f);
        Tank("aeb8b3",1.46f,.057f,.073f);
        Part("aeb8b3",new(-.27f,1.49f,.26f),new(.12f,.035f,.035f));
        Part(iron,new(-.21f,1.49f,.26f),new(.045f,.052f,.052f));

        tank = Batch(shed, "Cylinder", new(.06f,0,.79f));
        Show(0, false);
    }
}
