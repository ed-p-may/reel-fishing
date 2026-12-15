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
        bool active = boat.Transferring;
        if (active != crossing)
        {
            crossing = active;
            transition = 0;
            if (active) enteringWater = boat.Jumping;
            previousBody = body.Transform;
            if (!active && enteringWater) previousBody.Origin.Y -= (float)w.Feet;
            previousHeading = heading.Basis;
            previousJoints ??= new Quaternion[parentIdx.Length];
            for (int i = 0; i < previousJoints.Length; i++)
                previousJoints[i] = skeleton.GetBonePoseRotation(i);
        }
        if (active)
            transition = boat.Steps is { } path ? (float)path.Start :
                (float)boat.Progress / (boat.Jumping ? .34f : .31f);
        else if (boat.Progress == 0)
            transition = 1; // Chart travel.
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

    private void StepAboard(Walker w, Rowing row, BoardingPath path)
    {
        tackle.Rod.Visible = false;
        var boat = row.Boat;
        float finish = (float)path.Finish;
        float seat = boat.Leaving ? 0 : row.Seat;
        float direction = -(float)boat.TransferYaw;
        float end = boat.Leaving ? -(float)w.Yaw : row.Turn - (float)boat.Yaw;
        float yaw = LerpAngle(direction, end, finish);
        var travel = Rotate(0, direction - yaw);
        heading.Basis = Rotate(0, yaw);

        float stride = (float)path.Stride * (1 - finish);
        float gap = (float)path.Crossing;
        float balance = Sin(Pi * gap);
        float land = SmoothStep(.48f, .86f, gap) * (1 - SmoothStep(.86f, 1, gap));
        float lean = -.15f - .18f * balance - .11f * land - .19f * Sin(finish * Pi);
        lean = Lerp(lean, -.08f, finish);
        float twist = -.12f * stride;
        rotation = Rotate(lean, twist, -.052f * stride);
        float bend = .055f + .085f * (1 - stride * stride) + .074f * land;
        float hip = Lerp(pelvisHeight - bend * (1 - finish), .135f + (float)boat.Spec.SeatRise, seat);
        hip += (float)path.Weight * row.Hull.Position.Y;
        var shift = new Vector3(-.044f * stride, hip, 0);
        body.Transform = new(rotation, shift - rotation.Y * pelvisHeight);
        TransferSpine(lean, twist, -.21f * (1 - finish));

        for (int i = 0; i < 2; i++)
        {
            int s = 2 * i - 1;
            string side = i == 0 ? "l" : "r";
            var step = path.Foot(i);
            var ankle = travel * new Vector3(s * .124f, ankleHeight + (float)(step.Height - path.Height),
                (float)(path.Along - step.Along));
            // Follow the moving hull only with the foot that's aboard.
            var point = row.Hull.ToLocal(heading.ToGlobal(ankle));
            point.Y = (float)boat.Spec.Deck;
            ankle.Y += (float)step.Hull * (row.Hull.ToGlobal(point).Y - point.Y);
            ankle = ankle.Lerp(new Vector3(s * .14f, ankleHeight + (boat.Leaving ? 0 : row.Hull.Position.Y), s * .06f), finish);
            PlaceFoot(i, side, ankle, (float)step.Pitch, seat, 0, boat);

            float swing = s * stride;
            var wrist = new Vector3(s * (.31f + .21f * balance),
                1.02f + .2f * balance + .09f * swing, -.14f - .26f * swing);
            // Put a hand beside the hip as the weight lowers onto the seat.
            var support = new Vector3(s * .29f, .92f, -.04f);
            wrist = wrist.Lerp(support, seat);
            Arm(s, i, side, wrist, Rotate(-.12f, 0, s * (.35f + .47f * balance)), .06f * balance, .018f * swing);
            PoseFingers(side, .68f + .17f * balance);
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
        TransferSpine(lean, twist, boat.Jumping ? -.26f * load : -.23f * pull);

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

    private void TransferSpine(float lean, float twist, float gaze)
    {
        poseGlobal[bones["Root"]] = restGlobal[bones["Root"]];
        SetGlobalDelta("pelvis", Rotate(-lean * .63f, -twist));
        SetGlobalDelta("spine_01", Rotate(-lean * .24f, 0));
        SetGlobalDelta("spine_02", Rotate(-lean * .1f, 0));
        SetGlobalDelta("spine_03", Basis.Identity);
        float look = -lean * .77f + gaze;
        SetGlobalDelta("neck_01", Rotate(look * .35f, 0));
        SetGlobalDelta("head", Rotate(look, -twist));
    }
}
