import { rollRecruit } from "../hero";
import type { Index } from "../library";
import { createRng } from "../rng";
import { edit, news } from "./internal";
import { hire } from "./roster";
import { TownError, type TownState } from "./state";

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
    const hero = rollRecruit(ix,{id:"local-"+n,name},rng);
    const preferred = hero.classId==="scout" ? "post:lookout" : hero.classId==="fighter" ? "post:salvage" : "workshop:sawmill";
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
