import {nameHouseholds} from "./people";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {createRng,hashText,pickWeighted} from "../rng";
import {tieBetween} from "../ties";
import type {TownState} from "./state";

/** Only for newly generated people. Preserve alignment weights among equally rare origins. */
export function diversify(ix:Index,t:TownState,h:Hero){
  const visible=[...t.roster,...t.recruits,...t.offers.map(o=>o.hero),
    ...(t.folk.residents??[]).map(x=>x.hero),t.evenings?.visitor?.hero,t.evenings?.pending?.guest];
  const counts=t.sceneCounts??={};
  const choices=ix.lib.backstories.map(b=>{
    const active=visible.filter(x=>x?.backstory===b.id).length;
    return {id:b.id,active,total:counts["origin/"+b.id]??0,weight:b.weight*(b.alignments?.[h.alignment]??1)};
  }).filter(b=>b.weight>0).sort((a,b)=>a.active-b.active||a.total-b.total);
  const first=choices[0]!;
  const pool=choices.filter(x=>x.active===first.active&&x.total===first.total);
  if(!pool.some(x=>x.id===h.backstory))
    h.backstory=pickWeighted(createRng(hashText(h.id+"|"+h.name+"|origin")),pool,x=>x.weight).id;
  counts["origin/"+h.backstory]=first.total+1;
  return h;
}

export type Household={
  members: string[];
  home: string;
  names?:Record<string,string>;
  people?:Record<string,import("./people").Person>;
  kin: Record<string,{person?:import("./people").Person;state:"alive"|"missing"|"dying"|"farewell"|"deceased";day?:number}>;
};

export function household(t:TownState,id:string){
  return t.families?.find(f=>f.members.includes(id));
}

/** Keep the household when a sibling retires, goes missing or dies. */
export function syncFamilies(ix:Index,t:TownState){
  const families=t.families??=[];
  for(const h of t.roster){
    if(household(t,h.id))continue;
    const mate=t.roster.find(x=>household(t,x.id)&&tieBetween(ix,h,x)?.tie.id==="siblings");
    if(mate)household(t,mate.id)!.members.push(h.id);
    else {
      const kin:Household["kin"]={};
      const roles=h.backstory==="temple-orphan"?["temple guardian"]:
        h.backstory==="goblin-raised"?["foster parent"]:["mother","brother","sister","father"];
      for(const role of roles)kin[role]={state:role==="father"&&h.backstory==="miners-child"?"missing":"alive"};
      families.push({members:[h.id],home:h.surname,kin});
    }
  }
  nameHouseholds(t);
  const p=t.personal;
  if(!p)return;
  for(const f of families)for(const id of f.members){
    for(const role of p.goodbyes?.[id]??[])if(f.kin[role]?.state!=="deceased")markKin(t,id,role,"farewell");
    for(const role of p.bereaved[id]??[])markKin(t,id,role,"deceased");
    for(const q of [...p.away,p.need])if(q?.id===id&&q.relative&&f.kin[q.relative]?.state==="alive")
      markKin(t,id,q.relative,"dying");
  }
}

export function markKin(t:TownState,id:string,role:string,state:Household["kin"][string]["state"]){
  const f=household(t,id);
  if(!f||f.kin[role]?.state===state)return;
  f.kin[role]={...f.kin[role],state,day:t.day};
  if(state==="farewell"||state==="deceased")
    for(const member of f.members)(t.sceneCounts??={})["quiet/"+member]=t.day;
}
