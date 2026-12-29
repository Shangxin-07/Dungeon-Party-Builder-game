import {availableSupply,shift} from "./stationDuties";
import type { MaterialCost } from "../../content/types";
import type { Hero } from "../hero";
import type { Index } from "../library";
import { footholdRules, footholdStatus } from "./foothold";
import { repairPlan, repairPrice } from "./forge";
import { edit } from "./internal";
import { healingBonus, healingNights, maxHp, standing } from "./read";
import { restDays, treatments, fatigueRelief } from "./recovery";
import { TownError, type TownState } from "./state";

export const facilities=["barracks","infirmary","workshop"] as const;
export type Facility=typeof facilities[number];
export type ServiceRecord={
  enabled:boolean;
  uses:number;
  saved?:number;
  today?:number;
  short?:number;
  busy?:number;
  last?:{day:number; crew:string; detail:string};
};
interface Project {
  name:string;
  gold:number;
  days:number;
  materials:MaterialCost;
  supply:string;
  benefit:string;
}

export const projects:Record<Facility,Project>={
  barracks:{name:"Barracks",gold:1800,days:5,materials:{planks:10,"iron-bands":2},
    supply:"planks",benefit:"Reduce fatigue by 10 for each returning crew member who would save a night of rest."},
  infirmary:{name:"Infirmary",gold:2200,days:6,materials:{planks:8,"iron-bands":2,"deep-silver":2},
    supply:"glowcap",benefit:"Treat the longest injury. With a worker, treat up to three patients and save up to two nights each. Leave the final night to town. If injuries need no treatment, restore full health to returning patients at 80% HP or less."},
  workshop:{name:"Workshop",gold:2600,days:7,materials:{planks:8,"iron-bands":6,"deep-silver":1},
    supply:"iron-bands",benefit:"Fully repair up to two equipped pieces with the most wear (4 wear when staffed, otherwise 6, before automatic surface repairs)."},
};

export function unitName(ix:Index,id:Facility){
  return id==="workshop"?"one set of iron bands":id==="barracks"?"one plank":"one "+ix.item(projects[id].supply).name.toLowerCase();
}

export function surfaceAlternative(t:TownState,id:Facility){
  const building={barracks:"tavern",infirmary:"temple",workshop:"blacksmith"}[id];
  const level=t.buildings[building]??0;
  const status=standing(t,building)?"level "+level:level?"damaged":"unbuilt";
  switch(id){
    case "barracks":return `Tavern (${status}) · ${treatments.inn.price} gold for private rooms, −${fatigueRelief("inn",Math.max(1,level))} fatigue for all tired guests at home.`;
    case "infirmary":return `Temple (${status}) · ${treatments.prayer.price} gold for full HP and −${treatments.prayer.days} days of injury severity for one patient.`;
    case "workshop":return `Blacksmith (${status}) · ${repairPrice(t,1)} gold per point of wear. Choose individual items or repair in bulk.`;
  }
}

export function setStationService(town:TownState,id:Facility,enabled:boolean){
  if(town.closed||!facilities.includes(id)||!town.foothold?.facilities?.[id])
    throw new TownError("Build this facility first.");
  const t=edit(town);
  t.foothold!.facilities![id]!.enabled=enabled;
  return t;
}

export function serviceLimit(t:TownState){
  return (t.foothold?.storeLevel??0)>=2?2:1;
}

export function keepSupplies(town:TownState,keep:boolean){
  if(!town.foothold||town.closed)throw new TownError("Open a foothold first.");
  const t=edit(town);
  t.foothold!.keepLast=keep;
  return t;
}

export function dailyLimit(t:TownState,id:Facility){
  return serviceLimit(t)+Number(shift(t,id).onDuty);
}

function usedToday(t:TownState,service:ServiceRecord){
  return service.last?.day===t.day ? service.today??1 : 0;
}

function specialistCover(t:TownState,id:Facility,service:ServiceRecord){
  const staff=shift(t,id);
  return usedToday(t,service)===serviceLimit(t) && staff.onDuty && staff.expert;
}

export function availability(t:TownState,id:Facility){
  const facility=t.foothold?.facilities?.[id];
  if(!facility?.enabled)return "Off";
  if(usedToday(t,facility)>=dailyLimit(t,id))return "Used today";
  const supply=projects[id].supply;
  if(!availableSupply(t,supply)&&!specialistCover(t,id,facility))
    return t.foothold?.stock?.[supply]?"Last unit reserved":"Out of supplies";
  return "Ready";
}

// Apply only to live roster copies after trip wear, before the town repair orders run.
export function stationCare(ix:Index,t:TownState,crew:string,depth:number,people:Hero[]){
  const notes:string[]=[];
  const station=t.foothold;
  if(!station?.facilities||depth<=footholdRules.floor||!footholdStatus(ix,t).active)return notes;
  const home=people.filter(h=>h.condition!=="dead");
  // Treat injuries before checking whether a bunk actually saves a night.
  for(const id of ["infirmary","barracks","workshop"] as const){
    const service=station.facilities[id];
    if(!service?.enabled)continue;
    const reason=availability(t,id);
    const ready=reason==="Ready";
    const project=projects[id];
    let detail="";
    if(id==="infirmary"){
      const staffed=shift(t,id).onDuty;
      const patients=home.flatMap(h=>{
        const injury=[...h.injuries].sort((a,b)=>b.days-a.days)[0];
        return injury?[{h,injury,nights:healingNights(ix,t,injury.days)}]:[];
      }).filter(p=>p.nights>1).sort((a,b)=>b.nights-a.nights).slice(0,staffed?3:1);
      if(!patients.length){
        const hurt=home.filter(h=>h.hp>0&&h.hp<=maxHp(ix,h)*0.8)
          .sort((a,b)=>a.hp/maxHp(ix,a)-b.hp/maxHp(ix,b)).slice(0,staffed?3:1);
        if(!hurt.length)continue;
        detail=hurt.map(h=>{
          const before=h.hp,full=maxHp(ix,h);
          if(ready)h.hp=full;
          return h.name+" · "+before+" → "+full+" HP";
        }).join(", ");
      }else detail=patients.map(({h,injury,nights})=>{
        const saved=Math.min(nights-1,staffed?2:1);
        if(ready)injury.days-=saved*(1+healingBonus(ix,t));
        return h.name+" · "+ix.injury(injury.id).name+" · "+nights+" → "+(nights-saved)+" nights of healing";
      }).join(", ");
    }else if(id==="barracks"){
      const guests:string[]=[];
      for(const h of home){
        const fatigue=Math.max(0,h.fatigue-10);
        const before=restDays(ix,h,t);
        const after=restDays(ix,{...h,fatigue},t);
        if(after>=before)continue;
        if(ready)h.fatigue=fatigue;
        guests.push(h.name+" "+before+" → "+after);
      }
      if(!guests.length)continue;
      detail="Rest nights · "+guests.join(", ")+" · −10 fatigue each";
    }else{
      const parts=repairPlan(ix,t,"all").pieces.filter(p=>p.wear>=(shift(t,id).onDuty?4:6)).filter(p=>home.some(h=>h.id===p.owner)).slice(0,2);
      if(!parts.length)continue;
      detail=parts.map(p=>{
        const h=home.find(h=>h.id===p.owner)!;
        if(ready)h.equipment[p.slot]=p.result;
        return h.name+" · "+ix.item(p.result).name+" · "+p.wear+" wear repaired";
      }).join(", ")+" · Blacksmith price "+parts.reduce((sum,p)=>sum+p.price,0)+" gold";
    }
    if(!ready){
      if(reason==="Used today")service.busy=(service.busy??0)+1;
      else service.short=(service.short??0)+1;
      notes.push(project.name+" unavailable · "+reason);
      continue;
    }
    const saved=specialistCover(t,id,service);
    if(saved)service.saved=(service.saved??0)+1;
    else station.stock![project.supply]! -= 1;
    detail+=" · "+(saved?shift(t,id).worker!.hero.name+" saved ":"used ")+unitName(ix,id);
    service.uses++;
    service.today=usedToday(t,service)+1;
    service.last={day:t.day,crew,detail};
    notes.push(project.name+" · "+detail);
  }
  return notes;
}
