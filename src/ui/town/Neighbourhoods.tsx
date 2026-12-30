import {useState} from "react";
import {improveHousing,moveHousehold,movingCost,neighbourhoods,oldStreets} from "../../sim/town/neighbourhoods";
import type {TownState} from "../../sim/town";
import type {Act} from "./shared";

export function Neighbourhoods({town,act,reserve}:{town:TownState;act:Act;reserve:number}){
  const [selected,select]=useState("");
  const {districts,families}=neighbourhoods(town);
  const key=families.has(selected)?selected:families.keys().next().value;
  const home=key?town.homes?.[key]:undefined;
  const current=home?.moves?.at(-1)?.district??oldStreets;
  function funds(cost:number){
    if(cost>town.gold)return <p>Need {cost-town.gold} more gold.</p>;
    return <p>{town.gold-cost} gold left{town.gold-cost<reserve&&<span className="warn"> · Less than a week of full pay</span>}</p>;
  }
  return <details className="guild-plan">
    <summary>Neighbourhoods · {districts.length} open</summary>
    <p>Each door holds one named household. Outer families have separate places. Improving homes adds two doors and brings one more outer resident each safe night until the land fills.</p>
    {districts.map(d=><section key={d.id} id={"district-homes-"+d.id}>
      <h4>{d.name} · {d.tier.name}</h4>
      <p>{d.neighbours.length}/{d.tier.doors} doors occupied · +{1+d.level} outer arrivals per safe night</p>
      {d.neighbours.map(line=><div key={line}>{line}</div>)}
      {d.next&&<>
        <button className="btn" disabled={town.gold<d.next.cost}
          onClick={()=>act(t=>improveHousing(t,d.id,d.level))}>Upgrade {d.name} · {d.next.cost} gold</button>
        <div>{d.next.name} · {d.next.doors} doors</div>
        {funds(d.next.cost)}
      </>}
    </section>)}
    <h4>Move a household</h4>
    {key&&home?<><label>Household <select className="btn" style={{maxWidth:"100%"}} value={key} onChange={e=>select(e.target.value)}>
      {[...families].map(([id,names])=><option key={id} value={id}>{town.homes![id]!.address} · {names.join(", ")}</option>)}
    </select></label>
    <p>{families.get(key)!.join(", ")} · {home.address}</p>
    <p>The whole household moves together. Its shop, savings and assignments follow. Lower door numbers are closer to the pit and can be reached first in a breach.</p>
    {districts.filter(d=>d.id!==current).map(d=>d.vacant?
      <button className="btn" key={d.id} disabled={town.gold<movingCost}
        onClick={()=>act(t=>moveHousehold(t,key,d.id,d.vacant))}>Move to {d.vacant} · {movingCost} gold</button>:
      <p key={d.id}>{d.name} is full.</p>)}
    {current!==oldStreets&&<button className="btn" disabled={town.gold<movingCost}
      onClick={()=>act(t=>moveHousehold(t,key,oldStreets,home.moves![0]!.from))}>
      Return to {home.moves![0]!.from} · {movingCost} gold</button>}
    {funds(movingCost)}
    {home.moves&&<details><summary>Address history</summary>
      {home.moves.map((m,i)=><p key={i}>Day {m.day} · {m.from} → {m.to}</p>)}
    </details>}
    </>:<p>No local households available.</p>}
  </details>;
}
