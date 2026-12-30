import {useState} from "react";
import {burialCost,bury,type TownState} from "../../sim/town";
import type {Memorial} from "../../sim/town/state";
import type {Body} from "../../sim/fallen";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import {Portrait} from "../art/Portrait";
import {ix} from "../game";
import {Badge} from "./Alignment";
import {funeralReadings,remembrance} from "./remembrance";
import type {Act} from "./shared";
import "./funeral.css";

type Farewell=NonNullable<Memorial["funeral"]>;

function Reading({reading}:{reading:Farewell["reading"]}){
  return reading?<blockquote>{reading.words}<footer>{reading.source} · Day {reading.day}</footer></blockquote>:null;
}

export function GraveWords({farewell}:{farewell:Farewell}){
  return <div className="grave-words">
    {farewell.inscription&&<p>{farewell.inscription}</p>}
    {farewell.reading?<Reading reading={farewell.reading}/>:<small>The guild kept a moment of silence.</small>}
  </div>;
}

// A recovered body now lies in town. The memorial retains the loss location.
export function lossPlace(m?:Memorial,body?:Body){
  if(m?.cause==="raid")return "Defending the town";
  const floor=m?.floor || body?.floor;
  return floor ? "Floor "+floor+" · "+ix.floor(floor).name : "In town";
}

export function Funeral({town,heroId,body,act,close}:{
  town:TownState;heroId:string;body?:Body;act:Act;close:()=>void;
}){
  const [choice,setChoice]=useState(0);
  const [inscription,setInscription]=useState("");
  const m=town.memorial.find(x=>x.heroId===heroId);
  const hero=body?.hero;
  if(!body&&(!m?.funeral||m.buried==null))return null;
  const info=m&&remembrance(town,m);
  const readings=m?funeralReadings(town,m):[];
  const reading=readings[choice];
  const name=hero?.name??m!.name;
  const alignment=hero?.alignment??info?.alignment;
  const classId=hero?.classId??m!.classId;
  const cost=burialCost(ix,town);
  const record=info?.record??town.records[heroId];
  const place=lossPlace(m,body);
  const title=body?"Arrange a funeral":"In memory";
  return <Modal key={title} kind="inbox" name={title+" · "+name} close={close}>
    <section className="funeral">
      <header>{title} · Day {body?town.day:m!.buried}</header>
      <div className="funeral-scroll">
        <div className="funeral-face">
          <Portrait age={m?.portraitAge} hero={hero??{id:heroId,name,classId,alignment,identity:m?.identity,portraitVariant:m?.portraitVariant}} size={80}/>
          <div><h2>{name} {hero?.surname??info?.surname}</h2>
            {alignment&&<Badge hero={{alignment}}/>} {ix.cls(classId).name}
          </div>
        </div>
        <p>Fell on day {body?.died??m!.day} · {place}{info?.party&&" · "+info.party}</p>
        {record&&<p>{info?.first?"First shift · ":""}Joined day {record.joined} · {record.trips} {record.trips===1?"trip":"trips"} · {record.kills} {record.kills===1?"kill":"kills"}</p>}
        {body?<><p className="funeral-cost"><strong>Burial is permanent.</strong> {body.risen?"Already risen.":"The Temple can no longer bring "+name+" back after burial."} The guild at home takes heart.</p>
          {readings.length>0?<><label>Reading
            <select value={choice} onChange={e=>setChoice(Number(e.target.value))}>
              {readings.map((r,i)=><option key={i} value={i}>{i+1}. {r.words.replace(/\s+/g," ").trim().slice(0,72)}{r.words.length>72?"…":""} · {r.source} · Day {r.day}</option>)}
              <option value={-1}>A moment of silence</option>
            </select>
          </label><Reading reading={reading}/></>:<p>The guild will keep a moment of silence.</p>}
          <label>Inscription · optional ({inscription.length}/140)
            <textarea rows={2} value={inscription} maxLength={140}
              onChange={e=>setInscription(e.target.value)} placeholder="What should the guild remember?"/>
          </label>
        </>:<>
          <div className="grave-date">
            <svg aria-hidden="true" viewBox="0 0 20 24" width="40" height="48" shapeRendering="crispEdges">
              <path fill="#bc8545" d="M7 1h6v2H7zM6 3h2v4H6zm6 0h2v4h-2zM5 6h10v2H5zM3 8h14v2H3zM4 10h12v10H4zM3 20h14v2H3z"/>
              <path fill="#412c24" d="M6 10h8v10H6z"/>
              <path fill="#ffb43f" d="M10 11h1v3h2v4H7v-3h2v-2h1z"/>
              <path fill="#fff4bd" d="M9 15h2v3H9zM4 8h9v1H4z"/>
            </svg>
            Laid to rest in the Graveyard
          </div>
          <GraveWords farewell={m!.funeral!}/>
        </>}
      </div>
      <div className="funeral-actions">
        <button className="btn" onClick={close}>{body?"Cancel":"Close"}</button>
        {body?<button className="btn btn-main" disabled={cost===undefined||town.gold<cost}
          onClick={()=>act(t=>bury(ix,t,body.id,{reading,inscription}))}>Lay {name} to rest · {cost} gold</button>:
          <button className="btn btn-main" onClick={()=>{close();showFold("memorial","memory-"+heroId)}}>Visit Memorial →</button>}
      </div>
    </section>
  </Modal>;
}
