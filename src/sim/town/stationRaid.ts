import {patrolNeeded,spawnRate} from "../dungeon";
import {neglect} from "../pressure";
import type {Index} from "../library";
import {book,edit,news,useMaterials} from "./internal";
import {availableSupply,shift,stationRoute} from "./stationDuties";
import {message} from "./stationLinks";
import {TownError,type TownState} from "./state";

export type StationRaid={floor:number;due:number;strength:number;braced?:boolean};
export type StationOrder="brace"|"evacuate"|"repair"|"return";

// The floor 5 landing is below the surface seals. Only the lower approach
// crosses gateway 5. Never use the surface war band's path or charge.
function strength(ix:Index,t:TownState,floor:number){
  const d=t.dungeon,gate=d.stones[5],f=d.floors[floor-1];
  if(!f||!spawnRate(ix,d)||f.population<4||neglect(d,floor-1)<8)return 0;
  if(floor===6&&(d.seals?.[5]||(gate&&!gate.damaged&&gate.setting!=="open")))return 0;
  const late=Math.min(4,Math.max(0,Math.floor((t.day-300)/50)));
  return Math.min(8+late*2,3+Math.floor(f.population/4)+(floor===6?1:0)+late);
}

export function stationPlan(ix:Index,t:TownState){
  const f=t.foothold,raid=f?.raid;
  const route=stationRoute(ix,t);
  const guard=shift(t,"watch",raid?.due??t.day);
  // Local guard duty requires no surface connection or extra plank.
  const watch=guard.onDuty&&!f?.paused?(guard.expert?3:2):0;
  const relief=(f?.reliefUntil??0)>=(raid?.due??t.day)?3:0;
  const militia=watch&&f?.facilities?.barracks?.enabled?2:0;
  const defence=2+militia+relief+(f?.storeLevel??0)+watch+(raid?.braced?3:0);
  const attack=raid?Math.min(raid.strength,strength(ix,t,raid.floor)):0;
  const residents=Object.values(f?.homes??{}).filter(h=>f?.stranded
    ?f.stranded.includes(h.resident.hero.id):!f?.evacuated&&h.life?.visitDay!==t.day);
  const names=residents.map(h=>h.resident.hero.name);
  const blocked:Record<StationOrder,string|undefined>={
    brace:!raid||raid.braced?"No unbraced raid.":f?.evacuated||f?.paused?"No crew on site.":
      availableSupply(t,"planks")<2?"Needs two spare planks below.":undefined,
    evacuate:f?.evacuated?"Already in town.":f?.cut?"A crew must escort the residents out.":undefined,
    repair:!f?.cut?"Line intact.":names.length?"Rescue the residents first.":
      (t.materials.planks??0)<2||!(t.materials["iron-bands"])?"Needs two planks and one set of iron bands in town.":undefined,
    return:!f?.evacuated?"Already below.":raid?"Wait for the raid to pass.":f.cut?"Repair the line first.":route.routeBlock
  };
  return {raid,watch,militia,relief,defence,attack,names,residents,blocked,needed:raid?patrolNeeded(t.dungeon,raid.floor):0};
}

function report(t:TownState,text:string,bad=false){
  const f=t.foothold!;
  f.incident={day:t.day,text};
  message(t,text);
  news(t,"Old Delve · "+text,bad?"bad":"good");
}

function evacuate(t:TownState){
  const f=t.foothold!;
  f.evacuated=true;
  for(const h of Object.values(f.homes??{})){
    if(!h.life)continue;
    h.life.isolated=0;
    h.life.lastContact=t.day;
    delete h.life.replyIn;
  }
}

export const reliefPrice=650;
export function hireRelief(ix:Index,town:TownState){
  if(town.closed||town.camp||!stationRoute(ix,town).active||!town.foothold?.storeLevel||town.gold<reliefPrice||
    (town.foothold.reliefUntil??0)>=town.day)throw new TownError("Requires an open dry store and an unfilled guard contract.");
  const t=edit(town);
  book(t,"passage",-reliefPrice);
  t.foothold!.reliefUntil=t.day+13;
  message(t,"Relief watch hired through night "+t.foothold!.reliefUntil+".");
  return t;
}

export function stationOrder(ix:Index,town:TownState,order:StationOrder){
  const t=edit(town),f=t.foothold;
  if(!f||t.closed||t.camp)throw new TownError("Needs an active guild and foothold.");
  const {blocked,names}=stationPlan(ix,t);
  if(blocked[order])throw new TownError(blocked[order]!);
  switch(order){
    case "brace":
      f.stock!.planks!-=2;
      f.raid!.braced=true;
      break;
    case "evacuate":
      evacuate(t);
      report(t,(names.join(", ")||"The station crew")+" safe in town. Homes and cargo stay below.");
      break;
    case "repair":
      useMaterials(t,{planks:2,"iron-bands":1});
      delete f.cut;
      report(t,"Supply line rebuilt from town.");
      break;
    case "return":
      delete f.evacuated;
      report(t,"The station crew returned to the Old Delve.");
      break;
  }
  return t;
}

// Resolve before dungeon growth so the last preview holds unless a patrol lands.
export function stationNight(ix:Index,t:TownState){
  const f=t.foothold;
  if(!f||f.cut)return;
  if(!f.raid){
    if(f.evacuated||f.paused||t.day<(f.nextRaid??f.founded+3))return;
    const a=strength(ix,t,5),b=strength(ix,t,6);
    if(!a&&!b)return;
    f.raid={floor:b>a?6:5,due:t.day+3,strength:Math.max(a,b)};
    report(t,"Floor "+f.raid.floor+" threatens the supply line on night "+f.raid.due+". Patrol, brace or evacuate in Pit → Foothold.",true);
    return;
  }
  const {attack,defence,names,residents,watch}=stationPlan(ix,t);
  if(attack&&t.day<f.raid.due)return;
  f.nextRaid=t.day+(watch&&attack<=defence?28:14);
  delete f.raid;
  if(!attack)return report(t,"The raiders scattered. The supply line is safe.");
  const score=attack+" attack against "+defence+" defence. ";
  if(attack<=defence)return report(t,score+"The landing held.");
  f.cut=true;
  if(names.length)f.stranded=residents.map(h=>h.resident.hero.id);
  if(!names.length&&Object.keys(f.homes??{}).length)evacuate(t);
  report(t,score+"Supply line cut. "+(names.length?names.join(", ")+" stranded. Complete a floor 5 expedition to bring them home.":"Repair in Pit → Foothold."),true);
}

export function escortHome(t:TownState,crew:string,depth:number){
  const f=t.foothold;
  if(!f?.cut||depth<5)return;
  const names=Object.values(f.homes??{}).filter(h=>f.stranded?.includes(h.resident.hero.id))
    .map(h=>h.resident.hero.name);
  delete f.stranded;
  delete f.cut;
  if(!f.evacuated&&names.length){
    evacuate(t);
    report(t,crew+" brought "+names.join(", ")+" safely to town and restored the supply line.");
  }else report(t,crew+" restored the supply line.");
}
