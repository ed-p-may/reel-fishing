# Product requirements

## Experience

The game runs locally on an Apple Silicon Mac with keyboard and mouse or trackpad. Give Lincoln a familiar stretch of the Berkshires to explore at his own pace. He should recognize the approach to the water, read a drop-off, choose a lure, feel a strike and get a good look at the fish. The lake should also be a pleasant place to stand still. Prioritize water, light, believable movement and quiet surroundings.

The first level is **Stockbridge Bowl in Stockbridge, Massachusetts**, near Lenox. The longer-term idea is a series of real Berkshire lakes. Validate this one before generalizing the engine.

## What to preserve

| Player goal | Observable behavior |
| --- | --- |
| Visit the Bowl | Double-click the self-contained Mac app. Play offline with seasonal weather defaults. Walk from the ramp or Town Beach, or cast from the opening dock. The third-person camera can orbit, aim and zoom. |
| Fish today's conditions | Eastern time and season drive the light. The sky and guide use available weather at the lake. Show cached or unavailable conditions clearly. A failed weather request leaves the lake playable. |
| Learn the water | The optional survey view reveals contours on the submerged terrain. The cast profile shows the lure sinking, bottom clearance and estimated cover. Five optional book markers explain local habitat and suggest a species, depth, lure and retrieve. The chart can show the same lessons. Turning off contours restores the ordinary water view. |
| Explore the ecology | The optional, searchable Lake Ecology book explains all six species, their habitat and how encounters work. Compare each species across four seasons with lake maps and depth ranges. Label survey examples and simulated conditions separately. Reading pauses the action and leaves tackle unchanged. All articles work offline. |
| Try a technique | Change lure, retrieve and rod action. Resident fish use local cover, depth, temperature, oxygen, food and light. A retrieve can miss every fish. The field guide and optional cast section show estimated water conditions. The guide and simulation use the same species profiles. |
| Land a fish | A strike moves the rod and angler and gives a visible cue. Set the hook, manage tension, risk a break and bring the fish to hand. Keep the lake in view. Show species, length and estimated girth until explicit release. Log the catch once. |
| Explore the shoreline | Walk, jog, sprint, wade, swim or dive. Tilt down while swimming forward to explore underwater. Empty lungs trigger an automatic ascent. Wet clothing slows travel. Sprint exhaustion forces a short rest. Swim exhaustion ends the outing and preserves the log. |
| Explore underwater | Watch the schools that can take the lure. Look among the weeds for unmarked surprises. Follow bubbles to hidden objects, swim through short rock passages and open a treasure chest on a single breath. Keep discoveries off the map and preserve the surveyed depths. |
| Explore by boat | Start with oars. Find [seven boat types](BOATS.md) at docks, row, paddle or motor, fish seated or standing as the boat allows, jump out and reboard. Keep swimmers and visitor boats seasonal. |

## Fidelity and limits

Use the survey for the lakebed and mapped sources for shoreline, roads, buildings and relief. Preserve recognizable views at the two access areas. Label approximations honestly. The 43 playable docks, individual trees, building details, fish behavior and visitor routes include artistic or gameplay choices.

This is a practice simulation. It cannot establish safe navigation, ice conditions, legal access or where a fish will be today. There is no measured water temperature, live vegetation inventory or playable ice. See [lake sources](../README.md#what-corresponds-to-the-lake) and [fishing assumptions](../README.md#fishing-assumptions).

## Scope

Keep play local and single-player. A server account, cloud save, public deployment, time selector and additional lakes are outside the current scope. See [decisions](DECISIONS.md) for the reasons behind these boundaries.
