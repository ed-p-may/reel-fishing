using System;
using System.IO;

if (args.Length > 0 && args[0] == "catches") return BookChecks.Migrate(args[1..]);

try
{
    if (args.Length > 0 && args[0] == "ecology")
        return FieldChecks.Run(new Lake(name => File.ReadAllBytes(Path.Combine("data", name))), args[1..]);
    LakeChecks.Run(args.Length == 0 ? "data" : args[0], "native-tests/terrain.json");
}
catch (Exception error) when (error is IOException or InvalidDataException or UnauthorizedAccessException)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
Console.WriteLine("Terrain samples, starts, boundaries and malformed input checks passed.");

await SkyChecks.Run();
SkyEventChecks.Run();

var lake = new Lake(name => File.ReadAllBytes(Path.Combine(args.Length == 0 ? "data" : args[0], name)));
WaterChecks.Run(lake);
FloraChecks.Run(lake);
CastChecks.Run(lake);
FishMotionChecks.Run();
WalkChecks.Run(lake);
AmbienceChecks.Run(lake);
RowboatChecks.Run(lake);
SwimChecks.Run(lake);
TrafficChecks.Run(lake);
ShoreChecks.Run(lake, args.Length == 0 ? "data" : args[0]);
FleetChecks.Run(lake);
BookChecks.Run();
EcologyChecks.Run(lake);
BehaviorChecks.Run(lake);
CatchChecks.Run(lake);
AdviceChecks.Run(lake);
Seasonal.Run(lake, args.Length == 0 ? null : args[0]);
var mesh = new Terrain(lake);
double area = 0;
for (int i = 0; i < mesh.Indices.Count; i += 3)
{
    var a = mesh.Points[mesh.Indices[i]];
    var b = mesh.Points[mesh.Indices[i + 1]];
    var c = mesh.Points[mesh.Indices[i + 2]];
    double twiceArea = (b.X - a.X) * (c.Z - a.Z) - (c.X - a.X) * (b.Z - a.Z);
    if (!(twiceArea > 0)) throw new InvalidDataException($"Inverted triangle at {a}");
    area += twiceArea / 2;
}
if (area != 16000 * 16000 || mesh.Indices.Count != 1548212 * 3)
    throw new InvalidDataException($"Unexpected terrain area {area} or count {mesh.Indices.Count / 3}");
Console.WriteLine($"Verified {mesh.Indices.Count / 3} triangles covering {area} square metres.");

// Basin, island and access grading.
if (lake.Depth(-150, -100) <= 49 || lake.Depth(-362, 720) != 0)
    throw new InvalidDataException("Basin or island changed.");
foreach (var (left, top, right, bottom) in Lake.Patches)
for (int x = left; x <= right; x += 2)
for (int z = top; z <= bottom; z += 2)
{
    if (Lake.AccessHeight(x, z, -0.21) != -0.21 || Lake.AccessHeight(x, z, 0) != 0 ||
        ((x == left || x == right || z == top || z == bottom) && Lake.AccessHeight(x, z, 3) != 3))
        throw new InvalidDataException($"Grading changed shoreline or patch boundary at {x}, {z}");
}

// Every 4 m or 64 m boundary edge occurs once in the
// transition. A shared inner-to-outer edge must occur twice.
var strip = mesh.JoinTriangles();
var edges = new System.Collections.Generic.Dictionary<(int, int), int>();
double joinArea = 0;
for (int i = mesh.JoinStart; i < mesh.Indices.Count; i += 3)
{
    int a = mesh.Indices[i], b = mesh.Indices[i + 1], c = mesh.Indices[i + 2];
    var ab = mesh.Points[b] - mesh.Points[a];
    var ac = mesh.Points[c] - mesh.Points[a];
    joinArea += (ab.X * ac.Z - ab.Z * ac.X) / 2;
    foreach (var (u, v) in new[] { (a, b), (b, c), (c, a) })
    {
        var edge = (Math.Min(u, v), Math.Max(u, v));
        edges.TryGetValue(edge, out int seen);
        edges[edge] = seen + 1;
    }
}
if (joinArea != 4 * (1536 * 1536 - 1500 * 1500)) throw new InvalidDataException("Hill join area changed.");
foreach (var ((i, j), count) in edges)
{
    var a = mesh.Points[i];
    var b = mesh.Points[j];
    float r = Math.Max(Math.Abs(a.X), Math.Abs(a.Z)), s = Math.Max(Math.Abs(b.X), Math.Abs(b.Z));
    if (r != 1500 && r != 1536 || count != (r == s ? 1 : 2) ||
        (r == s && Math.Abs(a.X - b.X) + Math.Abs(a.Z - b.Z) != (r == 1500 ? 4 : 64)))
        throw new InvalidDataException($"Incorrect seam at {a}, {b}.");
}

// Exercise the camera floor against actual mesh triangles in all regions.
for (int i = 0; i < mesh.Indices.Count; i += 3)
{
    if (i < mesh.JoinStart && i / 3 % 113 != 0) continue;
    var p = (mesh.Points[mesh.Indices[i]] + mesh.Points[mesh.Indices[i + 1]] + mesh.Points[mesh.Indices[i + 2]]) / 3;
    if (Math.Abs(Terrain.Floor(lake, strip, p.X, p.Z) - p.Y) > 0.01)
        throw new InvalidDataException($"Mesh height mismatch at {p}.");
}
Console.WriteLine("Basin, island, access grades, hill edges and camera clearance passed.");
return 0;
