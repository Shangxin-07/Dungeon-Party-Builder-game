import {townReserve} from "./reserves";
import type {Index} from "../library";
import type {TownState} from "./state";
import {awaySet} from "./read";
import {useMaterials} from "./internal";
import {cantQueue,hands,workshopIds} from "./workshops";

export type Production=Record<string,{recipe:string;target:number}>;
export const maxStockTarget=99;

// Forging a seal commits shards and a story choice. Always leave it manual.
export function stockRecipes(ix:Index,id:string){
  return ix.lib.recipes.filter(r=>r.workshop===id&&!ix.item(r.makes).tags.includes("seal-stone"));
}

export function validProduction(ix:Index,orders:Production){
  return Object.entries(orders).every(([id,o])=>o&&Number.isInteger(o.target)&&o.target>0&&o.target<=maxStockTarget&&
    stockRecipes(ix,id).some(r=>r.id===o.recipe));
}

export function incoming(ix:Index,t:TownState,item:string){
  let count=0;
  for(const w of Object.values(t.workshops))for(const job of w.queue){
    const r=ix.recipe(job.recipe);
    if(!job.forJob&&r.makes===item)count+=r.count??1;
  }
  return count;
}

// Quote one batch per idle workshop in the displayed order, reserving shared
// inputs on a scratch copy. Queued goods are never usable as ingredients.
export function productionPlan(ix:Index,t:TownState,orders:Production,left:number,stop?:string){
  const stock={...t,materials:{...t.materials}};
  const reserve=townReserve(ix,t);
  const away=awaySet(t);
  return workshopIds(ix).flatMap(id=>{
    const o=orders[id];
    if(!o)return [];
    const r=stockRecipes(ix,id).find(r=>r.id===o.recipe);
    if(!r)return [];
    const have=ix.item(r.makes).slot==="material"?t.materials[r.makes]??0:t.stash.filter(i=>i===r.makes).length;
    const queued=incoming(ix,t,r.makes);
    const price=r.gold??0;
    const reason=have>=o.target?"Target met":have+queued>=o.target?"Covered by queued work":
      stop??(t.workshops[id]?.queue.length?"Waiting for the queue to clear":undefined)??
      cantQueue(ix,stock,id,r.id)??(Object.entries(r.materials??{}).some(([k,n])=>(stock.materials[k]??0)-n<(reserve[k]??0))?"Protected supplies":undefined)??(!hands(ix,t,id,away).length?"Needs a worker":
      price>left?"Outside the remaining budget":undefined);
    if(!reason){
      useMaterials(stock,r.materials);
      left-=price;
    }
    const stalled=!!reason&&have+queued<o.target&&!t.workshops[id]?.queue.length;
    return [{id,r,have,queued,price,reason,stalled}];
  });
}
