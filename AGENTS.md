# Working on Reel Fishing

This private project is a local, third-person fishing game for Lincoln. The only game target is the Apple Silicon Mac app, built with Godot 4.8 and C# on .NET 10. Stockbridge Bowl is the first playable lake. Preserve the quiet pace, accurate lakebed, natural light and responsive fishing controls.

## Start here

- Read the [context index](context/README.md) and the page relevant to the change. The [player guide](README.md) owns the controls, source references and asset rebuild recipes.
- For planned work, start with [planning status](planning/STATUS.md). Archived plans describe past builds and decisions. Use the current [technical stack](context/TECH-STACK.md) for commands and prerequisites.
- For one-model graphics reviews and upgrades, use [`$reel-asset-upgrade`](.agents/skills/reel-asset-upgrade/SKILL.md) and the [graphics notes](context/GRAPHICS.md).
- For animal models and animation, start with the [wildlife style and motion guide](context/WILDLIFE.md). Identify the animal's pipeline before editing.
- Check `git status --short` and inspect the affected code and tests. Preserve unrelated local work. A proposed next topic in the notes is not an assignment.
- Keep edits focused. Follow the C# and Godot conventions in `godot/`. Keep simulation code testable without the editor.

## Local loop

Work from the repository root. Follow the [Mac setup](context/TECH-STACK.md#mac-build). **Keep automated tests off Ed’s desktop.** Use headless checks for logic and startup. For screenshots, movies and graphics measurements use the [hidden Metal workflow](context/GRAPHICS.md#hidden-metal-tests), including when reusing an older private study. Batch views in one run. If hidden launch fails, stop that run without a visible retry.

```sh
tools/mac.sh test
tools/mac.sh export
tools/hidden-metal.sh "dist/Reel Fishing.app" --quit-after 120
```

Open a visible window only when Ed needs to see the live game or test it manually. Reserve `tools/mac.sh run`, `Play.command` and opening the app directly for that purpose. Run `tools/mac.sh import` before the first editor session with [project.godot](godot/project.godot). The `run` command includes that step.

Use `tools/mac.sh package` for a local ZIP. Edit source inputs in `data/`. The `import` and `run` commands replace `godot/data/`. Keep captures and private studies outside `godot/`. Keep startup, fishing, guides and saves available offline. Weather is the sole live service.

## Protect the game and its inputs

- Use [the coordinate and unit conventions](context/ARCHITECTURE.md#coordinates-and-units). Preserve agreement between casting, depth display, movement and the rendered bed.
- Keep gameplay on current Eastern time. Use controlled clocks and weather in tests or private visual studies only.
- Keep the repo private. Track the editable Blender projects, Godot inputs and runtime data. Keep personal photos, metadata, recordings, review captures, secrets and scratch data out of Git and the bundle. Use `_private/` or `reference_images/` for local references. Inspect staged paths before pushing.
- A normal build needs neither Blender nor raw survey data. Read [Editing Lincoln](README.md#editing-lincoln) for the rig or [Editing the fleet](context/BOATS.md#editing-the-fleet) for boats. Each generator overwrites **both** its editable and exported models. Protect manual edits first.
- Keep testing local. Do not upload builds, submit to Apple or change signing identities without authorization.

## Before handing off

- For code or asset changes, run focused checks, `tools/mac.sh test` and `tools/mac.sh export`. Add regression coverage for changed mechanics. See [verification by area](context/TECH-STACK.md#verification-by-area).
- Inspect hidden Metal captures from the exported app. Compare the same camera and conditions. For motion check entry, a full cycle and exit. State which checks ran and what still needs visual judgment.
- Check the diff and `git diff --check`. Keep [README.md](README.md) current for player-facing changes. Update the relevant context page for changes to scope, boundaries, tooling or decisions. Keep character follow-ups in the [existing list](README.md#deferred-character-refinements).
