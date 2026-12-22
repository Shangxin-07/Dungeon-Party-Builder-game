# Dungeon Party Builder · Living roadmap

**Current build M11.115** · [Changes, test scenarios and results](M11.115.md) · **Next up M11.116–120, building services and recovery**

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

## Planned

| M11 | Player experience and checks |
|---|---|
| 116–120 | Make services worth buying. Offer tiered Temple care and useful Tavern recovery. Show who benefits and how much sooner they can go below. Measure eligible days and purchases. |
| 121–125 | Check shard and Renown pacing. Show the next story opportunity and why it is available. Watch for stalls with cautious crews. |
| 126–130 | Review alignment values, drift and visible consequences. Test Good, Neutral and Evil decisions over repeated expeditions. |
| 131–135 | Reduce repeated lines and events across the guild. Diversify ordinary personal requests, space out emergencies and respect backstories. Keep the Evil characters’ swearing. |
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

## Next playtest

Repeat a fresh UI campaign through day 100. Check the siege warning against the report, try both preparations together, time a major repair and try a patrol. Compare a specialist reservation with investing in a workshop. Record when Temple and Tavern services would have changed a departure. Watch for empty-town losses, guaranteed damage on large sieges and whether one patrol settles the whole decision.
