import {useState} from "react";
import {materialWords,type TownState} from "../../sim/town";
import {footholdRules} from "../../sim/town/foothold";
import {buildStore,freightGoods,freightQuote,sendFreight,setLamps,storeStatus,
  type Direction,type FreightRoute} from "../../sim/town/freight";
import {ix} from "../game";
import {askConfirm} from "../Confirm";
import type {Act} from "./shared";
import "./freight.css";

export function Freight({town,act}:{town:TownState;act:Act}) {
  const [direction,choose]=useState<Direction>("down");
  const [route,via]=useState<FreightRoute>("hand");
  const [cargo,pack]=useState<Record<string,number>>({});
  const station=town.foothold!;
  const {store,used,incoming,stock,free,next,buildBlock,missing,paused}=storeStatus(ix,town);
  const q=freightQuote(ix,town,direction,route,cargo);
  const job=station.shipment;
  const down=direction==="down";
  const count=(n:number)=>n+(n===1?" day":" days");
  const due=(n:number)=>paused?"Paused · "+count(n)+" left":"Due day "+(town.day+n)+" · "+count(n);
  const destination=down?"floor 5":"town";
  const noParts=!free?"Send excess stock back to town to make room.":
    !Object.keys(missing).some(id=>town.materials[id])?"No missing parts in town.":undefined;
  async function dispatch(){
    if(q.blocked)return;
    if(await askConfirm({message:"Send "+materialWords(ix,cargo)+" to "+destination+"?",
      notes:[route==="hand"?"Hand delivery · free":`Mine Cage · ${q.gold} gold · ${town.gold-q.gold} left · one winch trip`,
        due(q.days)+". Goods leave now. The load waits if the foothold closes."],ok:"Dispatch"})){
      act(t=>t===town?sendFreight(ix,t,direction,route,cargo):t);
      pack({});
    }
  }
  async function build(){
    if(!next||buildBlock)return;
    if(await askConfirm({message:"Build the "+next.name.toLowerCase()+" on floor 5?",
      notes:[next.gold+" gold · "+(town.gold-next.gold)+" left",materialWords(ix,next.materials)+" taken from the cache now.",
        due(next.days)+". Construction pauses while closed. No refunds."],ok:"Start building"}))
      act(t=>t===town?buildStore(ix,t):t);
  }
  return <section className="freight" aria-label="Floor 5 supplies">
    <h4>{store.name} · {used}/{store.capacity}</h4>
    <p>{free} free below{incoming?" · "+incoming+" reserved for delivery":""}</p>
    <table className="freight-goods" aria-label="Supplies in town and below">
      <thead><tr><th scope="col">Supplies</th><th scope="col">Town</th><th scope="col">Below</th>{!job&&<th scope="col">Load</th>}</tr></thead>
      <tbody>
      {freightGoods.map(id=>{
        const name=ix.item(id).name;
        const available=(down?town.materials:stock)[id]??0;
        return <tr key={id}>
          <th scope="row">{name}</th><td>{town.materials[id]??0}</td><td>{stock[id]??0}</td>
          {!job&&<td><input type="number" min={0} max={available} inputMode="numeric" aria-label={"Load "+name}
            value={cargo[id]||""} placeholder="0" onChange={e=>pack({...cargo,[id]:Number(e.target.value)})}/></td>}
        </tr>;
      })}
      </tbody>
    </table>
    {job?<p role="status"><strong>{job.route==="hand"?"On foot":"Cage freight"} to {job.direction==="down"?"floor 5":"town"}</strong>
      <br/>{materialWords(ix,job.cargo)} · {due(job.daysLeft)}</p>:<>
      <div className="freight-actions">
        <select aria-label="Freight direction" value={direction} onChange={e=>{choose(e.target.value as Direction);pack({});}}>
          <option value="down">Town → Floor 5</option><option value="up">Floor 5 → Town</option>
        </select>
        <select aria-label="Freight route" value={route} onChange={e=>via(e.target.value as FreightRoute)}>
          <option value="hand">On foot · Free</option><option value="cage">Mine Cage</option>
        </select>
      </div>
      <p>{q.count}/{q.limit} loaded · {q.gold} gold · {count(q.days)}
        {route==="cage"&&" · Uses one winch trip. The shaft is in use tonight."}</p>
      <button className="btn" disabled={!!q.blocked} onClick={dispatch}>Send to {destination}</button>
      {q.blocked&&<p className="small" role="status">{q.blocked}</p>}
    </>}
    <label><input type="checkbox" checked={!!station.lamps} disabled={!!town.closed}
      onChange={e=>{const on=e.target.checked;act(t=>setLamps(t,on));}}/> Light the return path</label>
    <p className="small">Spend one glowcap per returning crew for up to {footholdRules.lampBonus} extra fatigue relief. Only used when it helps.
      {station.lamps&&!stock.glowcap&&" Out of glowcaps below. Normal rest continues."}</p>
    {next&&<div>
      <h4>{next.name} · {next.capacity} spaces</h4>
      {station.construction?<p>{due(station.construction.daysLeft)}</p>:<>
        <p>{next.gold} gold · {count(next.days)} · {materialWords(ix,next.materials)} from below</p>
        {buildBlock&&<p className="small">{buildBlock}</p>}
        {!job&&Object.keys(missing).length>0&&(noParts?<p className="small">{noParts}</p>:<button className="btn" onClick={()=>{
          let left=Math.min(q.limit,free);
          const load:Record<string,number>={};
          for(const [id,n] of Object.entries(missing)){
            load[id]=Math.min(n,town.materials[id]??0,left);
            left-=load[id]!;
          }
          choose("down");pack(load);
        }}>Load missing parts</button>)}
        <button className="btn" disabled={!!buildBlock} onClick={build}>Build {next.name.toLowerCase()}</button>
      </>}
    </div>}
  </section>;
}
