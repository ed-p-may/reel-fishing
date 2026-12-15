# Decisions and rationale

These are the working decisions as of December 15, 2026. Update the relevant entry when a decision changes. Keep numerical tuning and control bindings in the [player guide](../README.md).

| Decision | Reason and consequence |
| --- | --- |
| Maintain one Godot game | Keep the game in `godot/`, shared inputs in `data/` and simulation checks in `native-tests/`. Build the editor project and the exported app through [one script](../tools/mac.sh) so they use the same inputs. |
| Use C# and Godot 4.8 Forward+ on Metal for the Mac game | Plain .NET tests can compare the survey and Astronomy Engine directly. The [export script](TECH-STACK.md#mac-build) bundles the runtime and checks the actual app before replacing a build. This increases bundle size and requires a matching SDK and template. |
| Deliver one self-contained Apple Silicon app | Keep saves under Application Support across replacements. Test the real transfer and first launch before handoff. The local ZIP is ad hoc signed. |
| Start with one real lake | The survey and familiar approaches matter more than the number of levels. Use the west ramp and east beach for visual comparisons. Distinguish measured features from illustrative details. |
| Always follow the lake's current time and weather | Practicing today's conditions is central to the game. Use Eastern time regardless of the player's location. Label stale or missing weather. Keep lighting overrides confined to development studies. |
| Keep dive discoveries separate from the survey | Magical passages and lost objects reward exploration without changing the lake chart, fishing habitat or depth readings. Bubble trails mark the larger discoveries. Smaller surprises have no surface clue. |
| Make underwater guidance optional | A quiet surface and a technical training view serve different moments. Drape lines over the bed and use the same depth source for the lure, profile and fishing model. |
| Teach through fixed locations and local rules | Five fishing notes use simulated conditions without reading resident positions or changing strike odds. Keep the advice available offline. Put longer explanations in the optional [Lake Ecology book](../README.md#lake-ecology) so the player can explore a question without adding more map markers or prompts. |
| Use the same fish for the scene, cast profile and strikes | Each strike needs an actual resident in reach. A poor presentation can fail repeatedly, and usable habitat can be empty. [Water and population estimates](ecology/simulation.md) keep the simulation independent of live fish data. |
| Favor play over strict realism in catch rates | Realistic sight and activity left a beginner without a bite for hours on a winter night. Aim for a beginner bite every three to five casts at midday and within five minutes about half the time on a winter night. Keep seasonal places and depths realistic. Measure changes with [`tools/mac.sh ecology bites`](../native-tests/README.md#ecology). |
| Keep the catch in the lake scene | Seeing the fish in Lincoln's hand is the reward. The camera follows pickup. Repeated reeling inputs cannot dismiss it. The log provides later inspection. |
| Separate jogging, sprinting and swimming | A longer stride addresses the rapid short-step appearance. Jogging is sustainable. Sprint exhaustion triggers a brief rest. Swimming has its own reserve and failure state. Breath is separate so surfacing lets Lincoln recover air without resetting swim stamina. |
| Keep source photos private | Use references to inform original assets. Exclude originals, camera metadata and review material from the repository and app bundle. The character likeness is part of this private game. |
| Share Blender hulls and animate moving parts in Godot | One [boat library](BOATS.md) serves every berth. A fixed rowboat gives a consistent first lesson. Randomize other placements within depth limits to encourage exploration. |
