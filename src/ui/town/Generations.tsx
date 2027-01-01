import {useState} from "react";
import type { Hero } from "../../sim/hero";
import type { TownState } from "../../sim/town/state";
import { available, inheritTrail, openTrails } from "../../sim/town/investigations";
import { awaySet,readyAtHome } from "../../sim/town/read";
import {claimBrooch,offersFor,writeWill,type Will} from "../../sim/town/wills";
import {reservedFor} from "../../sim/town/itemHistory";
import {ix} from "../game";
import type { Act } from "./shared";

type Props={town:TownState;h:Hero;act:Act};

export function WillLine({will}:{will?:Will}){
  if(!will)return null;
  return <p>Will · day {will.day} · {will.primary.name} first{will.alternate?", then "+will.alternate.name:""}</p>;
}

export function WillEditor({town,h,act}:Props){
  const will=town.records[h.id]?.will;
  const [first,setFirst]=useState(will?.primary.id??"");
  const [second,setSecond]=useState(will?.alternate?.id??"");
  if(town.camp||town.closed||h.untrained||h.porter)return null;
  const options=town.roster.filter(x=>x.id!==h.id&&!x.untrained&&!x.porter);
  const ready=readyAtHome(h,awaySet(town));
  const valid=(id:string)=>options.some(x=>x.id===id);
  const changed=first!==(will?.primary.id??"")||second!==(will?.alternate?.id??"");
  const names=(skip?:string)=>options.filter(x=>x.id!==skip).map(x=>
    <option key={x.id} value={x.id}>{x.name} {x.surname}</option>);
  return <details className="guild-plan small">
    <summary>Will · {will?"First choice · "+will.primary.name:"Choose an heir"}</summary>
    <WillLine will={will}/>
    <p>After retirement or confirmed death, your heir has first claim on your brooches and any named weapons or artefacts you last carried. Gear must reach the store room first.</p>
    <p>Heroes on leave or out on a trip keep their place. If an heir leaves the guild, the alternate steps in. Someone already wearing an inherited brooch skips only the brooch claim.</p>
    <p>Without an eligible heir, children and godchildren can claim a brooch and the guild can assign the gear.</p>
    {!ready?<p>Write or change a will when fit and home.</p>:<>
      <label>First choice{" "}<select value={valid(first)?first:""} onChange={e=>{
        setFirst(e.target.value);
        if(e.target.value===second)setSecond("");
      }}><option value="">Choose a hero</option>{names()}</select></label>{" "}
      <label>Alternate{" "}<select value={valid(second)?second:""} onChange={e=>setSecond(e.target.value)}>
        <option value="">None</option>{names(first)}</select></label>{" "}
      <button className="btn small" disabled={!changed||!valid(first)||first===second}
        onClick={()=>act(t=>writeWill(t,h.id,first,valid(second)?second:undefined))}>Save will</button>{" "}
      {will&&<button className="btn small" onClick={()=>act(t=>writeWill(t,h.id))}>Withdraw will</button>}
    </>}
  </details>;
}

export function Inheritance({town,h,act}:Props) {
  const roots=h.roots;
  const gifts=offersFor(town,h);
  const receipt=town.records[h.id]?.received;
  const stored=town.stash.filter(id=>reservedFor(town,ix.item(id))?.id===h.id);
  if(!roots&&!gifts.length&&!receipt&&!stored.length&&!h.inherited)return null;
  const trail=roots&&openTrails(town).find(x=>x.id===roots.sponsor);
  const retired=town.settlement?.retired.find(x=>x.hero.id===roots?.sponsor);
  const parent=town.roster.find(x=>x.id===roots?.sponsor);
  const memorial=town.memorial.find(x=>x.heroId===roots?.sponsor);
  return <section className="guild-plan small">
    {roots&&<>
      <strong>{roots.relation.charAt(0).toUpperCase()+roots.relation.slice(1)} of {roots.name}</strong>
      {parent ? " · in the guild" : retired ? " · retired · "+retired.role :
        memorial ? " · "+(memorial.fate==="lost"?"missing":"deceased") : ""}
      <p>“{roots.memory}”</p>
    </>}
    {stored.map(id=><p key={id}>{ix.item(id).name} · reserved for you. Equip it under Gear.</p>)}
    {h.inherited && <p>{h.inherited.name} · inherited from {receipt?.chain.at(-1)?.from.name??roots?.name??"a former bearer"} · +1 {h.inherited.bonus??"attack"}
      {" · "}{h.inherited.trips} trips worn across generations · {h.inherited.kills} kills</p>}
    {receipt?.chain.map((s,i)=><div key={i}>Day {s.day} · {s.from.name} → {s.to.name}</div>)}
    {receipt?.heir&&<p>{receipt.relic.name} passed to {receipt.heirName} on day {receipt.day}.</p>}
    {gifts.map(({source,relic,kind})=><div key={source.id+kind}>
      <p>{source.name} {town.settlement?.retired.some(r=>r.hero.id===source.id)?"has retired and is passing on":"left"} the original {kind==="received"?"family":"personal"} brooch.
        {" "}The transfer is permanent{town.bodies.some(b=>b.hero.id===source.id)?", even if "+source.name+" returns from the Temple":""}. You can wear one inherited brooch alongside your own.</p>
      <button className="btn small" onClick={()=>act(t=>claimBrooch(t,h.id,source.id,kind))}>
        Inherit {relic.name} · +1 {relic.bonus??"attack"}
      </button>
    </div>)}
    {roots&&trail?.canPass && <button className="btn small" disabled={!available(town,h)}
      onClick={()=>act(t=>inheritTrail(t,roots.sponsor,h.id))}>
      Continue {roots.name}’s trail{!available(town,h)?" · must be fit and home":""}
    </button>}
    {roots&&trail?.q.heir===h.id && <p>{roots.name}’s trail · {trail.q.stage===3?"completed":"stage "+trail.q.stage+" of 3"}</p>}
  </section>;
}
