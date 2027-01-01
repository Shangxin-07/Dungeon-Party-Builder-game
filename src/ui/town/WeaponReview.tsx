import {useState} from "react";
import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {awaySet,owedTotal,retainerBill} from "../../sim/town/read";
import {ix} from "../game";
import {ItemIcon} from "../art/Icon";
import {DERIVED_LABELS} from "../Watch";
import type {Act} from "./shared";
import {weaponChoices} from "./gearComparison";
import "./weaponReview.css";

export function WeaponReview({town,act}:{town:TownState;act:Act}){
  const [notice,say]=useState("");
  const away=awaySet(town);
  const rows=town.party.flatMap(id=>{
    const h=town.roster.find(hero=>hero.id===id);
    if(!h||away.has(id))return [];
    const options=weaponChoices(ix,town,h);
    return options.length?[{h,options}]:[];
  });
  if(!rows.length&&!notice)return null;
  const due=retainerBill(ix,town)+owedTotal(town);
  return <section className="weapon-review" aria-label="Weapon comparisons">
    <h4>Weapon comparisons</h4>
    {notice&&<p role="status">{notice} · {town.gold} gold left</p>}
    {!!rows.length&&<small>Market upgrades are optional. Each comparison uses your current gold and stores.</small>}
    <div className="weapon-list">{rows.map(({h,options})=>
      <article key={h.id}><strong>{h.name} · {h.equipment.weapon?ix.item(h.equipment.weapon).name:"Unarmed"}</strong>
        {options.map(o=><Weapon key={o.id} h={h} option={o} left={town.gold-o.gold} due={due}
          equip={()=>{
            act(o.apply);
            say(h.name+" equipped "+ix.item(o.id).name+(o.gold?" for "+o.gold+" gold":" from stores"));
          }}/>)}
      </article>)}</div>
  </section>;
}

function Weapon({h,option:o,left,due,equip}:{h:Hero;option:ReturnType<typeof weaponChoices>[number];left:number;due:number;equip:()=>void}){
  const item=ix.item(o.id);
  const main=o.changes.filter(c=>c.key==="attack"||c.key==="spellPower");
  return <details>
    <summary>
      <ItemIcon id={o.id}/> {item.name} · {o.gold?"Market · "+o.gold+" gold":"Stores · free"}
      <span>{main.map(c=>label(c.key)+" "+signed(c.delta)).join(" · ")}
        {o.trade&&<b className="warn"> · Trade-off</b>}
        {left<0&&<b className="warn"> · Short { -left } gold</b>}</span>
    </summary>
    {o.changes.map(c=><div key={c.key} className={c.delta>0?"good":"warn"}>
      {label(c.key)} {c.from} → {c.to} ({signed(c.delta)})</div>)}
    {!!o.lost.length&&<div className="warn">Lose · {o.lost.join(", ")}</div>}
    {!!o.gained.length&&<div className="good">Gain · {o.gained.join(", ")}</div>}
    {o.returned&&<div className="warn">{ix.item(o.returned).name} returns to stores.</div>}
    {(o.range||o.damage)&&<div>Switches to {[o.range,o.damage].filter(Boolean).join(" ")} attacks.</div>}
    {o.row&&<div>Moves to the {o.row} row.</div>}
    {h.equipment.weapon&&<small>{ix.item(h.equipment.weapon).name} returns to stores with its upgrades.</small>}
    {o.gold>0&&left>=0&&<div className={left<due?"warn":""}>{left} gold left · {due} for wages and arrears</div>}
    <button className="btn" disabled={left<0} onClick={equip}>
      {o.gold?"Buy & equip":"Equip"} {item.name} · {h.name}
    </button>
  </details>;
}
const signed=(n:number)=>n>0?"+"+n:String(n);
const label=(key:string)=>DERIVED_LABELS[key as keyof typeof DERIVED_LABELS]??(key==="Gear morale¹"?"Estimated gear morale":key);
