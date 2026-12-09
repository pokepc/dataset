# `pnpm champions:update` failures

Each failure stops the run at one record; fix it and rerun. Parser code is in
`src/upstream-adapters/projectpokemon-champout/` (`parser.ts` reads the dump, `to-v8.ts` turns it
into records and overrides).

**Finding the unmatched record.** Some errors give only counts. To see which record failed, add a
temporary `console.error` before the throw that prints the Champions records missing from the
matched set, run once, and revert it.

## `Unknown battle state enum <name>`

A new battle state. Append `<name>` to `battleStates` in `src/lib/enums.ts` (append only: it is a
public enum).

When two states share a name upstream (v1.3.0 has two "Commander" states), both would get the same
slug and the second overwrites the first. Give each its own enum name in
`BATTLE_STATE_NAME_OVERRIDES` in `parser.ts`, keyed by Champions id. Enum names are public API: ask
the user to choose them.

## `Expected N mapped Champions records, found N-1`

An ability, move or item that has no base record. Ability example (Special Order, v1.3.0):

1. Add a record to `data/abilities.json` after the last Champions-era one, shaped like its
   neighbours: `id` is the Showdown id (lowercase psName without spaces), plus `psName`, `gen`,
   `tags`, `championsId`, `pokeApiId`.
2. Add `data/i18n/eng/abilities.json`: `name`, `shortDesc` from Showdown's
   [`data/text/abilities.ts`](https://github.com/smogon/pokemon-showdown/blob/master/data/text/abilities.ts),
   `desc` from the in-game text. Other base locales get an entry only where a source has that
   language (PokéAPI `names`); never copy across languages. The Champions mod text is generated for
   all locales anyway.

A `Missing PokeAPI resources` warning afterwards is fine: the record keeps `pokeApiId: null` until
the local PokéAPI lookup catches up.

## `Expected one local Pokemon match for Champions <id> "<form>", found 0`

A Champions Pokémon with no dataset record. Look the form up first:

- **Differs only by ability** (Battle Bond Greninja, `0658001`): add it to
  `MERGED_POKEMON_PERSONAL_IDS` with the record it folds into. Its abilities join that record and
  its learnset is skipped, so first check the two learnsets in `masterdata/waza_learn.json` are
  identical.
- **A genuinely new form**: it needs a Pokémon record first, which changes the code maps (see the
  code map rules linked from `AGENTS.md`). Stop and tell the user.

## `Expected one local Pokemon match ... found <n>`

Several forms share one form name upstream (the three Mega Tatsugiri). Map each Champions id to its
pid in `POKEMON_MAP_OVERRIDES`. Champions numbers forms in the dataset's form order (Curly, Droopy,
Stretchy), and the icon names on Serebii's listing confirm it.

## `Cannot map Champions abilities of <pid> (...) onto base slots (...)`

The base record's abilities are wrong. The usual cause is a Mega that inherited its base species'
abilities as placeholders before its real ability was known (Mega Heatran, Mega Tatsugiri). Confirm
it on PokéAPI (`/api/v2/pokemon/<form>`) and in Showdown's
[`data/pokedex.ts`](https://github.com/smogon/pokemon-showdown/blob/master/data/pokedex.ts). A Mega
has one ability: set `ability1` and drop `abilityHidden`. Then scan every
`data/pokemon/*-mega*.json` for the same leftover pattern (an `abilityHidden` or `ability2` on a
Mega).

## Tests that assert upstream facts

`parser.test.ts` pins record counts and the list of unmapped Champions ids
(`UNMAPPED_PERSONAL_IDS`): add an id there when you merge or ignore it.
`tests/data-integrity-tests/mods.test.ts` checks a few merged Champions records; update an
expectation only when the upstream change explains it.
