// A small playable guild for testing the turn boundary. One settlement per
// calendar month. No daily rest, Advance time or player slot is involved.
import {campaignNames} from "../../content/names";
import {note} from "../chronicle";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {createRng} from "../rng";
import {autoStart,newTown,type TownState} from "../town";
import {book} from "../town/internal";
import {monthClock,shiftMonth,turnMinute} from "../town/monthClock";
import {dateLabel} from "../town/year";
import {monthEvents} from "../town/monthEvents";
import {credit} from "../town/settlement";
import {payShares} from "../town/pay";
import {takePath} from "../town/variation";
import {emergency} from "./scenes";

export const duties={
  work:"Town work",forage:"Gather provisions",timber:"Cut timber",guard:"Guard the stores",escort:"Caravan escort",
};
export type Duty=keyof typeof duties;
type Orders=Record<string,Duty>;
type Stocks={gold:number;food:number;timber:number};
type Journey={crew:string[];left:number;back:number;fee:number};
type Incident={day:number;who:string;kind:"personal"|"raid";variant:number};
type Answer={accepted:boolean;cover:number;lost:number;brace:number;morale:number;words:string};
type Entry={day:number;text:string};
type Bill={
  from:number;opening:Stocks;wages:number;advance:number;balance:number;
  rations:number;harvest:number;wood:number;events:Entry[];
};
type Pending=Bill & {incident:Incident;answer?:Answer};
export type MonthReport=Bill & {
  through:number;closing:Stocks;fee:number;shares:number;
  cover:number;lost:number;brace:number;orders:Orders;
};
export type MonthlyGame={
  town:TownState;orders:Orders;road?:Journey;pending?:Pending;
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

export function assign(g:MonthlyGame,id:string,job:Duty):MonthlyGame{
  requirePlanning(g);
  if(!Object.hasOwn(g.orders,id)||!Object.hasOwn(duties,job))throw new Error("Unknown assignment.");
  if(g.road?.crew.includes(id))throw new Error("That hero is still on the road.");
  if(g.road&&job==="escort")throw new Error("One caravan is already on the road.");
  return {...g,orders:{...g.orders,[id]:job}};
}

function rates(town:TownState,orders:Orders,departing:boolean){
  const on=(d:Duty)=>town.roster.filter(h=>orders[h.id]===d);
  const crew=on("escort").map(h=>h.id);
  const wages=(town.roster.length-crew.length)*terms.wage;
  const advance=on("work").length*terms.advance;
  const balance=on("work").length*terms.balance;
  const rations=crew.length&&departing?terms.rations:0;
  const harvest=on("forage").length*terms.harvest;
  const wood=on("timber").length*terms.wood;
  return {crew,wages,advance,balance,rations,harvest,wood};
}

export function quote(g:MonthlyGame){
  const {town,orders,road}=g;
  const costs=rates(town,orders,!road);
  const {crew,wages,advance,rations}=costs;
  const spare=town.gold+advance-wages;
  const block=road&&crew.length!==road.crew.length?"One caravan is already on the road.":
    crew.length&&crew.length!==2?"Assign exactly two heroes to the caravan.":
    rations>town.folk.food?"Gather provisions first. The caravan needs four on departure.":
    spare<0?"Assign more town work to cover wages with the advance.":undefined;
  return {...costs,spare,block};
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
  const block=incident.kind==="personal"&&g.town.gold-g.pending.wages<terms.cover?
    "The last of the gold is reserved for wages.":
    incident.kind==="raid"&&(g.town.materials.timber??0)<terms.brace?"The stores need two timber to brace.":undefined;
  return {hero,block,...emergency(g.town,hero,incident.kind,incident.variant)};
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
  if(crew.length&&!g.road){
    t.folk.food-=bill.rations;
    g.road={crew,left:t.day,back:shiftMonth(clock).through,fee:terms.fee};
    add(t.day,"The caravan left with "+names(t,crew)+". Return due "+dateLabel(g.road.back)+".");
  }
  for(const e of trialDates(t))add(e.day,e.text);
  const rng=createRng(t.seed);
  // The first two months teach both kinds of interruption. Later months
  // can pass quietly. Draw a story only when somebody actually speaks.
  const roll=rng.int(1,5);
  const kind=clock.monthIndex===0?"personal":clock.monthIndex===1?"raid":
    roll===1?"personal":roll===2?"raid":undefined;
  const hero=rng.pick(t.roster.filter(h=>!crew.includes(h.id)));
  const day=rng.int(clock.from,clock.through);
  t.seed=rng.state();
  const guard=t.roster.find(h=>g.orders[h.id]==="guard");
  if(kind==="raid"&&guard){
    add(day,guard.name+" turned the goblin raiders away. The stores are safe.");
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
  if(p.incident.kind==="personal"){
    a.cover=accepted?terms.cover:0;
    book(t,"relief",-a.cover);
    a.morale=nudgeMorale(ix,hero,accepted?4:-3,story.title,t.day);
  }else if(accepted){
    a.brace=terms.brace;
    t.materials.timber=(t.materials.timber??0)-a.brace;
  }else{
    a.lost=Math.min(terms.loss,t.folk.food);
    t.folk.food-=a.lost;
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
  for(const h of t.roster)if(g.orders[h.id]!=="escort")credit(t,h,terms.wage);
  book(t,"localWork",bill.balance);
  t.folk.food+=bill.harvest;
  t.materials.timber=(t.materials.timber??0)+bill.wood;
  const orders={...g.orders};
  let fee=0,shares=0;
  if(g.road?.back===t.day){
    const road=g.road;
    fee=road.fee;
    book(t,"roadFees",fee);
    const crew=t.roster.filter(h=>road.crew.includes(h.id));
    shares=Object.values(payShares(ix,t,crew,fee)).reduce((sum,n)=>sum+n,0);
    bill.events.push({day:t.day,text:names(t,road.crew)+" brought the caravan home."});
    for(const h of crew)g.orders[h.id]="work";
    delete g.road;
  }
  bill.events.sort((a,b)=>a.day-b.day);
  g.reports.unshift({...bill,through:t.day,closing:stocks(t),orders,fee,shares,
    cover:answer?.cover??0,brace:answer?.brace??0,lost:answer?.lost??0});
  g.reports.length=Math.min(12,g.reports.length);
  g.showReport=true;
  t.day=shiftMonth(clock).from;
  return g;
}

export function planMonth(g:MonthlyGame):MonthlyGame{
  if(!g.showReport)throw new Error("There is no new report.");
  return {...g,showReport:false};
}

// A draft may be unaffordable or have only half a crew. Committed orders
// must agree with the ledger and the crew actually on the road.
export function validateMonth(g:MonthlyGame):void{
  const {town:t,orders,road,pending:p,reports,showReport}=g;
  function check(ok:unknown){
    if(!ok)throw new Error("The monthly orders, dates or accounts are inconsistent.");
  }
  const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  const equal=(a:Stocks,b:Stocks)=>a.gold===b.gold&&a.food===b.food&&a.timber===b.timber;
  const sound=(s:Stocks)=>count(s.gold)&&count(s.food)&&count(s.timber);
  // Old daily exports support incomplete historic records. The active
  // trial needs four playable people, a ledger and a working calendar.
  check(count(t.seed)&&t.seed<=0xffffffff&&t.advisor?.seed===t.regionSeed&&
    t.dungeon&&Array.isArray(t.ledger)&&t.ledger.every(row=>row&&count(row.day)&&Number.isSafeInteger(row.amount))&&
    Array.isArray(t.outings)&&Array.isArray(t.offers)&&Array.isArray(t.companions.requests));
  for(const h of t.roster){
    const record=t.records[h.id];
    check(typeof h.id==="string"&&typeof h.name==="string"&&h.name.length&&
      typeof h.classId==="string"&&h.classId.length&&typeof h.alignment==="string"&&h.alignment.length&&
      Number.isFinite(h.stats?.WIL)&&count(h.morale)&&h.morale<=100&&Array.isArray(h.moraleLog)&&
      h.moraleLog.every(n=>n&&count(n.day)&&typeof n.reason==="string")&&record?.joined===1);
    check(record!.diary===undefined||Array.isArray(record!.diary)&&
      record!.diary.every(e=>e&&count(e.day)&&e.day<=t.day&&typeof e.words==="string"));
    if(t.settlement)check(t.settlement.wallets&&count(t.settlement.wallets[h.id]??0));
  }
  const ids=t.roster.map(h=>h.id);
  check(ids.length===4&&new Set(ids).size===4&&count(t.day)&&t.day>0&&sound(stocks(t)));
  function checkOrders(o:Orders){
    check(o&&!Array.isArray(o)&&Object.keys(o).length===ids.length&&
      ids.every(id=>Object.hasOwn(o,id)&&typeof o[id]==="string"&&Object.hasOwn(duties,o[id])));
  }
  function checkBill(b:Bill,o:Orders,departing:boolean){
    const clock=monthClock(b.from);
    const {crew,...prices}=rates(t,o,departing);
    check(clock.dayOfMonth===1&&sound(b.opening)&&(crew.length===0||crew.length===2));
    check(Object.entries(prices).every(([key,n])=>b[key as keyof typeof prices]===n));
    check(b.opening.gold+b.advance>=b.wages&&b.rations<=b.opening.food);
    check(Array.isArray(b.events)&&b.events.every(e=>turnMinute(clock,e.day)!==undefined&&typeof e.text==="string"));
    return crew;
  }
  checkOrders(orders);
  const clock=monthClock(t.day);
  check(typeof showReport==="boolean"&&Array.isArray(reports)&&reports.length===Math.min(clock.monthIndex,12));
  check((!showReport||reports.length>0)&&(p!==undefined?!!p&&!showReport:clock.dayOfMonth===1));
  const last=reports[0];
  if(road!==undefined){
    const left=monthClock(road.left);
    const crew=ids.filter(id=>orders[id]==="escort");
    check(left.dayOfMonth===1&&crew.length===2&&Array.isArray(road.crew)&&road.crew.length===2&&
      crew.every((id,i)=>road.crew[i]===id)&&road.back===shiftMonth(left).through&&road.fee===terms.fee);
    check(road.left===clock.firstDay?!!p:last?.from===road.left&&last.rations===terms.rations&&
      crew.every(id=>last.orders[id]==="escort"));
  }
  check(!!last?.rations===(!!road&&road.left<clock.firstDay));
  if(p){
    const crew=checkBill(p,orders,road?.left===p.from);
    const {day,kind,variant,who}=p.incident;
    check(p.from===clock.firstDay&&day===t.day&&!!crew.length===!!road&&ids.includes(who)&&!crew.includes(who));
    check((kind==="personal"||kind==="raid"&&!Object.values(orders).includes("guard"))&&count(variant)&&variant<6);
    const a=p.answer,story=scene(g);
    const entry=t.records[who]?.diary?.[0];
    // A missing answer must not reopen a decision already recorded, even
    // when it cost nothing (refused leave or raiders finding empty stores).
    const outcomes=[story.accepted,story.declined];
    const recorded=entry?.day===day&&outcomes.includes(entry.words);
    const logged=p.events.some(e=>e.day===day&&outcomes.some(line=>e.text===story.hero.name+" · "+line));
    check(recorded===(a!==undefined)&&logged===(a!==undefined));
    if(a!==undefined){
      check(entry?.words===a.words&&p.events.at(-1)?.day===day);
      check(typeof a.accepted==="boolean"&&a.words===(a.accepted?story.accepted:story.declined));
      check(a.cover===(kind==="personal"&&a.accepted?terms.cover:0)&&
        a.brace===(kind==="raid"&&a.accepted?terms.brace:0)&&
        a.lost===(kind==="raid"&&!a.accepted?Math.min(terms.loss,p.opening.food-p.rations):0));
      check(Number.isInteger(a.morale)&&(kind==="personal"?(a.accepted?a.morale>=0&&a.morale<=4:a.morale<=0):a.morale===0));
      check(p.events.at(-1)?.text===story.hero.name+" · "+a.words);
    }
    check(t.gold>=p.wages&&equal(stocks(t),{gold:p.opening.gold+p.advance-(a?.cover??0),
      food:p.opening.food-p.rations-(a?.lost??0),timber:p.opening.timber-(a?.brace??0)}));
  }
  let closing=p?.opening??stocks(t);
  for(const [i,r] of reports.entries()){
    checkOrders(r.orders);
    const crew=checkBill(r,r.orders,!!r.rations);
    const month=shiftMonth(clock,-1-i);
    check(r.from===month.from&&r.through===month.through&&equal(closing,r.closing));
    check([r.cover,r.brace,r.lost,r.shares].every(count)&&r.shares<=r.fee&&
      r.fee===(crew.length&&!r.rations?terms.fee:0));
    check(equal(closing,{gold:r.opening.gold+r.advance+r.balance+r.fee-r.shares-r.cover-r.wages,
      food:r.opening.food+r.harvest-r.rations-r.lost,timber:r.opening.timber+r.wood-r.brace}));
    closing=r.opening;
  }
}
