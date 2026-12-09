---
name: update-champions-data
description:
  Update the Pokémon Champions data from the projectpokemon/champout ROM dump. Use when asked to
  update or refresh Champions data, bump the champout submodule, or import a new Champions game
  version, and when `pnpm champions:update` fails.
---

# Updating Champions data

`data/mods/champions/` is generated from the `src/upstreams/projectpokemon-champout` submodule by
`pnpm champions:update`. Never edit the generated files: every fix lands in the parser, the base
data or the enums, then the update runs again.

## Steps

1. **Bump the submodule.** `git submodule update --remote src/upstreams/projectpokemon-champout`,
   then `git -C src/upstreams/projectpokemon-champout log --oneline <old>..HEAD` to see which game
   version it brings (commit titles name it, e.g. "Update masterdata to v1.3.0"). Done when the
   pointer moved, or it is already current and you stop here.

2. **Run the update until it finishes.** `pnpm champions:update` stops at the first record it cannot
   map. Fix that failure with [references/update-failures.md](references/update-failures.md), rerun,
   repeat. Done when it prints `Updated N files` and every fix to base data cites an external source
   (PokéAPI, Showdown, Serebii) that you checked.

3. **Format and review.** `pnpm format`, then read the diff. Expected: new species in `roster.json`,
   `championsId`/`pokeApiId` added to base abilities and items the roster now uses, per-Pokémon
   overrides under `mods/champions/pokemon/`, text in every Champions locale. Anything else (a
   species leaving, an override flipping) needs a cause from the upstream diff. Done when you can
   name a cause for every kind of change.

4. **Test.** `pnpm test`, `pnpm typecheck`, `pnpm format:check`. The record counts in
   `src/upstream-adapters/projectpokemon-champout/parser.test.ts` change with every game version:
   take the new ones from `buildData()` in that folder's `parser.ts`, after checking that the change
   is the one the upstream diff explains. Done when all three pass.

5. **Commit** to `main` in one commit: submodule pointer, generated data, parser and base fixes. The
   body names the game version and each manual fix with its source.

If the new game version also starts a regulation set, continue with the `add-champions-roster`
skill.
