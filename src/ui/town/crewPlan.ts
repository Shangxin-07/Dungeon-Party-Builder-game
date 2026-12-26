import { succession } from "../../sim/town/settlement";
import type { Hero } from "../../sim/hero";
import { DEFAULT_ORDERS } from "../../sim/expedition";
import { awaySet, freePartyName, hire, rosterSize, TownError, type TownState } from "../../sim/town";
import { filedAway, updateRotation } from "../../sim/town/parties";
import { ix } from "../game";
import { crewCapacity, trained } from "./rotation";

export const roles = ["fighter","cleric","scout","mage"];
export function openings(t:TownState,slot:number){
  const file=t.parties[slot];
  if(!file)return [];
  const gaps=file.heroes.filter(id=>!t.roster.some(h=>h.id===id)).map(id=>{
    const fallen=t.bodies.find(b=>b.hero.id===id)?.hero??t.memorial.find(m=>m.heroId===id);
    const gone=t.companions.exits?.find(e=>e.hero.id===id)?.hero;
    const dismissed=t.records[id]?.dismissedHero;
    const past=fallen??dismissed??gone??t.trips.flatMap(r=>r.party).find(h=>h.id===id);
    return {id,name:past?.name??"former member",role:past?.classId,reason:fallen?"fallen":dismissed?"dismissed":"left the guild"};
  });
  for(const f of file.former??[])if(!f.replacement)gaps.push({id:f.id,name:f.name,role:f.classId,reason:"retired"});
  return gaps;
}

export function vacancies(t:TownState,slot:number){
  const ids=t.parties[slot]?.heroes ?? [];
  const members=trained(ix,t).filter(h=>ids.includes(h.id));
  const count=Math.max(0,crewCapacity(ix,t)-members.length);
  const missing=roles.filter(id=>!members.some(h=>h.classes[id]||h.classId===id));
  const gaps=openings(t,slot);
  return Array.from({length:Math.max(count,gaps.length)},(_,i)=>{
    const role=gaps[i]?.role??missing[0]??roles[i%roles.length]!;
    if(missing.includes(role))missing.splice(missing.indexOf(role),1);
    return role;
  });
}

// Edit only this file. In particular, hire normally adds a hero to the
// expedition draft, which may belong to a different crew or a rescue.
export function fillVacancy(t:TownState,slot:number,h:Hero,asClass?:string,replace?:string):TownState {
  const old=t.parties[slot];
  if(t.camp||slot<0||slot>t.parties.length||filedAway(t,slot)||!vacancies(t,slot).length)
    throw new TownError("Choose an open place in a crew at home.");
  const gaps=openings(t,slot);
  const gap=replace?gaps.find(g=>g.id===replace):undefined;
  if((replace&&!gap)||(!replace&&vacancies(t,slot).length<=gaps.length))throw new TownError("That place is no longer vacant.");
  const next=asClass?hire(ix,t,h.id,asClass):t;
  if(!trained(ix,next).some(x=>x.id===h.id)||awaySet(next).has(h.id)||
    next.parties.some(p=>p.heroes.includes(h.id)))
    throw new TownError("Choose a trained adventurer at home without a saved crew.");
  const updated=gap?.reason==="retired"?succession(next,slot,h.id,gap.id):next;
  const parties=[...updated.parties];
  const file=old??{name:freePartyName(t),porters:[],orders:{...DEFAULT_ORDERS},heroes:[]};
  if(updated===next){
    const heroes=gap?file.heroes.map(id=>id===gap.id?h.id:id):[...file.heroes,h.id];
    parties[slot]={...file,heroes};
    if(gap&&file.leader===gap.id)delete parties[slot]!.leader;
  }
  const rotationPair=updateRotation(t,file.heroes,parties[slot]!.heroes);
  return {...updated,parties,rotationPair,party:t.party};
}

export function recruitmentBlock(t:TownState,cost:number){
  if(t.roster.length>=rosterSize(ix,t))return "Roster full · assign a guild member or expand the Guild Hall.";
  if(cost>t.gold)return "Short of "+(cost-t.gold)+" gold.";
}
