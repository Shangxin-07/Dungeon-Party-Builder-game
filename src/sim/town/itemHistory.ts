import {beneficiary,estate,type Transfer} from "./wills";
import type {ItemDef} from "../../content/types";
import {note} from "../chronicle";
import {forgeable,gearId,stateFor,validInscription} from "../equipment";
import type {EquipSlot,Hero} from "../hero";
import type {Index} from "../library";
import {edit,hero,news} from "./internal";
import {TownError,type TownState} from "./state";

interface Bearer {
  id:string;
  name:string;
  first:number;
  trips:number;
  deepest:number;
  inheritedFrom?:string;
}
export interface ItemHistory {
  name:string;
  base:string;
  day:number;
  origin:string;
  // One entry per person, ordered by the most recent handover.
  bearers:Bearer[];
  transfers?:(Transfer&{inherited:boolean})[];
  recovered?:number;
  victory?:{day:number;foe:string;crew:string};
  end?:{day:number;action:"Sold"|"Salvaged"};
}

export function historyKey(item:ItemDef){
  if(item.gear?.inscription)return "named:"+item.gear.inscription.toLowerCase();
  if(item.tags.includes("legendary"))return "relic:"+stateFor(item).base;
}

export function historyOf(t:TownState,item:ItemDef){
  const key=historyKey(item);
  return key?t.itemHistories?.[key]:undefined;
}

export function recordItem(ix:Index,t:TownState,item:ItemDef,origin:string){
  const key=historyKey(item);
  if(!key)return;
  const base=stateFor(item).base;
  const histories=t.itemHistories??={};
  return histories[key]??={base,name:item.gear?.inscription??ix.item(base).name,day:t.day,origin,bearers:[]};
}

export function reservedFor(t:TownState,item:ItemDef){
  const record=historyOf(t,item);
  const last=record?.bearers.at(-1);
  if(!last||record?.end||!estate(t,last.id))return;
  return beneficiary(t,last.id);
}

export function blockedByWill(t:TownState,item:ItemDef,to?:string){
  const reserved=reservedFor(t,item);
  if(reserved&&reserved.id!==to)return "Reserved by will for "+reserved.name+".";
}

export function inheritance(t:TownState,item:ItemDef,to:string){
  const previous=historyOf(t,item)?.bearers.at(-1);
  if(previous&&previous.id!==to&&estate(t,previous.id)&&!blockedByWill(t,item,to))return previous;
}

export function carryItem(ix:Index,t:TownState,h:Hero,item:ItemDef){
  const history=recordItem(ix,t,item,"First recorded in the guild");
  if(!history)return;
  const previous=history.bearers.at(-1);
  if(previous?.id===h.id)return previous;
  const heir=inheritance(t,item,h.id);
  const old=history.bearers.find(b=>b.id===h.id);
  const bearer:Bearer=old??{id:h.id,name:h.name,first:t.day,trips:0,deepest:0};
  if(old)history.bearers.splice(history.bearers.indexOf(old),1);
  history.bearers.push(bearer);
  if(previous)(history.transfers??=[]).push({day:t.day,from:{id:previous.id,name:previous.name},
    to:{id:h.id,name:h.name},inherited:!!heir});
  if(heir){
    bearer.inheritedFrom=heir.name;
    const words=h.name+" inherited "+history.name+" from "+heir.name+".";
    news(t,words,"story");
    note(t,h.id,"I carry "+history.name+" now. It belonged to "+heir.name+".");
    note(t,heir.id,words);
  }else if(!old && previous){
    note(t,h.id,"I took up "+history.name+" after "+previous.name+".");
  }
  return bearer;
}

export function canName(item:ItemDef){
  return item.slot==="weapon" && forgeable(item) && !historyKey(item);
}

export function nameWeapon(ix:Index,town:TownState,id:string,slot:EquipSlot,expected:string,input:string){
  const name=input.trim().normalize("NFC").replace(/ +/g," ");
  if(!validInscription(name))throw new TownError("Use up to 24 letters, numbers, spaces, apostrophes or hyphens. Start with a letter or number.");
  const t=edit(town),h=hero(t,id);
  if(t.camp || t.closed || h.equipment[slot]!==expected || !canName(ix.item(expected)))
    throw new TownError("Choose an unnamed weapon equipped at home.");
  const weapon=gearId({...stateFor(ix.item(expected)),inscription:name});
  const item=ix.item(weapon);
  if(historyOf(t,item))throw new TownError("That name is already in the guild records.");
  h.equipment[slot]=weapon;
  recordItem(ix,t,item,h.name+" named this "+ix.item(stateFor(item).base).name);
  carryItem(ix,t,h,item);
  note(t,id,"I named my "+ix.item(stateFor(item).base).name+" “"+name+"”.");
  return t;
}

// Count expeditions at settlement, never while a result is hidden. A spell kill
// or a second weapon's blow cannot reliably be attributed to a particular blade.
export function recordKitTrip(ix:Index,t:TownState,party:readonly Hero[],floor:number,trip?:{kills:readonly string[];crew:string}){
  const foe=trip?.kills.find(id=>ix.monster(id).tags.includes("shard-bearer"));
  for(const h of party)for(const id of Object.values(h.equipment)){
    if(!id)continue;
    const bearer=carryItem(ix,t,h,ix.item(id));
    if(!bearer)continue;
    const history=historyOf(t,ix.item(id))!;
    if(foe&&trip&&!history.victory)history.victory={day:t.day,foe:ix.monster(foe).name,crew:trip.crew};
    bearer.trips++;
    bearer.deepest=Math.max(bearer.deepest,floor);
  }
}
