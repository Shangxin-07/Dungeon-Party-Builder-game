import {blockedByWill,inheritance} from "../../sim/town/itemHistory";
import {knownAbilities} from "../../sim/abilities";
import {baseDerived,resistance} from "../../sim/stats";
import {DERIVED,STATS} from "../../content/types";
import {smithable,gearId,stateFor} from "../../sim/equipment";
import {heroSheet,offhandWeapon,weaponAttackBonus,type Hero,type EquipSlot} from "../../sim/hero";
import type {Index} from "../../sim/library";
import {gearTags,moraleChanges} from "../../sim/morale";
import {buyAndEquip,equip,unequip,gearScore,shopUpgrade,offhandChoices,withWeapon} from "../../sim/town/gear";
import {forge,offers} from "../../sim/town/forge";
import {buyPrice,shopStock} from "../../sim/town/read";
import type {TownState} from "../../sim/town";

export function gearOptions(ix:Index,t:TownState,h:Hero,slot:EquipSlot){
  const old=h.equipment[slot];
  const choices:{itemId?:string;label:string;gold:number;blocked?:string;apply:(town:TownState)=>TownState;cost?:Record<string,number>;replaces?:string;result?:string}[]=[];
  if(old){
    const ref={heroId:h.id,item:old,slot};
    if(smithable(ix.item(old)) && !t.camp)for(const deal of offers(ix,t,ref)){
      if(!deal.action.startsWith("Fit · ")&&deal.action!=="Repair"&&!deal.action.startsWith("Reforge")&&!deal.action.startsWith("Commission"))continue;
      choices.push({...deal,label:deal.action,apply:town=>forge(ix,town,ref,deal.action)});
    }
  }
  const spare=t.stash.filter(id=>ix.item(id).slot===slot);
  if(slot==="offhand")spare.push(...offhandChoices(ix,t,h));
  for(const id of new Set(spare))if(id!==old){
    if(blockedByWill(t,ix.item(id),h.id))continue;
    const previous=inheritance(t,ix.item(id),h.id);
    choices.push({
    itemId:id,label:(previous?"Inherit from "+previous.name+" · ":"Equip · ")+ix.item(id).name+(ix.item(id).gear?.wear?" · "+ix.item(id).gear!.wear+" wear":""),gold:0,apply:town=>equip(ix,town,h.id,id,slot)
    });
  }
  if(!t.camp)for(const id of shopStock(ix,t)){
    const item=ix.item(id);
    if(item.slot!==slot||id===old||spare.includes(id))continue;
    const gold=buyPrice(item,t);
    choices.push({itemId:id,label:"Buy & equip · "+item.name,gold,
      blocked:gold>t.gold?"Short of "+(gold-t.gold)+" gold":undefined,
      apply:town=>buyAndEquip(ix,town,h.id,id)});
  }
  if(old)choices.push({label:"Take off · "+ix.item(old).name,gold:0,apply:town=>unequip(ix,town,h.id,slot)});
  return choices;
}

// Use the real transaction on a copy, including scout row changes and off-hand removal.
// For blocked forge work the result ID is still available for inspection.
export function previewGear(t:TownState,h:Hero,slot:EquipSlot,choice:ReturnType<typeof gearOptions>[number]){
  if(choice.result)
    return {...h,equipment:{...h.equipment,[slot]:choice.result}};
  return choice.apply({...t,gold:Math.max(t.gold,choice.gold)}).roster.find(a=>a.id===h.id)!;
}

export function restored(ix:Index,h:Hero,slot:EquipSlot){
  const id=h.equipment[slot];
  if(!id)return h;
  const gear=stateFor(ix.item(id));
  return gear.wear?{...h,equipment:{...h.equipment,[slot]:gearId({...gear,wear:0})}}:h;
}

function totals(ix:Index,h:Hero){
  const s=heroSheet(ix,h);
  const values:Record<string,number>={};
  for(const key of DERIVED)values[key]=s.derived[key];
  for(const key of STATS)values[key]=s.stats[key];
  for(const skill of ix.lib.skills)values[skill.name]=s.skills[skill.id]!;
  for(const p of s.passives){
    const k=p.type==="resist"?p.damageType+" resist %":p.type==="bonusVsTag"?"vs "+p.tag+" %":undefined;
    if(k && p.type==="resist")values[k]=resistance(s.passives,p.damageType);
    if(k && p.type==="bonusVsTag")values[k]=(values[k]??0)+p.percent;
  }
  const off=offhandWeapon(ix,h);
  if(off){
    const main=h.equipment.weapon;
    const attack=Math.max(1,s.derived.attack+weaponAttackBonus(off.item)-weaponAttackBonus(main?ix.item(main):undefined));
    values["Second blow max"]=Math.round(attack*(1+off.damagePercent/100));
  }
  const weapon=h.equipment.weapon;
  const rune=weapon && ix.item(weapon).enchantment;
  if(rune)values["Weapon vs "+rune.tag+" %"]=rune.percent;
  const tags=gearTags(ix,h);
  values["Gear morale¹"]=moraleChanges(ix,h,{likedGear:h.likes&&tags.has(h.likes)?1:0,
    dislikedGear:h.dislikes&&tags.has(h.dislikes)?1:0}).reduce((n,r)=>n+r.amount,0);
  return values;
}

export function gearChanges(ix:Index,h:Hero,after:Hero,slot:EquipSlot){
  const before=totals(ix,h), next=totals(ix,after);
  const repaired=restored(ix,h,slot);
  const fixed=repaired===h?before:totals(ix,repaired);
  return [...new Set([...Object.keys(before),...Object.keys(next)])].flatMap(key=>{
    const from=before[key]??0,to=next[key]??0,repair=fixed[key]??0;
    return from===to&&from===repair?[]:[{key,from,to,repair,delta:to-from}];
  });
}

export function suggested(ix:Index,t:TownState,h:Hero,slot:EquipSlot){
  const old=h.equipment[slot];
  if(slot==="offhand"&&old&&ix.item(old).slot==="weapon")return;
  let best=old?gearScore(ix,h,old,slot)??0:0;
  let candidate:string|undefined;
  for(const id of t.stash){
    if(blockedByWill(t,ix.item(id),h.id))continue;
    const score=gearScore(ix,h,id,slot);
    if(score!==undefined&&score>best){candidate=id;best=score;}
  }
  return candidate??(t.camp?undefined:shopUpgrade(ix,t,h.id,slot));
}

// Explain the same base attack used by heroSheet. Other bonuses can include perks or injuries.
export function attackLine(ix:Index,h:Hero){
  const weapon=h.equipment.weapon?ix.item(h.equipment.weapon):undefined;
  const {stats,derived}=heroSheet(ix,h);
  const ranged=!!weapon?.ranged, finesse=!!weapon?.tags.includes("finesse");
  const base=baseDerived(stats,ranged,finesse).attack;
  const bonus=weaponAttackBonus(weapon);
  const other=derived.attack-base-bonus;
  const source=ranged?"DEX "+stats.DEX+" and PER "+stats.PER+" average to "+(stats.DEX+stats.PER)/2+
    ((stats.DEX+stats.PER)%2?", rounded to "+base:""):
    finesse?"Higher of STR "+stats.STR+" and DEX "+stats.DEX+" → "+base:"STR "+base;
  const sign=(n:number)=>n<0?" − "+Math.abs(n):" + "+n;
  return source+sign(bonus)+" ("+(weapon?.name??"unarmed")+")"+(other?sign(other)+" (other)":"")+" = "+derived.attack;
}

// Offer one stored alternative and the strongest affordable Market improvement.
// Use actual hero totals, including ranged scaling. Repair alone isn't an upgrade.
export function weaponChoices(ix:Index,t:TownState,h:Hero) {
  if(t.camp || h.porter || h.untrained) return [];
  const current=restored(ix,h,"weapon");
  const before=heroSheet(ix,current).derived;
  const ai=ix.cls(h.classId).ai;
  const caster=ai==="caster"||ai==="healer";
  const primary=caster?"spellPower":"attack";
  const secondary=caster?"attack":"spellPower";
  const compare=(id:string,gold:number)=>{
    if(blockedByWill(t,ix.item(id),h.id)||id===h.equipment.weapon||gearScore(ix,h,id,"weapon")===undefined)return [];
    const after=withWeapon(ix,h,id);
    const stats=heroSheet(ix,after).derived;
    const gain=stats[primary]-before[primary];
    const other=stats[secondary]-before[secondary];
    if(gain<0 || (!gain && (!caster || other<=0)))return [];
    return [{id,gold,after,gain,other,accuracy:stats.accuracy}];
  };
  const rank=(a:ReturnType<typeof compare>[number],b:typeof a)=>
    b.gain-a.gain||b.other-a.other||b.accuracy-a.accuracy||a.gold-b.gold;
  const stash=new Set(t.stash);
  const stored=[...stash].flatMap(id=>compare(id,0)).sort(rank)[0];
  const market=shopStock(ix,t).flatMap(id=>stash.has(id)?[]:compare(id,buyPrice(ix.item(id),t)))
    .filter(o=>!stored||rank(o,stored)<0).sort(rank);
  const offer=market.find(o=>o.gold<=t.gold)??market.sort((a,b)=>a.gold-b.gold)[0];
  return [stored,offer].flatMap(o=>{
    if(!o)return [];
    const {id,gold,after}=o;
    const changes=gearChanges(ix,h,after,"weapon").filter(c=>c.delta);
    const abilities=abilityChanges(ix,h,after);
    const returned=h.equipment.offhand&&!after.equipment.offhand?h.equipment.offhand:undefined;
    const row=after.row!==h.row?after.row:undefined;
    const old=h.equipment.weapon?ix.item(h.equipment.weapon):undefined;
    const item=ix.item(id);
    const range=old&&!!old.ranged!==!!item.ranged?(item.ranged?"ranged":"melee"):undefined;
    const damage=old&&old.damageType!==item.damageType?item.damageType:undefined;
    return [{id,gold,changes,...abilities,returned,row,range,damage,
      trade:changes.some(c=>c.delta<0)||!!abilities.lost.length||!!returned||!!row||!!range||!!damage,
      apply:(town:TownState)=>gold?buyAndEquip(ix,town,h.id,id):equip(ix,town,h.id,id)}];
  });
}

export function abilityChanges(ix:Index,h:Hero,after:Hero){
  const names=(hero:Hero)=>knownAbilities(ix,hero).map(a=>a.ability.name);
  const before=names(h),next=names(after);
  return {lost:before.filter(a=>!next.includes(a)),gained:next.filter(a=>!before.includes(a))};
}
