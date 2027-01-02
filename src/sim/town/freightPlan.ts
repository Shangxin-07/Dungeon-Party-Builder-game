import type { Index } from "../library";
import { TownError, type TownState } from "./state";
import { freightQuote, nextLoad, storeStatus } from "./freight";
import { setOrders } from "./delegation";
import { incoming, maxStockTarget } from "./production";
import { townReserve } from "./reserves";
import { awaySet } from "./read";
import { batchLimit, benches, cantQueue, hands, workshopDay, workingHands } from "./workshops";

export const stalledDays = 7;
export function waitingDays(t:TownState) {
  const f=t.foothold;
  return f?.delivery && !f.shipment ? Math.max(0,t.day-(f.delivery.waitingSince??t.day)) : 0;
}

// Restore the protected stock first. A component earmarked for another order
// won't reach the town store, so it cannot satisfy a freight shortfall.
export function freightBatches(ix:Index,t:TownState,remaining=t.foothold?.delivery?.remaining,production=t.delegation?.production) {
  if(!remaining)return [];
  const held=townReserve(ix,t);
  const away=awaySet(t);
  return ["planks","iron-bands"].flatMap(id=>{
    if(!remaining[id])return [];
    const recipe=ix.recipe(id), shop=recipe.workshop, yieldCount=recipe.count??1;
    const reserve=held[id]??0, stock=t.materials[id]??0, cargo=remaining[id]!;
    const gap=cargo+reserve-stock;
    if(gap<=0)return [];
    const queued=incoming(ix,t,id);
    const jobs=Math.ceil(Math.max(0,gap-queued)/yieldCount);
    // The standing target is total stock, including protected goods. A job
    // already in the queue can cover this shipment even with a low target.
    const rule=production?.[shop], target=reserve+cargo;
    const standing=rule?.recipe===id?rule.target:undefined;
    const conflict=jobs>0&&standing!==undefined&&standing<target
      ? {current:standing,target,adjustable:target<=maxStockTarget} : undefined;
    const count=Math.min(jobs,batchLimit(ix,t,shop,id));
    const cost=Object.fromEntries(Object.entries(recipe.materials).map(([item,n])=>[item,n*count]));
    return [{id,shop,gap,cargo,reserve,stock,queued,count,cost,standing,conflict,output:count*yieldCount,open:benches(ix,t,shop)>0,
      blocked:jobs?cantQueue(ix,t,shop,id):undefined,
      staffed:hands(ix,t,shop,away).length>0}];
  });
}

// Only raise an existing matching order. Preserve pauses, the player's
// automatic spending rules, other recipes and both supply reserves.
export function raiseFreightTarget(ix:Index,t:TownState,id:string){
  const batch=freightBatches(ix,t).find(b=>b.id===id);
  const orders=t.delegation;
  if(!orders||!batch?.conflict?.adjustable)throw new TownError("Review the current delivery and standing orders.");
  return setOrders(ix,t,{...orders,production:{
    ...orders.production,[batch.shop]:{recipe:id,target:batch.conflict.target},
  }});
}

// Workshop work precedes dispatch each morning. Only promise the next full
// load, assuming today's staffing and no competing withdrawals.
export function nextDeparture(ix:Index,t:TownState) {
  const order=t.foothold?.delivery;
  if(!order||t.foothold?.shipment)return;
  const {route,remaining}=order;
  const quote=freightQuote(ix,t,"down",route,remaining);
  const target=Math.min(quote.limit,Object.values(remaining).reduce((s,n)=>s+n,0));
  if(storeStatus(ix,t).free<target)return;
  const preview={...t,economy:undefined,workshops:structuredClone(t.workshops),materials:{...t.materials},stash:[...t.stash]};
  const away=awaySet(t);
  for(let nights=0;nights<=365;nights++){
    const load=nextLoad(ix,preview,route,remaining);
    const q=freightQuote(ix,preview,"down",route,load);
    if(q.count>=target)return q.blocked?undefined:t.day+Math.max(1,nights);
    if(!Object.keys(preview.workshops).some(shop=>workingHands(ix,preview,shop,away).length))break;
    workshopDay(ix,preview,away);
  }
}
