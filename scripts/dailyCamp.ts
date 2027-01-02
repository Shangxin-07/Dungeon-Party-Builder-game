// The M14 opening comparison and M15 daily control use the same mining orders.
import {assignPost,materialsShort,nextLevel,trade,underConstruction,upgrade,type TownState} from "../src/sim/town";
import {ix} from "../src/ui/game";

export function buildCamp(t:TownState,actions?:string[]){
  if(t.day===1){
    for(const [i,h] of t.roster.entries())t=assignPost(ix,t,h.id,i<2?"salvage":"seam");
    actions?.push("staff posts");
  }
  for(const id of ["palisade","guild-hall"]){
    if(t.buildings[id]||underConstruction(t,id))continue;
    const plan=nextLevel(ix,t,id)!;
    while(materialsShort(ix,t,plan.materials)&&(t.materials["iron-ore"]??0)>=2){
      t=trade(ix,t,0);
      actions?.push("trade");
    }
    if(t.gold>=plan.cost&&!materialsShort(ix,t,plan.materials)){
      t=upgrade(ix,t,id);
      actions?.push(id);
    }
  }
  return t;
}
