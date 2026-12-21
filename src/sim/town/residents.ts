import {diversify} from "./origins";
import { rollRecruit } from "../hero";
import type { Index } from "../library";
import { createRng } from "../rng";
import { edit, news } from "./internal";
import { hire } from "./roster";
import { TownError, type TownState } from "./state";

const trades:Record<string,[string,string]>={
  "post:salvage":["wreck diver","found a cache of dry boards under the rubble"],
  "post:lookout":["watch captain","mapped the blind spots and earned the watch captain’s whistle"],
  "workshop:sawmill":["carpenter","fitted a new rail on the pit stairs"],
  "workshop:blacksmith":["armourer","forged a first shield boss and stamped it with the guild crest"],
  "workshop:temple":["healer","sat through the night with a frightened patient"]
};
export function ambition(job:string) {
  return trades[job]?.[0]??"foreman";
}

export function residentDay(ix:Index,t:TownState) {
  settleResidents(ix,t);
  const locals=t.folk.residents??[];
  // Pair neighbours once. Keep their progress through job changes.
  for(const r of locals) {
    if(!locals.some(x=>x.hero.id===r.neighbour)){
      delete r.neighbour;delete r.shared;delete r.rivalry;
    }
  }
  for(const r of locals) {
    if(!r.job||r.neighbour)continue;
    const other=locals.find(x=>x!==r&&x.job&&!x.neighbour);
    if(!other)continue;
    r.neighbour=other.hero.id;
    other.neighbour=r.hero.id;
    r.rivalry=other.rivalry=r.hero.alignment!==other.hero.alignment;
  }
  for(const r of locals) {
    const other=locals.find(x=>x.hero.id===r.neighbour);
    if(!other?.job||!r.job||r.hero.id>other.hero.id||(r.shared??0)>=4)continue;
    other.shared=r.shared=(r.shared??0)+1;
    const pair=r.hero.name+" and "+other.hero.name;
    if(r.shared===2)news(t,pair+(r.rivalry?" are racing to finish a new cart first.":" have started sharing lunch and sketching plans for a cart."),"story");
    if(r.shared===4) {
      t.materials.timber=(t.materials.timber??0)+1;
      news(t,pair+(r.rivalry?" tied in the cart race. Neither will admit it.":" built a handcart together for the salvage crew.")+" Recovered 1 timber.","story");
    }
  }
  for(const r of locals) {
    if(r.job!==r.preferred||(r.shifts??0)>=5)continue;
    r.shifts=(r.shifts??0)+1;
    if(r.shifts!==5)continue;
    const tale=trades[r.job]?.[1]??"trained a new hand";
    const bonus=r.job==="post:salvage";
    if(bonus)t.materials.timber=(t.materials.timber??0)+2;
    else t.folk.food=Math.min(ix.lib.townsfolk.foodStore,t.folk.food+2);
    news(t,r.hero.name+" "+tale+". "+(bonus?"Recovered 2 timber.":"Neighbours brought 2 food to celebrate."),"story");
  }
}

// Preserve the aggregate job counts used by production and old saves.
export function residents(ix: Index, t: TownState) {
  const f = t.folk;
  const list = (f.residents ?? []).slice(0,f.count).map(r=>({...r}));
  const names = ["Wren","Bramble","Lark","Tansy","Ash","Cress","Fennel","Pip","Flint","Rush","Birch","Thorn"];
  while (list.length < f.count) {
    const n = (f.serial ?? f.residents?.length ?? 0) + list.length - (f.residents?.length ?? 0);
    const rng = createRng(t.seed + n * 97 + t.day);
    const base = names[n%names.length]!;
    const taken = new Set([...t.roster,...t.recruits,...t.memorial,...list.map(r=>r.hero)].map(h=>h.name));
    let name=base;
    for(let k=2;taken.has(name);k++) name=base+" "+k;
    const hero = diversify(ix,{...t,folk:{...f,residents:list},sceneCounts:{...t.sceneCounts}},rollRecruit(ix,{id:"local-"+n,name},rng));
    const preferred = Object.keys(trades)[n%Object.keys(trades).length]!;
    list.push({hero,preferred,joined:t.day});
  }
  const left = {...f.jobs};
  for (const r of list) {
    if (r.job && left[r.job]) left[r.job] = left[r.job]! - 1;
    else delete r.job;
  }
  for (const [job,n] of Object.entries(left)) for (let i=0;i<n;i++) {
    const r = list.find(x=>!x.job && x.preferred===job) ?? list.find(x=>!x.job);
    if (r) r.job=job;
  }
  return list;
}

export function settleResidents(ix: Index,t:TownState) {
  const f=t.folk;
  if (!f.count && !f.residents) return;
  const before = f.residents?.length ?? 0;
  f.residents = residents(ix,t);
  f.serial = (f.serial ?? before) + Math.max(0,f.count-before);
}

export function enlist(ix:Index,town:TownState,id:string) {
  const t=edit(town);
  settleResidents(ix,t);
  const r=t.folk.residents?.find(x=>x.hero.id===id);
  if (!r || t.camp || t.freeHires || t.roster.some(x=>x.id===id))
    throw new TownError("This settler cannot sign today.");
  const partner=t.folk.residents?.find(x=>x.neighbour===id);
  if(partner) {
    delete partner.shared;
    delete partner.neighbour;
    delete partner.rivalry;
  }
  if (r.job) {
    const n=t.folk.jobs[r.job]!;
    if (n>1) t.folk.jobs[r.job]=n-1;
    else delete t.folk.jobs[r.job];
  }
  t.folk.count--;
  t.folk.residents=t.folk.residents!.filter(x=>x!==r);
  t.recruits.push(r.hero);
  const next=hire(ix,t,id,r.hero.classId);
  news(next,r.hero.name+" left the Cottages to join the guild as a "+ix.cls(r.hero.classId).name+".","good");
  return next;
}
