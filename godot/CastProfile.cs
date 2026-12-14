using Godot;
using System;

// Marks use a four-metre slice through the same residents as the encounter test.
public partial class CastProfile : Control
{
    private readonly (double Bed, double Cover)[] samples = new (double, double)[WaterColumn.Intervals + 1];
    private double x, z, yaw, range, limit, last = -1;
    private Casting cast = null!;
    private Population population = null!;

    public void UpdateSection(Casting sim, Population pop, Walker walker, bool enabled)
    {
        bool refresh = !Visible;
        Visible = enabled && sim.InWater;
        if (!Visible) return;
        if (!refresh && pop.Time - last < 1d / 6) return;
        last = pop.Time;
        cast = sim;
        population = pop;
        x = walker.X;
        z = walker.Z;
        yaw = cast.Yaw;
        range = Math.Max(sim.CastDistance, sim.Range);
        limit = pop.Column.Sounding(x, z, yaw, range, pop.Environment.Month, samples);
        QueueRedraw();
    }

    public override void _Draw()
    {
        if (cast == null || !cast.InWater) return;
        const float left = 16, top = 42, height = 112;
        float width = Size.X - 53;
        float Y(double depth) => top + (float)(depth / limit) * height;
        void Text(float x, float y, string value) =>
            DrawString(ThemeDB.FallbackFont, new(x, y), value, HorizontalAlignment.Left, -1, 13, new Color("e3f4ee"));
        DrawRect(new Rect2(Vector2.Zero, Size), new Color("0c282eea"));
        DrawRect(new Rect2(left, top, width, height), new Color("1e5964"));
        var column = population.Column;
        var state = population.Environment;
        var site = column.Station(state, cast.Point.X, cast.Point.Z, cast.Bed,
            column.Plants(cast.Point.X, cast.Point.Z, state.Month));
        var water = WaterColumn.Sample(state, site, cast.Depth);
        Text(left, 25, $"Est. {water.Temp * 1.8 + 32:0}°F    ·    O₂ {water.Oxygen:0.0} mg/L" + (water.Silt > .28 ? "    ·    Silty" : ""));
        for (int d = 0; d <= limit; d += limit > 25 ? 10 : 5)
        {
            DrawLine(new(left, Y(d)), new(left + width, Y(d)), new Color("ddfff43e"));
            Text(left + width + 6, Y(d) + 4, d.ToString());
        }
        for (int i = 0; i <= WaterColumn.Intervals; i++)
        {
            float u = left + width * i / WaterColumn.Intervals, v = Y(samples[i].Bed);
            DrawLine(new(u, v), new(u, top + height), new Color("776347"), width / WaterColumn.Intervals + 1);
            if (samples[i].Cover > .15) DrawLine(new(u, v), new(u + MathF.Sin(i), Math.Max(top, v - 14 * (float)samples[i].Cover)), new Color("a4c388"));
        }
        foreach (var fish in population.Fish)
        {
            if (Casting.ProfileDistance(fish, x, z, yaw, range) is not double along || fish.Depth >= samples[(int)Math.Round(WaterColumn.Intervals * along / range)].Bed) continue;
            float u = left + (float)(width * along / range), v = Y(fish.Depth);
            DrawPolyline([new(u - 3, v + 1), new(u, v - 1), new(u + 3, v + 1)], new Color("d3f3ef"), 1.6f);
        }
        var lure = new Vector2(left + (float)(width * cast.Range / range), Y(cast.Depth));
        var gold = new Color("ffcf76");
        DrawLine(new(left, top - 4), lure, Colors.White);
        if (cast.Bed > cast.Depth) DrawDashedLine(lure, new(lure.X, Y(cast.Bed)), gold, 1, 3);
        DrawCircle(lure, 4, gold);
        Text(left, 178, $"{cast.Range / .3048:0} ft out      ·      {cast.Bed - cast.Depth:0.0} ft above bed");
    }
}
