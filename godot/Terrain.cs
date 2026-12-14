using System;
using System.Collections.Generic;
using System.Numerics;

// Same diagonals and elevations as the browser terrain. All positions are
// east, up, south in metres. The lakebed is geometry, not a displaced plane.
public sealed class Terrain
{
    public readonly List<Vector3> Points = new(790000);
    public readonly List<int> Indices = new(4700000);
    public readonly Vector3[] Normals;
    public readonly int JoinStart;
    private const int Far = 8000, Step = 4;

    public Terrain(Lake lake)
    {
        int inner = Grid(-Lake.SurveyEdge, -Lake.SurveyEdge, Lake.SurveyEdge, Lake.SurveyEdge,
            Step, lake.Height, (x, z) => Lake.InPatch(x, z));
        foreach (var (left, top, right, bottom) in Lake.Patches)
            Grid(left, top, right, bottom, 0.5, lake.Grade);
        int outer = Grid(-Far, -Far, Far, Far, Lake.HillStep, lake.HillHeight,
            (x, z) => x >= -Lake.HillEdge && x < Lake.HillEdge && z >= -Lake.HillEdge && z < Lake.HillEdge);
        JoinStart = Indices.Count;
        Join(inner, outer);

        Normals = new Vector3[Points.Count];
        for (int k = 0; k < Indices.Count; k += 3)
        {
            int a = Indices[k], b = Indices[k + 1], c = Indices[k + 2];
            var normal = Vector3.Cross(Points[c] - Points[a], Points[b] - Points[a]);
            Normals[a] += normal;
            Normals[b] += normal;
            Normals[c] += normal;
        }
        for (int i = 0; i < Normals.Length; i++)
            Normals[i] = Normals[i] == Vector3.Zero ? Vector3.UnitY : Vector3.Normalize(Normals[i]);
    }

    // Retain only the irregular strip for camera clearance once the full mesh
    // is uploaded. Everywhere else the grid diagonal gives the rendered height.
    public Vector3[] JoinTriangles()
    {
        var strip = new Vector3[Indices.Count - JoinStart];
        for (int i = 0; i < strip.Length; i++) strip[i] = Points[Indices[JoinStart + i]];
        return strip;
    }

    public static double Floor(Lake lake, Vector3[] strip, double x, double z)
    {
        double d = Math.Max(Math.Abs(x), Math.Abs(z));
        if (d >= Lake.HillEdge) return Lake.TriangleHeight(x, z, Lake.HillStep, lake.HillHeight);
        if (d <= Lake.SurveyEdge)
            return Lake.InPatch(x, z) ? Lake.TriangleHeight(x, z, 0.5, lake.Grade) : lake.Grade(x, z);

        for (int i = 0; i < strip.Length; i += 3)
        {
            var a = strip[i];
            var b = strip[i + 1] - a;
            var c = strip[i + 2] - a;
            double det = b.X * c.Z - b.Z * c.X;
            double u = ((x - a.X) * c.Z - (z - a.Z) * c.X) / det;
            double v = ((z - a.Z) * b.X - (x - a.X) * b.Z) / det;
            if (u >= 0 && v >= 0 && u + v <= 1) return a.Y + u * b.Y + v * c.Y;
        }
        return lake.Height(x, z);
    }

    private int Grid(int left, int top, int right, int bottom, double step,
        Func<double, double, double> height, Func<double, double, bool>? skip = null)
    {
        int first = Points.Count, width = (int)((right - left) / step) + 1;
        for (double z = top; z <= bottom; z += step)
        for (double x = left; x <= right; x += step)
        {
            int i = Points.Count;
            Points.Add(new((float)x, (float)height(x, z), (float)z));
            if (x == right || z == bottom || skip?.Invoke(x, z) == true) continue;
            Triangle(i, i + 1, i + width);
            Triangle(i + 1, i + width + 1, i + width);
        }
        return first;
    }

    private void Triangle(int a, int b, int c)
    {
        Indices.Add(a);
        Indices.Add(b);
        Indices.Add(c);
    }

    // Walk the two square perimeters in lockstep. Each triangle consumes
    // one edge of whichever grid reaches the next station first.
    private void Join(int inner, int outer)
    {
        const int n = 2 * Lake.SurveyEdge / Step, m = 2 * Lake.HillEdge / Lake.HillStep;
        const int stride = 2 * Far / Lake.HillStep + 1;
        outer += (Far - Lake.HillEdge) / Lake.HillStep * (stride + 1);
        foreach (var (fine, coarse) in new[] { (1, 1), (n + 1, stride), (-1, -1), (-n - 1, -stride) })
        {
            int i = 0, j = 0;
            while (i < n || j < m)
            {
                if (i < n && (i + 1) * m <= (j + 1) * n)
                {
                    Triangle(inner, outer, inner + fine);
                    inner += fine;
                    i++;
                }
                else
                {
                    Triangle(inner, outer, outer + coarse);
                    outer += coarse;
                    j++;
                }
            }
        }
    }
}
