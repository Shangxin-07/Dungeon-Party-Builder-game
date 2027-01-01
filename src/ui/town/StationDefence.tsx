import {stationRoute} from "../../sim/town/stationDuties";
import type {TownState} from "../../sim/town";
import {hireRelief,reliefPrice,stationPlan,stationOrder,type StationOrder} from "../../sim/town/stationRaid";
import {ix} from "../game";
import {showFold} from "../Fold";
import {askConfirm} from "../Confirm";
import type {Act} from "./shared";

export function StationDefence({town,act}:{town:TownState;act:Act}){
  const f=town.foothold!;
  const open=stationRoute(ix,town).active;
  const {raid,watch,militia,relief,attack,defence,names,blocked,needed}=stationPlan(ix,town);
  function button(id:StationOrder,label:string){
    const why=blocked[id];
    return <div><button className="btn" disabled={!!why||!!town.closed} onClick={async()=>{
      if(id==="evacuate"&&!await askConfirm({message:"Evacuate the Old Delve?",
        notes:[names.join(", ")||"The station crew will withdraw.",
          "Watch, services, mail and freight stop. Supplies and homes stay below. Return once the route is safe."],ok:"Evacuate"}))return;
      act(t=>t===town?stationOrder(ix,t,id):t);
    }}>{label}</button>{why&&<p className="small">{why}</p>}</div>;
  }
  if(town.dungeon.hearts.emberstone?.way?.id==="mended"&&!f.cut&&!f.evacuated&&!raid)return null;
  return <details className="landing-defence" open={!!(raid||f.cut||f.evacuated)}>
    <summary>Landing defence · {f.cut?"Supply line cut":raid?"Raid on night "+raid.due:f.evacuated?"Evacuated":defence+" defence"}</summary>
    {raid&&<><p className={attack>defence?"warn":"good"}>Floor {raid.floor} · {attack} attack against {defence} defence on night {raid.due}</p>
      {attack&&attack<=defence?<p>The landing holds with current preparations.</p>:attack?<p>Defeat {needed} more on floor {raid.floor} within the patrol window before the attack{raid.floor===6?" or shut gateway 5":""}. A breach stops supplies and strands residents.</p>:<p>The approach is clear. The band will scatter if it stays clear tonight.</p>}
      {raid.braced?<p>Braced · +3 defence for this attack</p>:button("brace","Brace landing · 2 planks below · +3 defence")}</>}
    {f.reliefUntil&&f.reliefUntil>=town.day?<p>Relief watch through night {f.reliefUntil}.</p>:
      !!f.storeLevel&&!f.cut&&!f.evacuated&&!f.paused&&<button className="btn" disabled={town.gold<reliefPrice||!!town.closed||!open} onClick={async()=>{
        if(await askConfirm({message:"Hire a relief watch for 14 nights?",notes:["+3 landing defence through night "+(town.day+13),reliefPrice+" gold · "+(town.gold-reliefPrice)+" left. No automatic renewal."],ok:"Hire watch"}))
          act(t=>t===town?hireRelief(ix,t):t);
      }}>Hire relief watch · +3 defence · {reliefPrice} gold</button>}
    {f.cut?<><p>{names.length?names.join(", ")+(names.length===1?" needs":" need")+" an escort. ":""}Complete a trip to floor 5 or deeper to restore the line{names.length?" and bring them to town":""}. Retreats don’t count. Freight waits safely.</p>
      <button className="btn" onClick={()=>showFold("party","party-heading")}>Prepare expedition</button>
      {!names.length&&button("repair","Repair from town · 2 planks and 1 set of iron bands")}</>:
      <><p className="small">Landing 2 · store +{f.storeLevel??0} · watch +{watch} · barracks +{militia} · relief +{relief}. A staffed watch gains 2 with open barracks. Holding with a watch keeps the landing clear for 28 nights. Raiders can gather after eight nights without a patrol on floor 5 or through an open or broken gateway from floor 6.</p>
      {f.evacuated?button("return","Return to the foothold"):button("evacuate","Evacuate to town")}</>}
    {f.incident&&<p>Day {f.incident.day} · {f.incident.text}</p>}
  </details>;
}
