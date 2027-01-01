import {listWords} from "./internal";
import type {Dispatch,Order} from "./overland";
import {regionV1} from "./region";
import {beneficiary} from "./regionLife";
import type {TownState} from "./state";
import {villageStory,villageVoices} from "./villageStories";
import {villages,type Village} from "./villages";

export type LocalChoice="keeper"|"neighbour"|"both";
export type LocalPlan={choice:LocalChoice;index:number};
type Scores={trust:number;reputation:number};
const changes={
  aidGrant:[1,0],aidGoods:[0,1],
  keeper:[2,-1],neighbour:[-1,2],both:[1,1],
  escort:[0,1],survey:[0,1],delivery:[1,0],medicine:[1,0],joint:[0,1],rescue:[1,0]
} as const;
type Event=keyof typeof changes;
export type LocalMemory=Scores & {
  day:number;crew:string[];names:string[];beforeTrust:number;beforeReputation:number;
  text:string;destination:string;kind:Event;choice?:LocalChoice;index?:number;
};
export type LocalTie=Scores & {count:number;history:LocalMemory[];lastChoice?:LocalMemory};
export type LocalTies=Record<string,LocalTie>;
const limit=8;

export function localTie(t:Pick<TownState,"localTies">,id:string):LocalTie{
  const r=t.localTies?.[id];
  if(!r)return {trust:0,reputation:0,count:0,history:[]};
  const recent=r.history.find(h=>h.choice);
  return recent?{...r,lastChoice:recent}:r;
}

// A reference needs both the contact's confidence and the village's support.
export function influence({trust,reputation}:Scores){
  return 3*Math.max(-2,Math.min(2,trust,reputation));
}

const clamp=(n:number)=>Math.min(3,Math.max(-3,n));
function scores(before:Scores,kind:Event){
  const [trust,reputation]=changes[kind];
  return {trust:clamp(before.trust+trust),reputation:clamp(before.reputation+reputation)};
}

function event(a:Dispatch):Event{
  return a.local?.choice??a.team?.kind??a.job;
}

export function validLocalPlan(t:TownState,a:Order,active:boolean){
  const p=a.local;
  if(p===undefined)return true;
  if(!p||a.field!==undefined||a.commission!==undefined||a.job==="survey"||
    !["keeper","neighbour","both"].includes(p.choice)||!Number.isSafeInteger(p.index)||p.index<0)return false;
  const count=localTie(t,a.destination).count;
  return active?p.index===count:p.index<count;
}

// The two logs expire independently. Compare the original manifest and
// the village's memory only while both records are still present.
export function consistentReturn(t:TownState,a:Dispatch){
  const r=t.localTies?.[a.destination];
  if(!r)return !a.local;
  const matches=(h:LocalMemory)=>h.crew.length>0&&h.day===a.back&&h.destination===a.destination||
    a.local!==undefined&&h.index===a.local.index;
  const h=r.history.find(matches)??(r.lastChoice&&matches(r.lastChoice)?r.lastChoice:undefined);
  if(!h)return !a.local||r.history.length===limit&&a.back<=r.history.at(-1)!.day;
  return h.day===a.back&&h.kind===event(a)&&h.index===a.local?.index&&h.crew.length===a.crew.length&&
    h.crew.every((id,i)=>id===a.crew[i]&&h.names[i]===a.names[i])&&(!a.local||a.outcome.endsWith(h.text));
}

export function localPreview(t:TownState,v:Village,a:Dispatch){
  const before=localTie(t,v.site.id);
  // Existing crews can be heading for different sites near the same
  // village. Settle earlier returns in order, including ties on the day.
  const earlier=(t.overland?.active??[]).filter(other=>other.back<=a.back).sort((x,y)=>x.back-y.back);
  let prior:Scores=before;
  if(earlier.length){
    const {sites}=regionV1(t.regionSeed);
    for(const other of earlier){
      const target=sites.find(s=>s.id===other.destination)!;
      if(beneficiary(sites,target).id===v.site.id)prior=scores(prior,event(other));
    }
  }
  return {village:v,before,prior,after:scores(prior,event(a))};
}

export function extraDays(plan?:LocalPlan){
  return !plan?0:plan.choice==="both"?2:1;
}

export function taskResult(v:Village,plan:LocalPlan,names:string[]){
  const {keeper,neighbour}=villageVoices(v);
  const {keeperTask,neighbourTask}=villageStory(v,plan.index);
  const crew=listWords(names);
  if(plan.choice==="keeper")return keeper+" remembers how "+crew+" "+keeperTask+". "+neighbour+" had to wait.";
  if(plan.choice==="neighbour")return neighbour+" remembers how "+crew+" "+neighbourTask+". "+keeper+" had to wait.";
  return keeper+" and "+neighbour+" remember how "+crew+" "+keeperTask+" and "+neighbourTask+".";
}

function recollection(v:Village,a:Dispatch){
  if(a.local)return taskResult(v,a.local,a.names);
  const {keeper,neighbour}=villageVoices(v);
  const crew=listWords(a.names);
  if(a.team?.kind==="rescue")return keeper+" remembers how "+crew+" brought "+a.team.scout+" home from "+a.place+".";
  if(a.team)return neighbour+" credits "+crew+" and "+a.team.scout+" for exploring "+a.place+" together.";
  switch(a.job){
    case "medicine":return keeper+" remembers when "+crew+" brought dressings to the infirmary.";
    case "delivery":return keeper+" remembers the shipment of "+a.cargo+" that "+crew+" delivered.";
    case "survey":return neighbour+" shared the route through "+a.place+" that "+crew+" mapped.";
    case "escort":return neighbour+" saw "+crew+" bring the caravan safely into "+a.place+".";
  }
}

// Keep the latest deliberate choice even after routine trips fill the log.
// The saved crew and destination survive later changes to the draft and roster.
export function creditLocal(t:TownState,a:Dispatch){
  const region=regionV1(t.regionSeed);
  const target=region.sites.find(s=>s.id===a.destination)!;
  const id=beneficiary(region.sites,target).id;
  const v=villages(region).find(p=>p.site.id===id)!;
  const before=localTie(t,id);
  const after=scores(before,event(a));
  const entry:LocalMemory={day:t.day,crew:[...a.crew],names:[...a.names],destination:a.destination,
    kind:event(a),...(a.local?{choice:a.local.choice,index:a.local.index}:{}),
    beforeTrust:before.trust,beforeReputation:before.reputation,...after,text:recollection(v,a)};
  rememberLocal(t,id,before,entry);
}

export function aidGain(t:TownState,id:string,kind:"aidGrant"|"aidGoods"){
  const before=localTie(t,id);
  const after=scores(before,kind);
  return {trust:after.trust-before.trust,reputation:after.reputation-before.reputation};
}

// A pledge can arrive on the same day as a returning crew. It belongs to
// the guild, so it has no crew and spends no extra-work story.
export function creditAid(t:TownState,id:string,kind:"aidGrant"|"aidGoods",text:string){
  const before=localTie(t,id);
  rememberLocal(t,id,before,{day:t.day,crew:[],names:[],destination:id,kind,text,
    beforeTrust:before.trust,beforeReputation:before.reputation,...scores(before,kind)});
}

function rememberLocal(t:TownState,id:string,before:LocalTie,entry:LocalMemory){
  const history=[entry,...before.history].slice(0,limit);
  const pinned=history.some(h=>h.choice)?undefined:before.lastChoice;
  (t.localTies??={})[id]={trust:entry.trust,reputation:entry.reputation,count:before.count+Number(!!entry.choice),history,...(pinned?{lastChoice:pinned}:{})};
}

const score=(n:number)=>Number.isInteger(n)&&Math.abs(n)<=3;
export function validLocalTies(t:TownState){
  const ties=t.localTies;
  if(ties===undefined)return true;
  if(!ties||typeof ties!=="object"||Array.isArray(ties))return false;
  const region=regionV1(t.regionSeed),{sites}=region;
  let places:Village[]|undefined;
  for(const [id,r] of Object.entries(ties)){
    if(!sites.some(s=>s.kind==="Village"&&s.id===id)||!r||!Number.isSafeInteger(r.count)||r.count<0||r.count>t.day||
      !Array.isArray(r.history)||!r.history.length||r.history.length>limit)return false;
    function valid(h:LocalMemory){
      const target=sites.find(s=>s.id===h?.destination);
      if(!target||target.kind==="Guild"||beneficiary(sites,target).id!==id||
        !Number.isSafeInteger(h.day)||h.day<1||h.day>t.day||typeof h.kind!=="string"||!Object.hasOwn(changes,h.kind)||
        !score(h.beforeTrust)||!score(h.beforeReputation)||!Array.isArray(h.crew)||!Array.isArray(h.names)||
        h.names.length!==h.crew.length||new Set(h.crew).size!==h.crew.length||
        ![...h.crew,...h.names,h.text].every(s=>typeof s==="string"&&s.trim()))return false;
      const after=scores({trust:h.beforeTrust,reputation:h.beforeReputation},h.kind);
      if(h.trust!==after.trust||h.reputation!==after.reputation)return false;
      if(h.kind==="aidGrant"||h.kind==="aidGoods")
        return target.kind==="Village"&&!h.crew.length&&h.choice===undefined&&h.index===undefined&&
          !!t.afterStone?.finish&&h.day>=t.afterStone.finish;
      if(!h.crew.length)return false;
      const choice=["keeper","neighbour","both"].includes(h.kind);
      if(choice){
        if(h.choice!==h.kind||h.destination!==id||h.index===undefined||!Number.isSafeInteger(h.index)||h.index<0)return false;
        const v=(places??=villages(region)).find(p=>p.site.id===id)!;
        return h.text===taskResult(v,{choice:h.choice,index:h.index},h.names);
      }
      return h.choice===undefined&&h.index===undefined&&
        (target.kind==="Village")===["escort","medicine","delivery"].includes(h.kind);
    }
    let trust=r.trust,reputation=r.reputation,count=r.count,day=t.day;
    for(const h of r.history){
      if(!valid(h)||h.trust!==trust||h.reputation!==reputation||h.day>day)return false;
      if(h.choice){
        count--;
        if(h.index!==count)return false;
      }
      trust=h.beforeTrust;
      reputation=h.beforeReputation;
      day=h.day;
    }
    if(r.history.length<limit&&(trust!==0||reputation!==0||count!==0))return false;
    const pinned=r.lastChoice;
    if(r.count&&count===r.count){
      if(!pinned||!valid(pinned)||!pinned.choice||pinned.index!==r.count-1||pinned.day>day)return false;
    }else if(pinned!==undefined)return false;
  }
  return true;
}
