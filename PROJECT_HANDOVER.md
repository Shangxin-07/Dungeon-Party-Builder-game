# Dungeon Party Builder · Project handover

**M14 is complete.** [PR #274](https://github.com/Shangxin-07/Dungeon-Party-Builder-game/pull/274) merged the final daily campaign, M14.250z, into [main at 858a7a6](https://github.com/Shangxin-07/Dungeon-Party-Builder-game/commit/858a7a6674892857aa8547c8316eb354a2636e6c). The game uses save format 80, reads formats 1–79 and has a 365-day year. **[M15.31–35 · The mouths behind the gate](docs/M15.35.md) is complete. Next is M15.36–40 · Missions and lasting consequences.** Keep monthly play and revise the first floor before expanding. Menu → Monthly trial → Start mining camp opens the playable monthly camp. The staffed Hall (trial v1) and mining camp (v4, reads v2 and v3) share one trial slot. Download the current trial before switching. The daily game stays the default in its own slots.

[Play the game](https://shangxin-07.github.io/Dungeon-Party-Builder-game/) · [Repository](https://github.com/Shangxin-07/Dungeon-Party-Builder-game) · [Running locally](README.md) · [Changelog](CHANGELOG.md) · [Design background](docs/DESIGN.md)

## Start a new conversation here

1. Check the latest merged commit on `main`, the working tree and the [game version](src/version.ts). Preserve local changes. If work has moved on, follow the latest merged [living roadmap](docs/ROADMAP.md) and check open PRs before starting a batch.
2. Read [M15 · A Guild Across Generations](docs/M15.md), the [daily audit](docs/M15.5.md), [time-sensitive rules](docs/M15.5-rules.md) and [final daily comparison](docs/M14.250z.md). Run `npm run test:daily` for temporary checkpoints and paired nights, then `npm run test:daily-browser` after building for the visible controls.
3. For M15.36–40 read [The mouths behind the gate](docs/M15.35.md), the [matched openings](docs/M15.35-policies.md) and [first ten-year review](docs/M15.25.md). Stay in the Diggings. Develop reconnaissance, ambush, supply raids, parley, evacuation, withdrawal and assault. Carry forward what the leader knows about the guild. Preserve the roster, children, old decisions and agreed passage. Compare patrols with cutting supplies before a June or August assault. The late assault after a cut still won in 94 or 86 of 100 guilds.
4. After building, run `npm run test:monthly-browser` and `npm run test:decade`. The latter runs the daily opening, the five May branches, a 100-seed opening probe and two 120-month browser campaigns. It also follows seven settlements for a decade after a single order. Compare with M15.30 using the instructions in [M15.35](docs/M15.35.md#compatibility-and-reproduction). If a rule changes, retain the baseline, measure the new results and explain each new expectation. Separate actual player timings from scripted UI runs and direct simulation.
5. Follow [development and delivery](#development-and-delivery) for each five-milestone batch. Keep the build label and in-game changelog tied to shipped gameplay. Mike normally merges the PR.

## What M15 should feel like

The player plans one month at a time. A two-month building takes two turns at the quoted staffing level. A crew away for three months leaves others to handle the next raid. A child can grow up and take the seal during the campaign. An urgent rescue or a visit to a dying relative still needs an answer in the moment. Resume the same turn after that answer, including across a save and reload.

In the Diggings, test one persistent goblin settlement with a named leader. Draw its scouts, guards and raiders from the same population. Compare later threats after a patrol, a supply raid, an assault or a negotiation. Preserve individual fights, unique foes and named deeds. Use a year of inaction as the comparison.

## Using the daily baseline

| Question | Where to begin |
| --- | --- |
| What runs when time advances? | Trace [Advance time](src/ui/town/advance.ts), [day processing](src/sim/town/days.ts) and [dates](src/sim/town/year.ts). The current One month option advances daily turns to a calendar date and can stop early. |
| Which evidence can we reproduce? | Use the [M14.250 campaign commands](docs/M14.250.md#reproduce) and [maintenance checks](docs/M14.250z.md#reproduction-and-evidence). Separate UI play, generated scenarios and imported saves. The two tutorial players chose Mend. The [new comparison](docs/M15.5.md) includes both inherited openings and a generated 30-hero guild branched into Mend and Bind. |
| What must survive a reload? | Start with [continuity](scripts/continuity.ts), [checkpoints](scripts/campaignCheckpoint.ts) and [migration tests](src/sim/old-saves.test.ts). Use temporary storage for current-format checkpoints. Follow the [fixture instructions](src/sim/fixtures/saves/README.md) when the schema changes. |
| Which rules need design trials? | Check [the comparison plan](docs/M15.md#comparisons-from-the-final-daily-campaigns) for overlapping civic and household pay, veteran careers, regional risk, the Tender and life after each ending. Test proposed values before adopting them. |

## Daily campaign evidence

The [original M14.250 build](https://github.com/Shangxin-07/Dungeon-Party-Builder-game/commit/026c855bd601b5c87bb5bb330cf7735f88ba5ead) and its [controlled trials](docs/M14.250.md) predate the maintenance pass. The [final comparison](docs/M14.250z.md) distinguishes the two fresh tutorial runs from the maintenance checks on exported guilds. Keep the saves private. Day 628 is before the ending decision. Day 770 is 100 days after finishing The Long Peace and includes four discoveries and a handover.

M14.250a–250z shares the Accounts forecast with Morning orders, leaves routine station rest in News, warns before suspension and separates standing conditions from immediate departure risks. Keep protected stock intact when adjusting the production target. Use the recorded master’s former role and dated finds for the ceremony and museum.

M14.201–250 shares the v1 map and the overland dispatch ledger. Preserve the day a crew brings a find home. Load offers alternate openings and the original camp. Post-chapter undertakings are optional. Journal → Records reads recorded deeds and the succession ledger. Retiring the player can leave a playable guild under a successor, or freeze a record. Never infer a founder, find or handover from an absent field.

## What the player is managing

The player builds a guild from a mining camp. They recruit, train and equip heroes, appoint leaders, organise crews and choose orders. Heroes make their own decisions below ground. Preparation, trust, alignment, command, terrain and retreat rules should explain outcomes. Keep rescue possible and respect losses.

The original campaign covers ten floors, 54 shards and nine seals. The Hearthstone, Coalstone and Emberstone are on floors 5, 7 and 10. The Old Delve foothold is optional. The last decision leads to Mend and the Long Peace or Bind and the Kiln watch. Each optional chapter lasts 42 nights. A player may stop, choose a legacy or keep playing. Read the [campaign instructions](README.md) before testing an ending.

## Decisions worth preserving

- Let hard-earned veteran crews be powerful. Investigate shortcuts and compare matched crews before changing difficulty. A single boss victory says little about win rates.
- Keep peace after Mend. Give wealthy guilds useful choices and peaceful work. Measure payroll, repairs, materials and net expedition income before cutting rewards.
- A personal event can matter solely to a hero. Preserve named people across childhood, letters, leave, rescue, bereavement, resurrection and later careers. Never invent a shared history the save cannot support.
- Keep distinct Good, Neutral and Evil voices, including established swearing. Show an emblem and word alongside colour. Explain the actual effect of changing a crew.
- Preserve composite faces and their saved identity. Keep important decisions, costs, confirmation and consequences visible on phones. Offer deeper detail in character sheets. Avoid adding another wall of text to Morning orders.
- Keep original campaigns playable. A regional or generational feature should be optional. Protect an existing player's ending, heirlooms, relationships and unresolved decisions.

## Where to look

| Concern | Starting points |
|---|---|
| Content and rules | [Content](src/content), [library index](src/sim/library.ts), [RNG](src/sim/rng.ts), [simulation](src/sim). Reuse the simulation's calculations in previews. |
| Time and persistent town state | [Town state](src/sim/town/state.ts), [daily processing](src/sim/town/days.ts), [365-day year](src/sim/town/year.ts), [calendar](src/sim/town/calendar.ts). Day one begins year one. |
| People | [Generations](src/sim/town/generations.ts), [life plans](src/sim/town/lifePlans.ts), [succession](src/sim/town/succession.ts), [chronicle](src/sim/chronicle.ts), [portraits](src/sim/portrait.ts). [M11.175](docs/M11.175.md) already supports apprenticeships from 13 and eligible adult applicants from 18. |
| Expeditions and defence | [Expeditions](src/sim/expedition), [combat](src/sim/combat), [pressure](src/sim/pressure.ts), [raids](src/sim/raid.ts). Compare the forecast, dispatched orders and actual report. |
| Town and endings | [Settlement](src/sim/town/settlement.ts), [freight](src/sim/town/freight.ts), [freight planning](src/sim/town/freightPlan.ts), [post-heart chapters](src/sim/town/afterStone.ts). |
| React UI | [Entry](src/ui/main.tsx), [town navigation](src/ui/town/TownGame.tsx), [overview](src/ui/town/Overview.tsx), [tutorial](src/ui/tutorial), [responsive styles](src/ui/responsive.css). |
| Persistence | [Save format](src/sim/save.ts), [save controls](src/ui/saves.ts), [browser database](src/ui/campaignDB.ts), [replay archive](src/sim/replayArchive.ts). Check defaults and migration before adding persistent fields. |

## Development and delivery

Use Node 22 from [.nvmrc](.nvmrc) and npm. From the repository root, install with `npm ci` and start development with `npm run dev`. See [package scripts](package.json) and [CI](.github/workflows/ci.yml) for current commands.

```sh
npm run typecheck
npm test
npm run build
npm run test:layout
```

The layout checks serve the built `dist` and use Chrome. Set `CHROME_PATH` to a local Chromium executable if necessary. Use `npm run test:campaign` for longer campaign checks. Use the relevant balance scripts for controlled comparisons, for example `npm run balance:bosses` or `npm run balance:outpost`. Record any altered test flags and avoid claiming the whole suite passed after a subset.

Work in small milestone batches. Keep code, tests, roadmap and release notes together. For a gameplay release, update `src/version.ts` and prepend a second-level milestone heading and player-facing bullets to `CHANGELOG.md`. The game reads those bullets directly. Keep planning-only changes separate from shipped features.

When asked to publish, push the requested batches to a feature branch and open a PR against `main`. Include test evidence and limitations. Verify the head and CI status, and put follow-up fixes on the same PR. Mike normally merges. Check the deployed version before attributing browser results to a particular build.

## Playtesting and evidence

- For a fresh UI campaign, start in an unused slot with the tutorial on. Use the visible controls. Record scripted clicks, direct simulation and imported saves separately. Preserve an untouched save before branching. Avoid committing personal saves.
- Check 320×640, 390×844, 768×1024, 1366×768, 1920×1080 and 3840×2160. Inspect early camp and mature towns. Check focus, keyboard return, readable labels, touch targets, scroll position, sticky navigation and simultaneous debriefs. Emulation covers layout only.
- Record day, crew strength, equipment, deaths, desertions, gold, recurring expenses, breached gates, damage, rescues, stalled freight and story callbacks. Report both good and bad with reproduction steps. State what was skipped.
- For long runs compare like-for-like saves. Test both endings, including a quiet guild and an active one. Confirm important decisions survive reloads and time advancement. Use several seeds before drawing balance conclusions.

## Evidence from M13

The [closing review](docs/M13.255.md) distinguishes a command-driven campaign from targeted Chromium checks. The surface and foothold branches reached the Emberstone on days 635 and 622 with 25,685 and 4,950 gold respectively. Their losses and spending differed. In a separate post-Mend comparison, 100 idle nights reduced 10,027 gold to 45. Twenty-one floor-ten trips left 9,494. Check both extremes before assuming a universal surplus.

The final patch passed 1,776 tests in 181 files and targeted checks at six widths. Treat these as historical results. For further context see [Tender trials](docs/M13.250z.md), [both endings](docs/M13.250.md), [release checks](docs/M13.245.md) and [save recovery](docs/M13.25.md).

## Earlier implementation notes

<details>
<summary>M13 close and M14.1–200az · Systems, save versions and comparison commands</summary>

[M13.255 merged in PR #226](https://github.com/Shangxin-07/Dungeon-Party-Builder-game/pull/226). M13 is closed.

[M14.1–5](docs/M14.5.md) records the baseline for [A Living World](docs/ROADMAP.md). [M14.6–10](docs/M14.10.md) adds dates and birthdays. [M14.11–15](docs/M14.15.md) adds weather and annual trade days. [M14.16–20](docs/M14.20.md) adds interruptible time controls. [M14.21–25](docs/M14.25.md) closes the time and continuity checks.

[M14.26–30](docs/M14.30.md) adds weekly town accounts. [M14.31–35](docs/M14.35.md) adds household businesses. [M14.36–40](docs/M14.40.md) adds daily Market pricing. [M14.41–45](docs/M14.45.md) adds local enterprises and recovery contracts. Format 55 migrates older saves without active deals. [M14.46–50](docs/M14.50.md) compares five years of guild accounts. [M14.50a–50j](docs/M14.50j.md) corrects payroll timing and repeats those trials.

[M14.51–55](docs/M14.55.md) adds six settlement ranks and optional outer land. Format 56 starts earlier saves without grants. [M14.56–60](docs/M14.60.md) adds neighbourhoods, housing quality and moves. Format 57 keeps the household key stable when its address changes. [M14.61–65](docs/M14.65.md) adds staffed work sites beside district housing. Save v58 keeps sites in grant order and uses the existing Cottage job records. [M14.66–70](docs/M14.70.md) gives each grant a separate civic plot. Save v59 stores permanent projects in grant order. [M14.71–75](docs/M14.75.md) completes From camp to city with illustrated district navigation. The map reads v59 settlement data.

[M14.76–80](docs/M14.80.md) starts Personal lives. Save v60 adds ambition history to hero records and housing payments to the weekly accounts. [M14.81–85](docs/M14.85.md) connects heroes and civilians through named contacts, shared suppers and reunion memories. Save v61 recovers attended visits for active heroes. [M14.86–90](docs/M14.90.md) adds adult courtship, partnerships, marriage and separation. Save v62 stores one history for each couple. [M14.91–95](docs/M14.95.md) follows pageant children through school, guardianship and adoption. Save v63 keeps dated care events on each child and preserves parent and sponsor IDs. [M14.96–100](docs/M14.100.md) completes Personal lives. Run `npm run test:families` for the ten-year comparison. Save v63 keeps the same format. [M14.100a–100j](docs/M14.100j.md) adds six paths per recurring leave story, a post-legacy town contract and gate 9 repair estimates. Optional path and charter data remain compatible with v63.

[M14.101–105](docs/M14.105.md) begins Generations and inheritance with age, recovery and field coaching. Use the existing birth date before deriving an age from service records. Save format remains v63. [M14.106–110](docs/M14.110.md) connects childhood interests, schooling and apprenticeships with civilian lessons and guild practice. Save v64 leaves earlier trades intact. [M14.111–115](docs/M14.115.md) adds navigable family trees and inherited faces and temperaments. Save v65 keeps the original parent separate from the sponsor. Preserve the portrait variant on memorials.

[M14.115a–115at](docs/M14.115at.md) introduces save v66, optional pregnancy and adoption, two-parent links and the portrait workshop. Use both parent IDs when looking up heirs. A child's sponsor or face donor alone does not identify all parents. [M14.116–120](docs/M14.120.md) adds wills and dated transfers in save v67. Service records preserve brooch history. Only an actual item in the store room can change hands as gear.

[M14.121–125](docs/M14.125.md) closes Generations and inheritance. Run `npm run test:generations` for the twenty-year comparison. Keep the shorter `test:families` trials for the original leave comparisons. Save format stays at v67. Childhood hair is derived from age. The larger testing treasury belongs only to the twenty-year fixture.

[M14.126–130](docs/M14.130.md) opens The region. Save v68 stores a fixed region seed. Keep the v1 chart and name lists stable. Key future routes by landmark ID and use separate random streams for travel. Portrait workshop backgrounds are local to the workshop.

[M14.131–135](docs/M14.135.md) adds route previews in Town → Regional map. Use `roadNetwork`, `passage` and `planJourney` in `src/sim/town/roads.ts` for later travel orders. Save v68 is unchanged. The preview uses the guild calendar without advancing it.

[M14.136–140](docs/M14.140.md) assigns five livelihoods to existing villages. Use `villages` and `villageReport` in `src/sim/town/villages.ts` for arrival forecasts. Preserve the assignment order, campaign place IDs and named contacts. Reports compare current stores with seasonal needs without making reservations. No save change from v68.

[M14.141–145](docs/M14.145.md) adds Guild → Prepare expedition → Overland. Save v69 tracks active journeys and the latest twelve returns. Use `awaySet` for availability and `roadMorning` for settlement. Check the cost of long waits and the income from repeating short escorts in the regional playtest.

[M14.146–150](docs/M14.150.md) closes The region. Save v70 keeps the latest completed job per destination independently of the twelve reports. Run `npm run test:region` to compare the two endings on three maps. When adding contracts, revisit the unlimited availability of short escorts. Keep original dungeon access independent of regional progress.

[M14.151–155](docs/M14.155.md) opens Neighbours and rival guilds. The regional guilds use the region seed and campaign day. Keep the v1 identities stable and refer to each guild by its charter ID within a campaign. Save v70 is unchanged.

[M14.156–160](docs/M14.160.md) connects reputation to recruitment and former members. Save v71 records a rival assignment on the resignation card. Use `hirePrice` for quotes and `answerLetter` for returns. Preserve the rival guild’s scheduled first assignment when introducing competing contracts. Filing its postcard keeps the return visit open.

[M14.161–165](docs/M14.165.md) adds optional commissions in Overland. Save v72 preserves bids and shared work by departure week. Use the charter ID from `commission` for the partner. Only local help is promised here. Keep named participants in future joint expeditions separate from these contracts and from scheduled rival service. Run `npm run test:region -- --escorts` for the 18 comparisons. Short escorts still pay best for the tested crew.

[M14.166–170](docs/M14.170.md) adds standing, field expeditions and rescue favours. Save v73 keys guild history and scout bookings by charter. Keep the field scout, Pit medic, regular crew and local commission helpers separate. Use `creditTrip` on return and `callMedic` for a known survivor in range. Run `npm run test:guilds` for paired crews on three maps. The original comparison policies skip scout jobs.

[M14.171–175](docs/M14.175.md) closes Neighbours and rival guilds. Save v74 starts the three career records and village projects on the next morning. Run `regionalMorning` before `roadMorning` so each returning crew gets credit once. Keep the hall’s own promotions separate from its standing with the player. Use the village ID and the opening date for travel benefits. Run `npm run test:region -- --neighbours` for six matched pairs after Mend and Bind.

[M14.176–180](docs/M14.180.md) opens Politics, trade and consequences. Save v75 records the travelling crew’s choices on return. Read each village’s history through `localTie` and use `influence` for the bid adjustment. Contact trust, village reputation, guild master reputation and other guilds’ standing are separate. Extra days change the homeward route and costs. Preserve the six-request rotation and frozen bids. Run `npm run test:local` to compare four choices on three maps.

[M14.181–185](docs/M14.185.md) adds optional village contracts under Market → Trade agreements. Save v76 keeps one active agreement and the last four completed ones. Preserve the quoted routes, project levels at signing and local influence when validating a reload. Run `tradeMorning` after repricing and advancing the date in both live play and spending forecasts. Only otherwise eligible household shifts count towards lost fees. Run `npm run test:trade` to compare five responses across both endings.

[M14.186–190](docs/M14.190.md) adds the Town council in Accounts. Save v77 keeps six sets of minutes and starts older guilds without a vote. Use `councilAssignments` for tonight’s preview and `currentTerm` with `rates` on the night of each shift. A decline closes the hearing for seven nights at ordinary rates. Shared supplies are a household expense. Keep missed caravan fees at the rate that applied on the missed night. Run `npm run test:council` to compare all three laws, a decline and an unanswered hearing.

[M14.191–195](docs/M14.195.md) adds optional Village appeals under Accounts. Save v78 keeps eight recent decisions. A separate story count for each subject survives that limit. Only a confirmed answer advances a story. Credit the pledge immediately in local memories without inventing a crew. Run `appealMorning` after `regionalMorning` to settle all due letters and project contributions. Run `npm run test:appeals` for the four responses on three maps after both endings.

[M14.196–200](docs/M14.200.md) closes Politics, trade and consequences. Use the sorted returns in `previewOverland` for standing previews. Keep bids and eligibility on earned standing. The seven-night forecast settles scheduled road returns on its private copy. Save v79 records overland food separately from gifts. Run `npm run test:alliances`, `npm run test:recovery`, `npm run test:stability` and `npm run test:stability -- --decades`. The small Bind guilds exhausted their cash in five years. Compare veteran defenders, material repairs and regular dungeon income at the continued-play review before tuning costs.

[M14.200a–200az](docs/M14.200az.md) follows the two M14 playtests. Keep Next day and Advance time on the same nightly path. Quiet months is optional and can release crew members for leave. The calendar stays at 365 days. Save v79 reads the additional fields when present. Existing overland quotes keep their original terms. Treat a retirement as separate from holding an office and preserve decisions already earned. Repeat both endings with the campaign commands in the review before changing the pace again.

</details>
