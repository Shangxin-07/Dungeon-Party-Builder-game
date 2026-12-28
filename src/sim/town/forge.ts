import { active as specialised } from "./specialisations";
import {recordItem} from "./itemHistory";
import {fittings,fits} from "../fittings";
import { armourRunes, forgeable, smithable, gearId, qualities, stateFor, weaponRunes, type Gear } from "../equipment";
import type { EquipSlot, Hero } from "../hero";
import type { Index } from "../library";
import { book, edit, news, useMaterials } from "./internal";
import { awaySet, standing } from "./read";
import { TownError, type TownState } from "./state";

export type ForgeRef = { item:string; heroId?:string; slot?:EquipSlot };
export function atForge(ix:Index,t:TownState) {
  const away = awaySet(t);
  const refs:ForgeRef[] = [];
  for (const h of t.roster) if (!away.has(h.id))
    for (const slot of ["weapon","offhand","armor","accessory"] as const) {
      const item = h.equipment[slot];
      if (item) refs.push({item,heroId:h.id,slot});
    }
  for (const item of new Set(t.stash)) refs.push({item});
  return refs.filter(r=>smithable(ix.item(r.item)));
}

export const repairPrice = (t:TownState,wear:number) => wear * (specialised(t,"armoury") ? 1 : 2);
type Cost = Record<string,number>;
type Offer = { action:string; result:string; gold:number; cost:Cost; blocked?:string; replaces?:string };
export function offers(ix:Index,t:TownState,ref:ForgeRef) {
  const item = ix.item(ref.item);
  const g = stateFor(item);
  const list:Offer[] = [];
  function add(action:string,change:Partial<Gear>,level:number,gold:number,cost:Cost) {
    const missing = Object.keys(cost).find(k=>(t.materials[k]??0)<cost[k]!);
    const inactive = ref.slot==="offhand" &&
      (["precision","haste"].includes(change.rune??"") || ["iron","silver","votive"].includes(change.material??""));
    const blocked = inactive ? "No effect in the off hand" : t.closed || t.camp ? "Requires an active guild"
      : !standing(t,"blacksmith") || (t.buildings.blacksmith??0)<level ? "Requires working Blacksmith "+level
      : change.rune && !standing(t,"library") ? "Requires a working Library"
      : missing ? "Need more "+ix.item(missing).name
      : t.gold<gold ? "Need "+(gold-t.gold)+" more gold" : undefined;
    const replaces = change.rune && g.rune!=="none" ? item.enchantment?.name??g.rune
      : change.material && g.material!=="plain" ? (fittings.find(f=>f.id===g.material)?.name??g.material) : undefined;
    const restored = change.quality!==undefined || change.material!==undefined;
    list.push({action,result:gearId({...g,...change,wear:restored ? 0 : change.wear??g.wear}),gold,cost,blocked,replaces});
  }
  if(ref.slot!=="offhand" && smithable(item)){
    const base=ix.item(g.base);
    for(const f of fittings)if(fits(base,f) && g.material!==f.id)
      add("Fit · "+f.name,{material:f.id},f.level,f.gold,f.cost);
  }
  if(!forgeable(item))return list;
  if (g.wear) add("Repair",{wear:0},1,repairPrice(t,g.wear),{});
  if(g.quality<4 && ref.slot!=="offhand" && (t.buildings.blacksmith??0)>=2)
    add("Commission a masterwork",{quality:4},2,975,{"mithril-ore":1,"deep-silver":1,"iron-ore":6});
  const quality = g.quality+1;
  if (quality<qualities.length) {
    const cost:Cost = {"iron-ore":quality};
    if (quality>=3) cost["deep-silver"]=quality-2;
    if (quality===4) cost["mithril-ore"]=1;
    const rate = [0,0.2,0.5,1,2][quality]!;
    const gold = Math.max([0,15,55,125,250][quality]!,Math.ceil(item.value*rate));
    add("Reforge to "+qualities[quality],{quality},Math.max(1,quality-1),gold,cost);
  }
  function temper(material:string,level:number,gold:number,cost:Cost) {
    if (g.material!==material) add("Temper · "+material,{material},level,gold,cost);
  }
  temper("iron",1,35,{"iron-ore":1});
  temper("steel",2,105,{"iron-ore":4});
  temper("silver",2,135,{"deep-silver":2});
  temper("mithril",3,245,{"mithril-ore":2});
  temper("prism",3,260,{"prism-splinter":2});
  temper("votive",1,85,{"votive-silver":2});
  if (item.slot==="armor") temper("eelskin",2,115,{"eel-hide":2});
  if(ref.slot!=="offhand") {
    addService("balanced","Counterbalance",275,{"iron-ore":5,timber:3});
    addService("laminated","Laminate",320,{"votive-silver":2,"eel-hide":2});
  }
  function addService(material:string,name:string,price:number,cost:Cost){
    if(g.material!==material)add(name+" · "+material,{material},2,price,cost);
  }
  if(g.quality>=3&&ref.slot!=="offhand")
    temper("oathbound",3,850,{"fang-steel":2,"ash-salt":3,"votive-silver":2});
  temper("clockwork",2,190,{"ward-cog":2});
  temper("hardened",3,220,{"black-coke":2});
  temper("starforged",3,340,{"kiln-star":2});
  const runes = item.slot==="weapon"?weaponRunes:armourRunes;
  const costs:Cost[] = item.slot==="weapon"
    ? [{"iron-ore":2},{"beast-fang":1},{"grave-ash":1},{"heart-coal":1}]
    : [{"iron-ore":2},{"grave-ash":1},{"heart-coal":1},{"beast-fang":1}];
  runes.forEach((rune,i)=>{
    if (g.rune!==rune) add("Inscribe · "+rune,{rune},[1,1,2,3][i]!,[90,110,170,220][i]!,costs[i]!);
  });
  return list;
}

export function forge(ix:Index,town:TownState,ref:ForgeRef,action:string) {
  const selected = atForge(ix,town).find(x=>x.item===ref.item && x.heroId===ref.heroId && x.slot===ref.slot);
  if (!selected) throw new TownError("That item is no longer available at home.");
  const deal = offers(ix,town,selected).find(x=>x.action===action);
  if (!deal || deal.blocked) throw new TownError(deal?.blocked??"Invalid forge order.");
  const result = ix.item(deal.result);
  const t = edit(town);
  const owner = t.roster.find(h=>h.id===ref.heroId);
  if (owner && ref.slot) owner.equipment[ref.slot]=result.id;
  else t.stash[t.stash.indexOf(ref.item)] = result.id;
  book(t,action==="Repair"?"gearRepairs":"crafting",-deal.gold);
  useMaterials(t,deal.cost);
  news(t,(owner?.name??"Store room")+" · "+action+" · "+result.name,"good");
  return t;
}

// Charge one point per expedition with combat. Only change the returned copy.
export function wearGear(ix:Index,h:Hero) {
  for (const slot of ["weapon","offhand","armor"] as const) {
    const id = h.equipment[slot];
    if (!id || !forgeable(ix.item(id))) continue;
    const g = stateFor(ix.item(id));
    if (g.wear<12) h.equipment[slot]=gearId({...g,wear:g.wear+1});
  }
}

const relics = new Map([["skrag-shardcrown","ratcatcher"],["foremans-shade","shift-bell"],["facet-king","mirror-mail"]]);
export function trophies(ix:Index,t:TownState,kills:string[]) {
  const found = new Set<string>();
  for (const id of kills) {
    const m = ix.monster(id);
    if (m.summonOnly) continue;
    for (const [tag,part] of [["beast","beast-fang"],["undead","grave-ash"],["ember-touched","heart-coal"],
      ["construct","mithril-ore"],["crystal-grown","prism-splinter"],["crystal-grown","mithril-ore"]] as const)
      if (m.tags.includes(tag)) found.add(part);
    const relic = relics.get(id);
    if (relic && !t.sceneCounts?.["relic-"+relic]) {
      (t.sceneCounts??={})["relic-"+relic]=1;
      t.stash.push(relic);
      recordItem(ix,t,ix.item(relic),"Won from "+m.name);
      news(t,m.name+" fell. "+ix.item(relic).name+" is in the store room.","good");
    }
  }
  return [...found].map(item=>({item,value:0,estimate:0}));
}

export type RepairScope = "worn" | "all" | number;
export function repairPlan(ix:Index,t:TownState,scope:RepairScope="worn") {
  const crew = typeof scope==="number" ? t.parties[scope]?.heroes??[] : undefined;
  const pieces = atForge(ix,t).flatMap(ref=>{
    if (!ref.heroId || !ref.slot || (crew && !crew.includes(ref.heroId))) return [];
    const g = stateFor(ix.item(ref.item));
    if (g.wear<(scope==="all"?1:6)) return [];
    return [{owner:ref.heroId,slot:ref.slot,wear:g.wear,item:ref.item,
      result:gearId({...g,wear:0}),price:repairPrice(t,g.wear)}];
  }).sort((a,b)=>b.wear-a.wear);
  return {pieces,cost:pieces.reduce((sum,p)=>sum+p.price,0)};
}

export function serviceRepairs(t:TownState,pieces:ReturnType<typeof repairPlan>["pieces"]) {
  let cost = 0;
  for (const p of pieces) {
    t.roster.find(h=>h.id===p.owner)!.equipment[p.slot]=p.result;
    cost+=p.price;
  }
  if (!cost) return;
  book(t,"gearRepairs",-cost);
  news(t,"Blacksmith repaired "+pieces.length+" equipped "+(pieces.length===1?"item":"items")+" for "+cost+" gold.","good");
}

export function repairBatch(ix:Index,town:TownState,scope:RepairScope,quote:number) {
  const {pieces,cost}=repairPlan(ix,town,scope);
  if (town.camp || town.closed || !standing(town,"blacksmith")) throw new TownError("Requires a working Blacksmith.");
  if (!pieces.length || cost!==quote) throw new TownError("Repair list changed. Check the new total.");
  if (town.gold<cost) throw new TownError("Not enough gold for those repairs.");
  const t=edit(town);
  serviceRepairs(t,pieces);
  return t;
}
