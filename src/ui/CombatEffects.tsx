import type {CombatEvent} from "../sim/combat";
import {abilityCost} from "../sim/abilities";
import {ix} from "./game";
import {describePassives} from "./Heroes";

export type ActiveCondition=NonNullable<CombatEvent["condition"]>&{uid:string};

export function conditionText(id:string){
  const def=ix.lib.statuses.find(s=>s.id===id);
  if(!def)return {name:id,detail:""};
  const details=[describePassives(def.passives??[])];
  for(const effect of def.perTurn??[]){
    if(effect.type==="heal")details.push("Restores up to "+effect.amount+" HP per turn");
    if(effect.type==="dealDamage")details.push(effect.amount+" base "+effect.damageType+" damage per turn");
  }
  return {name:def.name,detail:details.filter(Boolean).join(" · ")};
}

export function Conditions({effects,names}:{effects:ActiveCondition[];names:Map<string,string>}){
  if(!effects.length)return null;
  return <section className="conditions" aria-label="Active conditions">
    {effects.map(e=>{
      const {name,detail}=conditionText(e.id);
      return <div key={e.uid+"-"+e.id} className={e.beneficial?"benefit":"penalty"}>
        <div><strong>{names.get(e.uid)??"Fighter"}</strong> · {name}</div>
        <b>{e.turns} {e.turns===1?"turn":"turns"}</b>
        <small>{detail}</small>
      </div>;
    })}
  </section>;
}

export function MoveEffects({event,onInspect,beforeHp}:{event:CombatEvent;onInspect:()=>void;beforeHp?:number}){
  const cast=event.cast;
  const ability=cast&&ix.lib.abilities.find(a=>a.id===cast.id);
  const m=event.mitigation;
  return <>
    {ability&&cast&&<details className="cast-info" key={ability.id}>
      <summary onClick={onInspect}>{[ability.name,abilityCost(ability),ability.cost?cast.mana+" mana left":""].filter(Boolean).join(" · ")}</summary>
      {ability.description}
    </details>}
    {event.condition?.refreshed&&<small>Reapplied · the longer duration stays.</small>}
    {event.hp&&beforeHp!==undefined&&event.kind!=="summon"&&<div className="hp-change">
      <strong>{beforeHp} → {event.hp.hp} HP</strong>
      {m&&<span>{m.resist!==0&&" · "+Math.abs(m.resist)+"% "+(m.resist<0?"vulnerability":"resistance")}
        {m.resist<100&&(m.armor===undefined?" · Bypasses armour":" · "+m.armor+" armour")}</span>}
      {event.enchantment&&event.enchantment.amount>0&&<span> · {event.enchantment.name} contributed {event.enchantment.amount} HP</span>}
    </div>}
  </>;
}
