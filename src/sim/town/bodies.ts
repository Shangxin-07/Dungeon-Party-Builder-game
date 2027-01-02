import {ageing as portraitLife} from "./ageing";
import {updateCare} from "./childCare";
import {recordRelationshipLosses} from "./relationships";
import { active as specialised } from "./specialisations";
import { refill } from "./lineup";
import { resolveLoss } from "./lossReport";
import {note} from "../chronicle";
import {rememberDeath,welcomeBack} from "./care";
/**
 * The fallen in town (DESIGN.md §10): bodies, risen heroes, resurrection and burial.
 */
import { EQUIP_SLOTS, type Hero } from "../hero";
import {
  makeBody,
  resurrectTerms,
  risenName,
  type Body,
  type ResurrectTerms,
  type Risen,
} from "../fallen";
import { loseLevels } from "../levels";
import type { Index } from "../library";
import { applyMorale } from "../morale";
import { type LostSite, type Memorial, type TownState, TownError, newRecord } from "./state";
import { effects, rosterSize, maxHp, materialsShort, materialWords } from "./read";
import { news, book, edit, useMaterials } from "./internal";
import { guildFeels } from "./days";
import { restoreShares } from "./pay";

/** A body taken from where it lies, for the town's lists. */
export function newBody(t: TownState, h: Hero, day: number, floor: number): Body {
  return makeBody(`b${t.nextThingId++}`, h, day, floor);
}

/**
 * A body left in the dungeon rises (DESIGN.md §10): it picks up whatever of
 * its own gear still lies there and joins the floor's monsters.
 */
export function rise(ix: Index, t: TownState, site: LostSite, b: Body): void {
  const equipment: Risen["equipment"] = {};
  for (const slot of EQUIP_SLOTS) {
    const id = b.gear[slot];
    const i = site.items.findIndex((it) => it.keep && it.owner === b.hero.name && it.item === id);
    if (!id || i < 0) continue;
    equipment[slot] = id;
    site.items.splice(i, 1);
  }
  const r: Risen = {
    id: `r${t.nextThingId++}`,
    body: b,
    equipment,
    floor: site.floor,
    rose: t.day,
  };
  t.risen = [...t.risen, r];
  for (const m of t.memorial) if (m.heroId === b.hero.id) m.risen = true;
  news(
    t,
    `${b.hero.name}'s body was never brought home. Something wearing their face walks floor ${site.floor} now: ${risenName(ix, r)}.`,
    "bad",
  );
  guildFeels(ix, t, { comradeRose: 1 }, new Set());
}

/** Like any monster, the risen push up towards the pit (DESIGN.md §4). */
export function risenClimb(ix: Index, t: TownState): void {
  for (const r of t.risen) {
    const days = t.day - r.rose;
    if (r.floor <= 1 || days <= 0 || days % ix.lib.fallen.climbDays) continue;
    r.floor -= 1;
    news(t, `${risenName(ix, r)} has been seen on floor ${r.floor}, closer to the pit.`, "bad");
  }
}

/** What the Temple would ask to bring this body back, or why it can't. */
export function resurrectQuote(
  ix: Index,
  town: TownState,
  bodyId: string,
): { terms?: ResurrectTerms; why?: string; rosterFull?: boolean } {
  const b = town.bodies.find((x) => x.id === bodyId);
  if (!b) return { why: "That body isn't in town." };
  if (b.risen) return { why: `${b.hero.name} rose once already. All that's left is to bury them.` };
  const e = effects(ix, town).find((x) => x.type === "resurrect");
  if (!e) return { why: "You need a working Temple to bring anyone back." };
  const terms = resurrectTerms(e, b.hero);
  if (specialised(town,"sanctuary")) terms.gold = Math.ceil(terms.gold / 2);
  if (town.roster.length >= rosterSize(ix, town))
    return { terms, rosterFull:true, why: "The guild has no room on the roster." };
  if (town.gold < terms.gold) return { terms, why: `The priests want ${terms.gold} gold.` };
  const short = materialsShort(ix, town, terms.materials);
  if (short)
    return {
      terms,
      why: `The priests need ${materialWords(ix, terms.materials)} (short of ${short}).`,
    };
  return { terms };
}

/**
 * Bring a hero back from the dead at the Temple (DESIGN.md §10). They lose
 * their most recent levels (each comes back as it was when the XP is earned
 * again), come back weak and shaken, and rejoin the roster with no gear.
 */
export function resurrect(ix: Index, town: TownState, bodyId: string, vigil=false): TownState {
  const { terms, why } = resurrectQuote(ix, town, bodyId);
  if (why || !terms) throw new TownError(why ?? "The priests can't help.");
  const t = edit(town);
  const b = t.bodies.find((x) => x.id === bodyId)!;
  if(vigil&&(!terms.levels||town.gold<terms.gold+500||(t.buildings.temple??0)<2))
    throw new TownError("The vigil needs Temple 2, a lost level and 500 extra gold.");
  book(t, "temple", -terms.gold-(vigil?500:0));
  useMaterials(t, terms.materials);
  const h = structuredClone(b.hero);
  restoreShares(t, h);
  const passed=t.records[h.id]?.bequest;
  if(t.records[h.id]?.received?.heir)delete h.inherited;
  if(passed?.heir && h.legacy)delete h.legacy.relic;
  const lost = loseLevels(ix, h, terms.levels-(vigil?1:0));
  h.revival = { count: (b.hero.revival?.count ?? 0) + 1, day: t.day };
  rememberDeath(t,h);
  for(const bonds of Object.values(t.companions.bonds))for(const bond of bonds)if(bond.id===h.id)delete bond.lost;
  welcomeBack(t,h);
  h.condition = "ok";
  h.mana = 0;
  h.injuries = [];
  h.fatigue = 0;
  h.raiseAsk = undefined;
  h.hp = Math.max(1, Math.round((maxHp(ix, h) * ix.lib.fallen.resurrectedHpPercent) / 100));
  applyMorale(ix, h, { resurrected: 1 }, t.day);
  t.roster.push(h);
  refill(ix,t);
  t.bodies = t.bodies.filter((x) => x !== b);
  recordRelationshipLosses(t);
  t.memorial = t.memorial.filter((m) => m.heroId !== h.id);
  for(const p of Object.values(t.people??{}))if(p.parent===h.id||p.owner===h.id)updateCare(t,p);
  for(const v of t.stories?.tributes??[])if(v.fallen===h.id&&!v.ending){
    v.ending=h.name+" came back. We can ask them ourselves.";
    v.done=t.day;
  }
  const lead=t.stories?.threads.find(q=>q.who===h.id&&q.stage==="left");
  if(lead&&!lead.heir){
    const stage=t.sceneCounts?.["paused/"+h.id];
    lead.stage=stage===2?"found":stage===1?"search":"offer";
    if(t.sceneCounts)delete t.sceneCounts["paused/"+h.id];
  }
  t.records[h.id] ??= newRecord(t.day);
  if(t.records[h.id]?.received?.heir)delete h.inherited;
  if(passed?.heir)note(t,h.id,passed.heirName+" wears my brooch now. It belongs with them.");
  for(const x of t.roster)if(x.roots?.sponsor===h.id) {
    note(t,x.id,h.name+" came back from the Temple. We signed the roll together this morning.");
    note(t,h.id,x.name+" was on the guild roll when I came back.");
  }
  const heir=t.records[h.id]?.unfinishedTrail?.heirName;
  if(heir)note(t,h.id,heir+" took up my trail while I was gone. I’ll leave it in their hands.");
  const report=t.lossReports?.find(r=>r.day>=b.died&&r.people.some(p=>p.id===h.id&&p.state==="dead"));
  (t.records[h.id]!.returnsFromDeath??=[]).push({day:t.day,died:b.died,party:report?.party,name:h.name});
  resolveLoss(t,h.id,"Raised");
  const others=report?.people.filter(p=>p.id!==h.id&&p.state==="dead"&&!p.resolved).map(p=>p.name);
  note(t,h.id,(h.revival.count>1?"I knew the Temple ceiling this time.":"I woke in the Temple.")+
    (others?.length?" I asked after "+others.join(", ")+".":"")+
    (lost?" I’ll have to earn back "+lost+" level"+(lost===1?"":"s")+".":""));
  news(
    t,
    `${h.name} is back from the dead${lost ? `, ${lost} level${lost > 1 ? "s" : ""} poorer` : ""}. Re-equip them in Roster before their next trip.`,
    "good",
  );
  guildFeels(ix, t, { rescuedComrades: 1 }, new Set([h.id]));
  return t;
}

/** Gold to bury someone, or undefined without a working Graveyard. */
export function burialCost(ix: Index, town: TownState): number | undefined {
  const e = effects(ix, town).find((x) => x.type === "burial");
  return e?.gold;
}

/** Lay a body to rest in the Graveyard (DESIGN.md §10). The whole guild takes heart. */
export function bury(ix: Index, town: TownState, bodyId: string, farewell?: Memorial["funeral"]): TownState {
  const cost = burialCost(ix, town);
  if (cost === undefined) throw new TownError("You need a working Graveyard to bury anyone.");
  if (town.gold < cost) throw new TownError(`A burial costs ${cost} gold.`);
  const t = edit(town);
  const b = t.bodies.find((x) => x.id === bodyId);
  if (!b) throw new TownError("That body isn't in town.");
  resolveLoss(t,b.hero.id,"Buried");
  book(t, "burials", -cost);
  t.bodies = t.bodies.filter((x) => x !== b);
  const h=b.hero;
  let m=t.memorial.find(entry=>entry.heroId===h.id);
  // Some early saves have a body but no identified roll entry.
  if(!m){
    m={heroId:h.id,portraitAge:portraitLife(t,h,b.died)?.age,identity:h.identity,portraitVariant:h.portraitVariant,name:h.name,classId:h.classId,day:b.died,floor:b.floor,
      fate:"dead",record:t.records[h.id]??newRecord(b.died)};
    t.memorial.push(m);
  }
  m.fate="dead";
  recordRelationshipLosses(t);
  m.buried=t.day;
  m.alignment??=h.alignment;
  m.surname??=h.surname;
  if(farewell){
    m.funeral={inscription:farewell.inscription?.trim().slice(0,140)||undefined,
      reading:farewell.reading && {...farewell.reading}};
  }
  news(t, `${b.hero.name} was laid to rest in the Graveyard.`, "good");
  guildFeels(ix, t, { buriedComrade: 1 }, new Set());
  return t;
}
