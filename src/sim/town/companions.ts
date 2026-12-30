import {rememberReturn} from "./social";
import {atOdds,separateShifts,togetherAgain} from "./bondHistory";
import {draw} from "./episodes";
import {jointReturn} from "./lives";
import {wordSpreads} from "./leadership";
import {growTogether,fulfilTributes,memory} from "./legacy";
import {storyReturn,tales} from "./stories";
import { betray, compensation, opinion, ordeals, rememberMaster, resignWords, type Farewell, type Opinion } from "./loyalty";
import type { Hero } from "../hero";
import type { Index } from "../library";
import { bondsFor, tieBetween } from "../ties";
import { book as record, edit, news } from "./internal";
import { awaySet } from "./read";
import type { Outing, TownState } from "./state";

export type Bond = {
  social?:import("./social").Social;
  support?: {day:number;reason:string};
  id: string; name: string; returns: number; rescues: number;
  last: number; floor: number; lost?: number; savedOn?: number; askedOn?: number;
  gifts?:number[];
  mourningLine?:number;
  doubts?:number; connection?:string; drinks?:number;
  abandoned?:boolean;truce?:number;lessons?:number;learned?:string;
  history?:{day:number;text:string}[];
  close?:number; apart?:number; drifted?:number;
  relationship?:"estranged"|"friends"|"rivals"|"mentor"|"student";
  revived?: { day:number; floor:number };
};
export type Request = {
  advocate?:string; joint?:boolean; extended?:boolean;
  id: string; who: string; friend: string; name: string; day: number;
  phrasing?:number; reason: string; state: "open" | "later" | "accepted" | "declined" | "together" | "apart" | "settled" | "expired";
  skipped?:boolean; price?:number|null; prior?:number; proof?:boolean; repair?:boolean;
  target?:number; deadline?:number; mayLeave?:boolean; missed?:boolean;
  agreed?: boolean; outing?: string; answered?: number;
};
export type Companions = {
  tableDay?:number;
  bonds: Record<string, Bond[]>;
  requests: Request[];
  heard: string[];
  exits?:import("./loyalty").ExitCard[];
  decisions?:{day:number;id:string;name:string;text:string}[];
  master?:Record<string,Opinion>;
  farewells?:Farewell[];
  rewarded?: Record<string,number>;
  runs?: Record<string,{key:string; count:number}>;
};
export const emptyCompanions = (): Companions => ({bonds:{}, requests:[], heard:[]});
export const trust = (b: Bond) => atOdds(b) ? 0 : (b.relationship?2:0) + (b.connection?2:0) + (b.drinks??0) + (b.support?1:0) + ordeals(b);
const keyFor = (ids:string[])=>JSON.stringify([...ids].sort());
export function crewPlan(ix:Index,t:TownState,ids:string[]) {
  const team=t.roster.filter(h=>ids.includes(h.id));
  const key=keyFor(ids);
  const count=ids.length<2 ? 0 : Math.min(...ids.map(id=>{
    const run=t.companions.runs?.[id];
    return run?.key===key ? run.count : 0;
  }));
  const fit=team.filter(h=>h.condition==="ok" && !h.injuries.length);
  const due=count>=3 && count%3===0 && fit.length===ids.length && !t.orders.mission;
  const boost=due ? fit.filter(h=>h.morale<70 && t.companions.rewarded?.[h.id]!==count).map(h=>h.id) : [];
  const cover:Record<string,string>={};
  const ties=bondsFor(ix,team);
  for (const h of fit) {
    if (ties[h.id]?.length) continue;
    const partner=(t.companions.bonds[h.id]??[]).filter(b=>{
      const x=fit.find(p=>p.id===b.id);
      return x && (b.relationship==="mentor"||trust(b)>=3) && tieBetween(ix,h,x)?.tie.id!=="old-score";
    }).sort((a,b)=>Number(b.relationship==="mentor")-Number(a.relationship==="mentor")||trust(b)-trust(a))[0];
    if (partner) cover[h.id]=partner.id;
  }
  return {count,boost,cover};
}
export const pending = (q: Request) => !q.answered && !q.outing;
export const involved = (q: Request, id: string) => q.who===id || q.friend===id;

export function waitingFor(t: TownState, q: Request) {
  const away = awaySet(t);
  for (const id of [q.who,q.friend]) {
    const h = t.roster.find(x=>x.id===id);
    if (!h) return "missing";
    if (away.has(id)) return h.name+" is away";
    if (h.injuries.length || h.condition!=="ok") return h.name+" needs to recover";
  }
}

function decision(t:TownState,q:Request,text:string) {
  const name=t.roster.find(h=>h.id===q.who)?.name??"Former member";
  t.companions.decisions=[...(t.companions.decisions??[]),{day:t.day,id:q.id,name,text:text+" · "+q.name+
    (q.target?" · floor "+q.target+"+":"")+" · trust now "+opinion(t,q.who).score}].slice(-80);
}

export function answer(t: TownState, id: string, choice: "accepted"|"later"|"declined"): TownState {
  const q = t.companions.requests.find(r=>r.id===id);
  if (!q || !pending(q) || waitingFor(t,q)) return t;
  if (q.state==="apart") {
    if(choice!=="accepted" || q.repair) return t;
    const next=edit(t);
    next.companions.requests.find(x=>x.id===id)!.repair=true;
    decision(next,q,"Apologised · awaiting trip");
    return next;
  }
  if (choice==="accepted" && q.proof) return t;
  if (q.state==="accepted" && choice!=="accepted") {
    if(choice!=="declined") return t;
    const next=edit(t);
    const cancelled=next.companions.requests.find(x=>x.id===id)!;
    cancelled.state="declined";
    cancelled.answered=t.day;
    rememberMaster(next,q.who,-1,"Cancelled the promised trip with "+q.name);
    decision(next,q,"Cancelled promise");
    return next;
  }
  const updated: Request = {...q, state:choice, day:t.day};
  if (choice==="declined") updated.answered=t.day;
  const next={...t,companions:{...t.companions,requests:t.companions.requests.map(r=>r===q ? updated : r)}};
  decision(next,q,choice==="accepted"?"Promised":choice==="later"?"Deferred":"Declined");
  return next;
}

// Older save files retain the price already offered.
export const quote=(q:Request)=>q.price===undefined ? 20 : q.price;
export function negotiateTime(t:TownState,id:string) {
  const q=t.companions.requests.find(x=>x.id===id);
  if(!q?.advocate||q.extended||!q.deadline||q.answered||q.state!=="apart"||waitingFor(t,q)||t.gold<20)return t;
  const next=edit(t),deal=next.companions.requests.find(x=>x.id===id)!;
  record(next,"settlements",-20);
  deal.extended=true;
  deal.deadline=q.deadline+2;
  decision(next,deal,"Negotiated two more days");
  return next;
}
export function settlePromise(t:TownState,id:string) {
  const q=t.companions.requests.find(x=>x.id===id);
  const settlement=q && quote(q);
  if (!settlement || !q || !pending(q) || q.state!=="apart" || waitingFor(t,q) || t.gold<settlement) return t;
  const next=edit(t);
  record(next,"settlements",-settlement);
  const updated=next.companions.requests.find(x=>x.id===id)!;
  updated.state="settled";
  updated.answered=t.day;
  rememberMaster(next,q.who,0,"Paid the agreed "+settlement+" gold");
  decision(next,q,"Paid "+settlement+" gold");
  news(next,"The guild paid "+settlement+" gold in place of the promised expedition.","good");
  return next;
}

export const meetsGoal=(q:Request,ids:string[],target:number)=>
  ids.includes(q.friend) && target>=(q.target??1);

export function deadlineText(q:Request,day:number) {
  const risk=q.joint?"We’ll both leave the guild":q.mayLeave ? "I’ll leave the guild" : "I’ll lose more trust in you";
  const settlement=quote(q);
  return (q.advocate?q.advocate+" spoke up for me. ":"")+(q.repair?"You’ve apologised. Send me with ":"Apologise and send me with ")+q.name+(q.target?" targeting floor "+q.target+" or deeper":"")+
    " by the end of day "+q.deadline+(settlement?", or pay "+settlement+" gold. ":". I won’t take gold. ")+
    (q.deadline!-day<=2 ? "Last chance. " : "")+risk+" after that.";
}

// Count only days on which the player could actually honour the promise.
export function checkPromises(t:TownState,previous:TownState,leave:(h:Hero)=>void) {
  for (const q of t.companions.requests) {
    if (!q.deadline || q.answered || q.state!=="apart") continue;
    if(!previous.companions.requests.some(x=>x.id===q.id && x.state==="apart")) continue;
    // A trip ordered while both were available costs one opportunity, however long it took.
    if (q.outing || waitingFor(t,q) || (!q.skipped && waitingFor(previous,q))) {
      q.deadline++;
      continue;
    }
    delete q.skipped;
    const h=t.roster.find(x=>x.id===q.who)!;
    if (q.deadline===t.day+2)
      news(t,h.name+" gives final notice. "+deadlineText(q,t.day),"bad");
    if (t.day<=q.deadline) continue;
    q.state="expired";
    q.answered=t.day;
    if (q.mayLeave) {
      news(t,h.name+" said “"+resignWords(h)+"”","bad");
      news(t,h.name+" lost faith in the guild over the broken promise to travel with "+q.name+".","bad");
      decision(t,q,"Resigned over broken promise");
      const friend=q.joint&&t.roster.find(x=>x.id===q.friend);
      leave(h);
      if(friend&&t.roster.includes(friend)) {
        news(t,friend.name+" walked out in solidarity with "+h.name+".","bad");
        leave(friend);
        const card=t.companions.exits?.at(-1);
        if(card?.hero.id===friend.id){
          card.reason="Left in solidarity with "+h.name;
          card.words="We came up those stairs together. We leave together.";
        }
      }
    } else {
      rememberMaster(t,h.id,-1,"Ignored the deadline for "+q.name);
      decision(t,q,"Deadline missed");
      news(t,h.name+" lost another point of trust in you.","bad");
    }
  }
}

// Called before the party leaves, while availability is still public information.
export function departTogether(t: TownState, outing: string) {
  for (const q of t.companions.requests) {
    if (!pending(q) || waitingFor(t,q)) continue;
    const sending=t.party.includes(q.who);
    const met=sending && meetsGoal(q,t.party,t.orders.targetFloor);
    if(q.state==="apart" && (!q.repair || !met)) {
      if(sending || t.party.includes(q.friend)) q.skipped=true;
      continue;
    }
    if(!sending) continue;
    if (met || q.state==="accepted") {
      q.missed=!met;
      q.agreed=q.state==="accepted" || q.state==="apart";
      q.outing=outing;
    }
  }
}

function bond(t: TownState, h: Hero, other: Hero, floor: number) {
  const list = t.companions.bonds[h.id] ??= [];
  let b = list.find(x=>x.id===other.id);
  if (!b) {
    b={id:other.id,name:other.name,returns:0,rescues:0,last:t.day,floor};
    list.push(b);
  }
  if(other.condition!=="dead")rememberReturn(t,b,floor);
  delete b.apart;
  b.last=t.day;
  b.floor=floor;
  return b;
}

// Missing heroes can come back. A confirmed death or departure ends the request.
export function reconcile(t: TownState) {
  const active = new Set(t.roster.map(h=>h.id));
  const missing = new Set(t.memorial.filter(m=>m.fate==="lost").map(m=>m.heroId));
  for (const s of t.sites) for (const x of s.trapped) missing.add(x.hero.id);
  t.companions.requests=t.companions.requests.filter(q=>
    q.answered ? t.day-q.answered<14 : [q.who,q.friend].every(id=>active.has(id)||missing.has(id)));
}

/** Only a homecoming can establish a shared return. Never consult an outing in progress. */
export function rememberCrew(ix: Index,t: TownState,o: Outing, discoveries?:import("./state").Discovery[]){
  const book=t.companions;
  if (book.heard.includes(o.id)) return;
  book.heard=[...book.heard,o.id].slice(-80);
  const {party,deserters,rescued,deepestFloor:floor}=o.result;
  const home=party.filter(h=>h.condition!=="dead" && !deserters?.some(d=>d.id===h.id));
  if(o.barrelScare){
    const victim=t.roster.find(x=>home.some(y=>y.id===x.id));
    if(victim){
      victim.fatigue=Math.min(100,victim.fatigue+10);
      news(t,victim.name+" ducked a falling beer barrel at the pit entrance. +10 fatigue. The hooting above gave away the culprits.","bad");
    }
  }
  const fallen=party.filter(h=>h.condition==="dead");
  for (const h of home) {
    for (const friend of home) if (friend.id!==h.id) bond(t,h,friend,floor).returns++;
    for (const friend of fallen) bond(t,h,friend,floor).lost=t.day;
  }
  // Only complete delves advance a crew. A different lineup resets its participants only.
  const runs=book.runs??={};
  const key=keyFor(o.heroes);
  const complete=o.result.outcome==="returned" && home.length===o.heroes.length &&
    !o.result.orders.mission && o.result.roomsVisited>0;
  if(o.result.outcome==="returned"&&!o.result.orders.mission&&o.result.roomsVisited>0)
  {
    const crew=t.roster.filter(x=>home.some(y=>x.id===y.id));
    if(complete)separateShifts(t,crew);
    growTogether(ix,t,crew,complete);
    if(complete)jointReturn(t,crew,floor);
    fulfilTributes(ix,t,o,crew);
    storyReturn(t,home,floor,ix,discoveries);
  }
  if(o.result.outcome==="retreated"&&!o.result.orders.mission){
    for(const q of t.stories?.threads??[]){
      if(q.stage==="search"&&o.result.orders.targetFloor>=tales[q.key].floor&&home.some(h=>h.id===q.who)){
        q.miss=t.day;
        news(t,q.name+" had to turn back. "+tales[q.key].title+" is still open.","story");
      }
    }
  }
  for (const h of home) {
    const last=runs[h.id];
    if (complete || last?.key!==key) delete book.rewarded?.[h.id];
    if (complete) runs[h.id]={key,count:last?.key===key ? last.count+1 : 1};
    else if (last?.key!==key) delete runs[h.id];
  }
  for (const e of o.result.log) {
    if (e.combat?.kind!=="revived") continue;
    const patient=home.find(h=>h.id===e.combat?.target);
    const healer=party.find(h=>h.id===e.combat?.actor);
    if(!patient||!healer||patient===healer)continue;
    const b=bond(t,patient,healer,e.floor);
    const first=!b.revived;
    b.revived={day:t.day,floor:e.floor};
    if(healer.condition==="dead"||(!first&&(!atOdds(b)||b.abandoned)))continue;
    const reverse=bond(t,healer,patient,e.floor);
    const rivals=atOdds(b),estranged=b.relationship==="estranged";
    if(!b.abandoned&&!reverse.abandoned&&(!b.relationship||rivals))togetherAgain(t,b,reverse,"Revived in battle on floor "+e.floor);
    memory(t,patient,"Back on my feet",healer.name+" pulled me up on floor "+e.floor+". "+
      (b.abandoned?"I remember who ran. I’ll remember this too.":estranged?"We talked all the way back. I’d missed that.":rivals?"I’m done fighting with them.":"I’ll watch their back."));
  }
  for (const h of rescued) {
    const m=rememberMaster(t,h.id,3,"Sent a rescue crew");
    // A life saved can soften an old wound without erasing the historical low.
    for(const key of Object.keys(m.lows??{}) as (keyof NonNullable<Opinion["lows"]>)[])
      m.lows![key]=Math.min(0,m.lows![key]!+1);
  }
  for (const h of rescued) for (const friend of home) {
    const b=bond(t,h,friend,floor);
    b.rescues++;
    b.savedOn=t.day;
    // Gratitude belongs to the rescued adventurer. Only mend an existing mutual rivalry.
    const reverse=t.companions.bonds[friend.id]?.find(x=>x.id===h.id);
    if(!b.abandoned&&atOdds(b)&&reverse&&!reverse.abandoned)togetherAgain(t,b,reverse,"Reconciled on a rescue");
    if(friend===home[0])memory(t,h,"They came back",friend.name+" called my name through the rubble. I thought nobody was coming.");
  }
  for (const q of book.requests) if (q.outing===o.id && !q.answered) {
    if (!home.some(h=>h.id===q.who) || (o.heroes.includes(q.friend) && !home.some(h=>h.id===q.friend))) {
      delete q.outing;
      continue;
    }
    if (q.missed || !o.heroes.includes(q.friend)) {
      const speaker=home.find(h=>h.id===q.who)!;
      delete q.outing;
      q.state="apart";
      const m=betray(t,q.who,"promise",5,"Broke the promise to travel with "+q.name);
      wordSpreads(t,q.who,-2,"Broke a promise to "+t.roster.find(h=>h.id===q.who)?.name);
      q.prior=m.breaches++;
      q.price=compensation(speaker,t.gold,m.breaches);
      q.deadline=t.day+Math.max(3,5-q.prior);
      q.mayLeave=m.score<=-8 || m.breaches>=3 || speaker.motivation==="glory" || speaker.backstory==="deserter" || speaker.morale<35;
      const bond=book.bonds[q.friend]?.find(b=>b.id===q.who);
      if(bond&&trust(bond)>=3&&t.roster.some(x=>x.id===q.friend)) {
        q.advocate=q.name;
        q.joint=q.mayLeave&&m.breaches>=2&&opinion(t,q.friend).score<=-3;
        news(t,q.name+" · "+(q.joint?"If "+speaker.name+" walks, I walk.":"Give "+speaker.name+" a fair chance. I’ll go with them."),"story");
      }
      decision(t,q,"Broke promise");
      news(t,speaker.name+" wants the guild to make good on its promise. "+deadlineText(q,t.day),"bad");
    } else {
      if(q.agreed || q.proof) rememberMaster(t,q.who,q.deadline?0:1,
        (q.deadline?"Repaired the promise":q.proof?"Proved dependable":"Kept your word")+" with "+q.name);
      if(q.agreed||q.proof)wordSpreads(t,q.who,1,(q.deadline?"Repaired":"Kept")+" a promise to "+home.find(h=>h.id===q.who)!.name);
      q.state="together";
      q.answered=t.day;
      decision(t,q,q.deadline?"Repaired promise":q.agreed?"Promise kept":"Returned together");
      if(q.deadline) opinion(t,q.who).heard={day:t.day,title:"A debt settled",words:"You kept your word this time. Give me time to believe it will last."};
      if (q.deadline) news(t,"You kept your word to "+q.name+" and "+home.find(h=>h.id===q.who)!.name+".","good");
    }
  }
  reconcile(t);
  if (fallen.length || book.requests.filter(q=>!q.answered).length>=2) return;
  // Keep a familiar crew from presenting another request on every return.
  if (!rescued.length && book.requests.some(q=>home.some(h=>involved(q,h.id)) &&
    (!q.answered || t.day-q.answered<3))) return;
  const busy=(id:string)=>book.requests.some(q=>q.who===id && !q.answered);
  const recent=(id:string)=>book.requests.filter(q=>q.who===id && q.answered && t.day-q.answered<12);
  const choices=[...rescued,...home].flatMap(h=>{
    if (busy(h.id) || h.porter || !t.roster.some(x=>x.id===h.id)) return [];
    return (book.bonds[h.id]??[]).flatMap(b=>{
      const friend=t.roster.find(x=>x.id===b.id);
      const outside=!home.some(x=>x.id===b.id);
      if(outside && (trust(b)<3 || b.lost || friend?.porter)) return [];
      if (!friend || busy(friend.id) || trust(b)<2) return [];
      if(t.parties.some(p=>p.heroes.includes(h.id)&&p.heroes.includes(b.id)))return [];
      const reverse=book.bonds[b.id]?.find(x=>x.id===h.id);
      const asked=Math.max(b.askedOn??0,reverse?.askedOn??0);
      if (asked && Math.max(b.savedOn??0,b.revived?.day??0)<=asked) return [];
      const tie=tieBetween(ix,h,friend)?.tie.id;
      if (tie==="bad-blood" || tie==="old-score") return [];
      const incident=b.savedOn===t.day || b.revived?.day===t.day;
      const master=opinion(t,h.id);
      const proof=master.breaches>=2 && master.score<0;
      const ambitious=h.motivation==="knowledge" || h.motivation==="glory";
      const target=ambitious && b.returns>=3 ? (floor===1 && b.returns>=6 ? 2 : floor>=2 ? floor : undefined) : undefined;
      if(!incident && !proof && (t.day-(t.sceneCounts?.lastCompanionAsk ?? -8)<8 ||
        (!target && t.party.includes(h.id)&&t.party.includes(friend.id)))) return [];
      const previous=recent(h.id);
      if(!incident && previous.some(q=>t.day-q.answered!<8)) return [];
      const score=(previous.length?-24:0)+Math.min(trust(b),10)+(outside?12:0)+(b.savedOn===t.day || b.revived?.day===t.day?20:0)+(h.motivation==="comrades"?2:0)+(tie?1:0);
      return [{h,b,score,target}];
    });
  });
  const choice=choices.sort((a,b)=>b.score-a.score)[0];
  if (!choice) return;
  const {h,b,target}=choice;
  (t.sceneCounts??={}).lastCompanionAsk=t.day;
  b.askedOn=t.day;
  const reason=b.revived && b.revived.day>=(b.savedOn??0) ?
    b.name+" got me back on my feet on floor "+b.revived.floor+"." : b.savedOn ? b.name+" was on the crew that brought me home on day "+b.savedOn+"." :
    b.connection && b.returns<2 ? b.name+" is my "+b.connection+". I knew them before I joined." :
    "We’ve come home together "+(b.returns===1?"once":b.returns===2?"twice":b.returns===3?"three times":b.returns+" times")+".";
  const m=opinion(t,h.id);
  book.requests.push({id:"crew-"+o.id,phrasing:draw(t,"crew-request",8),prior:m.breaches,proof:m.breaches>=2 && m.score<0,...(target ? {target} : {}),who:h.id,friend:b.id,name:b.name,day:t.day,reason,state:"open"});
}
