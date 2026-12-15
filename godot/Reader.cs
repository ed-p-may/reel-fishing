using Godot;
using System;
using System.Linq;
using static Pages;

public sealed partial class Fishing
{
    private readonly Chapter[] chapters = Chapter.Read(FileAccess.GetFileAsString("res://reader/articles.json"));
    private readonly byte[] survey = FileAccess.GetFileAsBytes("res://data/seasons.bin");

    public void CheckGuide()
    {
        if (chapters.Length != 15) throw new InvalidOperationException("Incomplete field guide");
        foreach (var p in chapters)
        {
            if (p.Fish is int id) _ = Season.Read(survey, id, 3);
            if (p.Blocks.Any(b => b.Kind == "image") && GD.Load<Texture2D>($"res://reader/{p.Id}.webp") == null)
                throw new InvalidOperationException($"Missing illustration for {p.Id}");
        }
        GD.Print("Field guide ready");
    }

    public void Guide()
    {
        if (conditions is not { } now) return;
        var row = Row(Page(Key.G, "Field guide"), 34);
        row.SizeFlagsVertical = Fill;
        var left = Scroll(row, 16);
        var right = Scroll(row);
        var w = now.Weather;
        var state = WaterColumn.State(now);
        Link(left, "Lake Ecology    I    ›", () => Reader(), true);
        Copy(left, $"{w.Summary}    ·    {clock} ET", 21, Gold);
        Copy(left, w.Temps.Count == 0 ? "Weather unavailable. Estimates use local time and season." :
            $"Air {w.Temp}°F    ·    Wind {w.Wind} mph    ·    {w.Wet:0.00} in over the past week\n" +
            $"7-day average {w.Mean:0}°F    ·    Change {w.Trend:+0;-0;0}°F\n" +
            string.Join("    ", w.Temps.Select(t => $"{t:0}°")));
        Basin(left, state);
        Copy(left, "Estimates use season and recent weather. There are no live water or ice sensors. " +
            (state.Plume > .25 ? "Runoff is clouding Lily Brook. Try the clearer outer edge. " : "") +
            "Press B during a cast to check conditions at your lure.", 16);
        Copy(left, $"MassWildlife   /   Open-Meteo    ·    {w.Status}", 14, Mint);
        Copy(right, "Where to fish", 23, Gold);
        Copy(right, "Try these starting depths. Schools move, and a good spot can be quiet.");
        foreach (var s in Ecology.GetProfiles(state).OrderByDescending(s => s.Score))
        {
            string activity = s.Score > .95 ? "Active" : s.Score > .56 ? "Fair" : "Slow";
            Link(right, $"{s.Name}     ·     {activity}    ›", () => Reader(chapters.Single(p => p.Fish == s.Id)));
            Copy(right, s.Hi > 0 ? $"{s.Lo:0} to {s.Hi:0} ft    ·    {s.Lure}" : "No cool, oxygenated layer", 17, Mint);
            Copy(right, s.Tip);
        }
        Copy(right, "Weed beds", 21, Gold);
        Copy(right, "Look along milfoil edges east of the island and across the eastern shelf, and around lilies in the sheltered south outlet. Green strokes on the cast profile show estimated cover.");
    }

    private void Reader(Chapter? initial = null)
    {
        var page = Page(Key.I, "Lake Ecology");
        var row = Row(page, 32);
        row.SizeFlagsVertical = Fill;
        var index = Stack(row);
        index.SizeFlagsHorizontal = Control.SizeFlags.Fill;
        index.CustomMinimumSize = new(290, 0);
        Link(index, "‹    Field guide", Guide);
        var search = Add(index, new LineEdit { PlaceholderText = "Search the book", ClearButtonEnabled = true,
            CustomMinimumSize = new(0, 42) });
        var links = Scroll(index, 6);
        var article = Stack(row);
        var body = Scroll(article, 16);
        var nav = Row(article);
        var selected = initial ?? chapters[0];
        var state = WaterColumn.State(conditions!.Value);
        bool Narrow() => panel.Size.X < 950;
        void Contents(bool open)
        {
            index.Visible = open;
            article.Visible = !open || !Narrow();
            index.SizeFlagsHorizontal = Narrow() ? Fill : Control.SizeFlags.Fill;
        }
        row.Resized += () => Contents(index.Visible);
        void Index()
        {
            Clear(links);
            string group = "";
            foreach (var p in Chapter.Search(chapters, search.Text))
            {
                if (group != p.Group) Copy(links, group = p.Group, 15, Mint);
                var link = Link(links, p.Title, () => Read(p), p == selected);
                link.Alignment = HorizontalAlignment.Left;
                link.AddThemeFontSizeOverride("font_size", 15);
                link.TooltipText = p.Lead;
            }
            if (links.GetChildCount() == 0) Copy(links, "No matching articles. Try a species or habitat.");
        }
        void Read(Chapter p)
        {
            selected = p;
            Contents(!Narrow());
            Clear(body);
            Clear(nav);
            Index();
            Copy(body, p.Title, 29, Gold);
            Copy(body, p.Lead, 20, Mint);
            foreach (var block in p.Blocks)
            {
                switch (block.Kind)
                {
                    case "heading": Copy(body, block.Text, 22, Gold); break;
                    case "caption": Copy(body, block.Text, 15, Mint); break;
                    case "portrait": Portrait.Show(body, models.Model(p.Fish!.Value, 14, false), 225, distance: p.Fish == 5 ? 1.38f : 1.14f); break;
                    case "maps": Seasons(body, p); break;
                    case "basin": Basin(body, state); break;
                    case "image":
                        var image = Add(body, new TextureRect { Texture = GD.Load<Texture2D>($"res://reader/{p.Id}.webp"),
                            ExpandMode = TextureRect.ExpandModeEnum.IgnoreSize,
                            StretchMode = TextureRect.StretchModeEnum.KeepAspectCentered, TooltipText = block.Text });
                        image.Resized += () => image.CustomMinimumSize = new(0, Math.Min(400,
                            image.Size.X * image.Texture.GetHeight() / image.Texture.GetWidth()));
                        break;
                    default:
                        var text = Add(body, new RichTextLabel { BbcodeEnabled = true, Text = block.Text.Replace("[url=", "[color=#a4e6d4][url=")
                            .Replace("[/url]", "[/url][/color]"), FitContent = true, ScrollActive = false });
                        text.AddThemeFontSizeOverride("normal_font_size", 18);
                        text.AddThemeColorOverride("default_color", Paper);
                        text.MetaClicked += id => Read(chapters.Single(c => c.Id == id.AsString()));
                        break;
                }
            }
            int n = Array.IndexOf(chapters, p);
            Link(nav, "Contents", () => { Contents(Narrow() || !index.Visible); if (index.Visible) search.GrabFocus(); });
            Link(nav, "‹   Previous", () => Read(chapters[n - 1])).Disabled = n == 0;
            Copy(nav, $"{n + 1}  /  {chapters.Length}", 16, Mint).HorizontalAlignment = HorizontalAlignment.Center;
            Link(nav, "Next   ›", () => Read(chapters[n + 1])).Disabled = n == chapters.Length - 1;
            ((ScrollContainer)body.GetParent()).ScrollVertical = 0;
        }
        search.TextChanged += _ => Index();
        search.TextSubmitted += term => {
            if (Chapter.Search(chapters, term).FirstOrDefault() is { } result) { search.ReleaseFocus(); Read(result); }
        };
        Link(index, "Return to article", () => Contents(false));
        Read(selected);
    }

    private void Basin(Node parent, WaterState state)
    {
        var (lo, hi) = Ecology.Refuge(state);
        var basin = WaterColumn.Basin(state);
        var grid = Add(parent, new Control { CustomMinimumSize = new(0, 264) });
        grid.Draw += () => {
            float w = grid.Size.X;
            void Label(float x, float y, string text) => grid.DrawString(ThemeDB.FallbackFont, new(x, y), text,
                HorizontalAlignment.Left, -1, 15, Paper);
            Label(8, 18, "Depth");
            Label(w * .20f, 18, "Water °F");
            Label(w * .59f, 18, "O₂ mg/L");
            int y = 49;
            foreach (int d in new[] { 1, 10, 16, 21, 25, 30, 40, 50 })
            {
                var sample = WaterColumn.Sample(state, basin, d);
                double temp = Math.Floor(32.5 + sample.Temp * 1.8);
                if (d >= lo && d <= hi) grid.DrawRect(new(0, y - 19, w, 28), new Color("2a5d4a"));
                Label(8, y, d + " ft");
                grid.DrawRect(new(.2f*w, y - 10, (float)(temp - 30) / 60 * .24f*w, 10), Gold);
                Label(.46f*w, y, $"{temp}°");
                grid.DrawRect(new(.59f*w, y - 10, (float)sample.Oxygen / 15 * .26f*w, 10), Mint);
                Label(.87f*w, y, $"{sample.Oxygen:0.0}");
                y += 29;
            }
        };
        Copy(parent, $"Deep basin estimate at {clock} ET. " + (lo == 0 ? "No qualifying trout layer." :
            $"Trout water ({lo} to {hi} ft) is shaded green.") + " Bars start at 30°F and zero oxygen.", 15, Mint);
    }
}
