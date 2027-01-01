import {currentTerm,rates} from "./bylaws";
import {seeCivilian} from "./social";
import {workingAim} from "./ambitions";
import {recordMiss,workHold} from "./trade";
import {jobDemand} from "./demand";
import type {Hero} from "../hero";
import {residents} from "./civilians";
import {economyDay} from "./economy";
import {book,edit} from "./internal";
import {onTownDuty} from "./loyalty";
import {awaySet,readyAtHome} from "./read";
import {credit} from "./settlement";
import {TownError,type TownState} from "./state";
import {yearsSince} from "./year";

export const jobs=[
  {name:"Guarding",demand:"Armour",stat:"END",client:"Caravan masters",task:"Guard the wagons"},
  {name:"Surveying",demand:"Arms",stat:"PER",client:"County surveyors",task:"Mark the new road"},
  {name:"Enchanting",demand:"Charms",stat:"INT",client:"River merchants",task:"Ward cargo seals"},
  {name:"Teaching",demand:"Supplies",stat:"CHA",client:"Valley schools",task:"Teach apprentices"},
  {name:"Healing",demand:"Supplies",stat:"WIL",client:"Pilgrim hospice",task:"Tend travellers"}
] as const;
export type Business={
  home:string;owner:string;till:number;savings:number;shifts:number;
  order?:{hero:string;job:number};
  last?:{day:number;worker:string;job:number;fee:number};
};

export function businesses(t:TownState,assignedOnly=false){
  if(!t.afterStone?.finish||t.camp||t.closed)return [];
  const rows=residents(t);
  const shops:Business[]=[...t.businesses??[]];
  const owners=new Map<string,typeof rows[number]>();
  const homes=new Set(shops.map(s=>s.home));
  for(const p of rows){
    if(!owners.has(p.id))owners.set(p.id,p);
    if(assignedOnly)continue;
    const home=p.life.home;
    if(t.homes?.[home]?.local&&p.status==="alive"&&!t.people?.[p.id]?.joined&&
      yearsSince(p.life.born,t.day)>=18&&!homes.has(home)){
      homes.add(home);
      shops.push({home,owner:p.id,till:0,savings:0,shifts:0});
    }
  }
  return shops.map(shop=>{
    const owner=owners.get(shop.owner);
    const active=owner?.status==="alive"&&owner.life.home===shop.home&&
      t.homes?.[shop.home]?.local&&!t.people?.[shop.owner]?.joined;
    return {shop,owner,active};
  });
}

export function fee(h:Hero,job:number){
  const skill=h.stats[jobs[job]!.stat];
  return 2+h.level+Math.floor(skill/5);
}
export function available(t:TownState,h:Hero,home:string,job:number){
  return workerIndex(t).eligible(h,home,job);
}

// Scope the index to one render or shift. Assignments can change between actions.
export function workerIndex(t:TownState){
  const away=awaySet(t);
  const assigned=new Map<string,string>();
  for(const b of t.businesses??[])if(b.order)assigned.set(b.order.hero,b.home);
  const ready=new Map(t.roster.filter(h=>readyAtHome(h,away)&&!onTownDuty(t,h)).map(h=>[h.id,h]));
  function eligible(h:Hero,home:string,job:number){
    const current=assigned.get(h.id);
    return !!jobs[job]&&h.stats[jobs[job]!.stat]>=10&&ready.has(h.id)&&
      (current===undefined||current===home);
  }
  return {eligible,ready};
}

export function localOrder(town:TownState,home:string,hero?:string,job=0){
  const t=edit(town);
  const row=businesses(t).find(b=>b.shop.home===home);
  if(!row)throw new TownError("This household is unavailable.");
  const {shop,active}=row;
  if(!hero){delete shop.order;return t;}
  const h=t.roster.find(h=>h.id===hero);
  if(!active||!h||!Number.isInteger(job)||!available(t,h,home,job))
    throw new TownError("Choose a fit, qualified hero free of other duties.");
  if(!t.businesses?.includes(shop))(t.businesses??=[]).push(shop);
  shop.order={hero,job};
  return t;
}

// The hearing and the nightly payroll use the same checks. Recheck each
// evening because crews can depart, owners move and delayed wagons arrive.
function* assignments(t:TownState){
  if(!t.businesses?.some(b=>b.order))return;
  const {ready,eligible}=workerIndex(t);
  for(const {shop,active,owner} of businesses(t,true)){
    if(!shop.order||shop.last?.day===t.day)continue;
    const {hero,job}=shop.order;
    const h=ready.get(hero);
    const hold=workHold(t,jobs[job]!.demand);
    const available=!!(active&&owner&&h&&eligible(h,shop.home,job));
    yield {shop,owner,h,job,hold,available};
  }
}

export function councilAssignments(t:TownState){
  return Array.from(assignments(t),({shop,owner,h,job,hold,available})=>{
    const worker=h??t.roster.find(hero=>hero.id===shop.order!.hero);
    const status=!available?"Unavailable":hold?"Waiting for "+hold.agreement.quote.village+
      " until day "+hold.dispute.release:"Ready";
    return {home:shop.home,hero:shop.order!.hero,worker:worker?.name??"Former hero",
      owner:owner?.name??"Closed business",job:jobs[job]!.name,sector:jobs[job]!.demand,
      fee:worker?fee(worker,job):0,status};
  });
}

// Resolve after departures, before retainers. An outside customer funds
// each completed order. No advance, debt or back pay for missed shifts.
export function workDay(t:TownState){
  if(!t.businesses?.length)return;
  const term=currentTerm(t);
  const law=rates(term?.choice);
  for(const {shop,owner,h,job,hold,available} of assignments(t)){
    if(!available||!h||!owner)continue;
    const base=fee(h,job);
    const amount=base-law.cut;
    if(hold){
      recordMiss(hold.dispute,{day:t.day,home:shop.home,worker:h.name,job:jobs[job]!.name,fee:amount});
      continue;
    }
    const row=economyDay(t);
    // The customer always pays the same invoice. The till keeps one gold.
    row.orders+=base+4;
    shop.till++;
    book(t,"localWork",amount);
    shop.savings+=law.savings;
    credit(t,h,law.tip);
    row.tips+=law.tip;
    if(law.supplies)row.supplies=(row.supplies??0)+law.supplies;
    jobDemand(t,jobs[job]!.demand,law.demand);
    if(term&&term.choice!=="decline"){
      term.shifts.push({day:t.day,home:shop.home,hero:h.id,owner:owner.name,worker:h.name,
        fee:base,job:jobs[job]!.name,sector:jobs[job]!.demand});
    }
    seeCivilian(t,h,shop.owner,jobs[job]!.name+" at "+t.homes![shop.home]!.address);
    workingAim(t,h,"business","I took a commission at "+t.homes![shop.home]!.address+" for the "+jobs[job]!.client.toLowerCase()+".");
    shop.shifts++;
    shop.last={day:t.day,worker:h.name,job,fee:amount};
  }
}

export function validBusinesses(t:TownState){
  if(t.businesses===undefined)return true;
  if(!Array.isArray(t.businesses))return false;
  const homes=new Set<string>(),workers=new Set<string>();
  for(const b of t.businesses){
    if(!b||typeof b.home!=="string"||typeof b.owner!=="string"||homes.has(b.home)||
      ![b.till,b.savings,b.shifts].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
    homes.add(b.home);
    if(b.order){
      if(typeof b.order.hero!=="string"||workers.has(b.order.hero)||
        !Number.isInteger(b.order.job)||!jobs[b.order.job])return false;
      workers.add(b.order.hero);
    }
    if(b.last&&(!Number.isInteger(b.last.day)||b.last.day>t.day||typeof b.last.worker!=="string"||
      !Number.isInteger(b.last.job)||!jobs[b.last.job]||!Number.isSafeInteger(b.last.fee)))return false;
  }
  return true;
}
