import {chapterDays,chapterTitle} from "./heartLegacy";
import {aims,finishAim,pursue} from "./ambitions";
import {economyDay} from "./economy";
import {book,edit} from "./internal";
import {memory} from "./legacy";
import {standing} from "./read";
import {credit,savings,type Retiree} from "./settlement";
import {TownError,type TownState} from "./state";

export const roles=["Blacksmith","Innkeeper","Advisor"] as const;
export type Role=typeof roles[number];
export const careers=["At home","Tradesperson","Shopkeeper","Town guard","Regional representative","Mentor","School instructor",...roles] as const;
export type Career=typeof careers[number];
export const prestige=(role:Career):role is Role=>roles.some(r=>r===role);
export const teacher=(role:Career)=>prestige(role)||role==="Mentor"||role==="School instructor";
export const workplace=(role:Career)=>({
  Blacksmith:"blacksmith",Innkeeper:"tavern",Advisor:"guild-hall","At home":"guild-hall",
  Tradesperson:"market",Shopkeeper:"market","Town guard":"gate","Regional representative":"guild-hall",
  Mentor:"training-yard","School instructor":"guild-hall"
})[role];
export const weeklyWage=(role:Career)=>({
  Tradesperson:6,Shopkeeper:12,"Town guard":7,"Regional representative":9,Mentor:6,"School instructor":8,
  "At home":0,Blacksmith:0,Innkeeper:0,Advisor:0
})[role];
export const careerSince=(r:Retiree)=>r.changes?.at(-1)?.day??r.day;
export const pension=250;

// The three guild offices are appointments. Civilian jobs and ordinary
// retirement have no vacancy limit. A preference is never a prerequisite.
export function incumbent(t:TownState,role:Career){
  if(prestige(role))return t.settlement?.retired.find(r=>r.role===role);
}
export function careerBlock(t:TownState,id:string,role:Career){
  if(!careers.includes(role))return "Unknown career";
  if(role==="At home")return;
  if(t.masters?.at(-1)?.id===id)return "The guild master must pass the seal before taking another job.";
  if(role==="School instructor"&&t.afterStone?.legacy!=="school")return "Needs the veterans’ school legacy";
  if(role==="Shopkeeper"&&!t.records[id]?.ambitions?.goals.business?.done)return "Finish Learn to run a shop";
  if(role==="Regional representative"&&!t.afterStone?.finish)
    return t.afterStone?"Finish "+chapterTitle(t.afterStone.way)+" · "+(t.day-t.afterStone.start)+"/"+chapterDays+" nights":
      "Finish the epilogue after mending or binding the Emberstone";
  if(!standing(t,workplace(role)))return "Needs "+workplace(role);
}

function change(t:TownState,r:Retiree,role:Career){
  const from=r.role;
  (r.changes??=[]).push({day:t.day,from,to:role});
  r.role=role;
  memory(t,r.hero,"After retirement",role==="At home"?"I’ve finished my time as "+from+". I’ll be at home.":
    "I’ve started work as "+role+".");
}

// Explicitly name the outgoing officer so a stale confirmation can never
// displace somebody else. The retiree, savings, family and pupil all survive.
export function appoint(town:TownState,id:string,role:Career,replace?:string){
  const t=edit(town),r=t.settlement?.retired.find(v=>v.hero.id===id);
  const prior=incumbent(t,role);
  if(t.closed||t.camp||!r||r.role===role||prior?.hero.id!==replace||careerBlock(t,id,role))
    throw new TownError("Review the current appointment before changing jobs.");
  if(prior)change(t,prior,"At home");
  change(t,r,role);
  return t;
}

export function veteranPay(t:TownState,r:Retiree){
  const wage=weeklyWage(r.role);
  if(!wage)return;
  const row=economyDay(t);
  row.civilianPay=(row.civilianPay??0)+wage;
  credit(t,r.hero,wage);
}

export function housing(t:TownState,id:string){
  const home=t.records[id]?.ambitions?.goals.home;
  const cost=aims.home.target-(home?.amount??0);
  return {cost,description:home?.done?"Own home":t.land?"Lodgings · "+cost+" gold left for a home":"Lodgings"};
}

export function buyVeteranHome(town:TownState,id:string){
  const t=edit(town),r=t.settlement?.retired.find(v=>v.hero.id===id);
  const {cost}=housing(t,id);
  if(t.closed||!r||!t.land||cost<=0||savings(t,r.hero)<cost+20)throw new TownError("Keep 20 gold in savings after buying a home.");
  economyDay(t).housing+=cost;
  credit(t,r.hero,-cost);
  pursue(t,r.hero,"home","I found a place to settle down.").amount=aims.home.target;
  finishAim(t,r.hero,"home","I’ll hang my old lamp by my own front door.");
  return t;
}

// Leave the epilogue ledger intact. Later grants cannot buy extra recruit
// picks retroactively or pay a Long Peace pension twice.
export function payVeteran(town:TownState,id:string){
  const t=edit(town),r=t.settlement?.retired.find(v=>v.hero.id===id);
  if(t.closed||!t.afterStone?.finish||!r||r.pensionDay||t.afterStone.pensions.includes(id)||t.gold<pension)
    throw new TownError("Pension unavailable.");
  book(t,"settlements",-pension,"personal");
  credit(t,r.hero,pension);
  r.pensionDay=t.day;
  memory(t,r.hero,"A guild pension","The guild put "+pension+" gold into my savings.");
  return t;
}

export function validRetirement(t:TownState){
  const s=t.settlement;
  if(s===undefined)return true;
  if(!s||!Array.isArray(s.retired))return false;
  const offices=new Set<Career>(),ids=new Set(t.roster.map(h=>h.id));
  const day=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=t.day;
  if(s.qualified!==undefined&&(!s.qualified||typeof s.qualified!=="object"||Array.isArray(s.qualified)||
    !Object.entries(s.qualified).every(([id,n])=>Object.hasOwn(t.records,id)&&Number.isSafeInteger(n)&&n>=12&&n<=68&&n<=t.records[id]!.trips)))return false;
  return s.retired.every(r=>{
    if(!r?.hero||ids.has(r.hero.id)||!Object.hasOwn(t.records,r.hero.id)||!day(r.day)||!careers.includes(r.role)||offices.has(r.role))return false;
    ids.add(r.hero.id);
    if(prestige(r.role))offices.add(r.role);
    if(r.role==="School instructor"&&t.afterStone?.legacy!=="school")return false;
    if(r.pensionDay!==undefined&&(!day(r.pensionDay)||!t.afterStone?.finish||r.pensionDay<t.afterStone.finish||
      r.pensionDay<r.day||t.afterStone.pensions.includes(r.hero.id)))return false;
    if(r.alumni!==undefined&&(!Array.isArray(r.alumni)||r.alumni.some(p=>!p||!p.finished||!day(p.finished)||
      !day(p.day)||p.day>p.finished||p.lessons!==3||typeof p.name!=="string"||!Object.hasOwn(t.records,p.id))))return false;
    if(r.changes===undefined)return true;
    if(!Array.isArray(r.changes)||!r.changes.length)return false;
    let since=r.day,prior:Career|undefined;
    for(const c of r.changes){
      if(!c||!day(c.day)||c.day<since||!careers.includes(c.from)||!careers.includes(c.to)||c.from===c.to||prior&&prior!==c.from)return false;
      since=c.day;prior=c.to;
    }
    return prior===r.role;
  });
}
