import {economyDay} from "./economy";
import {dutyFor,duties} from "./stationDuties";
import {canTeach, lessonsNeeded, qualified, serviceInterval, trades} from "./professions";
import {activeHands} from "./settlerJobs";
import {diversify} from "./origins";
import { rollRecruit } from "../hero";
import type { Index } from "../library";
import { createRng } from "../rng";
import { edit, news } from "./internal";
import { hire } from "./roster";
import { TownError, type TownState } from "./state";

export function ambition(job:string) {
  return trades[job]?.name??"foreman";
}

export function residentDay(ix:Index,t:TownState) {
  settleResidents(ix,t);
  const locals=t.folk.residents??[];
  const working=activeHands(ix,t,locals);
  // Check for services before crediting new qualifications.
  // Only shifts after qualification count. Never pay for holding an idle bench.
  for(const r of locals) {
    const job=r.job;
    if(!job || !working.has(r.hero.id))continue;
    const duty=dutyFor(job);
    if(duty){
      const shifts=r.serviceShifts??={};
      const needed=qualified(r,duties[duty].trade)?1:3;
      const done=shifts[job]??0;
      if(done<needed && (shifts[job]=done+1)===needed)
        news(t,r.hero.name+" wants to live by the "+duties[duty].name.toLowerCase()+". Review the offer in Pit → Foothold.","story");
      continue;
    }
    if(!qualified(r,job))continue;
    const trade=trades[job];
    if(!trade?.output)continue;
    const shifts=r.serviceShifts??={};
    shifts[job]=((shifts[job]??0)+1)%serviceInterval;
    if(shifts[job]!==0)continue;
    if(trade.output==="bandages")t.stash.push(trade.output);
    else t.materials[trade.output]=(t.materials[trade.output]??0)+1;
    r.lastService={job,day:t.day};
  }
  for(const pupil of locals) {
    if(!pupil.training){
      const job=pupil.job;
      if(job && trades[job] && job!==pupil.preferred && working.has(pupil.hero.id) && !qualified(pupil,job)){
        const lessons=pupil.lessons??={};
        lessons[job]=Math.min(lessonsNeeded,(lessons[job]??0)+0.5);
        if(qualified(pupil,job))news(t,pupil.hero.name+" learned the trade on the job · "+ambition(job)+".","good");
      }
      continue;
    }
    const {mentor,job}=pupil.training;
    const teacher=locals.find(x=>x.hero.id===mentor);
    if(!teacher || teacher.job!==job || !working.has(mentor) || !qualified(teacher,job))continue;
    const lessons=pupil.lessons??={};
    lessons[job]=Math.min(lessonsNeeded,(lessons[job]??0)+1);
    if(lessons[job]>=lessonsNeeded){
      delete pupil.training;
      news(t,teacher.hero.name+" signed off "+pupil.hero.name+"’s apprenticeship · "+ambition(job)+". Available for work.","good");
    }
  }
  // Pair neighbours once. Keep their progress through job changes.
  for(const r of locals) {
    if(!locals.some(x=>x.hero.id===r.neighbour)){
      delete r.neighbour;delete r.shared;delete r.rivalry;
    }
  }
  for(const r of locals) {
    if(!working.has(r.hero.id)||r.neighbour)continue;
    const other=locals.find(x=>x!==r&&working.has(x.hero.id)&&!x.neighbour);
    if(!other)continue;
    r.neighbour=other.hero.id;
    other.neighbour=r.hero.id;
    r.rivalry=other.rivalry=r.hero.alignment!==other.hero.alignment;
  }
  for(const r of locals) {
    const other=locals.find(x=>x.hero.id===r.neighbour);
    if(!other||!working.has(other.hero.id)||!working.has(r.hero.id)||r.hero.id>other.hero.id||(r.shared??0)>=4)continue;
    other.shared=r.shared=(r.shared??0)+1;
    const pair=r.hero.name+" and "+other.hero.name;
    if(r.shared===2)news(t,pair+(r.rivalry?" are racing to finish a new cart first.":" have started sharing lunch and sketching plans for a cart."),"story");
    if(r.shared===4) {
      t.materials.timber=(t.materials.timber??0)+1;
      news(t,pair+(r.rivalry?" tied in the cart race. Neither will admit it.":" built a handcart together for the salvage crew.")+" Recovered 1 timber.","story");
    }
  }
  for(const r of locals) {
    if(!working.has(r.hero.id)||r.job!==r.preferred||(r.shifts??0)>=5)continue;
    r.shifts=(r.shifts??0)+1;
    if(r.shifts!==5)continue;
    const tale=trades[r.job]?.story??"trained a new hand";
    const bonus=r.job==="post:salvage";
    if(bonus)t.materials.timber=(t.materials.timber??0)+2;
    else {
      const row=economyDay(t);
      row.donated+=2;
      row.overflow+=Math.max(0,t.folk.food+2-ix.lib.townsfolk.foodStore);
      t.folk.food=Math.min(ix.lib.townsfolk.foodStore,t.folk.food+2);
    }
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
    const taken = new Set([...t.roster,...t.recruits,...t.memorial,...Object.values(t.people??{}),...Object.values(t.foothold?.homes??{}).map(x=>x.resident.hero),...list.map(r=>r.hero)].map(h=>h.name));
    let name=base;
    for(let k=2;taken.has(name);k++) name=base+" "+k;
    const hero = diversify(ix,{...t,folk:{...f,residents:list},sceneCounts:{...t.sceneCounts}},rollRecruit(ix,{id:"local-"+n,name},rng));
    const preferred = Object.keys(trades)[n%Object.keys(trades).length]!;
    list.push({hero,preferred,joined:t.day});
  }
  // Keep bed numbers stable through enlistment, repairs and a change of job.
  const takenBeds=new Set<number>();
  for(const r of list){
    if(r.bed && !takenBeds.has(r.bed))takenBeds.add(r.bed);
    else delete r.bed;
  }
  for(const r of list)if(!r.bed){
    let bed=1;
    while(takenBeds.has(bed))bed++;
    r.bed=bed;
    takenBeds.add(bed);
  }
  const left = {...f.jobs};
  for (const r of list) {
    if (r.job && left[r.job]) left[r.job] = left[r.job]! - 1;
    else {delete r.job;delete r.queueCover;}
  }
  for (const [job,n] of Object.entries(left)) for (let i=0;i<n;i++) {
    const free=list.filter(x=>!x.job && !x.training);
    const r = free.find(x=>qualified(x,job)) ?? free.find(x=>x.preferred===job) ?? free[0];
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

/** Recruitment and departure both release the same bed, job and neighbour. */
export function removeResident(t:TownState,r:NonNullable<TownState["folk"]["residents"]>[number]){
  for(const pupil of t.folk.residents??[])if(pupil.training?.mentor===r.hero.id){
    news(t,pupil.hero.name+" needs a new teacher. Lessons with "+r.hero.name+" still count.","story");
    delete pupil.training;
  }
  const partner=t.folk.residents?.find(x=>x.neighbour===r.hero.id);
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
  if(!t.folk.count)delete t.folk.displacedSince;
}

/** One pupil shadows a named specialist without occupying another productive slot. */
export function teach(ix:Index,town:TownState,pupilId:string,mentorId?:string) {
  const t=edit(town);
  settleResidents(ix,t);
  const list=t.folk.residents??[];
  const pupil=list.find(r=>r.hero.id===pupilId);
  if(!pupil || t.camp || t.closed)throw new TownError("This settler is unavailable.");
  if(mentorId===undefined){
    delete pupil.training;
    return t;
  }
  const mentor=list.find(r=>r.hero.id===mentorId);
  if(!mentor?.job || !canTeach(mentor,pupil) || list.some(r=>r.training?.mentor===mentorId || r.training?.mentor===pupilId))
    throw new TownError("Choose a free learner and a specialist working in their trade.");
  pupil.training={mentor:mentorId,job:mentor.job};
  return t;
}

export function enlist(ix:Index,town:TownState,id:string) {
  const t=edit(town);
  settleResidents(ix,t);
  const r=t.folk.residents?.find(x=>x.hero.id===id);
  if (!r || t.camp || t.freeHires || t.roster.some(x=>x.id===id))
    throw new TownError("This settler cannot sign today.");
  removeResident(t,r);
  t.recruits.push(r.hero);
  const next=hire(ix,t,id,r.hero.classId);
  news(next,r.hero.name+" left the Cottages to join the guild as a "+ix.cls(r.hero.classId).name+".","good");
  return next;
}
