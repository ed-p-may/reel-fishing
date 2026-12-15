using Godot;
using static Godot.Mathf;

// A single shaft transform locates the blade, its water contact and the
// opposite hand of the stern-facing rower. Distances are hull-local metres.
public sealed class Rowing
{
    public readonly Rowboat Boat;
    private readonly FleetModels models;
    private FleetModels.Model Model => models[Boat.Current];
    public Node3D Hull => Model.Hull;
    public readonly Vector3[] Grips = new Vector3[2], Axes = new Vector3[2], Wash = new Vector3[2];
    private readonly float[] clearance = [1, 1];
    private float seated, deploying, phase, effort, steer, motor, stern, direction = 1;
    private int paddleSide = 1;
    public float Seat { get; private set; }
    public float Drive { get; private set; }
    public float Reach { get; private set; }
    public float Turn { get; private set; }
    public float Twist { get; private set; }
    public float Lean { get; private set; }
    public float Roll { get; private set; }
    public bool PickingUpBlades { get; private set; }

    public Rowing(Node3D scene, Rowboat boat)
    {
        Boat = boat;
        models = new FleetModels(scene, boat.Fleet);
    }

    public void Rain(bool wet) => models.Rain(wet);

    public Vector3 Handhold(int side)
    {
        // In the approach frame +Z points out from the hull toward the swimmer.
        var approach = new Basis(Vector3.Up, (float)(Boat.Yaw - Boat.TransferYaw));
        float rim = Boat.Spec.Kind switch
        {
            "Row" or "Utility" => .467f,
            "Canoe" => .448f,
            _ => (float)Boat.Spec.Deck
        };
        return Hull.ToGlobal(approach * new Vector3(side * .245f, rim + .056f, (float)Boat.RailRadius - .016f));
    }

    public void Frame(float dt, float time, Walker player, Casting cast)
    {
        var b = Boat;
        bool rowing = b.Aboard && cast.State == CastState.Idle;
        PickingUpBlades = rowing && Model.Shafts.Length != 0 && deploying < 1;
        // Settle facing the stern before the blades deploy.
        if (b.Transferring && !b.Leaving) stern = 1;
        else if (!b.Aboard || deploying >= 1) stern = 0;
        else if (!rowing || b.Boost) stern = Max(0, stern - 3.6f * dt);
        float progress = (float)b.Progress;
        float heel = -.095f * (float)(b.Turn * b.Speed / 16) * Sign((float)b.Travel);
        if (b.Steps is { } steps)
        {
            float across = Sin((float)(b.TransferYaw - b.Yaw)) * (b.Leaving ? -1 : 1);
            // The hull responds as the leading boot plants, then rights
            // itself as Lincoln moves inboard or pushes away.
            float load = SmoothStep(.28f, .95f, (float)steps.Crossing);
            heel = .084f * across * Sin(Pi * load);
        }
        else if (b.Climbing)
        {
            float approach = (float)(b.Yaw - b.TransferYaw);
            heel = -.104f * Sin(approach) * Sin(progress * Pi);
        }
        Roll = .025f * Sin(time * 1.78f) + heel;
        float bob = .028f * Sin(time * 1.65f);
        foreach (var other in b.Fleet)
        {
            var hull = models[other].Hull;
            hull.Position = new((float)other.X, bob, (float)other.Z);
            hull.Rotation = new(0, -(float)other.Yaw, .025f * Sin(time * 1.78f));
        }
        Hull.Rotation = new(0, -(float)b.Yaw, Roll);
        Model.Mooring.Visible = b.Moored;
        if (b.Aboard) player.Ride(b.X, b.Z, b.Spec.Deck + Hull.Position.Y);
        string kind = b.Spec.Kind;
        if (kind == "Canoe" && rowing && deploying == 0) paddleSide = b.BesidePier(1) ? -1 : 1;
        deploying = Clamp(deploying + dt * (rowing ? 1.8f : -4.6f), 0, 1);
        seated = Clamp(seated + dt * (b.Aboard && b.Seated ? 2.75f : -3.6f), 0, 1);
        if (b.Climbing && b.Seated) seated = Clamp((progress - .73f) / .27f, 0, 1);
        if (b.Steps is { } walk && b.Seated) seated = (float)(b.Leaving ? 1 - walk.Start : walk.Finish);
        float working = SmoothStep(0, 1, deploying);
        Turn = Twist = 0;
        Wash[0] = Wash[1] = Vector3.Zero;
        Seat = SmoothStep(0, 1, seated);
        effort = Lerp(effort, rowing && (b.Travel != 0 || b.Turn != 0) ? 1 : 0, 1 - Exp(-7 * dt));
        if (Model.Shafts.Length == 0)
        {
            Drive = 0;
            Lean = -.055f * working;
            Twist = -.12f * (float)b.Turn * working;
            if (Model.Seat is { } seat)
            {
                seat.Position = new(0, 0, .62f * (1 - Seat));
                Drive = effort * working * Seat;
                Reach = 1;
                for (int i = 0; i < 2; i++)
                {
                    float a = (i == 0 ? Pi : 0) + (float)b.Turn * .46f;
                    Grips[i] = new(.14f + .15f * Cos(a), 1.27f + .15f * Sin(a), -.46f);
                    Axes[i] = new(-Sin(a), Cos(a), 0);
                }
            }
            return;
        }

        bool paddle = kind is "Kayak" or "Canoe";
        motor = Clamp(motor + dt * (kind == "Utility" && rowing && b.Boost ? 2.5f : -2.5f), 0, 1);
        Drive = working * (1 - SmoothStep(0, 1, motor));
        Turn = paddle ? 0 : Pi * Max(Drive, stern);
        Reach = paddle ? Drive : SmoothStep(.68f, 1, Drive);
        steer = Lerp(steer, (float)b.Turn, 1 - Exp(-6 * dt));
        float pull = b.Travel < 0 ? -1 : 1;
        if (kind == "Canoe" && b.Travel == 0 && b.Turn != 0) pull = -Sign((float)b.Turn) * paddleSide;
        direction = Lerp(direction, pull, 1 - Exp(-7 * dt));
        float rate = paddle ? (b.Boost ? 1.21f : .79f) : kind == "Row" && b.Boost ? .77f : .54f;
        phase = (phase + dt * effort * Tau * rate) % Tau;
        float stroke = Cos(phase) * effort, drive = Sin(phase);
        if (paddle)
        {
            Paddle(kind == "Kayak", stroke, drive * effort);
            return;
        }
        Lean = -.11f - .347f * stroke * direction;
        for (int i = 0; i < 2; i++)
        {
            int side = 2 * i - 1;
            if (rowing) clearance[i] = b.BesidePier(side) ? 0 : Min(1, clearance[i] + 2.6f * dt);
            float deploy = Drive * SmoothStep(0, 1, clearance[i]);
            float sweep = -.42f * stroke * Lerp(direction, -side * Sign(steer), Abs(steer));
            float dip = -.189f - .254f * effort * SmoothStep(-.18f, .44f, drive);
            var axis = new Vector3(side * Sqrt(1 - dip * dip - sweep * sweep), dip, sweep);
            var pivot = new Vector3(side * .713f, .59f, .34f);
            Grips[1 - i] = new Vector3(side * .17f, .75f, .32f).Lerp(pivot - axis * .557f, clearance[i]);
            Axes[1 - i] = axis;

            // Raise the shaft above the gunwale before swinging out.
            pivot = new Vector3(side * .42f, .426f, -.54f).Lerp(pivot, deploy);
            pivot.Y += .29f * SmoothStep(0, .1f, deploy) * (1 - SmoothStep(.53f, 1, deploy));
            axis = Vector3.Back.Lerp(axis, deploy).Normalized();
            SetShaft(i, pivot, axis, SmoothStep(0, .32f, deploy),
                1.39f * SmoothStep(-.04f, .64f, -drive) * deploy);
            if (deploy > .95f) ContactWash(i, pivot + axis * 1.82f);
        }
    }

    private void Paddle(bool kayak, float stroke, float drive)
    {
        Vector3 pivot, axis;
        if (kayak)
        {
            // Opposite shoulders follow the alternating catch. Keep the hips quiet.
            Lean = -.11f - .035f * (2 * stroke * stroke - effort * effort);
            float dip = .72f * stroke * SmoothStep(.82f, 1, Drive);
            float sweep = -.40f * drive * direction;
            axis = new(Sqrt(1 - dip * dip - sweep * sweep), dip, sweep);
            // Carry the working hand outside the raised knee.
            pivot = new(-.135f * stroke, .857f - .03f * stroke * stroke, -.418f);
            Twist = .32f * drive * direction;
            Grips[0] = pivot - axis * .345f;
            Grips[1] = pivot + axis * .345f;
            // Lift clear of the backrest before turning the double blade.
            pivot.X = Lerp(-.345f, pivot.X, SmoothStep(.47f, 1, Drive));
            pivot.Z *= SmoothStep(0, .65f, Drive);
            pivot.Y = Lerp(.348f, pivot.Y, SmoothStep(0, .36f, Drive)) + .11f * Sin(Pi * Drive);
        }
        else
        {
            // Plant forward, pull past the knee, then lift the blade outboard
            // for recovery. The top hand presses forward as the shaft comes back.
            float reach = stroke * direction;
            float lift = SmoothStep(-.3f, .98f, -drive) * effort;
            Lean = -.105f - .10f * reach;
            Twist = .29f * reach * paddleSide;
            pivot = new Vector3(-.26f, .79f, -.345f).Lerp(
                new(.008f, 1.147f + .074f * lift, -.475f + .016f * reach), effort);
            float sweep = -.32f * reach + .03f * steer;
            float outboard = .55f + .22f * lift;
            axis = new Vector3(.992f, -.125f, 0).Lerp(
                new(outboard, -Sqrt(1 - outboard * outboard - sweep * sweep), sweep), effort).Normalized();
            pivot.X *= paddleSide;
            axis.X *= paddleSide;
            int high = paddleSide > 0 ? 0 : 1;
            Grips[high] = pivot;
            Grips[1 - high] = pivot + axis * .505f;
            pivot = new Vector3(.254f * paddleSide, .437f, -.87f).Lerp(pivot, Drive);
        }
        Axes[0] = Axes[1] = axis;
        axis = Vector3.Back.Lerp(axis, kayak ? SmoothStep(.36f, .92f, Drive) : Drive).Normalized();
        SetShaft(0, pivot, axis, 1, 0);
        if (Drive <= .95f) return;
        ContactWash(0, pivot + axis * (kayak ? -1.26f : 1.72f));
        if (kayak) ContactWash(1, pivot + axis * 1.26f);
    }

    private void SetShaft(int i, Vector3 pivot, Vector3 axis, float align, float feather)
    {
        var basis = new Basis(new Quaternion(Vector3.Up, axis));
        var broad = axis.Cross(Vector3.Back);
        if (broad.LengthSquared() > .0001f)
        {
            broad = broad.Normalized();
            if (basis.X.Dot(broad) < 0) broad = -broad;
            basis *= new Basis(Vector3.Up, basis.X.SignedAngleTo(broad, axis) * align + feather);
        }
        Model.Shafts[i].Transform = new(basis, pivot);
    }

    private void ContactWash(int i, Vector3 local)
    {
        var tip = Hull.Transform * local;
        if (tip.Y < 0) Wash[i] = new(tip.X, tip.Z, effort * Clamp(-7 * tip.Y, 0, 1));
    }
}
