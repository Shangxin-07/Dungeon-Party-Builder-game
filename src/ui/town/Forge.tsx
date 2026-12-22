import { useState } from "react";
import { EQUIP_SLOTS, type Hero } from "../../sim/hero";
import { stateFor, qualities } from "../../sim/equipment";
import type { TownState } from "../../sim/town";
import { atForge, forge, offers } from "../../sim/town/forge";
import { buyAndEquip, equip, gearScore, shopUpgrade } from "../../sim/town/gear";
import { awaySet, buyPrice, retainerBill, owedTotal } from "../../sim/town/read";
import { ix } from "../game";
import { ItemIcon } from "../art/Icon";
import { describeItem, SLOT_NAMES, type Act } from "./shared";

type Props = { town:TownState; act:Act };
function Details({id}:{id:string}) {
  const item = ix.item(id);
  return <div className="small"><ItemIcon id={id}/> <strong>{item.name}</strong> · {describeItem(item)}
    {item.abilities?.map(a=>" · "+ix.ability(a).name)}</div>;
}

export function Forge({town,act}:Props) {
  const [key,select] = useState("");
  const [action,choose] = useState("");
  const refs = atForge(ix,town);
  const ref = refs.find(x=>JSON.stringify(x)===key);
  const gear = ref && stateFor(ix.item(ref.item));
  const options = ref ? offers(ix,town,ref) : [];
  const deal = options.find(x=>x.action===action);
  const left = town.gold-(deal?.gold??0);
  return <section id="reforge">
    <h4>Reforge & repair</h4>
    <p className="small">Each item holds one material treatment and one rune. A trip with combat adds 1 wear.
      At 6 and 12 wear you lose 1 attack or armour each time. Repairs restore both points.</p>
    <div className="controls rune-options">
      <select aria-label="Forge item" value={ref?key:""} onChange={e=>{select(e.target.value);choose("");}}>
        <option value="">Choose a weapon or armour</option>
        {refs.map(r=><option key={JSON.stringify(r)} value={JSON.stringify(r)}>
          {r.slot ? town.roster.find(h=>h.id===r.heroId)?.name+" · "+SLOT_NAMES[r.slot] : "Store room"} · {ix.item(r.item).name} · {stateFor(ix.item(r.item)).wear}/12 wear
        </option>)}
      </select>
      {ref && <select aria-label="Forge work" value={deal?action:""} onChange={e=>choose(e.target.value)}>
        <option value="">Choose work</option>
        {options.map(d=><option key={d.action} value={d.action}>{d.action} · {d.gold} gold {d.blocked?" · "+d.blocked:""}</option>)}
      </select>}
    </div>
    {ref && gear && <>
      <p className="small">Current quality · {qualities[gear.quality]}</p>
      <Details id={ref.item}/>
      {ref.slot==="offhand" && <p className="small">Second weapons contribute attack and on-hit effects only.</p>}
      {deal && <>
        <p className="small">After work</p><Details id={deal.result}/>
        <p className="small">{deal.gold} gold {Object.entries(deal.cost).map(([id,n])=>
          <span key={id}> · {n} {ix.item(id).name} ({town.materials[id]??0} held) · {ix.item(id).blurb}</span>)}</p>
        {deal.replaces && <p className="warn">Permanently replaces {deal.replaces}.</p>}
        {deal.blocked ? <p className="warn">{deal.blocked}</p> :
          <p className={left<retainerBill(ix,town)+owedTotal(town)?"warn":"small"}>{left} gold left · {retainerBill(ix,town)+owedTotal(town)} needed for retainers and arrears</p>}
        <button disabled={!!deal.blocked} onClick={()=>{
          act(t=>forge(ix,t,ref,deal.action));
          select(JSON.stringify({...ref,item:deal.result})); choose("");
        }}>{deal.action} · {deal.gold} gold</button>
      </>}
    </>}
  </section>;
}

export function Compare({town,act,h}:Props & {h:Hero}) {
  if (awaySet(town).has(h.id)) return null;
  const rows = EQUIP_SLOTS.map(slot=>{
    const worn = h.equipment[slot];
    if (slot==="offhand" && worn && ix.item(worn).slot==="weapon") return null;
    let score = worn ? gearScore(ix,h,worn,slot)??0 : 0;
    let spare:string|undefined;
    for (const id of town.stash) {
      const n = gearScore(ix,h,id,slot);
      if (n!==undefined && n>score) { spare=id; score=n; }
    }
    const shop = !town.camp ? shopUpgrade(ix,town,h.id,slot) : undefined;
    if (!spare && !shop) return null;
    return <div key={slot}>
      <h5>{SLOT_NAMES[slot]} · equipped</h5>
      {worn ? <Details id={worn}/> : "Empty"}
      {spare && <><Details id={spare}/><button onClick={()=>act(t=>equip(ix,t,h.id,spare!))}>Equip from store</button></>}
      {shop && <><Details id={shop}/><button disabled={town.gold<buyPrice(ix.item(shop))}
        onClick={()=>act(t=>buyAndEquip(ix,t,h.id,shop))}>Buy & equip · {buyPrice(ix.item(shop))} gold</button></>}
    </div>;
  }).filter(Boolean);
  return rows.length ? <details><summary>Compare upgrades · {rows.length}</summary>
    <p className="small">Ranked by basic stats and weapon type. Check special effects before swapping. Replaced gear returns to the store.</p>
    {rows}</details> : null;
}
