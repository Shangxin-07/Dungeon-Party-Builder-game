import {Delivery} from "./Delivery";
import {Reserves} from "./Reserves";
import {townReserve} from "../../sim/town/reserves";
import {scheduleParts,nextLoad} from "../../sim/town/freight";
import {freightBatches} from "../../sim/town/freightPlan";
import {servicePrice,setCage} from "../../sim/town/cage";
import {spendingNote} from "../../sim/town/services";
import {StationDuties} from "./StationDuties";
import {availableSupply} from "../../sim/town/stationDuties";
import {unitName,facilities,projects,availability,serviceLimit,setStationService,surfaceAlternative} from "../../sim/town/stationServices";
import {useState} from "react";
import {materialWords,type TownState} from "../../sim/town";
import {footholdRules} from "../../sim/town/foothold";
import {constructionProject,completed,projectIds,type ProjectId,buildStore,freightGoods,freightQuote,sendFreight,setLamps,storeStatus,
  type Direction,type FreightRoute} from "../../sim/town/freight";
import {ix} from "../game";
import {askConfirm} from "../Confirm";
import type {Act} from "./shared";
import "./freight.css";

export function Freight({town,act,page}:{town:TownState;act:Act;page:string}) {
  const [direction,choose]=useState<Direction>("down");
  const [route,via]=useState<FreightRoute>(town.foothold?.route??"hand");
  const [cargo,pack]=useState<Record<string,number>>({});
  const station=town.foothold!;
  const [selected,select]=useState<ProjectId|"store">("store");
  const choices=projectIds().filter(id=>!completed(town,id));
  const expanded=(station.storeLevel??0)>0;
  const canExpand=(station.storeLevel??0)<2;
  const facility=station.construction ? station.construction.facility :
    selected!=="store"&&choices.includes(selected)?selected:canExpand?undefined:choices[0];
  const {store,used,incoming,stock,free,next,buildBlock,missing,paused}=storeStatus(ix,town,facility);
  const q=freightQuote(ix,town,direction,route,cargo);
  const job=station.shipment;
  const plan=station.delivery;
  const held=townReserve(ix,town);
  const usesReserve=direction==="down"&&Object.entries(cargo).some(([id,n])=>n>0&&(town.materials[id]??0)-n<(held[id]??0));
  const logistics=page==="Construction"||page==="Logistics";
  const total=Object.values(missing).reduce((s,n)=>s+n,0);
  const down=direction==="down";
  const count=(n:number)=>n+(n===1?" day":" days");
  const due=(n:number)=>paused?"Paused · "+count(n)+" left":"Due day "+(town.day+n)+" · "+count(n);
  const destination=down?"floor 5":"town";
  const noParts=!free?"Send excess stock back to town to make room.":
    !Object.keys(missing).some(id=>town.materials[id])?"No missing parts in town.":
    !Object.keys(nextLoad(ix,town,route,missing)).length?"All available parts are protected. Review supply reserves or load manually.":undefined;
  async function dispatch(){
    if(q.blocked)return;
    if(await askConfirm({message:"Send "+materialWords(ix,cargo)+" to "+destination+"?",
      notes:[...(usesReserve?["Warning · this shipment spends protected town supplies.",...Object.entries(cargo).flatMap(([id,n])=>{
        const left=(town.materials[id]??0)-n, target=held[id]??0;
        return n&&left<target?[ix.item(id).name+" · "+left+" left in town, "+target+" set aside."]:[];
      })]:[]),route==="hand"?"Hand delivery · free":`Mine Cage · ${q.gold} gold · ${town.gold-q.gold} left · one winch trip`,
        ...(q.note?[q.note]:[]),
        ...(q.gold?[spendingNote(ix,town,q.gold)]:[]),
        due(q.days)+". Goods leave now. The load waits if the foothold closes."],ok:"Dispatch"})){
      act(t=>t===town?sendFreight(ix,t,direction,route,cargo):t);
      pack({});
    }
  }
  async function build(){
    if(!next||buildBlock)return;
    if(await askConfirm({message:"Build the "+next.name.toLowerCase()+" on floor 5?",
      notes:[next.gold+" gold · "+(town.gold-next.gold)+" left",materialWords(ix,next.materials)+" taken from the cache now.",
        spendingNote(ix,town,next.gold),
        due(next.days)+". Construction pauses while closed. No refunds."],ok:"Start building"}))
      act(t=>t===town?buildStore(ix,t,facility):t);
  }
  if(!logistics&&page!=="Services"&&page!=="Residents")return null;
  return <section className="freight" aria-label="Floor 5 supplies">
    {logistics&&<>
    <h4>{store.name} · {used}/{store.capacity}</h4>
    <p>{free} free below{incoming?" · "+incoming+" reserved for delivery":""}</p>
    {plan&&<Delivery town={town} act={act}/>}
    {!plan&&station.projectReserve&&<button className="btn" onClick={()=>act(t=>({...t,foothold:{...t.foothold!,projectReserve:undefined}}))}>Release project reserves · {materialWords(ix,station.projectReserve)}</button>}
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
        <select aria-label="Freight route" value={route} onChange={e=>{const r=e.target.value as FreightRoute;via(r);act(t=>({...t,foothold:{...t.foothold!,route:r}}))}}>
          <option value="hand">On foot · Free</option><option value="cage">Mine Cage</option>
        </select>
      </div>
      {q.note&&<p className="small">{q.note} · applies at dispatch</p>}
      <p>{q.count}/{q.limit} loaded · {q.gold} gold · {count(q.days)}
        {route==="cage"&&" · Uses one winch trip. The shaft is in use tonight."}</p>
      {usesReserve&&<p className="warn">Uses protected supplies. Check reserves before sending.</p>}
      {!plan&&q.blocked==="Winch needs service"&&<button className="btn" disabled={town.gold<servicePrice(town)} onClick={()=>act(t=>setCage(t,"service"))}>Service winch · {servicePrice(town)} gold</button>}
      <button className="btn" disabled={!!q.blocked||!!plan} onClick={dispatch}>Send to {destination}</button>
      {!plan&&q.blocked&&<p className="small" role="status">{q.blocked}</p>}
    </>}
    <Reserves town={town} act={act}/>
    </>}
    {page==="Services"&&<>
    <label><input type="checkbox" checked={!!station.lamps} disabled={!!town.closed}
      onChange={e=>{const on=e.target.checked;act(t=>setLamps(t,on));}}/> Light the return path</label>
    <p className="small">Spend one glowcap per returning crew for up to {footholdRules.lampBonus} extra fatigue relief. Only used when it helps.
      {station.lamps&&<> {availableSupply(town,"glowcap")} spare below for lamps and treatment. An enabled infirmary gets the last spare glowcap. Town reserve · {held.glowcap??0} glowcaps.
        {!availableSupply(town,"glowcap")&&" Normal rest continues."}</>}</p>

    <h4>Return services</h4>
    <p className="small">{expanded?"Switch on the services you want for arrivals from floor 6 or deeper.":"Build the dry store to unlock barracks, an infirmary and a workshop."} Before staffing, each facility can help {serviceLimit(town)===1?"one crew":"two crews"} a day.</p>
    {facilities.map(id=>{
      const service=station.facilities?.[id];
      if(!service)return null;
      const p=projects[id];
      return <div key={id}>
        <label><input type="checkbox" checked={service.enabled} disabled={!!town.closed}
          onChange={e=>{const on=e.target.checked;act(t=>setStationService(t,id,on));}}/>
          {p.name} · {paused?"Paused":availability(town,id)}</label>
        <details><summary>{service.uses} {service.uses===1?"use":"uses"} · {unitName(ix,id)} per crew</summary>
          <p>{p.benefit}</p>
          <p>Supplies used · {service.uses-(service.saved??0)} · Saved by specialists · {service.saved??0}</p>
          <p>Missed crews · {service.short??0} short of supplies · {service.busy??0} at daily limit</p><p className="small">{surfaceAlternative(town,id)}</p>
          {service.last&&<p>Day {service.last.day} · {service.last.crew} · {service.last.detail}</p>}
        </details>
      </div>;
    })}
    </>}
    {page==="Residents"&&<StationDuties town={town} act={act}/>}
    {page==="Construction"&&next&&<div>
      {expanded&&!station.construction&&<label>Build
        <select aria-label="Floor 5 project" value={facility??"store"} onChange={e=>select(e.target.value as ProjectId|"store")}>
          {canExpand&&<option value="store">Vaulted store</option>}
          {choices.map(id=><option key={id} value={id}>{constructionProject(id).name}</option>)}
        </select></label>}
      <h4>{next.name}{"capacity" in next?" · "+next.capacity+" spaces":""}</h4>
      {facility==="signal"||facility==="lowerCage"?<p>{constructionProject(facility).benefit}</p>:facility?<><p>{projects[facility].benefit} Uses {unitName(ix,facility)} per crew helped. Enable after construction.</p>
        <p className="small">{surfaceAlternative(town,facility)}</p></>:<p className="small">{"capacity" in next&&next.capacity===48?"Serve up to two crews per facility each day.":"Unlock three return services and the signal line."}</p>}
      {station.construction?<p>{due(station.construction.daysLeft)}</p>:<>
        <p>{next.gold} gold · {count(next.days)} · {materialWords(ix,next.materials)} from below</p>
        {buildBlock&&<p className="small">{buildBlock}</p>}
        {!job&&!plan&&Object.keys(missing).length>0&&(noParts?<p className="small">{noParts}</p>:<button className="btn" onClick={()=>{
          const load=nextLoad(ix,town,route,missing);
          choose("down");pack(load);
        }}>Load missing parts</button>)}
        {!job&&!plan&&total>0&&total<=free&&<button className="btn" disabled={!!paused} onClick={async()=>{
          const trips=Math.ceil(total/q.limit);
          if(await askConfirm({message:"Schedule parts for "+next.name+"?",notes:[materialWords(ix,missing),
            ...freightBatches(ix,town,missing).flatMap(b=>b.conflict?
              [ix.item(b.id).name+" · Standing target "+b.conflict.current+" includes protected stock. You need "+b.conflict.target+" in town to keep "+b.reserve+" and send "+b.cargo+". Review after scheduling."]:[]),
            trips+(trips===1?" load":" loads")+". Each load waits for a full batch or the final balance.",
            "If sent today · "+q.gold+" gold per load · "+count(q.days)+(q.note?" · "+q.note:"")+".",
            "Each load uses the fare and conditions on its own departure day.",
            "Uses spare stock only. Construction still needs your approval."],ok:"Schedule deliveries"}))
            act(t=>t===town?scheduleParts(ix,t,route,facility):t);
        }}>Deliver all required components</button>}
        <button className="btn" disabled={!!buildBlock||!!plan} onClick={build}>Build {next.name.toLowerCase()}</button>
      </>}
    </div>}
  </section>;
}
