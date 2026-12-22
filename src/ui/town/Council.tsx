import {heldItem,collectItem,reservationOffer,reserveItem} from "../../sim/town/services";
import {retainerBill,owedTotal} from "../../sim/town/read";
import {describeItem} from "./shared";
import {gearScore} from "../../sim/town/gear";
import type {TownState} from "../../sim/town/state";
import { useState } from "react";
import { bandPower, neglect } from "../../sim/pressure";
import { fitDefenders } from "../../sim/raid";
import { awaySet, defence, standing } from "../../sim/town/read";
import { researchTopics } from "../../sim/town/research";
import { commission, prepare, quote, specialist, upkeep, type Order } from "../../sim/town/services";
import { shaftRisk } from "../../sim/town/cage";
import { ix } from "../game";
import type { Act } from "./shared";

type Props={town:TownState;act:Act};

export function Watch({town:t,act}:Props){
  const d=t.dungeon, m=d.pressure?.pending;
  if(t.camp||t.closed||!m)return null;
  const away=awaySet(t);
  const home=fitDefenders(ix,t.roster.filter(h=>!away.has(h.id)));
  const when=m.due-d.days;
  const power=bandPower(d,m);
  const total=power?power+shaftRisk(t):0;
  const braced=!!t.precautions&&t.precautions.kind!=="patrol";
  const watch=!!t.precautions&&t.precautions.kind!=="brace";
  const bonus=(braced?5:0)+(watch?Math.min(6,home.length*2):0);
  const wall=defence(ix,t,away)+(when>0?bonus:0);
  return <section className="guild-plan small" aria-label="Raid preparations">
    <strong>{m.siege?"Siege":"Raid"} · {when?"day "+(t.day+when):"tonight"} · {ix.floor(m.floor).name}</strong>
    {m.allies?" with "+ix.floor(m.allies).name:""}
    <div>War band now {total} · defence with current crew {wall} · {home.length} fit defenders</div>
    <div>Both preparations can be used. Only fit heroes at home count towards the watch.</div>
    <div>Kill at least three on floor {m.floor} to weaken the band, or block its route.
      {m.siege?" A breach of 6 or more can damage a building even if you win.":""}</div>
    {t.precautions&&<div><strong>{[braced&&"Braced",watch&&"Watch hired"].filter(Boolean).join(" and ")} · +{bonus} on the attack night</strong></div>}
    {!braced&&
      <button disabled={(t.materials.timber??0)<3} onClick={()=>act(s=>prepare(s,"brace"))}>Brace gate · 3 timber · +5</button>}{" "}{!watch&&
      <button disabled={t.gold<40||!home.length} onClick={()=>act(s=>prepare(s,"patrol"))}>Muster watch · 40 gold · +2 per fit hero at home, up to 6</button>
    }
    <details><summary>Who can hold the wall?</summary>
      {home.map(h=>h.name).join(", ")||"No defenders"} · heroes who leave cannot help.
      {d.floors.map((f,i)=><div key={i}>{ix.floor(i+1).name} · {neglect(d,i)} days without a patrol
        {f.vanguard?" · raiders from "+ix.floor(f.vanguard).name:""}</div>)}
    </details>
  </section>;
}

function Comparison({town:t,item,price}:{town:TownState;item:string;price:number}){
  const def=ix.item(item);
  const slot=def.slot==="armor"?"armor":"weapon";
  const bill=retainerBill(ix,{...t,outings:[]});
  const left=t.gold-price-owedTotal(t);
  return <>
    <div>{describeItem(def)} · {left<0?"Short by "+(-left)+" gold including arrears":
      left+" gold after arrears"+(bill?" · "+Math.floor(left/bill)+" full days of wages":"")}</div>
    <details><summary>Compare with equipped gear</summary>
      <p>Suggestions use weapon type and basic stats after repair. Check special effects before buying.</p>
      {t.roster.filter(h=>!h.porter).map(h=>{
        const old=h.equipment[slot];
        const score=gearScore(ix,h,item,slot);
        const better=score!==undefined&&score>(old?gearScore(ix,h,old,slot)??0:0);
        return <p key={h.id}><strong>{h.name}{better?" · suggested upgrade":""}</strong> · {old?
          ix.item(old).name+" · "+describeItem(ix.item(old)):"Empty"}</p>;
      })}
    </details>
  </>;
}

export function Council({town:t,act}:Props){
  const [study,select]=useState(""),[patient,choose]=useState("");
  if(t.camp||t.closed)return null;
  const away=awaySet(t);
  const shop=specialist(ix,t);
  const offer=reservationOffer(ix,t),held=heldItem(ix,t);
  function order(kind:Order,label:string,id=""){
    const q=quote(ix,t,kind,id);
    return <button disabled={!!q.blocked} title={q.blocked} onClick={()=>act(s=>commission(ix,s,kind,id))}>
      {label} · {q.price} gold{q.blocked?" · "+q.blocked:""}</button>;
  }
  return <details id="town-services" className="guild-plan small">
    <summary>Town services · upkeep {7*upkeep(t)} gold/week{held?" · reserved until day "+held.until:""}{t.day>=22?" · "+shop.name:""}</summary>
    <p>Upgraded buildings charge every seventh day after payroll. We protect a week of wages.
      Rooms, treatment and research are each available once a day. Traders offer one purchase per week.</p>
    {standing(t,"tavern")?<p>{order("inn","Private rooms · all heroes at home recover 15 fatigue")}</p>:<p>Build a Tavern for private rooms.</p>}
    {standing(t,"temple")?<p>
      <select aria-label="Temple patient" value={patient} onChange={e=>choose(e.target.value)}>
        <option value="">Choose a patient</option>
        {t.roster.filter(h=>!away.has(h.id)).map(h=><option key={h.id} value={h.id}>{h.name} · {h.hp} HP · {h.injuries.length} injuries</option>)}
      </select>{" "}{order("prayer","Temple · full HP and one day off injuries",patient)}
    </p>:<p>Build a Temple for treatment.</p>}
    {standing(t,"library")?<p>
      <select aria-label="Magical research" value={study} onChange={e=>select(e.target.value)}>
        <option value="">Choose a monster</option>
        {researchTopics(ix,t).filter(q=>q.kind==="monster"&&!q.done).map(q=>
          <option key={q.id} value={q.id.slice(8)}>{q.name} · {q.points}/{q.need}</option>)}
      </select>{" "}{order("lesson","Commission magical research · +35 points",study)}
    </p>:<p>Build a Library for commissioned research.</p>}
    {held&&<section>
      <strong>Reserved · {ix.item(held.shop.item).name} through day {held.until}</strong>
      <Comparison town={t} item={held.shop.item} price={held.balance}/>
      <button disabled={!!held.blocked} onClick={()=>act(s=>collectItem(ix,s))}>
        Collect · {held.balance} gold{held.blocked?" · "+held.blocked:""}</button>
    </section>}
    {t.day>=22&&t.services?.purchase!==shop.week&&<section>
      <strong>{shop.name} · {ix.item(shop.item).name} through day {(shop.week+1)*7}</strong>
      <Comparison town={t} item={shop.item} price={shop.price}/>
      {order("purchase","Buy "+ix.item(shop.item).name)}{" "}
      <button disabled={!!offer.blocked} onClick={()=>act(s=>reserveItem(ix,s))}>
        Reserve · {offer.deposit} gold{offer.blocked?" · "+offer.blocked:""}</button>
      <div>Non-refundable deposit. Pay the remaining {shop.price-offer.deposit} gold by day {offer.until}.</div>
    </section>}
    {!held&&t.services?.purchase===shop.week&&<p>Sold out · next trader on day {(shop.week+1)*7+1}</p>}
  </details>;
}
