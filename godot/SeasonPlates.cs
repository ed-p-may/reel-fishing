using System;
using System.Linq;
using Godot;
using static Pages;

public sealed partial class Fishing
{
    // Clip the interpolated color grid to the same shore and island as the chart.
    private void Seasons(Node parent, Chapter page)
    {
        Copy(parent, "↑  North up        ·        Blue to gold    /    Fewer to more fish", 16, Mint);
        var row = Row(parent, 8);
        var paths = lake.Gis.GetProperty("lines").EnumerateArray()
            .Where(p => p[0].GetInt32() is 0 or 10 or 30)
            .Select(p => (Depth: p[0].GetInt32(), Line: p[1].EnumerateArray()
                .Select(pt => new Vector2(pt[0].GetSingle(), pt[1].GetSingle())).ToArray())).ToArray();
        var shore = paths.Where(p => p.Depth == 0).OrderByDescending(p => p.Line.Length).ToArray();
        var blue = new Color("12374d");
        var teal = new Color("238585");
        var green = new Color("9fd5a9");
        var amber = new Color("ffcd59");
        Color Ramp(float t) => t < .45f ? blue.Lerp(teal, t / .45f) :
            t < .7f ? teal.Lerp(green, (t - .45f) / .25f) : green.Lerp(amber, (t - .7f) / .3f);
        for (int q = 0; q < 4; q++)
        {
            var sample = Season.Read(survey, page.Fish!.Value, q);
            var stack = Stack(row, 6);
            void Center(string text, Color color) =>
                Copy(stack, text, 15, color).HorizontalAlignment = HorizontalAlignment.Center;
            Center(Season.Names[q], Gold);
            using var image = Image.CreateEmpty(Season.Width, Season.Height, false, Image.Format.Rgba8);
            for (int i = 0; i < sample.Density.Length; i++)
                image.SetPixel(i % Season.Width, i / Season.Width, Ramp(sample.Density[i] / 255f));
            var texture = ImageTexture.CreateFromImage(image);
            var map = Add(stack, new Control { CustomMinimumSize = new(0, 218) });
            map.Draw += () => {
                var grid = new Vector2(Season.Width, Season.Height) * Season.Step;
                float scale = Math.Min(map.Size.Y / grid.Y, map.Size.X / grid.X);
                Vector2 At(Vector2 p) => map.Size / 2 + p * scale;
                var outline = shore[0].Line;
                map.DrawPolygon(outline.Select(At).ToArray(), new Color[] { Colors.White },
                    outline.Select(p => Vector2.One / 2 + p / grid).ToArray(), texture);
                foreach (var path in paths)
                {
                    var line = path.Line.Select(At).ToArray();
                    if (path.Depth == 0 && path.Line != outline) map.DrawColoredPolygon(line, new Color("0c242b"));
                    map.DrawPolyline(line, path.Depth == 0 ? new Color("619796") : new Color("f1ffdf66"), 1, true);
                }
            };
            Center(page.Locations![q], Paper);
            Center($"{sample.Lo}–{sample.Hi} ft", Gold);
            var bars = Add(stack, new Control { CustomMinimumSize = new(0, 125) });
            bars.Draw += () => {
                float w = bars.Size.X;
                for (int d = 0; d <= 50; d += 10)
                {
                    bars.DrawLine(new(25, 10 + d * 2), new(w, 10 + d * 2), new Color("a4e6d44d"));
                    bars.DrawString(ThemeDB.FallbackFont, new(0, 14 + d * 2), d.ToString(), HorizontalAlignment.Right, 20, 12, Mint);
                }
                bars.DrawRect(new(.37f * w, 10 + sample.Lo * 2, w * .4f, Math.Max(2, (sample.Hi - sample.Lo) * 2)), Gold);
            };
        }
    }
}
