import type { Index } from "../library";
import { fatigueTier, type Hero } from "../hero";
import { readyHeroes } from "./career";
import { maxHp, partySlots } from "./read";
import { filedAway, planRescue } from "./parties";
import {blockedByWill} from "./itemHistory";
import { equip } from "./gear";
import { edit } from "./internal";
import { TownError, type TownState } from "./state";

export function rescueCrew(ix: Index, town: TownState) {
  const pool = readyHeroes(ix,town).filter(h => !h.injuries.length);
  const score = (h: Hero) => h.level + 5*h.hp/maxHp(ix,h) + (h.equipment.weapon ? 2 : 0)
    + (h.equipment.armor ? 2 : 0) - (fatigueTier(ix,h) ? 4 : 0)
    - (h.revival?.day === town.day ? 6 : 0);
  pool.sort((a,b) => score(b)-score(a));
  const crew: Hero[] = [];
  const take = (match: (h: Hero)=>boolean) => {
    const h = pool.find(x => !crew.includes(x) && match(x));
    if (h && crew.length < partySlots(ix,town)) crew.push(h);
  };
  take(h => h.classId === "fighter" && h.row === "front");
  if (!crew.length) take(h => h.row === "front");
  if (!crew.some(h => h.classId === "cleric")) take(h => h.classId === "cleric");
  take(h => h.classId === "scout");
  for (const h of pool) take(x => x === h);
  return crew;
}

export function prepareSearch(ix: Index,town: TownState,id: string,mission: "recover"|"rescue") {
  const party = rescueCrew(ix,town).map(h => h.id);
  if (!party.length) throw new TownError("No fit rescuers at home.");
  const t = planRescue(ix,{...town, party, leader:undefined, deputy:undefined, porters:[], editedFor:undefined,
    orders:{...town.orders,targetFloor:1,lair:undefined,seal:undefined}},id,mission);
  return t;
}

export function lossesOnFile(t: TownState,slot: number) {
  return t.memorial.filter(m => m.heroId && t.parties[slot]?.heroes.includes(m.heroId)
    && !t.roster.some(h => h.id === m.heroId));
}

export function replacements(ix: Index,t: TownState,slot: number,role: string) {
  const crew = t.parties[slot]!.heroes;
  const score = (h: Hero) => (h.classId === role ? 10 : 0)
    + t.roster.filter(x => crew.includes(x.id) && x.alignment === h.alignment).length
    - (t.parties.some(p => p.heroes.includes(h.id)) ? 4 : 0);
  return readyHeroes(ix,t).filter(h => !crew.includes(h.id)).sort((a,b) => score(b)-score(a));
}

export function fillLoss(ix:Index,town:TownState,slot:number,from:string,to:string,inherit:boolean) {
  const loss = lossesOnFile(town,slot).find(m=>m.heroId===from);
  if (!loss || filedAway(town,slot) || !replacements(ix,town,slot,loss.classId).some(x=>x.id===to))
    throw new TownError("Choose an available replacement for a crew at home.");
  let t = edit(town);
  const file = t.parties[slot]!;
  file.heroes = file.heroes.map(id => id===from ? to : id);
  if (file.leader === from) delete file.leader;
  if (file.deputy === from) delete file.deputy;
  const gear = town.bodies.find(b=>b.hero.id===from)?.gear;
  if (inherit && gear) {
    for (const slot of ["weapon","armor","offhand","accessory"] as const) {
      const item = gear[slot];
      const h = t.roster.find(x=>x.id===to)!;
      if (item && !blockedByWill(t,ix.item(item),to) && t.stash.includes(item) && !h.equipment[slot] && ix.item(item).slot===slot)
        t = equip(ix,t,to,item);
    }
  }
  return t;
}
