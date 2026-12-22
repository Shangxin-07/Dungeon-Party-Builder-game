import { armourRunes, forgeable, gearId, qualities, stateFor, weaponRunes, type Gear } from "../equipment";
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
    for (const slot of ["weapon","offhand","armor"] as const) {
      const item = h.equipment[slot];
      if (item) refs.push({item,heroId:h.id,slot});
    }
  for (const item of new Set(t.stash)) refs.push({item});
  return refs.filter(r=>forgeable(ix.item(r.item)));
}

type Cost = Record<string,number>;
type Offer = { action:string; result:string; gold:number; cost:Cost; blocked?:string; replaces?:string };
export function offers(ix:Index,t:TownState,ref:ForgeRef) {
  const item = ix.item(ref.item);
  const g = stateFor(item);
  const list:Offer[] = [];
  function add(action:string,change:Partial<Gear>,level:number,gold:number,cost:Cost) {
    const missing = Object.keys(cost).find(k=>(t.materials[k]??0)<cost[k]!);
    const inactive = ref.slot==="offhand" &&
      (["precision","haste"].includes(change.rune??"") || ["iron","silver"].includes(change.material??""));
    const blocked = inactive ? "No effect in the off hand" : t.closed || t.camp ? "Requires an active guild"
      : !standing(t,"blacksmith") || (t.buildings.blacksmith??0)<level ? "Requires working Blacksmith "+level
      : change.rune && !standing(t,"library") ? "Requires a working Library"
      : missing ? "Need more "+ix.item(missing).name
      : t.gold<gold ? "Need "+(gold-t.gold)+" more gold" : undefined;
    const replaces = change.rune && g.rune!=="none" ? item.enchantment?.name??g.rune
      : change.material && g.material!=="plain" ? g.material : undefined;
    list.push({action,result:gearId({...g,...change}),gold,cost,blocked,replaces});
  }
  if (g.wear) add("Repair",{wear:0},1,2*g.wear,{});
  const quality = g.quality+1;
  if (quality<qualities.length) {
    const cost:Cost = {"iron-ore":quality};
    if (quality>=3) cost["deep-silver"]=quality-2;
    if (quality===4) cost["mithril-ore"]=1;
    add("Reforge to "+qualities[quality],{quality},Math.max(1,quality-1),[0,20,80,180,360][quality]!,cost);
  }
  function temper(material:string,level:number,gold:number,cost:Cost) {
    if (g.material!==material) add("Temper · "+material,{material},level,gold,cost);
  }
  temper("iron",1,35,{"iron-ore":1});
  temper("steel",2,105,{"iron-ore":4});
  temper("silver",2,135,{"deep-silver":2});
  temper("mithril",3,245,{"mithril-ore":2});
  temper("prism",3,260,{"prism-splinter":2});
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
  book(t,"crafting",-deal.gold);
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
      news(t,m.name+" fell. "+ix.item(relic).name+" is in the store room.","good");
    }
  }
  return [...found].map(item=>({item,value:0,estimate:0}));
}
