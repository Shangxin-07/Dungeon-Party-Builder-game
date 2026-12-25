import type { Hero } from "../../sim/hero";
import { DEFAULT_ORDERS } from "../../sim/expedition";
import { awaySet, freePartyName, hire, rosterSize, TownError, type TownState } from "../../sim/town";
import { filedAway } from "../../sim/town/parties";
import { ix } from "../game";
import { crewCapacity, trained } from "./rotation";

export const roles = ["fighter","cleric","scout","mage"];
export function vacancies(t:TownState,slot:number){
  const ids=t.parties[slot]?.heroes ?? [];
  const members=trained(ix,t).filter(h=>ids.includes(h.id));
  const count=Math.max(0,crewCapacity(ix,t)-ids.length);
  const missing=roles.filter(id=>!members.some(h=>h.classes[id]||h.classId===id));
  return Array.from({length:count},(_,i)=>missing[i]??roles[i%roles.length]!);
}

// Edit only this file. In particular, hire normally adds a hero to the
// expedition draft, which may belong to a different crew or a rescue.
export function fillVacancy(t:TownState,slot:number,h:Hero,asClass?:string):TownState {
  const old=t.parties[slot];
  if(t.camp||slot<0||slot>t.parties.length||filedAway(t,slot)||!vacancies(t,slot).length)
    throw new TownError("Choose an open place in a crew at home.");
  const next=asClass?hire(ix,t,h.id,asClass):t;
  if(!trained(ix,next).some(x=>x.id===h.id)||awaySet(next).has(h.id)||
    next.parties.some(p=>p.heroes.includes(h.id)))
    throw new TownError("Choose a trained adventurer at home without a saved crew.");
  const parties=[...next.parties];
  const file=old??{name:freePartyName(t),porters:[],orders:{...DEFAULT_ORDERS},heroes:[]};
  parties[slot]={...file,heroes:[...file.heroes,h.id]};
  return {...next,parties,party:t.party};
}

export function recruitmentBlock(t:TownState,cost:number){
  if(t.roster.length>=rosterSize(ix,t))return "Roster full · assign a guild member or expand the Guild Hall.";
  if(cost>t.gold)return "Short of "+(cost-t.gold)+" gold.";
}
