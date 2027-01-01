import type {Index} from "../library";
import {sectors} from "./demand";
import {jobs} from "./localWork";
import type {TownState} from "./state";
import {historyLimit,releaseDay,sameQuote,type Agreement} from "./trade";
import {tradeQuote} from "./tradeRoute";

const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const words=(s:string)=>typeof s==="string"&&!!s.trim();

function validDispute(a:Agreement,t:TownState){
  const {day}=t;
  const {quote:q,dispute:d}=a;
  const claim=q.wagons.find(w=>w.issue);
  if(!claim||q.covered||claim.due>day)return d===undefined;
  if(!d||d.due!==claim.due||!count(d.change)||d.change>4)return false;
  if(d.answer===undefined){
    if(d.answered!==undefined)return false;
  }else if((d.answer!=="split"&&d.answer!=="insist")||d.answered===undefined||
    !count(d.answered)||d.answered<d.due||d.answered>day||d.release>=releaseDay(d.due))return false;
  if(d.release!==releaseDay(d.due,d.answer,d.answered)||!Array.isArray(d.shifts)||d.missed!==d.shifts.length)return false;
  const seen=new Set<string>();
  let lost=0;
  for(const s of d.shifts){
    if(!s||!count(s.day)||s.day<d.due||s.day>=d.release||s.day>=day||!words(s.home)||!words(s.worker)||
      !t.businesses?.some(b=>b.home===s.home)||
      !jobs.some(j=>j.name===s.job&&j.demand===q.sector)||!count(s.fee)||!s.fee)return false;
    const key=s.day+"/"+s.home;
    if(seen.has(key))return false;
    seen.add(key);
    lost+=s.fee;
  }
  return count(d.lost)&&d.lost===lost;
}

// Rebuild from the signing day, including seasonal route closures, the
// project dates known then and the local reference locked into the fee.
function validAgreement(ix:Index,t:TownState,a:Agreement,active:boolean){
  const q=a?.quote;
  if(!q||!count(q.signed)||q.signed<t.afterStone!.finish!||q.signed>t.day||
    !Array.isArray(a.deliveries)||a.deliveries.length>2||active!==(a.deliveries.length<2))return false;
  try{
    const original=tradeQuote(ix,{...t,day:q.signed},q.id,q.covered,q.influence);
    if(!sameQuote(q,original)||q.covered&&!q.wagons.some(w=>w.issue))return false;
  }catch{return false;}
  if(!validDispute(a,t))return false;
  for(const [i,w] of q.wagons.entries()){
    const delayed=w.due===a.dispute?.due;
    const day=delayed?a.dispute!.release:w.due;
    const receipt=a.deliveries[i];
    if(day>t.day){
      if(i<a.deliveries.length)return false;
    }else if(!receipt||receipt.day!==day||!count(receipt.stored)||!count(receipt.overflow)||
      receipt.stored+receipt.overflow!==w.amount||q.goods!=="food"&&receipt.overflow!==0||
      !Number.isInteger(receipt.change)||receipt.change>0||receipt.change<(delayed?-4:-2))return false;
  }
  return true;
}

export function validTrade(ix:Index,t:TownState){
  const trade=t.trade;
  if(trade===undefined)return sectors.every(key=>t.demand?.[key]?.freight===undefined);
  if(!trade||!t.afterStone?.finish||!Array.isArray(trade.history)||trade.history.length>historyLimit)return false;
  if(trade.active!==undefined&&!validAgreement(ix,t,trade.active,true))return false;
  let latest=trade.active?.quote.signed??t.day;
  for(const a of trade.history){
    if(!validAgreement(ix,t,a,false)||a.deliveries[1]!.day>latest)return false;
    latest=a.quote.signed;
  }
  // A second agreement can start on a delivery morning. The latest receipt
  // may already be in history even though its price change is still live.
  const records=[trade.active,trade.history[0]];
  const movement=records.find(a=>a?.dispute?.due===t.day||a?.deliveries.at(-1)?.day===t.day);
  const change=movement?.dispute?.due===t.day?movement.dispute.change:movement?.deliveries.at(-1)?.change;
  return sectors.every(key=>t.demand?.[key]?.freight===(key===movement?.quote.sector?change:undefined));
}
