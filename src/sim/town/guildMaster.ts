import {note} from "../chronicle";
import type {Index} from "../library";
import {closeGuild,insolvency} from "./career";
import {edit,news} from "./internal";
import {appoint,careers,careerSince,type Career} from "./retirement";
import type {Retiree} from "./settlement";
import {TownError,type TownState} from "./state";

// The unnamed player initially holds the seal. The next term retains the
// incoming officer's name and former work even after a later handover.
export type MasterTerm={
  day:number;
  id:string;
  name:string;
  from:Career;
  ending?:true;
};

// Civilian accounting uses At home for the unpaid post. Reports distinguish
// service as master from the day the outgoing master actually went home.
export function office(t:TownState,r:Retiree){
  const i=t.masters?.findIndex(m=>m.id===r.hero.id)??-1;
  if(t.masters&&i>=0){
    const next=t.masters[i+1];
    if(!next)return {role:"Guild master",day:t.masters[i]!.day};
    return {role:r.role,day:Math.max(careerSince(r),next.day)};
  }
  return {role:r.role,day:careerSince(r)};
}

export function handoverBlock(ix:Index,t:TownState){
  if(t.closed||t.camp)return "The Guild Hall must be open.";
  if(t.outings.length||t.overland?.active.length)return "Bring every expedition and road crew home first.";
  if(insolvency(ix,t))return "Resolve the guild’s finances first.";
  if(t.masters?.at(-1)?.day===t.day)return "The seal has already changed hands today.";
  if(!successors(t).length)return t.masters?"All current veterans have served. Another retiree can take the seal.":
    "First retire an adventurer in Guild → Retirement & service.";
}

export function successors(t:TownState){
  const served=new Set(t.masters?.map(m=>m.id));
  return (t.settlement?.retired??[]).filter(r=>!served.has(r.hero.id));
}

export function handoverLine(previous:MasterTerm|undefined,next:MasterTerm){
  return (previous?.name??"The retiring master")+" passed the guild seal to "+next.name+".";
}

export function passSeal(ix:Index,town:TownState,id:string,from:Career,outgoing:string|undefined,finish:boolean){
  const why=handoverBlock(ix,town);
  if(why)throw new TownError(why);
  const previous=town.masters?.at(-1);
  const successor=successors(town).find(r=>r.hero.id===id);
  if(!successor||previous?.id!==outgoing||from!==successor.role)
    throw new TownError("Review the incoming master and their current work before passing the seal.");
  // Step down from the old job through the ordinary employment ledger.
  // The pupil, home and savings stay with the retiree.
  const t=from==="At home"?edit(town):appoint(town,id,"At home");
  const term:MasterTerm={id,name:successor.hero.name,day:t.day,from,...(finish?{ending:true}:{})};
  (t.masters??=[]).push(term);
  news(t,handoverLine(previous,term),"story");
  note(t,id,"I took the guild seal from "+(previous?.name??"the previous master")+".");
  if(previous)note(t,previous.id,"I passed the seal to "+term.name+".");
  return finish?closeGuild(ix,t):t;
}

export function validMasters(t:TownState){
  const terms=t.masters;
  if(terms===undefined)return true;
  const veterans=new Map(t.settlement?.retired.map(r=>[r.hero.id,r]));
  if(!Array.isArray(terms)||!terms.length||terms.length>veterans.size||t.camp)return false;
  const served=new Set<string>();
  return terms.every((m,i)=>{
    const r=veterans.get(m?.id);
    if(!r||served.has(m.id)||m.name!==r.hero.name||!careers.includes(m.from)||
      !Number.isSafeInteger(m.day)||m.day<r.day||m.day>t.day||m.day<=(terms[i-1]?.day??0))return false;
    served.add(m.id);
    if(m.ending!==undefined&&(m.ending!==true||i!==terms.length-1||t.closed!=="retired"||m.day!==t.day))return false;
    // No second paid job while holding the seal. A former master may
    // start work again on the very day the next one takes office.
    const until=terms[i+1]?.day??Infinity;
    const changes=r.changes??[];
    if(changes.some(c=>c.day>m.day&&c.day<until))return false;
    const last=changes.filter(c=>c.day<=m.day).at(-1);
    const role=last?.to??changes[0]?.from??r.role;
    return role==="At home"&&(m.from==="At home"||last?.day===m.day&&last.from===m.from);
  });
}
