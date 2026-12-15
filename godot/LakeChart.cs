using Godot;
using System;
using System.Linq;
using static Pages;

public sealed partial class Fishing
{
    private static void BookIcon(Control canvas, Vector2 center)
    {
        canvas.DrawCircle(center, 18, Mint);
        var ink = new Color("164045");
        foreach (int side in new[] { -1, 1 })
            canvas.DrawColoredPolygon([center + new Vector2(side, -5), center + new Vector2(side * 10, -8),
                center + new Vector2(side * 10, 5), center + new Vector2(side, 8)], ink);
    }

    private static string Cover(double cover) => cover > .55 ? "Thick" : cover > .22 ? "Patchy" : "Sparse";
    private static readonly Vector2 ChartCenter = new(-60, 132);

    private readonly Control miniMap = new() { ClipContents = true, MouseDefaultCursorShape = Control.CursorShape.PointingHand };
    private readonly Control compass = new() { MouseFilter = Control.MouseFilterEnum.Ignore };
    private Vector2[][] roads = [];
    private (int Depth, Vector2[] Points)[] outlines = [];
    private Vector2 miniCenter = Vector2.Inf;
    private double lastYaw = double.NaN;
    private const float MiniScale = 146f / 590;

    private void SetUpMiniMap()
    {
        static Vector2[] Points(System.Text.Json.JsonElement line) =>
            line.EnumerateArray().Select(p => new Vector2(p[0].GetSingle(), p[1].GetSingle())).ToArray();
        roads = lake.Gis.GetProperty("roads").EnumerateArray().Select(Points).ToArray();
        outlines = lake.Gis.GetProperty("lines").EnumerateArray()
            .Select(l => (Depth: l[0].GetInt32(), Points: Points(l[1])))
            .OrderBy(l => l.Depth).ThenByDescending(l => l.Points.Length).ToArray();
        Place(miniMap, Control.LayoutPreset.TopRight, -166, 78, 146, 146);
        miniMap.AddChild(compass);
        miniMap.Draw += () => {
            Vector2 At(double x, double z) => miniMap.Size / 2 + (new Vector2((float)x, (float)z) - miniCenter) * MiniScale;
            DrawChart(miniMap, At, MiniScale, true);
            miniMap.DrawString(ThemeDB.FallbackFont, new(8, 21), "↑ N", HorizontalAlignment.Left, -1, 14, Paper);
        };
        compass.Draw += () => Direction(compass, miniMap.Size / 2);
        miniMap.GuiInput += e => {
            if (e is InputEventMouseButton { ButtonIndex: MouseButton.Left, Pressed: true }) Chart();
        };
    }

    private void UpdateMiniMap(bool caught)
    {
        miniMap.Visible = !caught && panel.Size.X >= 1080;
        if (!miniMap.Visible) return;
        var pos = new Vector2((float)player.X, (float)player.Z);
        if (miniCenter.DistanceSquaredTo(pos) >= 9)
        {
            miniCenter = pos;
            miniMap.QueueRedraw();
        }
        if (lastYaw != player.Yaw) { lastYaw = player.Yaw; compass.QueueRedraw(); }
    }

    private void Direction(Control map, Vector2 pos)
    {
        Vector2 Arrow(float x, float y) => pos + new Vector2(x, y).Rotated((float)player.Yaw);
        map.DrawColoredPolygon([Arrow(0, -14), Arrow(8, 9), pos, Arrow(-8, 9)], new Color("ff7654"));
    }

    // Keep dash spacing in screen pixels across the different survey point densities.
    private static void Intermediate(Control map, Vector2[] path)
    {
        var strokes = new System.Collections.Generic.List<Vector2>();
        double phase = 0;
        for (int i = 1; i < path.Length; i++)
        {
            var start = path[i - 1];
            var step = path[i] - start;
            float length = step.Length();
            for (double at = 0; at < length;)
            {
                double run = Math.Min(4 - phase % 4, length - at);
                if (phase < 4)
                {
                    strokes.Add(start + step * (float)(at / length));
                    strokes.Add(start + step * (float)((at + run) / length));
                }
                at += run;
                phase = (phase + run) % 8;
            }
        }
        if (strokes.Count > 0) map.DrawMultiline(strokes.ToArray(), new Color("b2e2de9f"), 1);
    }

    private void DrawChart(Control map, Func<double, double, Vector2> At, float scale, bool mini)
    {
        map.DrawRect(new(Vector2.Zero, map.Size), new Color("405446"));
        foreach (var road in roads)
        {
            var points = road.Select(p => At(p.X, p.Y)).ToArray();
            if (points.Length > 1) map.DrawPolyline(points, new Color("b4b39c"), 1.3f);
        }
        if (!mini) foreach (var house in lake.Gis.GetProperty("houses").EnumerateArray())
            map.DrawRect(new(At(house[0].GetDouble(), house[1].GetDouble()),
                new Vector2(house[2].GetSingle(), house[3].GetSingle()) * scale), new Color("eddeac68"));
        foreach (var line in outlines)
        {
            int depth = line.Depth;
            var points = line.Points.Select(p => At(p.X, p.Y)).ToArray();
            var fill = points.Length < 100 && depth == 0 ? new Color("405446") :
                new Color("58a49e").Lerp(new Color("10354d"), depth / 52f);
            map.DrawColoredPolygon(points, fill);
            if (depth % 10 == 5) Intermediate(map, points);
            else map.DrawPolyline(points, depth == 0 ? Gold : new Color("b2e2deac"), depth == 0 ? 2 : 1, true);
        }
        foreach (var d in lake.Docks) map.DrawRect(new(At(d.X, d.Z) - Vector2.One * 3, Vector2.One * 6), Gold);
        foreach (var b in boat.Fleet) map.DrawCircle(At(b.X, b.Z), 2.6f, Colors.White);
        foreach (var start in new[] { lake.RampStart, lake.BeachStart, lake.DockStart })
            map.DrawCircle(At(start.X, start.Z), 5, Gold);
    }

    private void Chart()
    {
        var row = Row(Page(Key.M, "Stockbridge Bowl"), 28);
        row.SizeFlagsVertical = Fill;
        var map = Add(row, new Control { SizeFlagsHorizontal = Fill, ClipContents = true });
        var side = Scroll(row, 11);
        var info = Copy(side, "Point at the chart for depth, distance or boat details.", 19, Gold);
        info.CustomMinimumSize = new(0, 75);
        Copy(side, "Travel    ·    Brings in the line and leaves your boat", 16, Mint);
        var travel = Row(side, 6);
        Link(travel, "Dock   1", () => Travel(Key.Key1));
        Link(travel, "Ramp   2", () => Travel(Key.Key2));
        Link(travel, "Beach   3", () => Travel(Key.Key3));
        string Toggle() => showNotes ? "Hide fishing notes" : "Show fishing notes";
        var notes = Add(side, new VBoxContainer());
        var toggle = Link(side, Toggle(), () => { });
        toggle.Pressed += () => {
            notes.Visible = showNotes = !showNotes;
            toggle.Text = Toggle();
            map.QueueRedraw();
        };
        notes.Visible = showNotes;
        foreach (var spot in Advice.Spots)
            Link(notes, spot.Name + "    ›", () => Lesson(spot));
        Copy(side, "North up    ·    Contours every 5 ft\nGold squares are docks, circles are access points. White dots are boats. Hide notes to probe beneath them.", 16, Mint);
        Copy(side, "MassWildlife survey. Winter drawdown and ice are omitted. For play only.", 14);

        float Scale() => Math.Min(map.Size.Y / 2620, map.Size.X / 1830);
        Vector2 At(double x, double z) => map.Size / 2 + (new Vector2((float)x, (float)z) - ChartCenter) * Scale();
        map.Draw += () => {
            DrawChart(map, At, Scale(), false);
            void Name(double x, double z, string name) =>
                map.DrawString(ThemeDB.FallbackFont, At(x, z) - Vector2.Right * 48, name, HorizontalAlignment.Center, 96, 14, Paper);
            Name(-710, -818, "Boat ramp");
            Name(265, 997, "Town Beach");
            Name(-560, 671, "Kwuniikwat");
            Name(110, -320, "40 ft");
            Name(68, 528, "30 ft");
            map.DrawString(ThemeDB.FallbackFont, new(18, 30), "↑  N", HorizontalAlignment.Left, -1, 18, Paper);
            Direction(map, At(player.X, player.Z));
            if (showNotes) foreach (var spot in Advice.Spots) BookIcon(map, At(spot.X, spot.Z));
        };
        map.GuiInput += e => {
            if (e is not InputEventMouse mouse) return;
            var cursor = mouse.Position;
            if (showNotes)
                foreach (var spot in Advice.Spots)
                    if (cursor.DistanceTo(At(spot.X, spot.Z)) < 19)
                    {
                        info.Text = spot.Name + "    ·    Read fishing note";
                        if (e is InputEventMouseButton { Pressed: true, ButtonIndex: MouseButton.Left }) Lesson(spot);
                        return;
                    }
            var nearest = boat.Fleet.MinBy(b => cursor.DistanceSquaredTo(At(b.X, b.Z)))!;
            if (cursor.DistanceTo(At(nearest.X, nearest.Z)) < 6)
            {
                var s = nearest.Spec;
                info.Text = $"{s.Name}    ·    {s.Drive}\n{(s.Adjustable ? "Sit or stand" : nearest.Seated ? "Seated" : "Standing")}    ·    {s.Draft} ft draft";
                return;
            }
            var p = ChartCenter + (cursor - map.Size / 2) / Scale();
            double depth = lake.Depth(p.X, p.Y);
            double distance = double.Hypot(p.X - player.X, p.Y - player.Z) / .3048;
            info.Text = (depth > 0 ? $"{depth:0.0} ft deep" : "On land") + $"    ·    {distance:0} ft away" +
                (depth > 0 ? "\n" + Cover(population.Column.Plants(p.X, p.Y, conditions!.Value.Month)) + " cover" : "");
        };
    }

    private void Lesson(LessonSpot spot)
    {
        var now = conditions!.Value;
        var lesson = Advice.At(population.Column, spot, now, population.Profiles);
        var row = Row(Page(Key.None, spot.Name), 36);
        row.SizeFlagsVertical = Fill;
        var left = Scroll(row, 19);
        Copy(left, $"{lesson.Season}    ·    {clock}    ·    {lesson.Trend}", 18, Gold);
        Copy(left, spot.Lesson, 21);
        if (lesson.Note.Length > 0) Copy(left, lesson.Note, 17, Mint);
        var targets = Stack(left, 8);
        Link(left, "View all spots on the map    M", Chart);
        Copy(left, now.Weather.Status + "    ·    Conditions are simulated and fish move around.", 15, Mint);
        var right = Scroll(row);
        void Select(LessonPlan plan)
        {
            Clear(right);
            foreach (Button b in targets.GetChildren()) Style(b, b.Text == plan.Name);
            var site = lesson.Site;
            var station = site.Station;
            Copy(right, $"{plan.Name}    ·    {(plan.Feet == 0 ? "Surface" : $"Try {plan.Feet} ft")}", 22, Gold);
            Copy(right, $"{station.Bed:0.0} ft bottom    ·    {Cover(station.Cover)} cover");
            Section(right, site, now.Month, plan.Feet);
            Copy(right, $"At target depth    ·    {32 + plan.Env.Temp * 1.8:0}°F    ·    {plan.Env.Oxygen:0.0} mg/L oxygen", 16, Mint);
            Portrait.Show(right, models.BaitModel(plan.Lure), 112);
            Copy(right, Casting.Lures[plan.Lure] + "    ·    " + Casting.Actions[plan.Action], 20, Gold);
            Copy(right, (plan.Slow ? "Slow bite. " : "") + plan.Start + " " + plan.Why);
            if (cast.State != CastState.Idle) Copy(right, "Bring your line in to change tackle.", 17, Gold);
            else Link(right, "Use this lure and retrieve", () => {
                cast.Lure = plan.Lure;
                cast.Action = plan.Action;
                ClosePage();
                message = Casting.Lures[cast.Lure] + "    ·    " + Casting.Actions[cast.Action];
                notice = 2;
            }, true);
        }
        foreach (var plan in lesson.Plans) Link(targets, plan.Name, () => Select(plan));
        if (lesson.Plans.Count > 0) Select(lesson.Plans[0]);
        else Copy(right, "Conditions are poor for these fish here. Try another spot.");
    }

    private void Section(Node parent, HabitatSite site, int month, int feet)
    {
        var graph = Add(parent, new Control { CustomMinimumSize = new(0, 143) });
        var samples = new (double Bed, double Cover)[WaterColumn.Intervals + 1];
        double limit = population.Column.Sounding(site.X - 18 * Math.Sin(site.Bearing),
            site.Z + 18 * Math.Cos(site.Bearing), site.Bearing, 36, month, samples);
        graph.Draw += () => {
            float w = graph.Size.X;
            float Y(double d) => 12 + (float)(116 * d / limit);
            graph.DrawRect(new(Vector2.Zero, graph.Size), new Color("1e5964"));
            graph.DrawLine(new(0, 12), new(w, 12), Mint);
            for (int i = 0; i < samples.Length; i++)
            {
                var (bed, cover) = samples[i];
                float x = w * i / WaterColumn.Intervals, y = Y(bed);
                graph.DrawLine(new(x, y), new(x, 143), new Color("776347"), w / WaterColumn.Intervals + 1);
                if (cover > .15) graph.DrawLine(new(x, y), new(x + MathF.Sin(i), Math.Max(12, y - 18 * (float)cover)), Mint, 2);
            }
            var target = new Vector2(w / 2, Y(feet));
            graph.DrawDashedLine(new(0, target.Y), new(w, target.Y), Gold, 1, 5);
            graph.DrawLine(new(w / 2, 0), target, Paper);
            graph.DrawCircle(target, 6, Gold);
        };
    }
}
