# Decisions and rationale

These are the working decisions as of December 13, 2026. Update the relevant entry when a decision changes. Keep numerical tuning and control bindings in the [player guide](../README.md).

| Decision | Reason and consequence |
| --- | --- |
| Keep Three.js for now and use Blender for detailed assets | Preserve the browser game, existing water rendering and movement. Improve geometry, textures, shading and rigging within that workflow. Lincoln is the first editable Blender asset. |
| Deliver a self-contained HTML file | Lincoln can play locally without installing a game engine or running a service. Keep processed data and exported models in version control. Rebuild the HTML when inputs change. |
| Start with one real lake | The survey and familiar approaches matter more than the number of levels. Use the west ramp and east beach for visual comparisons. Distinguish measured features from illustrative details. |
| Always follow the lake's current time and weather | Practicing today's conditions is central to the game. Use Eastern time regardless of the player's location. Label stale or missing weather. Keep lighting overrides confined to development studies. |
| Keep dive discoveries separate from the survey | Magical passages and lost objects reward exploration without changing the lake chart, fishing habitat or depth readings. Bubbles give a local clue. |
| Make underwater guidance optional | A quiet surface and a technical training view serve different moments. Drape lines over the bed and use the same depth source for the lure, profile and fishing model. |
| Teach through fixed locations and local rules | Five fishing notes use simulated conditions without reading resident positions or changing strike odds. Keep the advice available offline. Put longer explanations in the optional [Lake Ecology book](../README.md#lake-ecology) so the player can explore a question without adding more map markers or prompts. A generated session report is a future idea that would need a separate decision about model delivery, privacy and offline behavior. |
| Use the same fish for the scene, cast profile and strikes | Each strike needs an actual resident in reach. A poor presentation can fail repeatedly, and usable habitat can be empty. [Water and population estimates](ecology/simulation.md) keep the standalone game independent of live fish data. |
| Keep the catch in the lake scene | Seeing the fish in Lincoln's hand is the reward. The camera follows pickup. Repeated reeling inputs cannot dismiss it. The log provides later inspection. |
| Separate jogging, sprinting and swimming | A longer stride addresses the rapid short-step appearance. Jogging is sustainable. Sprint exhaustion triggers a brief rest. Swimming has its own reserve and failure state. Breath is separate so surfacing lets Lincoln recover air without resetting swim stamina. |
| Keep source photos private | Use references to inform original assets. Exclude originals, camera metadata and review material from the repository and playable file. The character likeness is part of this private game. |
| Share Blender hulls and animate moving parts in Three.js | One [boat library](BOATS.md) serves every berth. A fixed rowboat gives a consistent first lesson. Randomize other placements within depth limits to encourage exploration. |
