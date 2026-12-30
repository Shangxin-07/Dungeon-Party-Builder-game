import type {Index} from "../library";
import {edit,news} from "./internal";
import {awaySet,retainer} from "./read";
import {upkeep} from "./services";
import {TownError,type TownState} from "./state";

// A standing town contract reimburses actual costs. It never scales with
// arrears, expedition shares, or the gold the player happens to have left.
export function charterQuote(ix:Index,t:TownState){
  const away=awaySet(t);
  let staff=0,wages=0;
  for(const h of t.roster){
    if(away.has(h.id)||h.porter||h.untrained||h.condition!=="ok")continue;
    staff++;
    wages+=Math.min(12,retainer(ix,h));
  }
  const facilities=Math.min(40,2*staff,upkeep(t));
  return {staff,wages,facilities,total:wages+facilities};
}

export function setCharter(town:TownState,enabled:boolean){
  if(!town.afterStone?.legacy||!town.afterStone.finish||town.closed)
    throw new TownError("Choose a legacy before taking the town contract.");
  const t=edit(town);
  t.afterStone!.charter=enabled;
  news(t,enabled?"The town has hired the guild for civic duty.":"Civic duty ends before tonight’s pay.","story");
  return t;
}
