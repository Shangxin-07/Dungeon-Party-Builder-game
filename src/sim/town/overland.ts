import {adventureFor,adventureTerms,discover,expeditionLead,matchesAdventure,missingFinds,validDiscoveries,
  type AdventureOrder,type Discovery} from "./adventures";
import {consistentReturn,creditLocal,extraDays,influence,localPreview,taskResult,validLocalPlan,type LocalPlan} from "./localTies";
import {note} from "../chronicle";
import {fatigueTier,heroSheet,type Hero} from "../hero";
import type {Index} from "../library";
import {currentDecision,decide,postingFor,trimDecisions,validDecisions,type Decision,type Proposal} from "./commission";
import {fieldPosting} from "./fieldBoard";
import {sendFood} from "./economy";
import {creditTrip,fieldBlock,guildPreview,reserveField,tie,type FieldOrder,type Team} from "./guildTies";
import {book,edit,news,takeFromStash,useMaterials} from "./internal";
import {payShares,splitShares} from "./pay";
import {awaySet,defence,materialWords,readyAtHome} from "./read";
import {regionV1,type Landmark} from "./region";
import {beneficiary,playerWork} from "./regionLife";
import {reliefPerProject,worksLevel} from "./villageWorks";
import {planJourney,roadNetwork,type Journey} from "./roads";
import {TownError,type TownState} from "./state";
import {villages,villageReport} from "./villages";

export const assignments={
  escort:{title:"Escort",skill:"leadership",work:"Guide a caravan to a village",fee:32},
  survey:{title:"Survey",skill:"scouting",work:"Chart an approach to a forest, ruin or mountain",fee:20},
  medicine:{title:"Medicine run",skill:"medicine",work:"Bring bandages to a village infirmary",fee:24},
  delivery:{title:"Supply delivery",skill:"appraisal",work:"Fill the village request for the arrival season",fee:22}
} as const;
export type Assignment=keyof typeof assignments;
export type Order={job:Assignment;destination:string;avoidFords:boolean;commission?:Proposal;field?:FieldOrder;local?:LocalPlan;adventure?:AdventureOrder};
export type Dispatch=Order&{
  team?:Team;crew:string[];names:string[];left:number;arrival:number;returning:number;back:number;
  place:string;expert:string;rating:number;fee:number;allowance?:number;expenses:number;reimbursement:number;
  cargo:string;outward:string;inward:string;outcome:string;fatigue:number;
};
export type Report=Dispatch&{shares:number};
type Visit=Pick<Dispatch,"destination"|"job"|"back">&{kind?:Team["kind"]};
export type RoadBook={active:Dispatch[];reports:Report[];visits:Visit[];decisions?:Decision[];discoveries?:Discovery[]};

// Keep the latest return per landmark independently of the twelve detailed reports.
export function recordVisit(visits:Visit[],{destination,job,back,team}:Visit&Pick<Dispatch,"team">){
  const i=visits.findIndex(v=>v.destination===destination);
  const next={destination,job,back,...(team?{kind:team.kind}:{})};
  if(i<0)visits.push(next);
  else if(back>visits[i]!.back)visits[i]=next;
}

export function accepts(job:Assignment,s:Landmark){
  return s.kind!=="Guild"&&(job==="survey"?s.kind!=="Village":s.kind==="Village");
}

function itinerary(route:Journey){
  return route.legs.map(l=>[
    l.wait?"Wait "+l.wait+"d at "+l.from.name+" ("+l.reasons.join(", ")+") · ":"",
    l.to.name," · ",l.road.kind," ",l.days,"d",
    l.road.crossing?" · "+l.road.crossing.river.name+" "+l.road.crossing.kind.toLowerCase():"",
    l.slow?" · "+l.slow:""
  ].join("")).join(" → ");
}

export function jobTitle(a:Pick<Dispatch,"job"|"team"|"adventure">&{kind?:Team["kind"]}){
  if(a.adventure)return adventureFor(a.adventure.id)!.title;
  const kind=a.team?.kind??a.kind;
  return kind?(kind==="joint"?"Joint expedition":"Scout rescue"):assignments[a.job].title;
}

function fieldFor(t:TownState,order:Order,day:number){
  if(order.field===undefined)return;
  const p=fieldPosting(t.regionSeed,day,order.avoidFords);
  if(order.commission===undefined&&order.field?.week===p.week&&order.field.guild===p.guild.id&&
    order.job===p.job&&order.destination===p.destination)return p;
}

function terms(ix:Index,t:TownState,order:Order,left:number,rating:number,names:string[],funded=true){
  const {job,destination,avoidFords}=order;
  const spec=assignments[job];
  const region=regionV1(t.regionSeed);
  const site=region.sites.find(s=>s.id===destination);
  if(!site||!Object.hasOwn(assignments,job)||!accepts(job,site))throw new TownError("Choose a suitable destination.");
  const roads=roadNetwork(region);
  const out=planJourney(roads,"home",site.id,left,avoidFords)!;
  const posting=postingFor(t.regionSeed,left,order);
  if(order.commission!==undefined&&!posting)throw new TownError("Review this week’s commission.");
  const field=fieldFor(t,order,left);
  if(order.field!==undefined&&!field)throw new TownError("Review this week’s guild expedition.");
  if(!validLocalPlan(t,order,true))throw new TownError("Review the local requests for this village.");
  const shared=order.commission?.mode==="share";
  const challenge=adventureFor(order.adventure?.id);
  const adventure=challenge&&adventureTerms(challenge,order.adventure!.careful,rating,names.length);
  const workDays=adventure?.days??(field||rating>=60||shared&&job==="survey"?1:2)+extraDays(order.local);
  const returning=Math.max(out.arrival,field?.partnerArrival??0)+workDays;
  const home=planJourney(roads,site.id,"home",returning,avoidFords)!;
  const nearby=beneficiary(region.sites,site);
  const village=villages(region).find(v=>v.site.id===nearby.id)!;
  let item="",amount=0,held=0,cargo="",reimbursement=0;
  const exits=roads.filter(r=>r.a===site||r.b===site).map(r=>
    (r.a===site?r.b:r.a).name+" ("+r.kind.toLowerCase()+(r.crossing?", "+r.crossing.kind.toLowerCase()+" over "+r.crossing.river.name:"")+")");
  let outcome=job==="survey"?"Mapped the approaches to "+site.name+" · "+exits.join(", ")+".":
    job==="escort"?"The caravan reached "+site.name+" with its wagons intact.":
    job==="medicine"?"The infirmary at "+site.name+" received fresh dressings.":"";
  if(job==="delivery"){
    const r=villageReport(village,out.arrival,t);
    item=r.need;amount=r.amount;held=r.held;
    outcome=village.contact+" received the "+r.season.toLowerCase()+" shipment. "+r.reason;
  }
  if(job==="medicine"&&!shared){
    item="bandages";amount=1;held=t.stash.filter(id=>id===item).length;
  }
  if(item){
    cargo=amount+" "+(item==="food"?"food":ix.item(item).name.toLowerCase());
    reimbursement=amount*(item==="food"?ix.lib.townsfolk.provisionPrice:ix.item(item).value);
  }
  const legs=[...out.legs,...home.legs];
  const travelling=legs.reduce((n,l)=>n+l.days,0);
  const normal=Math.min(60,travelling*3+workDays*2);
  const relief=Math.min(normal,reliefPerProject*worksLevel(t.regionLife?.villages[site.id],left));
  const fatigue=normal-relief;
  const support={village:nearby.name,work:playerWork(order),relief};
  const expenses=names.length*(home.arrival-left);
  const fee=adventure?.fee??field?.fee??(posting?(shared?posting.fee/2:posting.fee-order.commission!.discount):spec.fee+(rating>=60?8:0));
  // Partner contracts fund up to five places. Pay for travel, never winter
  // waits, optional errands or extra hands beyond the funded complement.
  const allowance=funded&&(field||posting)?Math.min(5,names.length)*(1+Math.min(12,travelling))*4:undefined;
  const team:Team|undefined=field&&{kind:field.kind,scout:field.scout,partnerArrival:field.partnerArrival,
    partnerBack:field.partnerBack||home.arrival};
  if(challenge)outcome=challenge.story+" Discovery · "+challenge.find+". Cargo · "+materialWords(ix,{[challenge.material]:challenge.amount})+".";
  if(order.local)outcome+=" "+taskResult(village,order.local,names);
  if(field)outcome=field.title+" · "+field.guild.name+". "+field.outcome;
  if(posting)outcome=posting.title+" · "+outcome+(shared?" Shared with "+posting.rival.name+". "+posting.partnerWork:"");
  const wait=legs.reduce((n,l)=>n+l.wait,0);
  return {posting,field,team,adventure,support,village,item,amount,held,wait,details:{left,arrival:out.arrival,returning,back:home.arrival,place:site.name,
    rating,fee,...(allowance===undefined?{}:{allowance}),expenses,reimbursement,cargo,outward:itinerary(out),inward:itinerary(home),outcome,fatigue}};
}

function shortEscort(order:Order,size:number){
  return order.job==="escort"&&order.commission?.mode!=="share"&&size<2;
}

export function previewOverland(ix:Index,t:TownState,order:Order){
  const {job,destination,avoidFords}=order;
  if(!Object.hasOwn(assignments,job)||typeof avoidFords!=="boolean"||order.adventure!==undefined&&!matchesAdventure(order))throw new TownError("Review the overland order.");
  const spec=assignments[job];
  const away=awaySet(t);
  const crew=t.party.map(id=>t.roster.find(h=>h.id===id)).filter((h):h is Hero=>!!h);
  const unfit=crew.find(h=>!readyAtHome(h,away)||h.hp<=0||h.untrained||fatigueTier(ix,h));
  let block=t.camp||t.closed?"An open guild is required.":
    t.overland?.active.some(a=>a.destination===destination)?"A crew is already assigned there.":
    !crew.length?"Select heroes under Crew.":
    t.porters.length?"Remove porters under Crew before travelling overland.":
    new Set(t.party).size!==t.party.length||t.party.length!==crew.length?"Review the selected crew.":
    unfit?unfit.name+" must be fit, rested and home.":
    shortEscort(order,crew.length)?"An escort needs at least two heroes.":undefined;
  const challenge=adventureFor(order.adventure?.id);
  const best=crew.map(h=>({name:h.name,...(challenge?expeditionLead(ix,h,challenge):
    {value:heroSheet(ix,h).skills[spec.skill]??0,experience:0})}))
    .sort((a,b)=>b.value-a.value)[0];
  const rating=best?.value??0;
  const names=crew.map(h=>h.name);
  const {posting,field,team,adventure,support,village,item,amount,held,wait,details}=terms(ix,t,order,t.day,rating,names);
  if(challenge&&adventure){
    if(t.overland?.discoveries?.some(d=>d.id===challenge.id))block="Already recovered · "+challenge.find+".";
    const missing=missingFinds(challenge,t.overland?.discoveries);
    if(missing.length)block="First complete "+missing.map(a=>a.title).join(", ")+".";
    if(adventure.score<adventure.target)block??="Bring a stronger "+challenge.skill+" specialist, take more crew or prepare longer.";
  }
  const c=order.commission;
  if(field)block=fieldBlock(t,field)??block;

  const last=currentDecision(t);
  if(c&&last){
    if(last.result!=="lost")block="This week’s commission is already assigned.";
    else if(c.mode==="bid")block="You already bid. You can still share this job.";
  }
  if(held<amount)block??="Need "+details.cargo+" in stores. Have "+held+".";
  if(t.gold<details.expenses)block??="Not enough gold for provisions.";
  const shares=Object.values(splitShares(ix,crew,details.fee)).reduce((n,v)=>n+v,0);
  const trip:Dispatch={job,destination,avoidFords,crew:[...t.party],names,
    ...(order.adventure?{adventure:{id:order.adventure.id,careful:order.adventure.careful}}:{}),
    ...(order.local?{local:{choice:order.local.choice,index:order.local.index}}:{}),
    expert:best?.name??"",...details,...(c?{commission:{week:c.week,mode:c.mode,discount:c.discount}}:{}),
    ...(field?{field:{week:field.week,guild:field.guild.id},team}:{})};
  // Same-day returns settle in dispatch order, before the new crew.
  const earlier=(t.overland?.active??[]).filter(a=>a.back<=trip.back).sort((x,y)=>x.back-y.back);
  const local=localPreview(t,village,trip,earlier);
  const decision=c&&posting?decide(posting,c,t.day,rating,t.leadership?.score??0,avoidFords,details.arrival,
    tie(t,posting.rival.id).score<=-2,influence(local.before),t.regionLife?.halls[posting.rival.id].ranks.length):undefined;
  const guild=decision?.result==="lost"?undefined:guildPreview(t,trip,earlier);
  return {trip,decision,adventure,experience:best?.experience??0,support,local,guild,item,amount,held,wait,block,shares,defence:defence(ix,t,new Set([...away,...t.party]))};
}

export function dispatchOverland(ix:Index,town:TownState,order:Order){
  const {trip,decision,item,amount,block}=previewOverland(ix,town,order);
  if(block)throw new TownError(block);
  const t=edit(town);
  const log:RoadBook=t.overland??={active:[],reports:[],visits:[]};
  if(decision){
    (log.decisions??=[]).unshift(decision);
    trimDecisions(log);
    news(t,decision.message,"story");
    if(decision.result==="lost")return t;
  }
  if(item==="food")sendFood(t,amount,"shipped");
  else if(item==="bandages")takeFromStash(t,item);
  else if(item)useMaterials(t,{[item]:amount});
  book(t,"roadCosts",-trip.expenses);
  reserveField(t,trip);
  log.active.push(trip);
  t.party=[];
  delete t.leader;delete t.deputy;delete t.editedFor;delete t.restoreCrew;
  news(t,jobTitle(trip)+" · "+trip.names.join(", ")+" left for "+trip.place+". Back day "+trip.back+".","story");
  return t;
}

export function roadStatus(a:Dispatch,day:number){
  return (day<a.arrival?"Outbound · arrive day "+a.arrival:
    a.team&&day<a.team.partnerArrival?"Waiting for "+a.team.scout:day<a.returning?"At destination":"Homeward")+" · back day "+a.back;
}

export function roadMorning(ix:Index,t:TownState){
  const log=t.overland;
  if(!log)return;
  for(const a of log.active){
    if(a.arrival===t.day)news(t,a.place+" · "+a.names.join(", ")+" arrived for "+jobTitle(a).toLowerCase()+".","story");
    if(a.returning===t.day)news(t,a.place+" · "+a.outcome+" Home on day "+a.back+".","story");
    if(a.back>t.day)continue;
    const crew=a.crew.map(id=>t.roster.find(h=>h.id===id)!);
    book(t,"roadFees",a.fee+a.reimbursement+(a.allowance??0));
    const shares=Object.values(payShares(ix,t,crew,a.fee)).reduce((n,v)=>n+v,0);
    for(const h of crew){
      h.fatigue=Math.min(100,h.fatigue+a.fatigue);
      note(t,h.id,jobTitle(a)+" · "+a.place+". "+a.outcome,!!a.adventure);
    }
    discover(t,log,a);
    creditTrip(t,a);
    creditLocal(t,a);
    recordVisit(log.visits,a);
    log.reports.unshift({...a,shares});
    news(t,jobTitle(a)+" back from "+a.place+" · "+a.names.join(", ")+". "+a.outcome+" Received "+(a.fee+a.reimbursement+(a.allowance??0))+" gold, "+shares+" in crew shares.","good");
  }
  log.active=log.active.filter(a=>a.back>t.day);
  trimDecisions(log);
  log.reports.length=Math.min(log.reports.length,12);
}

// Check active obligations before they can pay out. Reports are historical:
// their crew may have retired or died since the trip.
export function validOverland(ix:Index,t:TownState){
  const log=t.overland;
  if(log===undefined)return true;
  if(!log||!Array.isArray(log.active)||!Array.isArray(log.reports)||log.reports.length>12)return false;
  const busy=new Set([...t.outings.flatMap(o=>[...o.heroes,...o.porters]),...(t.personal?.away.map(r=>r.id)??[])]);
  const destinations=new Set<string>();
  const region=regionV1(t.regionSeed);
  if(!Array.isArray(log.visits)||log.visits.length>=region.sites.length)return false;
  const visited=new Set<string>();
  for(const v of log.visits){
    const site=region.sites.find(s=>s.id===v?.destination);
    if(!site||visited.has(v.destination)||!Object.hasOwn(assignments,v.job)||!accepts(v.job,site)||
      v.kind!==undefined&&(v.job!=="survey"||v.kind!=="joint"&&v.kind!=="rescue")||
      !Number.isSafeInteger(v.back)||v.back<1||v.back>t.day)return false;
    visited.add(v.destination);
  }
  if(!validDiscoveries(log,region.sites,t))return false;
  const weeks=new Set<number>();
  function valid(a:Dispatch){
    const site=region.sites.find(s=>s.id===a?.destination);
    if(!site||!Object.hasOwn(assignments,a.job)||!accepts(a.job,site)||site.name!==a.place||
      typeof a.avoidFords!=="boolean"||!Array.isArray(a.crew)||!a.crew.length||
      a.crew.length!==new Set(a.crew).size||!Array.isArray(a.names)||a.names.length!==a.crew.length||
      !a.names.includes(a.expert)||![...a.crew,...a.names,a.outward,a.inward,a.outcome,a.cargo].every(x=>typeof x==="string")||
      ![a.left,a.arrival,a.returning,a.back,a.fee,a.expenses,a.reimbursement,a.fatigue].every(Number.isSafeInteger)||
      !Number.isFinite(a.rating)||a.left<1||a.left>Number.MAX_SAFE_INTEGER-1000||a.left>t.day||a.left>=a.arrival||a.arrival>=a.returning||a.returning>=a.back)return false;
    if(a.allowance!==undefined&&(!(a.field||a.commission)||!Number.isSafeInteger(a.allowance)||a.allowance<0||a.allowance>260))return false;
    if(!validLocalPlan(t,a,a.back>t.day))return false;
    if(a.adventure!==undefined){
      if(!matchesAdventure(a)||!Number.isInteger(a.rating)||a.rating<0||a.rating>120)return false;
      const spec=adventureFor(a.adventure.id)!;
      const terms=adventureTerms(spec,a.adventure.careful,a.rating,a.crew.length);
      if(terms.score<terms.target||a.fee!==terms.fee||a.returning-a.arrival!==terms.days||
        a.reimbursement!==0||a.cargo!==""||missingFinds(spec,log!.discoveries,a.left).length)return false;
      const d=log!.discoveries?.find(d=>d.id===spec.id);
      if(a.back>t.day?d:!d||d.back!==a.back||d.left!==a.left||d.careful!==a.adventure.careful||
        d.crew.length!==a.crew.length||d.crew.some((id,i)=>id!==a.crew[i]||d.names[i]!==a.names[i]))return false;
    }
    if(a.field===undefined)return a.team===undefined;
    const p=fieldFor(t,a,a.left);
    if(!p||!a.team||weeks.has(p.week))return false;
    weeks.add(p.week);
    const booked=tie(t,p.guild.id).field;
    if(!booked||booked.week<p.week||a.team.scout!==p.scout||a.team.kind!==p.kind||
      a.team.partnerArrival!==p.partnerArrival||a.team.partnerBack!==(p.partnerBack||a.back))return false;
    const back=Math.max(a.back,a.team.partnerBack);
    return booked.week===p.week?booked.back===back:back<=t.day;
  }
  if(!log.active.every(valid)||!log.reports.every(valid)||!validDecisions(t,log))return false;
  for(const a of log.active){
    if(destinations.has(a.destination)||a.back<=t.day||shortEscort(a,a.crew.length))return false;
    destinations.add(a.destination);
    for(const [index,id] of a.crew.entries()){
      const hero=t.roster.find(h=>h.id===id);
      if(!hero||busy.has(id)||hero.porter||hero.untrained||hero.name!==a.names[index])return false;
      busy.add(id);
    }
    const {details}=terms(ix,t,a,a.left,a.rating,a.names,a.allowance!==undefined);
    for(const key of Object.keys(details) as (keyof typeof details)[])if(details[key]!==a[key])return false;
  }
  return log.reports.every(r=>r.back<=t.day&&consistentReturn(t,r)&&
    log.visits.some(v=>v.destination===r.destination&&v.back>=r.back)&&Number.isSafeInteger(r.shares)&&r.shares>=0);
}
