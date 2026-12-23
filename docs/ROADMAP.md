# Dungeon Party Builder · Living roadmap

**Current build M11.140** · [Changes, test scenarios and results](M11.140.md) · **Next up M11.141–145, families, guardians and friends**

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
| 136–140 | Decisions, temporary crews, cage fares, level-up review, workshop orders, personal calendars and alignment pacing | [Notes and checks](M11.140.md) |

## Planned

| M11 | Player experience and checks |
|---|---|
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
| 136–140 | Implemented a Decisions list with deadlines and payroll actions, deferral across reloads, investigation dates, temporary cover, walking to floor 1 and a shared review of level-ups. Check discoverability in a fresh game. |
| 136–140 campaign checks | Varied mobilisation timing. Still check late spikes from inaccessible floors, temporary defence, strength leaked versus raider counts, damage, singular/plural wording and the full barricade link in the UI. |
| 136–140 workshop review | Added wearer comparisons, idle bench guidance and linked orders with reservations, completion and refunds. Revisit scarce inputs below. |
| 141–155 | Preserve moments like playing stones with a brother before a siege. Tie the same person to later requests. Check that household emergencies stay rare and routine leave varies over multiple campaigns. |
| 156–175 | Connect the final siege warning to named people at risk. Verify protection, loss and rescue against who was actually present. |
| 176–185 | Give weapon types distinct uses. Check whether +2 attack warrants −3 accuracy and −3 initiative on the halberd and decide explicitly whether it can be paired with a shield. |
| 186–195 | Compare how often each alignment reconsiders, whether players understand the consequences and how distinct heroes sound after repeated trips. |
| 196–205 | Show the closest seal, the missing steps and how to pursue them. Check whether the first seal arrives at a satisfying point relative to pages, Renown and depth. |

## M11.135 day 120 · UI playthrough

The guild opened on day 11. All eight heroes survived 63 expeditions. Party A made 28 trips and reached floor 4 at level 7. Party B made 35 and reached floor 3 at levels 5–6. The guild ended with four shards and 8 Renown. These observations predate the [M11.140 changes](M11.140.md).

### Keep the moments that belong to the hero

- Hereward wanted time with a horse on day 42, Sinead had daffodils on day 58 and Caris wanted to help with a bridge on day 98, just before a siege. That last request made the timing matter without needing a guild reward.
- Wren moved from Neutral to Good on day 37 after nine trips. Osric joined on day 48, chose to stay Evil on day 58, said farewell to his father over days 66–75 and had an Innkeeper and bread moment on day 106. His shift to Neutral on day 74 and Good on day 83 felt far too quick.
- Lowri remembered being overruled into day 87. Keep that memory and the personal details of the mitten, door and bell on days 33, 82 and 116. Overruling three Neutral research choices on days 13, 33 and 66 cost trust yet encouraged a shift to Good. M11.140 requires deeds to carry that change.

### Where the patterns showed through

All 13 leave requests were granted, including one family emergency. The roof opened again and leave settled into an eight-day rhythm from day 34. Day 66 had 19 messages. Eight identical pay pitches, ten returned-favour deadlines, five study sessions, repeated fencing manuals and warm letters and Osric’s 19 “We made it home” entries made different heroes sound alike. M11.140 separates decisions from news, varies timing and wording and spaces out favours. Check whether the underlying stories still repeat once the alternatives run out.

### Carry these checks forward

| When | Check |
|---|---|
| 141–145 | Give each recurring person an identity and history. Test overlapping household needs and whether a prior choice affects the next request. |
| 146–155 | Establish where people live. Revisit the horse next year, the planted daffodils and the completed footbridge. Let mundane stories conclude quietly. |
| 156–175 | On day 100 a siege of 48 against 47 was repelled with one strength through. Show who was actually exposed and why. Compare this near miss with a serious breach before assigning civilian losses. |
| 176–185 | Compare both crews’ level and depth gaps and check whether the shared review helps players spend perks on the less experienced team. |
| 186–195 | Check how long conviction changes take, whether personal ties matter and whether disagreement can coexist with loyalty. |
| 196–205 | Count repeated premises as well as identical lines across books, pay, favours, study and homecomings. Verify distinct voices across several guilds. |

Gold fell to 12 on day 42 and ended at 2,229 after sales, with 36 defence and 28 gold in daily costs. Stores held 87 iron ore, 68 timber and only one deep silver. Keep income steady. Alongside 141–145, compare a priced merchant order for a specific shortage with obtaining it through expeditions. Avoid blanket ore deliveries that remove the reason to descend.

## Next playtest

Start fresh with the guide and play through day 120. Track decisions missed on busy days, deferrals across reload, investigation dates, cover during leave, walking versus riding and manual perks for both crews. Record leave intervals, named relationships, repeated scenes and the specific deeds behind each alignment decision.

Record balances on days 30, 60, 100 and 120, sales, reserves after payroll and missed wages. Compare a specialist reservation with a linked workshop order. Check when Temple and Tavern services change a departure. Try both siege preparations, patrols and a major repair. Reconcile the forecast with the report, especially when a passing patrol intervenes or a deep floor is still out of reach.
