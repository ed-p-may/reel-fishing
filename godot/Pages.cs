using Godot;
using System;

// Common layout for the field guide, map, tackle and reader.
internal static class Pages
{
    internal static readonly Color Mint = new("a4e6d4"), Gold = new("ffd084"), Paper = new("f3f3df");
    internal const Control.SizeFlags Fill = Control.SizeFlags.ExpandFill;

    internal static T Add<T>(Node parent, T child) where T : Node
    {
        parent.AddChild(child);
        return child;
    }

    internal static void Clear(Node parent)
    {
        foreach (Node node in parent.GetChildren())
        {
            parent.RemoveChild(node);
            node.QueueFree();
        }
    }

    internal static VBoxContainer Stack(Node parent, int gap = 12)
    {
        var box = Add(parent, new VBoxContainer { SizeFlagsHorizontal = Fill });
        box.AddThemeConstantOverride("separation", gap);
        return box;
    }

    internal static HBoxContainer Row(Node parent, int gap = 12)
    {
        var row = Add(parent, new HBoxContainer());
        row.AddThemeConstantOverride("separation", gap);
        return row;
    }

    internal static Label Copy(Node parent, string text, int size = 17, Color? color = null)
    {
        var label = Add(parent, new Label { Text = text, AutowrapMode = TextServer.AutowrapMode.WordSmart,
            SizeFlagsHorizontal = Fill, MouseFilter = Control.MouseFilterEnum.Ignore });
        label.AddThemeFontSizeOverride("font_size", size);
        label.AddThemeColorOverride("font_color", color ?? Paper);
        return label;
    }

    internal static Button Link(Node parent, string text, Action select, bool active = false)
    {
        var b = Add(parent, new Button { Text = text, CustomMinimumSize = new(0, 40),
            MouseDefaultCursorShape = Control.CursorShape.PointingHand });
        Style(b, active);
        b.Pressed += select;
        return b;
    }

    internal static void Style(Button b, bool active)
    {
        foreach (var state in new[] { "normal", "hover", "pressed", "focus" })
        {
            var style = new StyleBoxFlat { BgColor = new Color(state switch {
                "normal" => active ? "33635e" : "1a4046", "focus" => "5accb62b", _ => "326669" }),
                ContentMarginLeft = 14, ContentMarginRight = 14 };
            style.SetCornerRadiusAll(8);
            b.AddThemeStyleboxOverride(state, style);
        }
        b.AddThemeColorOverride("font_color", active ? Gold : Paper);
        b.AddThemeColorOverride("font_focus_color", Gold);
    }

    internal static VBoxContainer Scroll(Node parent, int gap = 12)
    {
        var scroll = Add(parent, new ScrollContainer { HorizontalScrollMode = ScrollContainer.ScrollMode.Disabled,
            SizeFlagsHorizontal = Fill, SizeFlagsVertical = Fill, FollowFocus = true });
        return Stack(scroll, gap);
    }
}
