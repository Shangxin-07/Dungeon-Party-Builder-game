import type { Index } from "../library";
import type { TownState } from "./state";
import { freightQuote, nextLoad, storeStatus } from "./freight";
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
export function freightBatches(ix:Index,t:TownState) {
  const remaining=t.foothold?.delivery?.remaining;
  if(!remaining)return [];
  const held=townReserve(ix,t);
  const away=awaySet(t);
  return ["planks","iron-bands"].flatMap(id=>{
    if(!remaining[id])return [];
    const recipe=ix.recipe(id), shop=recipe.workshop, yieldCount=recipe.count??1;
    const reserve=held[id]??0, stock=t.materials[id]??0, cargo=remaining[id]!;
    const gap=cargo+reserve-stock;
    if(gap<=0)return [];
    const queued=(t.workshops[shop]?.queue??[]).filter(j=>!j.forJob&&j.recipe===id).length*yieldCount;
    const jobs=Math.ceil(Math.max(0,gap-queued)/yieldCount);
    const count=Math.min(jobs,batchLimit(ix,t,shop,id));
    const cost=Object.fromEntries(Object.entries(recipe.materials).map(([item,n])=>[item,n*count]));
    return [{id,shop,gap,cargo,reserve,stock,queued,count,cost,output:count*yieldCount,open:benches(ix,t,shop)>0,
      blocked:jobs?cantQueue(ix,t,shop,id):undefined,
      staffed:hands(ix,t,shop,away).length>0}];
  });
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
