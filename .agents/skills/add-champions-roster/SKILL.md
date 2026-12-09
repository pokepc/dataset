---
name: add-champions-roster
description:
  Add or finalize a Pokémon Champions Regular Roster Pokédex for a regulation set (M-E, M-F...). Use
  when a new regulation set or recruit roster is announced or goes live, or when a preliminary
  roster needs completing.
---

# Adding a Champions roster

Each regulation set has a dex, `data/pokedexes/champions-regular-roster-<set>.json`: every Pokémon
usable in that set, national order, built from the previous set plus that set's additions.
`src/scripts/generate-champions-roster.ts` writes the dex, its English text and its registration;
its header documents the options. Your job is the source check.

## Steps

1. **Read the sources verbatim.** Serebii has two pages per set (`<set>` lowercase, e.g. `m-d`):

   - `https://www.serebii.net/pokemonchampions/rankedbattle/regulation<set>.shtml`: the date range
     and the **Newly Useable Pokémon** table, the additions.
   - `https://www.serebii.net/pokemonchampions/recruit/regularroster<set>.shtml`: the full recruit
     list. Its second table (stat alignment and moves, no VP cost) lists the one-time Special
     Pokémon.

   Fetch tools that summarise get these lists wrong. Read the table rows from the page text and
   count them. Done when you have the start date and every addition row.

2. **Make the ROM current.** The additions come from `data/mods/champions/roster.json`. If they are
   missing there, run the `update-champions-data` skill first. If the set is only announced and no
   ROM has it yet, the roster is **preliminary**: pass the announced pids with `--add` and add
   `--preliminary`.

3. **Generate.**

   ```bash
   bun src/scripts/generate-champions-roster.ts M-E --base M-D --add-from-rom --release-date YYYY-MM-DD
   ```

   Additions are marked `isNew`. Entries kept from the base set keep their order and `transferOnly`,
   and lose the base set's `isNew`. Rerunning rebuilds the file from the base, so it also finalizes
   a preliminary roster (drop `--preliminary`).

4. **Reconcile with Serebii, row by row.** Every Newly Useable row maps to an added pid, or to a pid
   the base set already has (Battle Bond Greninja is `greninja`). Every added pid has its row. A
   female form comes with its species where the dataset has one (`swalot-f`). Done when nothing is
   left on either side, or each leftover is explained.

5. **Flag transfer-only entries.** A new Pokémon that can only be transferred in, not recruited,
   gets `"transferOnly": true` by hand. Check it against the recruit page and the
   [availability field definitions](../../../backlog/docs/reference/doc-7%20-%20Pok%C3%A9mon-availability-fields.md)
   (Champions section).

6. **Mark storage.** `bun src/scripts/fix-champions-storables.ts` adds `champions` to `storableIn`
   for every roster Pokémon that is not a battle-only form. It never touches `obtainableIn`, which
   must stay free of `champions`.

7. **Verify and commit.** `pnpm format`, `pnpm test`. Commit to `main`: the dates, the number of
   additions and how they match Serebii's table, plus `Refs:` lines for both pages and the exact
   generator command.
