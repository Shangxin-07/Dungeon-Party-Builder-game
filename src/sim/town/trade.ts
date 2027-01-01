import type {Index} from "../library";
import {freightPressure,type Sector} from "./demand";
import {receiveFood} from "./districts";
import {addMaterials,book,edit,news} from "./internal";
import {TownError,type TownState} from "./state";
import {tradeQuote,type TradeQuote} from "./tradeRoute";

type Delivery={day:number;stored:number;overflow:number;change:number};
type MissedShift={day:number;home:string;worker:string;job:string;fee:number};
type Answer="split"|"insist";
type Dispute={
  due:number;release:number;change:number;answer?:Answer;answered?:number;
  missed:number;lost:number;shifts:MissedShift[];
};
export type Agreement={quote:TradeQuote;deliveries:Delivery[];dispute?:Dispute};
export type Trade={active?:Agreement;history:Agreement[]};
export const splitCost=6;
export const historyLimit=4;

export function tradeBlock(t:TownState,q:TradeQuote){
  if(t.camp||t.closed||!t.afterStone?.finish)return "Finish the chapter to open village trade.";
  if(t.trade?.active)return "The current agreement still has a wagon on the road.";
  if(q.signed!==t.day)return "Review today’s terms.";
  if(q.covered&&!q.wagons.some(w=>w.issue))return "This route needs no cover.";
  if(t.gold<q.cost)return "Need "+(q.cost-t.gold)+" more gold.";
}

export function sameQuote(a:TradeQuote,b:TradeQuote){
  return a.id===b.id&&a.signed===b.signed&&a.village===b.village&&a.contact===b.contact&&
    a.goods===b.goods&&a.sector===b.sector&&a.influence===b.influence&&a.covered===b.covered&&a.cost===b.cost&&
    Array.isArray(a.wagons)&&a.wagons.length===2&&b.wagons.every((w,i)=>{
      const v=a.wagons[i];
      return v&&v.left===w.left&&v.due===w.due&&v.amount===w.amount&&v.route===w.route&&v.issue===w.issue;
    });
}

export function signTrade(ix:Index,town:TownState,quote:TradeQuote){
  const q=tradeQuote(ix,town,quote.id,quote.covered);
  if(!sameQuote(quote,q))throw new TownError("The caravan quote changed. Review the agreement.");
  const why=tradeBlock(town,q);
  if(why)throw new TownError(why);
  const t=edit(town);
  book(t,"trade",-q.cost,"trade");
  (t.trade??={history:[]}).active={quote:q,deliveries:[]};
  news(t,q.contact+" of "+q.village+" confirmed two wagons for "+q.cost+" gold. Due days "+
    q.wagons[0].due+" and "+q.wagons[1].due+".","story");
  return t;
}

export function shortage(t:TownState){
  const agreement=t.trade?.active;
  const dispute=agreement?.dispute;
  const wagon=agreement?.quote.wagons[agreement.deliveries.length];
  if(agreement&&dispute&&wagon&&wagon.due===dispute.due&&t.day>=dispute.due&&t.day<dispute.release)
    return {agreement,dispute,wagon};
}

export function workHold(t:TownState,sector:Sector){
  const hold=shortage(t);
  return hold?.agreement.quote.sector===sector?hold:undefined;
}

export function recordMiss(d:Dispute,shift:MissedShift){
  if(d.shifts.some(s=>s.home===shift.home&&s.day===shift.day))return;
  d.shifts.push(shift);
  d.missed++;
  d.lost+=shift.fee;
}

export const releaseDay=(due:number,answer?:Answer,answered=due)=>
  answer==="split"?answered+1:answer==="insist"?answered+2:due+3;

export function answerDay(t:TownState,answer:Answer){
  const d=shortage(t)?.dispute;
  if(!d||d.answer||t.closed||(answer!=="split"&&answer!=="insist"))return;
  const arrival=releaseDay(d.due,answer,t.day);
  return arrival<d.release?arrival:undefined;
}

export function answerTrade(town:TownState,answer:Answer){
  const release=answerDay(town,answer);
  if(!release)throw new TownError("No open carrier dispute can be brought forward.");
  const t=edit(town);
  const {agreement,dispute}=shortage(t)!;
  if(answer==="split"){
    if(t.gold<splitCost)throw new TownError("Not enough gold for the carrier.");
    book(t,"trade",-splitCost,"trade");
  }
  Object.assign(dispute,{release,answer,answered:t.day});
  news(t,agreement.quote.village+" · "+(answer==="split"?"You paid "+splitCost+" gold towards the claim.":
    "You held the carrier to the agreed fee.")+" Delivery on day "+release+".","story");
  return t;
}

// Both the spending forecast and the live town call this after repricing.
// A late wagon is still prepaid. No charge, cancellation or repeated stock
// grant on the mornings between the original due date and delivery.
export function tradeMorning(ix:Index,t:TownState){
  const trade=t.trade,active=trade?.active;
  if(!trade||!active)return;
  const {quote:q,deliveries,dispute}=active;
  const w=q.wagons[deliveries.length]!;
  if(t.day<w.due)return;
  const late=w.issue&&!q.covered;
  if(late&&!dispute){
    const change=freightPressure(t,q.sector,4);
    const release=releaseDay(w.due);
    active.dispute={due:w.due,release,change,missed:0,lost:0,shifts:[]};
    news(t,q.village+" · "+w.issue+" "+q.sector+" shifts paused until day "+release+
      ". Review the claim in Market → Trade agreements.","bad");
    return;
  }
  if(late&&t.day<dispute!.release)return;
  const change=freightPressure(t,q.sector,late?-4:-2);
  let stored=w.amount;
  if(q.goods==="food"){
    const before=t.folk.food;
    receiveFood(ix,t,w.amount,"bought");
    stored=t.folk.food-before;
  }else addMaterials(t,{[q.goods]:stored});
  const overflow=w.amount-stored;
  deliveries.push({day:t.day,stored,overflow,change});
  const goods=q.goods==="food"?"food":ix.item(q.goods).name.toLowerCase();
  news(t,q.village+" · Wagon "+deliveries.length+" of 2 delivered "+w.amount+" "+goods+"."+
    (overflow?" Stores full. "+overflow+" food lost.":"")+(late?" "+q.sector+" shifts can resume.":""),"good");
  if(deliveries.length===2){
    trade.history.unshift(active);
    trade.history.length=Math.min(trade.history.length,historyLimit);
    delete trade.active;
  }
}
