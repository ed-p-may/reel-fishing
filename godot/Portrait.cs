using Godot;
using static Pages;

// Preview copies never move the tackle on the line. Static plates render once.
public partial class Portrait : TextureRect
{
    private Node3D model = null!;
    private SubViewport studio = null!;
    private bool hover, focus;

    public static Portrait Show(Node parent, Node3D model, int height, Button? choice = null, float distance = 1.14f)
    {
        var plate = Add(parent, new Portrait {
            ExpandMode = ExpandModeEnum.IgnoreSize, StretchMode = StretchModeEnum.KeepAspectCentered,
            CustomMinimumSize = new(0, height), MouseFilter = MouseFilterEnum.Ignore, model = model });
        plate.studio = Add(plate, new SubViewport { Size = new(840, 460), OwnWorld3D = true, TransparentBg = true,
            RenderTargetUpdateMode = SubViewport.UpdateMode.Once });
        plate.Texture = plate.studio.GetTexture();
        Add(plate.studio, new Camera3D { Near = .01f, Fov = 38, Position = Vector3.Back * distance });
        Add(plate.studio, new DirectionalLight3D { Rotation = new(-.64f, -.58f, 0), LightEnergy = 1.6f });
        Add(plate.studio, new WorldEnvironment { Environment = new Godot.Environment {
            AmbientLightSource = Godot.Environment.AmbientSource.Color, AmbientLightColor = new Color("ddefff"),
            AmbientLightEnergy = .9f } });
        model.Scale = Vector3.One;
        Add(plate.studio, model);
        plate.SetProcess(false);
        if (choice != null && DisplayServer.AccessibilityShouldReduceAnimation() != 1)
        {
            choice.MouseEntered += () => { plate.hover = true; plate.Turn(); };
            choice.MouseExited += () => { plate.hover = false; plate.Turn(); };
            choice.FocusEntered += () => { plate.focus = true; plate.Turn(); };
            choice.FocusExited += () => { plate.focus = false; plate.Turn(); };
        }
        return plate;
    }

    private void Turn()
    {
        bool spin = hover || focus;
        SetProcess(spin);
        if (!spin) model.Rotation = Vector3.Zero;
        studio.RenderTargetUpdateMode = spin ? SubViewport.UpdateMode.Always : SubViewport.UpdateMode.Once;
    }

    public override void _Process(double delta) => model.RotateY((float)delta * 1.55f);
}

public sealed partial class Fishing
{
    private void TackleBox()
    {
        bool canChange = CanChangeKit; // Opening a page stops the boat and cancels input.
        var page = Page(Key.T, "Tackle box");
        if (foundKit)
        {
            var kit = Link(page, player.Swim.Scuba ? "Stow scuba kit" : "Wear scuba kit", () => {
                ChangeKit();
                ClosePage();
            });
            kit.Disabled = !canChange;
            if (kit.Disabled) Copy(page, "Bring the line in and stop on shore, a dock or a boat to change.", 16, Mint);
            if (player.Swim.Scuba)
            {
                Copy(page, "Swim out or jump in. Hold W and look down to dive, look up to surface. Release W to hover.", 17, Mint);
                return;
            }
        }
        Copy(page, cast.State == CastState.Idle ? "Choose a lure. Hover or use Tab to turn it in the light." :
            "Choosing a different lure will bring your line in.", 17, Mint);
        string[] tips = [
            "Count it down as it flutters, then reel steadily. Pause to let it sink back to depth.",
            "Reel to dive along drop-offs. Pause so it floats up over shallow weeds.",
            "Twitch twice and pause. It suspends in place. Pause longer in cold water.",
            "Let it hit bottom, lift your rod tip, and watch for the line to move.",
            "Pop it over shallow cover at dawn or dusk. Let the rings fade between pulls.",
            "Count it down to depth, work small lifts, and watch for bites on the drop." ];
        var grid = Add(Scroll(page), new GridContainer { Columns = 3 });
        grid.AddThemeConstantOverride("h_separation", 14);
        grid.AddThemeConstantOverride("v_separation", 14);
        for (int i = 0; i < tips.Length; i++)
        {
            int id = i;
            var b = Link(grid, "", () => {
                if (id != cast.Lure) cast.Reset();
                cast.Lure = id;
                ClosePage();
            }, id == cast.Lure);
            b.SizeFlagsHorizontal = Fill;
            b.CustomMinimumSize = new(0, 264);
            b.AccessibilityName = Casting.Lures[id];
            var stack = Stack(b, 5);
            stack.MouseFilter = Control.MouseFilterEnum.Ignore;
            stack.SetAnchorsAndOffsetsPreset(Control.LayoutPreset.FullRect, margin: 14);
            Portrait.Show(stack, models.BaitModel(i), 121, b);
            Copy(stack, Casting.Lures[i] + (id == cast.Lure ? "   ·   Tied on" : ""), 18, Gold);
            Copy(stack, tips[i], 15);
        }
    }
}
