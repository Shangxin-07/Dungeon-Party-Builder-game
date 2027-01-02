// A small playable guild for testing the turn boundary. One settlement per
// calendar month. No daily rest, Advance time or player slot is involved.
import {campaignNames} from "../../content/names";
import {note} from "../chronicle";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {createRng} from "../rng";
import {autoStart,newTown,type TownState} from "../town";
import {book} from "../town/internal";
import {monthClock,shiftMonth} from "../town/monthClock";
import {dateLabel} from "../town/year";
import {monthEvents} from "../town/monthEvents";
import {credit} from "../town/settlement";
import {payShares} from "../town/pay";
import {takePath} from "../town/variation";
import {emergency} from "./scenes";
import {beginMining,finishMining,isTeam,miningQuote,type Build,type Mine,type Team} from "./camp";
import {roadToll,type Settlement} from "./diggings";
import {familyScene} from "./miners";

export const duties={
  build:"Build at the camp",first:"First crew",second:"Second crew",
  work:"Town work",forage:"Gather provisions",timber:"Cut timber",guard:"Guard the stores",escort:"Caravan escort",
};
export type Duty=keyof typeof duties;
export type Orders=Record<string,Duty>;
export type Stocks={gold:number;food:number;timber:number};
type Journey={crew:string[];left:number;back:number;fee:number};
type Incident={day:number;who:string;kind:"personal"|"raid"|"family";variant:number};
type Answer={accepted:boolean;cover:number;lost:number;brace:number;morale:number;words:string};
type Entry={day:number;text:string};
export type Bill={
  build?:Build;sent?:Team;
  // Freeze the price before dispatch and the stakes before the interruption.
  toll?:number;breachRisk?:true;
  from:number;opening:Stocks;wages:number;advance:number;balance:number;
  rations:number;harvest:number;wood:number;events:Entry[];
};
type Pending=Bill & {incident:Incident;answer?:Answer};
export type MonthReport=Bill & {
  through:number;closing:Stocks;haul?:number;fee:number;shares:number;
  cover:number;lost:number;brace:number;orders:Orders;
};
export type MonthlyGame={
  town:TownState;orders:Orders;mine?:Mine;road?:Journey;pending?:Pending;
  reports:MonthReport[];showReport:boolean;
};

export const terms={wage:4,advance:5,balance:5,harvest:4,wood:2,rations:4,fee:48,cover:4,brace:2,loss:4};
export const stocks=(t:TownState):Stocks=>({gold:t.gold,food:t.folk.food,timber:t.materials.timber??0});

export function newMonthly(ix:Index,seed:number):MonthlyGame{
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw new Error("Use a whole seed from 0 to 4294967295.");
  const town=autoStart(ix,newTown(ix,campaignNames,seed));
  town.party=[];
  town.materials.timber=4;
  town.folk.food=8;
  const orders:Orders={};
  for(const [i,h] of town.roster.entries())orders[h.id]=i<2?"work":i===2?"timber":"forage";
  return {town,orders,reports:[],showReport:false};
}

function requirePlanning(g:MonthlyGame){
  if(g.pending||g.showReport)throw new Error("Finish this month before changing orders.");
}

export function available(g:MonthlyGame,job:Duty){
  if(g.town.camp)return job==="build"||job==="work"||job==="timber"||job==="forage";
  if(isTeam(job))return g.mine?.settlement?.status==="hostile"&&
    (job==="first"||g.mine.launched>0)&&!g.mine.trips.some(trip=>trip.job===job);
  return job!=="build"&&(job!=="escort"||!g.road);
}

export function assign(g:MonthlyGame,id:string,job:Duty):MonthlyGame{
  requirePlanning(g);
  if(!Object.hasOwn(g.orders,id)||!Object.hasOwn(duties,job))throw new Error("Unknown assignment.");
  if(g.road?.crew.includes(id))throw new Error("That hero is still on the road.");
  if(g.mine?.trips.some(trip=>trip.crew.includes(id)))throw new Error("That crew is still below.");
  if(g.mine&&g.town.roster.find(h=>h.id===id)?.injuries.length)throw new Error("That hero is recovering.");
  if(!available(g,job))throw new Error("That assignment is unavailable.");
  return {...g,orders:{...g.orders,[id]:job}};
}

export function rates(orders:Orders,departing:boolean,camp:boolean,sent?:Team,tolled=false){
  const on=(d:Duty)=>Object.keys(orders).filter(id=>orders[id]===d);
  const crew=on("escort");
  const wages=camp?0:Object.values(orders).filter(d=>d!=="escort"&&!isTeam(d)).length*terms.wage;
  const advance=on("work").length*terms.advance;
  const toll=tolled?on("work").length*roadToll:0;
  const balance=on("work").length*terms.balance-toll;
  const rations=(crew.length&&departing?terms.rations:0)+(sent?terms.rations:0);
  const harvest=on("forage").length*terms.harvest;
  const wood=on("timber").length*terms.wood;
  return {crew,wages,advance,balance,rations,harvest,wood,...(toll?{toll}:{})};
}

export function quote(g:MonthlyGame){
  const {town,orders,road}=g;
  const {issue,...mining}=g.mine?miningQuote(g):{};
  const tolled=g.mine?.settlement?.community.routes.track.holder==="goblins";
  const costs=rates(orders,!road,!!town.camp,mining.sent,tolled);
  const {crew,wages,advance,rations}=costs;
  const spare=town.gold+advance-wages-(mining.build?.gold??0);
  const block=issue??(road&&crew.length!==road.crew.length?"One caravan is already on the road.":
    crew.length&&crew.length!==2?"Assign exactly two heroes to the caravan.":
    rations>town.folk.food?"Gather provisions first. Departures need "+rations+" provisions.":
    spare<0&&town.camp?"Work the seam to cover the cost of construction.":
    spare<0?"Assign more town work to cover wages with the advance.":undefined);
  return {...costs,...mining,spare,block};
}

// Trade discounts are only available in the daily market. Preview the
// same dates we will actually enter in the monthly book.
export function trialDates(t:TownState){
  return monthEvents(t,monthClock(t.day)).filter(e=>e.kind!=="trade");
}

export function scene(g:MonthlyGame){
  if(!g.pending)throw new Error("No decision is pending.");
  const {incident}=g.pending;
  const hero=g.town.roster.find(h=>h.id===incident.who)!;
  const block=incident.kind!=="raid"&&g.town.gold-g.pending.wages<terms.cover?
    "The last of the gold is reserved for wages.":
    incident.kind==="raid"&&(g.town.materials.timber??0)<terms.brace?"The stores need two timber to brace.":undefined;
  const story=incident.kind==="family"?familyScene(g.town,g.mine!.family):emergency(g.town,hero,incident.kind,incident.variant);
  return {hero,block,...story};
}

function takeRoad(s:Settlement,bill:Bill,day:number){
  if(!bill.breachRisk)return;
  s.community.routes.track.holder="goblins";
  bill.events.push({day,text:s.leader+"’s raiders took the cart track. From next month they’ll collect "+
    roadToll+" gold per town job until we take it back or settle the threat."});
}

// Commit each departure and town-work advance before a messenger can arrive.
// The second month inherits the original crew and the original journey terms.
export function nextMonth(ix:Index,game:MonthlyGame):MonthlyGame{
  requirePlanning(game);
  const {crew,spare,block,...costs}=quote(game);
  if(block)throw new Error(block);
  const g=structuredClone(game),t=g.town;
  const clock=monthClock(t.day);
  const bill:Bill={from:t.day,opening:stocks(t),...costs,events:[]};
  const add=(day:number,text:string)=>bill.events.push({day,text});
  book(t,"localWork",bill.advance);
  t.folk.food-=bill.rations;
  if(crew.length&&!g.road){
    g.road={crew,left:t.day,back:shiftMonth(clock).through,fee:terms.fee};
    add(t.day,"The caravan left with "+names(t,crew)+". Return due "+dateLabel(g.road.back)+".");
  }
  for(const e of trialDates(t))add(e.day,e.text);
  const raid=g.mine&&beginMining(ix,g,bill);
  // The camp has its own family and the Diggings generate their own raids.
  // Keep the original trial's draws in their original order.
  if(g.mine&&t.camp){
    if(clock.monthIndex!==1)return settle(ix,g,bill);
    const {who,variant}=g.mine.family;
    t.day=clock.from+9;
    g.pending={...bill,incident:{kind:"family",day:t.day,who,variant}};
    return g;
  }
  const rng=createRng(t.seed),roll=rng.int(1,5);
  const kind=g.mine?(raid?"raid":clock.monthIndex>5&&roll===1?"personal":undefined):
    clock.monthIndex===0?"personal":clock.monthIndex===1?"raid":
    roll===1?"personal":roll===2?"raid":undefined;
  const hero=rng.pick(t.roster.filter(h=>!crew.includes(h.id)&&!isTeam(g.orders[h.id]!)&&!h.injuries.length));
  const day=rng.int(g.mine?clock.from+7:clock.from,clock.through);
  t.seed=rng.state();
  const guard=t.roster.find(h=>g.orders[h.id]==="guard");
  if(kind==="raid"&&guard){
    add(day,guard.name+" turned the goblin raiders away. The stores are safe.");
  }else if(kind==="raid"&&g.mine&&t.folk.food===0){
    // The settlement has already acted. There is nothing to defend between
    // issuing rations and bringing in the harvest. Leave the next story unused.
    add(day,g.mine.settlement!.leader+"’s raiders found empty stores. No provisions were lost.");
    takeRoad(g.mine.settlement!,bill,day);
  }else if(kind){
    const incident:Incident={day,who:hero.id,kind,variant:takePath(t,"monthly/"+kind)};
    t.day=day;
    g.pending={...bill,incident};
    return g;
  }
  return settle(ix,g,bill);
}

const names=(t:TownState,ids:string[])=>t.roster.filter(h=>ids.includes(h.id)).map(h=>h.name).join(" and ");

// Answer and resume are separate save boundaries. Never draw a new scene
// or collect a second advance when reopening an answered interruption.
export function answerMonth(ix:Index,game:MonthlyGame,accepted:boolean):MonthlyGame{
  if(!game.pending||game.pending.answer)throw new Error("No unanswered decision.");
  const g=structuredClone(game),t=g.town,p=g.pending!;
  const {hero,block,...story}=scene(g);
  if(accepted&&block)throw new Error(block);
  const words=accepted?story.accepted:story.declined;
  const a:Answer={accepted,words,cover:0,brace:0,lost:0,morale:0};
  if(p.incident.kind!=="raid"){
    if(p.incident.kind==="family")g.mine!.accepted=accepted;
    a.cover=accepted?terms.cover:0;
    book(t,"relief",-a.cover);
    a.morale=nudgeMorale(ix,hero,accepted?4:-3,story.title,t.day);
  }else if(accepted){
    a.brace=terms.brace;
    t.materials.timber=(t.materials.timber??0)-a.brace;
  }else{
    a.lost=Math.min(terms.loss,t.folk.food);
    t.folk.food-=a.lost;
    const s=g.mine?.settlement;
    if(s)takeRoad(s,p,t.day);
    if(s&&a.lost){
      s.food=Math.min(6,s.food+1);
      p.events.push({day:t.day,text:"The raiders carried "+a.lost+" provisions back to "+s.leader+"’s stores."});
    }
  }
  note(t,hero.id,words);
  p.answer=a;
  p.events.push({day:t.day,text:hero.name+" · "+words});
  return g;
}

export function resumeMonth(ix:Index,game:MonthlyGame):MonthlyGame{
  if(!game.pending?.answer)throw new Error("Answer the interruption first.");
  const g=structuredClone(game);
  const {incident,answer,...bill}=g.pending!;
  delete g.pending;
  return settle(ix,g,bill,answer);
}

function settle(ix:Index,g:MonthlyGame,bill:Bill,answer?:Answer):MonthlyGame{
  const t=g.town,clock=monthClock(bill.from);
  t.day=clock.through;
  // Home wages were protected at commitment. A returning escort receives
  // shares instead. Its fee cannot pay for an earlier emergency.
  book(t,"wages",-bill.wages);
  if(bill.wages)for(const h of t.roster){
    const duty=g.orders[h.id]!;
    if(duty!=="escort"&&!isTeam(duty))credit(t,h,terms.wage);
  }
  book(t,"localWork",bill.balance);
  t.folk.food+=bill.harvest;
  t.materials.timber=(t.materials.timber??0)+bill.wood;
  const orders={...g.orders};
  let fee=0,shares=0;
  const mine=g.mine&&finishMining(ix,g,bill);
  if(mine){fee=mine.fee;shares=mine.shares;}
  if(g.road?.back===t.day){
    const road=g.road;
    fee+=road.fee;
    book(t,"roadFees",road.fee);
    const crew=t.roster.filter(h=>road.crew.includes(h.id));
    shares+=Object.values(payShares(ix,t,crew,road.fee)).reduce((sum,n)=>sum+n,0);
    bill.events.push({day:t.day,text:names(t,road.crew)+" brought the caravan home."});
    for(const h of crew)g.orders[h.id]="work";
    delete g.road;
  }
  bill.events.sort((a,b)=>a.day-b.day);
  g.reports.unshift({...bill,...(mine?{haul:mine.fee}:{}),through:t.day,closing:stocks(g.town),orders,fee,shares,
    cover:answer?.cover??0,brace:answer?.brace??0,lost:answer?.lost??0});
  g.reports.length=Math.min(12,g.reports.length);
  g.showReport=true;
  g.town.day=shiftMonth(clock).from;
  return g;
}

export function planMonth(g:MonthlyGame):MonthlyGame{
  if(!g.showReport)throw new Error("There is no new report.");
  return {...g,showReport:false};
}
