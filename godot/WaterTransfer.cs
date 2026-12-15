using Godot;
using static Godot.Mathf;

public sealed partial class Angler
{
    // Match the actual outgoing pose, including a partial rowing stroke or kick.
    // Keep interpolation local to each joint so the limbs retain their lengths.
    private Quaternion[]? previousJoints;
    private Transform3D previousBody;
    private Basis previousHeading;
    private float transition = 1;
    private bool crossing, enteringWater;

    private void TransitionPose(Walker w, Rowboat boat, float dt)
    {
        bool active = boat.Jumping || boat.Climbing;
        if (active != crossing)
        {
            crossing = active;
            transition = 0;
            enteringWater = !active && !boat.Aboard;
            previousBody = body.Transform;
            if (enteringWater) previousBody.Origin.Y -= (float)w.Feet;
            previousHeading = heading.Basis;
            previousJoints ??= new Quaternion[parentIdx.Length];
            for (int i = 0; i < previousJoints.Length; i++)
                previousJoints[i] = skeleton.GetBonePoseRotation(i);
        }
        if (active)
            transition = (float)boat.Progress / (boat.Jumping ? .34f : .31f);
        else if (boat.Progress == 0 || boat.Transferring)
            transition = 1; // Chart travel or a new pier transfer.
        else if (transition < 1)
            transition += dt / (enteringWater && w.Swim.Swimming ? .46f : .19f);
    }

    private void BlendTransition(Walker w)
    {
        if (transition >= 1 || previousJoints == null) return;
        float f = SmoothStep(0, 1, transition);
        heading.Basis = previousHeading.Slerp(heading.Basis, f);
        var target = body.Transform;
        var pose = previousBody.InterpolateWith(target, f);
        if (enteringWater && w.Swim.Swimming)
        {
            // Carry the downward speed through the splash, dip, then surface.
            float drop = SmoothStep(0, .86f, transition) + .9f * transition * Pow(1 - transition, 3);
            pose.Origin.Y = Lerp(previousBody.Origin.Y, target.Origin.Y, drop) -
                .16f * Pow(Sin(Pi * SmoothStep(.42f, 1, transition)), 2);
        }
        body.Transform = pose;
        for (int i = 0; i < previousJoints.Length; i++)
        {
            var q = previousJoints[i].Slerp(skeleton.GetBonePoseRotation(i), f);
            skeleton.SetBonePoseRotation(i, q);
            var local = new Transform3D(new Basis(q), restLocal[i].Origin);
            poseGlobal[i] = parentIdx[i] < 0 ? local : poseGlobal[parentIdx[i]] * local;
        }
    }

    private void Overboard(Rowing row)
    {
        tackle.Rod.Visible = false;
        var boat = row.Boat;
        float p = (float)boat.Progress;
        float turn = boat.Jumping ? 0 : SmoothStep(.68f, 1, p);
        float yaw = LerpAngle(-(float)boat.TransferYaw, row.Turn - (float)boat.Yaw, turn);
        heading.Basis = Rotate(0, yaw) * Rotate(0, 0, row.Roll * turn);
        float load = 1 - SmoothStep(.24f, .46f, p);
        float flight = SmoothStep(.27f, .55f, p) - SmoothStep(.61f, .97f, p);
        float pull = SmoothStep(.23f, .55f, p) - SmoothStep(.63f, .97f, p);
        float lean = boat.Jumping ? -.12f - .43f * load - .09f * flight : -.34f - .73f * pull + .31f * turn;
        float twist = boat.Jumping ? -.16f * flight : .17f * pull;
        rotation = Rotate(lean, twist, boat.Jumping ? -.075f * flight : -.12f * pull);

        float hip = pelvisHeight - .28f * load - .05f * flight;
        if (boat.Climbing)
        {
            float deck = (float)boat.Spec.Deck + row.Hull.Position.Y;
            float rise = -.49f + .55f * SmoothStep(.09f, .41f, p) + (deck + .22f) * SmoothStep(.3f, .7f, p);
            float finish = boat.Seated ? .135f + (float)boat.Spec.SeatRise : pelvisHeight;
            hip = Lerp(rise, deck + finish, turn) + .16f * Sin(Pi * turn) - heading.Position.Y;
        }
        body.Transform = new(rotation, Vector3.Up * hip - rotation.Y * pelvisHeight);
        poseGlobal[bones["Root"]] = restGlobal[bones["Root"]];
        SetGlobalDelta("pelvis", Rotate(-lean * .63f, -twist));
        SetGlobalDelta("spine_01", Rotate(-lean * .24f, 0));
        SetGlobalDelta("spine_02", Rotate(-lean * .1f, 0));
        SetGlobalDelta("spine_03", Basis.Identity);
        float look = -lean * .77f - (boat.Jumping ? .26f * load : .23f * pull);
        SetGlobalDelta("neck_01", Rotate(look * .35f, 0));
        SetGlobalDelta("head", Rotate(look, -twist));

        for (int i = 0; i < 2; i++)
        {
            int s = 2 * i - 1;
            string side = i == 0 ? "l" : "r";
            Vector3 ankle, wrist;
            float pitch, contact = 0;
            if (boat.Jumping)
            {
                float open = SmoothStep(.23f, .53f, p) - SmoothStep(.66f, 1, p);
                ankle = new(s * (.145f + .052f * flight), ankleHeight + (.23f + s * .067f) * flight,
                    s * .07f - s * .29f * flight + .12f * load);
                pitch = -(.46f - .29f * s) * flight - .21f * SmoothStep(.76f, 1, p);
                wrist = new(s * (.32f + .29f * open), 1.01f + (.4f + .15f * s) * open,
                    .34f * load - (.26f - .15f * s) * open - .09f);
            }
            else
            {
                // The near knee clears first. The other boot trails outside the
                // hull until the first leg can take the weight.
                float step = SmoothStep(.36f, .69f, p - .13f * i);
                float clear = Sin(Pi * step);
                ankle = new(s * (.15f + .18f * clear),
                    Lerp(hip - .79f, ankleHeight, step) + .34f * clear + .139f * step * (1 - turn),
                    Lerp(.3f, -.17f, step) + .21f * clear);
                pitch = -.84f * (1 - step) - .35f * clear;
                contact = 1 - SmoothStep(.55f + .061f * i, .74f + .059f * i, p);
                var brace = row.Handhold(s);
                wrist = new Vector3(s * .34f, 1.07f, -.32f).Lerp(body.ToLocal(brace), contact);
            }
            PlaceFoot(i, side, ankle, pitch, row.Seat, 0, boat);
            var palm = Basis.Identity.Slerp(rotation.Inverse() * Rotate(-.18f, 0, s * Pi / 2), contact);
            Arm(s, i, side, wrist, palm, .075f * contact, .02f * contact);
            PoseFingers(side, .86f - .34f * contact);
        }
    }
}
