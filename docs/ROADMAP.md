# Dungeon Party Builder · Living roadmap

**Current build M11.135** · [Changes, test scenarios and results](M11.135.md) · **Next up M11.136–140, everyday decisions and crew management**

M11 is the balance pass. A guild should be able to survive a bad week and still have choices left to make after a good one. Heroes should lead lives the player can get to know.

## How to update this file

At the start of a batch, check its scope here. On completion, link the implementation notes and record what the player actually experienced, the test setup and the remaining risks. Keep published numbers stable. If work moves, record both ranges and keep the displaced work on the schedule. Mark a build as released only after deployment. A simulation result is evidence for tuning, not a playtest sign-off.

## Implemented

| M11 | Scope | Evidence |
|---|---|---|
| 01–10 | Baseline measurements and guild life | [Notes](M11.10.md) |
| 11–12 | Early gold and enchantments | [Gold](M11.11.md) · [Weapons](M11.12.md) |
| 13–25 | Equipment, upgrades and wear | [Notes](M11.25.md) |
| 26–35 | Floor identities and preparedness | [Notes](M11.35.md) |
| 36–55 | Expedition losses and midgame balance | [Notes](M11.55.md) |
| 56–75 | Combat, fatigue, crew rotation and Mine Cage | [Notes](M11.75.md) |
| 76–95 | Raids, defence, buildings and economy | [Notes](M11.95.md) |
| 96–115 | Late attacks, defensive choices, repairs, manufacturing and specialist purchases | [Implementation and simulations](M11.115.md) |
| 116–120 | Tavern and Temple recovery, service previews and workshop planning | [Notes and measurements](M11.120.md) |
| 121–125 | Shard discoveries, Foreman’s pages, Library surveys and Renown guidance | [Notes and measurements](M11.125.md) |
| 126–130 | Alignment costs, morale preview and voluntary changes after repeated decisions | [Notes and checks](M11.135.md) |
| 131–135 | Personal days, request history, emergency spacing and guild dialogue | [Notes and checks](M11.135.md) |

## Planned

| M11 | Player experience and checks |
|---|---|
| 136–140 | Make Later defer choices, reconcile investigation dates, allow temporary substitutes for heroes on leave, offer walking when the cage skips zero floors, streamline level-ups. Run regression tests and extended campaigns. |
| 141–145 | Persistent family trees, guardians, friends and other links outside the guild. Reconcile existing relationships and save history. |
| 146–150 | Give civilians stable identities, homes, ages and occupations. Establish who lives in town and who is elsewhere. |
| 151–155 | Evolve personal events over believable periods. Remember who asked, whom the request concerned, what the player decided and what happened afterwards. |
| 156–160 | Show who is exposed during a raid. Give warning and choices about shelters and evacuation. |
| 161–165 | Allow exceptional breaches to cause civilian casualties or abductions. Give survivors rescue opportunities and explain what happened. |
| 166–170 | Carry bereavement, recovery and long-term consequences into relationships, requests and diaries. |
| 171–175 | Generational progression, inheritance and recruitment. Check continuity through retirement, death and resurrection. |
| 176–185 | Hero and class progression, detailed below. |
| 186–195 | Expand alignment and personality across combat, relationships and long-term decisions. Check distinct voices even for heroes of the same alignment. |
| 196–205 | Comprehensive story progression from camp to late game. Check continuity, pacing, alternate outcomes and closure. Provisional end of M11. |

### Original commitments carried forward

The original 76–85 hero block moves to 176–185, 86–95 alignment and personality to 186–195, and 96–105 story progression to 196–205. The earlier focused passes on alignment and stories feed into those full reviews.

| M11 | Hero and class work |
|---|---|
| 176 | XP and levelling speed |
| 177 | Primary and secondary statistics |
| 178 | Distinct class strengths and weaknesses |
| 179 | Class-specific combat decisions |
| 180 | Perk availability, usefulness and progression |
| 181 | Milestone abilities and specialisations |
| 182 | Multiclass and advanced class options |
| 183 | Non-combat skills and occupational progression |
| 184 | Veterans, retirement and succession |
| 185 | Simulate classes, equipment and party combinations across floors |

## Design checks to keep across batches

- **Defence.** Aim for a meaningful decision every 7–12 days after establishment. A maintained town with half its adventurers home should usually hold. Clearing a floor should help. Neglected populations should recover and threaten their neighbours.
- **Expeditions.** For a balanced crew entering a new floor, aim for 65–75% success, 20–30% retreats, 2–5% with a death and under 1% wipes. Track casualties separately from outcomes. Returning veterans should overwhelm early floors. Check two alternating crews and travel savings at each cage landing.
- **Money.** Track wages, supplies and repairs separately from progression and luxuries. Compare day 30, 60 and 100 balances, missed wages and purchases. Check the poorest and richest runs alongside the median.
- **Personal lives.** A father may want leave for his daughter’s pageant. Years later the same daughter might need him through illness, first heartbreak or graduation. Remember earlier choices without requiring a guild reward. Let small events stay small.
- **Raids and families.** Establish people before danger arises. Only people actually in harm’s way should face loss. Reserve devastating outcomes for clearly warned severe breaches with meaningful protective choices. Never invent a relative just to kill them.

## M11.125 day 100 · UI playthrough

One campaign reached floor 4 with eight heroes, 28 departures and no deaths. Five fragments across four sets, 11 Renown and four Foreman’s pages still left the guild without a seal. Keep the guided start, automatic training and equipment, two-crew rotation, research and surveys. Check whether players can tell which discovery will bring them closest to a seal.

### What the numbers tell us

- **Cash flow.** Days 30, 60 and 100 ended at 177, 272 and 545 gold. Cash hit zero on day 38 with 35 owed, and again on day 50 with a haul waiting to be sold. The peak was 1,377 on day 97. On day 64 a floor 3 run yielded 57 in coins plus 501 from sales less 112 in shares, leaving 446. Track sale proceeds separately from coins before adjusting income. Keep gold generation steady for now.
- **Pressure.** Nine organised attacks from day 21, roughly 9–10 nights apart. Six held, two repelled and one costly victory. A Warrens patrol cut the first threat from 11 to 5. Day 69 went from 25 to 19, day 79 tied at 24 and day 89 fell from 23 to 13 through a passing patrol. Preserve the visible benefit of clearing floors.
- **The last siege.** Day 97 defence was 19. Bracing (+5), mustering (+6), posts (+7), fortifying the cage (+2) and a watchtower (+1) brought it to 40 after 680 gold in spending. Day 99 brought 48. Eight strength leaked through and five raiders damaged the level 2 Blacksmith. Repairs cost 366 gold or 12 timber and 8 ore. Cage 2 wanted 500 gold, 10 ore and 4 deep silver. Keep that competition for materials. A full barricade now offers a defence review in M11.135.

### Follow-up checks by milestone

These checks run alongside the scheduled work above.

| M11 | What to verify or change |
|---|---|
| 136–140 | With up to 12 personal items waiting, surface deadlines, payroll risk and urgent actions first. Show saleable hauls before wages go unpaid. Check Later across reload, investigation dates, one-trip replacements, zero-skip walking and unused level-ups. |
| 136–140 campaign checks | Vary attack timing within 7–12 days. Compare quiet late stretches with sudden spikes from unreachable floors. Reconcile temporary defence, strength leaked, raider counts, damage and singular/plural wording from forecast to report. Check the full barricade link. |
| 136–140 workshop review | Compare a finished item against a named wearer before spending. Flag idle benches. Test reserving inputs through the final craft, automatic completion, cancellation and refunds without double spending. Evaluate merchant purchase orders for scarce ore. |
| 141–155 | Preserve moments like playing stones with a brother before a siege. Tie the same person to later requests. Check that household emergencies stay rare and routine leave varies over multiple campaigns. |
| 156–175 | Connect the final siege warning to named people at risk. Verify protection, loss and rescue against who was actually present. |
| 176–185 | Give weapon types distinct uses. Check whether +2 attack warrants −3 accuracy and −3 initiative on the halberd and decide explicitly whether it can be paired with a shield. |
| 186–195 | Compare how often each alignment reconsiders, whether players understand the consequences and how distinct heroes sound after repeated trips. |
| 196–205 | Show the closest seal, the missing steps and how to pursue them. Check whether the first seal arrives at a satisfying point relative to pages, Renown and depth. |

## Next playtest

Repeat a fresh UI campaign through day 100. Record the three cash checkpoints, reserves after payroll, sales and missed wages. Compare a specialist reservation with investing in a workshop. Record when Temple and Tavern services would change a departure. Try both siege preparations, patrols and a major repair. Check empty-town losses, unavoidable damage and whether a passing patrol settles the whole decision. Track personal days by hero, repeated lines and the reasons behind each alignment choice.
