# Dungeon Party Builder

A game where you recruit and gear up a party of heroes, send them into a dungeon, and watch what happens. You can't control them once they leave town. If they come back, their loot makes the next party stronger. If they don't, you can send a rescue party after them.

Follow the [living roadmap](docs/ROADMAP.md) for current milestones and balance findings. The [design plan](docs/DESIGN.md) covers the broader game.

Read the [changelog](CHANGELOG.md) or open **Menu → Changelog** in the game. For each update, prepend a second-level milestone heading, then use one bullet per change explaining what it helps the player do. Keep commit links below the bullets. The game displays the headings and bullets directly from that file.

## Finishing a campaign

In **Guild → Prepare expedition → Orders**, choose the heart’s floor and set **The heart** to **shut it off for good**. Merely visiting the floor leaves the heart beating. Check the Pit for damaged gates first.

Before the final expedition, compare the supplies for mending and binding. You only need to pay for one. If the early floors are quiet, **Recover an artefact** can still bring back spider silk from floor 2 or bone dust from floor 3. Send someone with high Lore and spare pack space.

After choosing, keep playing or start the optional 42-night chapter in the Pit. For the Kiln watch, check gate 9 before the first night. Keep it intact, below 70% strain and either Shut or on Trickle. A secure night counts even if you miss the next one. See [campaign results and release checks](docs/M13.250.md).

## Running it

You need Node 22 or newer.

```sh
npm install
npm run dev        # local dev server at http://localhost:5173
npm test           # run the tests once
npm run typecheck  # type-check everything
npm run build      # production build into dist/
npm run fight      # run one fight in the terminal and print the battle report
npm run expedition # run one full trip into the dungeon and print the trip report
npm run balance    # simulate hundreds of fights and trips per floor and print the odds
npm run days       # play a town for 40 days with a simple bot and print the dungeon night by night
```

`npm run fight` takes options: `--floor 3`, `--seed 42`, or a fixed line-up with `--monsters skeleton,skeleton,goblin-archer`.

`npm run expedition` takes `--floor 3` (how deep to go), `--seed 42`, `--retreat hp-30|downed|potions|never` and `--loot everything|valuable`.

`npm run days` takes `--days 60`, `--policy idle|1|2|3|4|5|climb` (never go down, which floor to send the party to, or `climb`: one floor deeper for every two levels the party averages), `--build` (build defences when affordable, then build and upgrade everything else, keeping a few days' wages in hand), `--static` (always send the same party instead of the freshest heroes), `--clear 50` (hunt until the target floor is thinned out by that %), `--porters 2` (keep that many porters, training one when the party is short), `--seed 7` and `--runs 100` (summary over many towns, including trips, injuries, hidden caches found, gold earned, gold in hand at checkpoints, buildings built and days with unpaid wages). The bot spends level-ups and sends rescue parties; a single run ends with each hero's level, morale history and the town news.

`npm run balance` takes a run count and a party: `npm run balance -- 300 fighter,cleric,scout`.

Every push to `main` is deployed to GitHub Pages by `.github/workflows/deploy.yml`.

## Layout

```
src/
  sim/       Pure TypeScript simulation. No UI code, no Math.random (use the seeded Rng).
    stats.ts      primary stats -> secondary stats and skills
    hero.ts       heroes, recruits, starting kit
    combat/       the automatic fight, in layers: base.ts (fighters, stats, log), effects.ts
                  (what abilities do), battle.ts (turns, start to finish); types.ts (the log)
    ai.ts         combat AIs, registered by id
    encounter.ts  floor power (×1.3 per floor) and rolling monster groups
    expedition/   a full trip, in layers: trip.ts (state, party, log), care.ts (wounds, first
                  aid, packs), fights.ts (rooms, fights, the risen), rescue.ts (lost parties,
                  porters), run.ts (start to finish); tuning.ts; orders.ts; report.ts
    rooms.ts      room behaviours (fight, trap, treasure, rest, quiet), registered by id
    dungeon.ts    the population over time: breeding, push-up, overflow out of the pit
    raid.ts       what gets past the pit defences, and the fight in town
    town/         town actions, one file per topic: state.ts (TownState), read.ts (prices,
                  effects, warnings), roster.ts, gear.ts, market.ts, parties.ts, buildings.ts,
                  days.ts (rest, nights at the pit, wages), bodies.ts, launch.ts
    save.ts       versioned saves, migrations, save files
    loot.ts       loot tables, item values and appraisal
    validate.ts   content checks (broken ids, bad stats, missing references)
    balance.ts    headless balance runs
  content/   Game content as typed data. Its types are in content/types/, one file per area.
  ui/        React screens. The town screen is split into panels under ui/town/.

Each folder (sim/town/, sim/expedition/, sim/combat/, content/types/, ui/town/) has an
index.ts that re-exports its public names, so imports stay `from "../sim/town"` etc.
scripts/     Command-line tools (fight, expedition, balance).
```

### Adding content

Content is data, not engine code. Each kind of content has a folder under `src/content/`:

| Folder | What it holds |
|---|---|
| `classes/` | Hero classes: base stats, row, AI, abilities, starting kit |
| `items/` | Weapons, armour, consumables, loot |
| `abilities/` | Spells and special attacks |
| `statuses/` | Things like Poisoned |
| `monsters/` | Monsters: stats, natural weapon, tags, resistances, triggers |
| `encounters/` | Which monster groups turn up on which floors |
| `skills/` | Non-combat skills (Scouting, Appraisal, Medicine) |
| `perks/` | Perks heroes can learn |
| `loot/` | Loot tables for monsters and chests |
| `rooms/` | Kinds of room: fights, traps, chests, rest spots. Each names a behaviour |
| `floors/` | Each floor's name, how many rooms it has, and rooms it always has (a rest spot) |

To add something, copy a similar file, change it, and add it to the list in `src/content/index.ts`. `npm test` then checks every id and reference and runs a quick balance check.

Items, perks, abilities, statuses and monsters are all built from the same small set of **effects**:

- Always on: `modifyStat`, `modifySkill`, `bonusVsTag`, `resist`
- When something happens: `weaponAttack`, `dealDamage`, `heal`, `applyStatus`, `summon`

For example, the axe's bonus against skeletons is `{ type: "bonusVsTag", tag: "undead", percent: 50 }`, and the slime splitting in two is a `damaged` trigger with a `summon` effect. Only a genuinely new kind of behaviour needs engine code: a new effect type, a new combat AI registered with `registerAi` in `src/sim/ai.ts`, or a new kind of room registered with `registerRoom` in `src/sim/rooms.ts`.
