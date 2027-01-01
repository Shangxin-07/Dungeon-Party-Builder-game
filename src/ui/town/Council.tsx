import { Action } from "../Controls";
import {Recovery} from "./Recovery";
import {askConfirm} from "../Confirm";
import {quietWeek,tradeOffer,placeTrade,pendingTrade,heldItem,collectItem,reservationOffer,reserveItem} from "../../sim/town/services";
import {forecast,fullRetainers,owedTotal} from "../../sim/town/read";
import {describeItem} from "./shared";
import {gearScore} from "../../sim/town/gear";
import type {TownState} from "../../sim/town/state";
import { useRef, useState } from "react";
import { projectedBand, neglect, patrolPreview } from "../../sim/pressure";
import { fitDefenders } from "../../sim/raid";
import { awaySet, defenceParts, standing, braceStrength, musterStrength, musterLimit } from "../../sim/town/read";
import { researchTopics } from "../../sim/town/research";
import { commission, prepare, quote, specialist, upkeep, type Order } from "../../sim/town/services";
import { shaftRisk } from "../../sim/town/cage";
import { ix } from "../game";
import type { Act } from "./shared";

type Props={town:TownState;act:Act};

export function Watch({town:t,act}:Props){
  const margin=useRef<HTMLElement>(null);
  const [review,setReview]=useState(false);
  const d=t.dungeon, m=d.pressure?.pending;
  if(t.camp||t.closed||!m)return null;
  const away=awaySet(t);
  const home=fitDefenders(ix,t.roster.filter(h=>!away.has(h.id)));
  const when=m.due-d.days;
  const power=projectedBand(ix,d,m);
  const total=power?power+shaftRisk(t):0;
  const outlook=t.outings.length?forecast(ix,t)[when]:undefined;
  const parts=defenceParts(ix,t,away,m.due);
  const braced=!!parts.brace;
  const watch=t.precautions?.due===m.due && t.precautions.kind!=="brace";
  const muster=musterStrength(home.length);
  const bonus=parts.brace+parts.muster;
  const wall=Object.values(parts).reduce((sum,n)=>sum+n,0);
  const ceiling=wall-bonus+braceStrength+muster;
  const peak=Math.max(1,total,wall);
  const gap=total-wall;
  const damageRisk=m.siege&&gap>=6;
  function commit(kind:"brace"|"patrol"){
    act(s=>prepare(s,kind));
    // The purchased action disappears. Keep keyboard focus on the updated result.
    requestAnimationFrame(()=>margin.current?.focus({preventScroll:true}));
  }
  return <section className="wall-watch" aria-label="Raid preparations" data-risk={gap>0}>
    <div className="wall-brief">
      <div className="wall-source">
        <svg viewBox="0 0 32 36" width="32" height="36" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M2 4 16 1l14 3v13q0 10-14 17Q2 27 2 17Z"/>
          <path d="M9 24h14M11 24V14l-2-2V8h3v3h3V8h2v3h3V8h3v4l-2 2v10M15 24v-5a1 1 0 0 1 2 0v5"/>
        </svg>
        <div><strong>{m.siege?"Siege":m.allies?"Joint raid":"Raid"} · {when?"day "+(t.day+when):"tonight"}</strong>
          <div>{ix.floor(m.floor).name}{m.allies?" with "+ix.floor(m.allies).name:""}</div>
        </div>
      </div>
      <div className="wall-comparison">
        <div className="wall-forces">
          <b>{total} attack</b><span aria-hidden="true"><i style={{width:100*total/peak+"%"}}/></span>
          <b>{wall} defence</b><span aria-hidden="true"><i style={{width:100*wall/peak+"%"}}/></span>
        </div>
        <strong ref={margin} role="status" tabIndex={-1} className="wall-gap">{gap>0?gap+" short":gap===0?"Even":-gap+" spare"}</strong>
      </div>
      <div className="wall-actions">
        {braced?<strong>✓ Braced · +{braceStrength}</strong>:
          <Action reason={(t.materials.timber??0)<3?"Short of timber":undefined} onClick={()=>commit("brace")}>
            <strong>Brace gate</strong>3 timber · +{braceStrength}
          </Action>}
        {watch?<strong>✓ Watch hired · +{muster}</strong>:
          <Action reason={!home.length?"No fit defenders":t.gold<40?"Short of gold":undefined} onClick={()=>commit("patrol")}>
            <strong>Muster watch</strong>40 gold · +{muster}
          </Action>}
      </div>
    </div>
    {damageRisk&&<div className="wall-damage">A breach of 6 or more can damage a building even if you win.</div>}
    <p>Projected strength before further patrols. {m.firstEstimate&&m.firstEstimate.strength!==total&&
      <>Day {m.firstEstimate.day} estimate {m.firstEstimate.strength} → {total} now. </>}
      {outlook?.estimate!==undefined&&<>About {outlook.estimate} if crews match recent trips. </>}
      {m.allies&&<>Patrol floor {m.allies} or block its route to cut off reinforcements. </>}
      Kills, gateway orders and the cage can change the attack.</p>
    {m.cutOff && <p>Reinforcements from {ix.floor(m.cutOff).name} cut off.</p>}
    <details onToggle={e=>setReview(e.currentTarget.open)}>
      <summary>{home.length} {home.length===1?"fit defender":"fit defenders"} · {braced&&watch?"Both preparations in place":braced||watch?"One preparation left":"You can use both preparations"} · Review defence</summary>
      <p>Buildings and blessings {parts.buildings} · posts {parts.posts} · cage {parts.cage}{!!parts.watch&&" · Stair watch +"+parts.watch} · preparations +{bonus}</p>
      <p>With both preparations and these posts, <strong>{ceiling} defence</strong>{total>ceiling?" · still "+(total-ceiling)+" short":""}.
        The watch adds 2 per fit hero at home, up to {musterLimit}. Sending a crew can reduce that bonus.</p>
      {power>0 ? <>
        <p>Three kills on one floor within three days weaken its band or cut off its support. Crews can share the hunt.</p>
        {review && (m.allies?[m.floor,m.allies]:[m.floor]).map(floor=>{
          const {needed,strength}=patrolPreview(ix,d,m,floor);
          return <p key={floor}><strong>Floor {floor} · {floor===m.floor?"Main band":"Reinforcements"}</strong> · {needed} {needed===1?"kill":"kills"} today
            {" → "}{strength?(strength+shaftRisk(t))+" projected attack":"band scattered"}</p>;
        })}
        <p>Each estimate assumes that hunt alone. Closing the route above a floor can also stop its march.</p>
      </>:<p>No organised attack expected. Ordinary overflow can still reach the wall.</p>}
      {m.siege&&!damageRisk&&<p>A breach of 6 or more can damage a building even if you win.</p>}
      {home.map(h=>h.name).join(", ")||"No defenders"} · heroes who leave cannot help.
      {d.floors.map((f,i)=><div key={i}>{ix.floor(i+1).name} · {neglect(d,i)} day{neglect(d,i)===1?"":"s"} without a patrol
        {f.vanguard?" · raiders from "+ix.floor(f.vanguard).name:""}</div>)}
    </details>
  </section>;
}

function Comparison({town:t,item,price}:{town:TownState;item:string;price:number}){
  const def=ix.item(item);
  const slot=def.slot==="armor"?"armor":"weapon";
  const bill=fullRetainers(ix,t);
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
  const [study,select]=useState("");
  if(t.camp||t.closed)return null;
  const shop=specialist(ix,t);
  const pending=pendingTrade(ix,t);
  const budget=quietWeek(ix,t);
  const margin=(price:number)=>{
    const spare=t.gold-price-budget.total;
    return <span style={{display:"block"}} className={spare<0?"warn":"good"}>{spare<0?-spare+" gold short of a week’s cover":spare+" gold spare after a week’s cover"}</span>;
  };
  const offer=reservationOffer(ix,t),held=heldItem(ix,t);
  function order(kind:Order,label:string,id=""){
    const q=quote(ix,t,kind,id);
    return <Action reason={q.blocked} onClick={async()=>{
      if(kind==="purchase"&&!await askConfirm({
        message:label+" for "+q.price+" gold? "+(t.gold-q.price)+" left. This uses this week’s purchase.",
        ok:"Buy now"
      }))return;
      act(s=>kind==="purchase"&&s!==t?s:commission(ix,s,kind,id));
    }}>
      {label} · {q.price} gold</Action>;
  }
  return <details id="town-services" className="guild-plan small">
    <summary>Town services · upkeep {7*upkeep(t)} gold/week{held?" · reserved until day "+held.until:""}{t.day>=22?" · "+shop.name:""}</summary>
    <p>Upgraded buildings charge every seventh day after payroll. We protect a week of wages.
      Tavern recovery, Temple care and research are each available once a day.</p>
    <details><summary>A week without income · {budget.total} gold</summary>
      <p>Seven days of wages with everyone home {budget.wages} · arrears {budget.arrears} · full upkeep {budget.maintenance} · worn gear at home {budget.repairs}.</p>
      <p>This estimate sets no gold aside. It excludes fresh damage, supplies and unpaid balances on reservations.</p>
    </details>
    <Recovery town={t} act={act}/>
    {standing(t,"library")?<p>
      <select aria-label="Magical research" value={study} onChange={e=>select(e.target.value)}>
        <option value="">Choose a monster</option>
        {researchTopics(ix,t).filter(q=>q.kind==="monster"&&!q.done).map(q=>
          <option key={q.id} value={q.id.slice(8)}>{q.name} · {q.points}/{q.need}</option>)}
      </select>{" "}{order("lesson","Commission magical research · +35 points",study)}
      {margin(125)}
    </p>:<p>Build a Library for commissioned research.</p>}
    {pending&&<p role="status"><strong>{pending.label} · due day {pending.due}</strong><br/>
      {pending.shop.name} · {pending.paid} gold paid. Delivered directly to stores, even if the Market closes.</p>}
    {held&&<section>
      <strong>Reserved · {ix.item(held.shop.item).name} through day {held.until}</strong>
      <Comparison town={t} item={held.shop.item} price={held.balance}/>
      {margin(held.balance)}
      <button className="btn" disabled={!!held.blocked} onClick={()=>act(s=>collectItem(ix,s))}>
        Collect · {held.balance} gold{held.blocked?" · "+held.blocked:""}</button>
    </section>}
    {t.day>=22&&t.services?.purchase!==shop.week&&<section>
      <strong>{shop.name} · {ix.item(shop.item).name} through day {(shop.week+1)*7}</strong>
      <p>Choose one this week. Buy now, reserve the stock or order a delivery.</p>
      <Comparison town={t} item={shop.item} price={shop.price}/>
      {margin(shop.price)}
      {order("purchase","Buy "+ix.item(shop.item).name)}{" "}
      <button className="btn" disabled={!!offer.blocked} onClick={()=>act(s=>reserveItem(ix,s))}>
        Reserve · {offer.deposit} gold{offer.blocked?" · "+offer.blocked:""}</button>
      <div>Non-refundable deposit. Pay the remaining {shop.price-offer.deposit} gold by day {offer.until}.</div>
      <div>Deposit only</div>{margin(offer.deposit)}
      {(["fitted","materials"] as const).map(kind=>{
        const q=tradeOffer(ix,t,kind);
        return <details key={kind} className="guild-plan small">
          <summary>{q.item?"Commission":"Rare materials"} · {q.label} · {q.price} gold</summary>
          {q.item?<Comparison town={t} item={q.item} price={q.price}/>:
            <p>{t.materials[shop.material]??0} in stores · {shop.use}</p>}
          <p>Pay now · arrives day {q.due}</p>
          {margin(q.price)}
          <Action reason={q.blocked} onClick={async()=>{
            const short=budget.total+q.price-t.gold;
            if(await askConfirm({message:"Order "+q.label+" for "+q.price+" gold? Delivery on day "+q.due+
              ". This uses this week’s purchase."+(short>0?" You’ll be "+short+" gold short of a week’s cover.":""),ok:"Place order"}))
              act(s=>placeTrade(ix,s,kind,shop.week));
          }}>Order {q.label} · {q.price} gold</Action>
        </details>;
      })}
    </section>}
    {!held&&t.services?.purchase===shop.week&&<p>Sold out · next trader on day {(shop.week+1)*7+1}</p>}
  </details>;
}
