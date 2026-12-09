/**
 * Generate a Champions "Regular Roster" Pokédex for a Regulation Set.
 *
 * Writes `data/pokedexes/champions-regular-roster-<set>.json`, its English name and descriptions in
 * `data/i18n/eng/pokedexes.json`, and registers the id in `data/indices/pokedexes.json` and the
 * `pokedexes` of `data/games/champions.json` (all idempotent). Run `pnpm format` afterwards.
 *
 * Without `--base`, the roster is every Pokémon in `data/mods/champions/roster.json` (the ROM dump),
 * in `data/indices/pokemon.json` order. A set that extends the previous one is built from that
 * set's roster instead, keeping its order and `transferOnly` flags, with the additions spliced in at
 * their national slot and marked `isNew`. Additions come from `--add`, from `--add-from-rom` (every
 * ROM roster Pokémon the base set lacks), or both.
 *
 * Usage:
 *   bun src/scripts/generate-champions-roster.ts <SET_ID> [options]
 *
 *   --base <SET_ID>        build on top of that set's roster instead of the ROM dump
 *   --add <pid,...>        Pokémon to add, inserted at their `indices/pokemon.json` slot
 *   --add-from-rom         add every ROM roster Pokémon missing from the base set
 *   --release-date <date>  the set's start date (YYYY-MM-DD), written as `releaseDate`
 *   --preliminary          note in `desc` that the announced additions are incomplete
 *
 *   bun src/scripts/generate-champions-roster.ts M-D --base M-C --add-from-rom --release-date 2026-12-02
 *   bun src/scripts/generate-champions-roster.ts M-C --base M-B --add rillaboom,baxcalibur --preliminary
 */
import fs from 'node:fs'
import path from 'node:path'

interface PokedexEntry {
  pid: string
  dexNum: number
  isForm: boolean
  transferOnly?: boolean
  isNew?: boolean
}

interface Options {
  baseSetId?: string
  additions: string[]
  addFromRom: boolean
  releaseDate?: string
  preliminary: boolean
}

const DATA_DIR = path.resolve(process.env.POKEPC_DATASET_DIR ?? 'data')
const CHAMPIONS_ROSTER = path.join(DATA_DIR, 'mods', 'champions', 'roster.json')
const POKEMON_INDEX = path.join(DATA_DIR, 'indices', 'pokemon.json')
const POKEDEXES_INDEX = path.join(DATA_DIR, 'indices', 'pokedexes.json')
const POKEDEXES_I18N = path.join(DATA_DIR, 'i18n', 'eng', 'pokedexes.json')
const CHAMPIONS_GAME = path.join(DATA_DIR, 'games', 'champions.json')
const POKEDEXES_DIR = path.join(DATA_DIR, 'pokedexes')
const POKEMON_DIR = path.join(DATA_DIR, 'pokemon')

const USAGE = `Usage: bun src/scripts/generate-champions-roster.ts <SET_ID> [options]
  --base <SET_ID>        build on top of that set's roster instead of the ROM dump
  --add <pid,...>        Pokémon to add, at their indices/pokemon.json slot
  --add-from-rom         add every ROM roster Pokémon missing from the base set
  --release-date <date>  the set's start date (YYYY-MM-DD)
  --preliminary          note in \`desc\` that the announced additions are incomplete`

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T
}

function writeJson(file: string, data: unknown): void {
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
  console.log(`[write] ${path.relative(process.cwd(), file)}`)
}

function pokedexIdForSet(setId: string): string {
  return `champions-regular-roster-${setId.toLowerCase()}`
}

function parseOptions(flags: string[]): Options {
  const options: Options = { additions: [], addFromRom: false, preliminary: false }

  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i]
    if (flag === '--preliminary') {
      options.preliminary = true
      continue
    }
    if (flag === '--add-from-rom') {
      options.addFromRom = true
      continue
    }
    const value = flags[++i]
    if (value === undefined) throw new Error(`Missing value for ${flag}`)
    if (flag === '--base') options.baseSetId = value
    else if (flag === '--release-date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`Not a YYYY-MM-DD date: ${value}`)
      options.releaseDate = value
    } else if (flag === '--add')
      options.additions = value
        .split(',')
        .map((pid) => pid.trim())
        .filter(Boolean)
    else throw new Error(`Unknown option: ${flag}`)
  }

  if (options.addFromRom && !options.baseSetId) {
    throw new Error('--add-from-rom needs --base: without it the whole ROM roster is used')
  }

  return options
}

/** Entries of a previous roster in its own order, without its `isNew` marks. */
function readBaseEntries(baseSetId: string): PokedexEntry[] {
  const file = path.join(POKEDEXES_DIR, `${pokedexIdForSet(baseSetId)}.json`)
  if (!fs.existsSync(file)) throw new Error(`No roster for base set ${baseSetId}: ${file}`)
  return readJson<{ entries: PokedexEntry[] }>(file).entries.map(
    ({ isNew: _isNew, ...entry }) => entry,
  )
}

function readRomRoster(): string[] {
  return readJson<{ pokemon: string[] }>(CHAMPIONS_ROSTER).pokemon
}

/** An entry built from the Pokémon's own dataset record. */
function entryFor(pid: string, extra: Partial<PokedexEntry> = {}): PokedexEntry {
  const file = path.join(POKEMON_DIR, `${pid}.json`)
  if (!fs.existsSync(file)) throw new Error(`Unknown Pokémon "${pid}": ${file} does not exist`)
  const pokemon = readJson<{ dexNum: number; isForm: boolean }>(file)
  return { pid, dexNum: pokemon.dexNum, isForm: pokemon.isForm, ...extra }
}

/**
 * Splice `additions` into `base` at their `indices/pokemon.json` slot, leaving the base order
 * untouched: an addition lands right after the last entry that precedes it nationally.
 */
function insertByNationalOrder(
  base: PokedexEntry[],
  additions: PokedexEntry[],
  rank: (pid: string) => number,
): PokedexEntry[] {
  const merged = [...base]

  for (const addition of [...additions].sort((a, b) => rank(a.pid) - rank(b.pid))) {
    const at = merged.findLastIndex((entry) => rank(entry.pid) < rank(addition.pid))
    merged.splice(at + 1, 0, addition)
  }

  return merged
}

/** Rewrite `key` in an object while keeping the other keys in their order (new keys go last). */
function withKey<T>(record: Record<string, T>, key: string, value: T): Record<string, T> {
  return { ...record, [key]: value }
}

function main(): void {
  const rawSetId = process.argv[2]
  if (!rawSetId || rawSetId.startsWith('--')) {
    console.error(USAGE)
    process.exit(1)
  }

  const options = parseOptions(process.argv.slice(3))
  const setUpper = rawSetId.toUpperCase()
  const pokedexId = pokedexIdForSet(rawSetId)

  const order = readJson<string[]>(POKEMON_INDEX)
  const orderMap = new Map(order.map((pid, i) => [pid, i]))
  const rank = (pid: string) => orderMap.get(pid) ?? Number.MAX_SAFE_INTEGER

  // 1. Base entries: a previous set, or the whole ROM roster.
  let entries: PokedexEntry[]
  if (options.baseSetId) {
    entries = readBaseEntries(options.baseSetId)
    console.log(`[base]  ${pokedexIdForSet(options.baseSetId)} (${entries.length} entries)`)
  } else {
    const rom = readRomRoster()
    const unindexed = rom.filter((pid) => !orderMap.has(pid))
    if (unindexed.length > 0) {
      console.warn(`[warn] not in indices/pokemon.json (placed last): ${unindexed.join(', ')}`)
    }
    entries = [...rom].sort((a, b) => rank(a) - rank(b)).map((pid) => entryFor(pid))
  }

  // 2. Additions, marked as new in this set.
  const known = new Set(entries.map((entry) => entry.pid))
  const additions = [...options.additions]
  if (options.addFromRom) {
    for (const pid of readRomRoster()) {
      if (!known.has(pid) && !additions.includes(pid)) additions.push(pid)
    }
  }
  const duplicates = additions.filter((pid) => known.has(pid))
  if (duplicates.length > 0) throw new Error(`Already in the roster: ${duplicates.join(', ')}`)
  if (additions.length > 0) {
    entries = insertByNationalOrder(
      entries,
      additions.map((pid) => entryFor(pid, { isNew: true })),
      rank,
    )
    console.log(`[add]   ${additions.length}: ${additions.join(', ')}`)
  }

  // 3. The Pokédex record (no text: that goes to the locale file).
  writeJson(path.join(POKEDEXES_DIR, `${pokedexId}.json`), {
    id: pokedexId,
    gen: 0,
    region: null,
    isNational: false,
    baseDex: null,
    pkApiId: null,
    ...(options.releaseDate ? { releaseDate: options.releaseDate } : {}),
    entries,
  })
  console.log(`        ${entries.length} entries`)

  // 4. English name and descriptions.
  const preliminaryNote = options.preliminary
    ? ` This list is preliminary: only part of the Regulation Set ${setUpper} additions have been announced, so it grows as the remaining Pokémon are revealed.`
    : ''
  const i18n = readJson<Record<string, unknown>>(POKEDEXES_I18N)
  writeJson(
    POKEDEXES_I18N,
    withKey(i18n, pokedexId, {
      name: `Recruiting Ranch - Regular Roster ${setUpper}`,
      shortDesc: `List of Pokémon eligible for battle in Pokémon Champions Regulation Set ${setUpper}.`,
      desc: `Regular Roster ${setUpper} features all Pokémon (and forms) eligible for battle in Regulation Set ${setUpper}. This includes all recruitable and transfer-only Pokémon in the Regulation Set.${preliminaryNote}`,
    }),
  )

  // 5. Register the id.
  const pokedexIndex = readJson<string[]>(POKEDEXES_INDEX)
  if (!pokedexIndex.includes(pokedexId)) writeJson(POKEDEXES_INDEX, [...pokedexIndex, pokedexId])

  const game = readJson<{ pokedexes: string[] }>(CHAMPIONS_GAME)
  if (!game.pokedexes.includes(pokedexId)) {
    writeJson(CHAMPIONS_GAME, { ...game, pokedexes: [...game.pokedexes, pokedexId] })
  }
}

main()
