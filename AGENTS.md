# Working on Reel Fishing

This private project is a local, third-person fishing game for Lincoln. Stockbridge Bowl is the first playable lake. Preserve the quiet pace, accurate lakebed, natural light and responsive fishing controls.

## Start here

- Read the [context index](context/README.md) and the page relevant to the change. The [player guide](README.md) owns the controls, source references and asset rebuild recipes.
- For planned work, start with [planning status](planning/STATUS.md). The browser game remains the playable reference during the Godot port.
- For one-model graphics reviews and upgrades, use [`$reel-asset-upgrade`](.agents/skills/reel-asset-upgrade/SKILL.md) and the [graphics notes](context/GRAPHICS.md).
- Check `git status --short` and inspect the affected code and tests. Preserve unrelated local work. A proposed next topic in the notes is not an assignment.
- Keep edits focused. Follow the surrounding ES module style, two spaces and single quotes. Prefer the existing Three.js and browser APIs.

## Local loop

For the [Mac preview](context/TECH-STACK.md#mac-preview), use `tools/mac.sh test`, `tools/mac.sh run` and `tools/mac.sh export` from the project root. Verify the exported app separately. Keep generated inputs under `godot/data/` and private studies outside `godot/`.

For the playable browser game use Node 24 and pnpm 10 from the project root.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

Install on a fresh checkout or when dependencies change. Open <http://127.0.0.1:4173/> or double-click the generated `Stockbridge Bowl.html`. The server reads the last build. Rebuild and reload after changes. If the server is already running, reuse it.

## Protect the game and its inputs

- Edit `src/`, then build. Keep the standalone HTML playable from disk with no network dependency for startup. Weather is the sole live service.
- Use [the coordinate and unit conventions](context/ARCHITECTURE.md#coordinates-and-units). Preserve agreement between casting, depth display, movement and the rendered bed.
- Keep gameplay on current Eastern time. Use controlled clocks and weather in tests or private visual studies only.
- Keep the repo private. Track the lockfile, editable Blender project and runtime data. Keep personal photos, metadata, recordings, review captures, secrets and scratch data out of Git and the bundle. Use `_private/` or `reference_images/` for local references. Inspect staged paths before pushing.
- A normal build needs neither Blender nor raw survey data. Read [Editing Lincoln](README.md#editing-lincoln) for the rig or [Editing the fleet](context/BOATS.md#editing-the-fleet) for boats. Each generator overwrites **both** its editable and exported models. Protect manual edits first.
- Keep the pnpm safeguards in `pnpm-workspace.yaml`. Do not expose the local server or publish the game as part of routine development.

## Before handing off

- For code or asset changes, run the relevant tests, then `pnpm test` and `pnpm build`. Add regression coverage for changed mechanics. See [verification by area](context/TECH-STACK.md#verification-by-area).
- For visible changes, inspect the rebuilt game in a WebGL 2 browser. Compare the same camera and conditions. For motion, check a full cycle and entry and exit transitions. State which checks ran and what still needs visual judgment.
- Check the diff and `git diff --check`. Keep [README.md](README.md) current for player-facing changes. Update the relevant context page for changes to scope, boundaries, tooling or decisions. Keep character follow-ups in the [existing list](README.md#deferred-character-refinements).
