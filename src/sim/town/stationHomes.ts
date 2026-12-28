import {startStationLife} from "./stationLife";
import type {Index} from "../library";
import {book,edit,news} from "./internal";
import {removeResident} from "./residents";
import {message} from "./stationLinks";
import {availableSupply,duties,dutyBuilt,shift,stationRoute,type Duty} from "./stationDuties";
import {TownError,type TownState} from "./state";

export const thresholds=[120,200,300];
export const homeCost=650;
export const homeCount=(t:TownState)=>Object.keys(t.foothold?.homes??{}).length;
export const homeLimit=(t:TownState)=>1+thresholds.filter(n=>t.renown>=n).length;

export function homeOffer(ix:Index,t:TownState,id:Duty){
  const f=t.foothold;
  const {worker,expert}=shift(t,id);
  const remaining=(expert?1:3)-(worker?.serviceShifts?.["station:"+id]??0);
  const blocked=!worker||!dutyBuilt(t,id)||f?.homes?.[id]?"Needs a visiting worker.":
    !stationRoute(ix,t).active?"Reopen the foothold.":
    remaining>0?remaining+" more active "+(remaining===1?"shift":"shifts")+" before volunteering.":
    !f?.signal?"Build the signal line first.":
    !f.facilities?.barracks?"Build the barracks first.":
    homeCount(t)>=homeLimit(t)?"Next home at "+thresholds[homeCount(t)-1]+" renown.":
    availableSupply(t,"planks")<4||availableSupply(t,"glowcap")<2?"Needs 4 spare planks and 2 spare glowcaps below.":
    t.gold<homeCost?"Short of "+(homeCost-t.gold)+" gold.":undefined;
  const reason={
    watch:"I know those steps by the sound of them now. I’d like my own key.",
    barracks:"I want to be there when the last crew gets in, even if it’s after midnight.",
    infirmary:"I promised the next one waking up here would see a familiar face.",
    workshop:"I’ve found a corner for my tools. There’s room for a bed beside them."
  }[id];
  return {worker,remaining,blocked,reason};
}

export function settleBelow(ix:Index,town:TownState,id:Duty,who:string){
  const t=edit(town);
  const {worker,blocked,reason}=homeOffer(ix,t,id);
  if(blocked||!worker||worker.hero.id!==who)throw new TownError(blocked??"Review the current volunteer.");
  const f=t.foothold!;
  book(t,"built",-homeCost);
  f.stock!.planks! -=4;
  f.stock!.glowcap! -=2;
  removeResident(t,worker);
  delete worker.bed;
  delete worker.neighbour;
  delete worker.shared;
  delete worker.rivalry;
  (f.homes??={})[id]={resident:worker,day:t.day};
  startStationLife(t,f.homes[id]!);
  const line=worker.hero.name+" made a home by the "+duties[id].name.toLowerCase()+" on floor 5. “"+reason+"”";
  message(t,line);
  news(t,line,"story");
  return t;
}
