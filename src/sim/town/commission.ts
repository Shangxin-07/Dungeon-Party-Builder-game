import {commission} from "./commissionBoard";
import type {Order,RoadBook,Dispatch} from "./overland";
import {regionV1} from "./region";
import {planJourney,roadNetwork} from "./roads";
import type {TownState} from "./state";

type Posting=ReturnType<typeof commission>;
export type Proposal={week:number;mode:"bid"|"share";discount:0|10|20};
export type Decision=Proposal&{
  day:number;rating:number;reputation:number;avoidFords:boolean;
  rank?:number;rivalry?:true;influence?:number;result:"won"|"lost"|"shared";message:string;
};

function matches(p:Posting,c:Proposal){
  return c?.week===p.week&&(c.mode==="share"?c.discount===0:
    c.mode==="bid"&&[0,10,20].includes(c.discount));
}

export function postingFor(seed:number,day:number,order:Order){
  if(order.commission===undefined)return;
  const p=commission(seed,day);
  return matches(p,order.commission)&&p.job===order.job&&p.destination===order.destination?p:undefined;
}

export function decide(p:Posting,c:Proposal,day:number,rating:number,reputation:number,avoidFords:boolean,arrival:number,rivalry=false,influence=0,rank=0):Decision{
  const {week,mode,discount}=c;
  const entry={week,mode,discount,day,rating,reputation,avoidFords};
  const label=p.title+" · "+p.place+" · ";
  if(mode==="share")return {...entry,result:"shared",message:label+"Shared with "+p.rival.name+
    ". "+p.partnerWork+" Your fee is "+p.fee/2+" gold."};
  const skill=Math.round(rating);
  const travel=2*(arrival-day),otherTravel=2*(p.rivalArrival-day);
  const score=skill+2*reputation+discount+influence-travel;
  const other=p.rivalSkill+rank*10+(rivalry?5:0)-otherTravel;
  const won=score>other;
  const local=influence?(influence>0?" + ":" − ")+Math.abs(influence)+" local influence from "+p.community:"";
  const message=label+(won?"You won at "+(p.fee-discount)+" gold. ":p.rival.name+" won"+(score===other?" on a tie":"")+". ")+
    "You scored "+score+" ("+skill+" skill "+(reputation<0?"− ":"+ ")+Math.abs(2*reputation)+" reputation + "+
    discount+" discount"+local+" − "+travel+" travel). "+p.rival.name+" scored "+other+" ("+p.rivalSkill+" skill"+(rank?" + "+rank*10+" hall rank":"")+(rivalry?" + 5 rivalry":"")+" − "+otherTravel+" travel).";
  return {...entry,...(rank?{rank}:{}),...(influence?{influence}:{}),...(rivalry?{rivalry:true as const}:{}),result:won?"won":"lost",message};
}

export function currentDecision(t:TownState){
  const last=t.overland?.decisions?.[0];
  return last?.week===Math.ceil(t.day/7)?last:undefined;
}

export function trimDecisions(log:RoadBook){
  if(!log.decisions||log.decisions.length<=12)return;
  // Keep evidence for any unusually long trip until its fee has been settled.
  const active=new Set(log.active.map(a=>a.commission?.week));
  log.decisions=log.decisions.filter((x,i)=>i<12||active.has(x.week)&&x.result!=="lost");
}

function awarded(d:Decision,a:Dispatch){
  return d.result!=="lost"&&d.week===a.commission?.week&&d.mode===a.commission.mode&&
    d.discount===a.commission.discount&&d.day===a.left&&d.avoidFords===a.avoidFords&&d.rating===a.rating;
}

// Rebuild the comparison from the original calendar and frozen inputs.
// A lost bid may only be followed by sharing that same posting.
export function validDecisions(t:TownState,log:RoadBook){
  const entries=log.decisions===undefined?[]:log.decisions;
  if(!Array.isArray(entries)||entries.length>12+log.active.length)return false;
  const roads=entries.length?roadNetwork(regionV1(t.regionSeed)):[];
  let newer:Decision|undefined;
  for(const d of entries){
    if(!Number.isSafeInteger(d?.day)||d.day<1||d.day>t.day||d.day>Number.MAX_SAFE_INTEGER-1000||
      !Number.isFinite(d.rating)||!Number.isInteger(d.reputation)||Math.abs(d.reputation)>10||
      typeof d.avoidFords!=="boolean"||newer&&(newer.day<d.day||
      newer.week===d.week&&!(newer.result==="shared"&&d.result==="lost")))return false;
    const p=commission(t.regionSeed,d.day);
    if(!matches(p,d)||d.rivalry!==undefined&&(d.rivalry!==true||d.mode!=="bid"))return false;
    if(d.influence!==undefined&&(d.mode!=="bid"||![-6,-3,3,6].includes(d.influence)))return false;
    if(d.rank!==undefined&&(d.mode!=="bid"||![1,2,3].includes(d.rank)||d.rank!==t.regionLife?.halls[p.rival.id].ranks.filter(day=>day<=d.day).length))return false;
    const route=planJourney(roads,"home",p.destination,d.day,d.avoidFords)!;
    const check=decide(p,d,d.day,d.rating,d.reputation,d.avoidFords,route.arrival,d.rivalry,d.influence,d.rank);
    if(d.result!==check.result||typeof d.message!=="string"||!d.message)return false;
    // Legacy receipts may use older wording. Only new local references
    // need to match the saved influence and the named village.
    if((d.rank!==undefined||d.influence!==undefined||d.message.includes(" hall rank")||d.message.includes("local influence from "))&&d.message!==check.message)return false;
    newer=d;
  }
  const weeks=new Set<number>();
  for(const a of [...log.active,...log.reports]){
    if(a.commission===undefined)continue;
    const p=postingFor(t.regionSeed,a.left,a);
    if(!p||weeks.has(p.week))return false;
    weeks.add(p.week);
    if(a.back>t.day||p.week===Math.ceil(t.day/7)){
      const award=entries.find(d=>awarded(d,a));
      if(!award||award.rank!==undefined&&a.allowance===undefined)return false;
      if(a.allowance!==undefined&&award.mode==="bid"){
        const promotions=t.regionLife?.halls[p.rival.id].ranks.filter(day=>day<=a.left).length??0;
        if((award.rank??0)!==promotions)return false;
      }
    }
  }
  return true;
}
