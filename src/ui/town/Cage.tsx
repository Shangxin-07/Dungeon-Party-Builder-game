import {fortifyPrice,modes,serviceInterval,setCage,type Mode} from "../../sim/town/cage";
import type {TownState} from "../../sim/town";
import {showFold} from "../Fold";
import {cageStatus,modeNames,type CageStatus} from "./cageStatus";
import type {Act} from "./shared";
import "./cage.css";

const help:Record<Mode,string>={
  sealed:"New crews walk for free. Booked returns still run.",
  operational:"Normal fares. Adds 1 raid strength while in use.",
  emergency:"Faster searches and emergency extraction at a landing. Surface fares rise 50%, rounded up. Adds 3 raid strength even when idle.",
  fortified:"Normal fares, 2 extra defence and no shaft raids.",
};

function CageHeading({status:s}:{status:CageStatus}) {
  return <span className="cage-heading"><strong>Mine Cage</strong> · <span>{s.state}</span> · <span>floor {s.depth}</span></span>;
}

function Winch({status:s}:{status:CageStatus}) {
  return <span className="winch">
    <span aria-hidden="true" className="winch-track">
      {Array.from({length:serviceInterval},(_,i)=><i key={i} className={i<s.left?"remaining":""}/>)}
    </span>
    <span>{s.wear}</span>
  </span>;
}

export function CageLink({status:s}:{status:CageStatus}) {
  return <button className="btn cage-link" data-alert={s.offline||s.left<=1}
    onClick={()=>showFold("buildings",s.target)}>
    <CageHeading status={s}/>
    {!s.offline && <Winch status={s}/>}
    <span className="cage-action">{s.action}{!s.offline&&!s.left?" · "+s.service+" gold":""} →</span>
  </button>;
}

export function Cage({town,act}:{town:TownState;act:Act}){
  const s=cageStatus(town);
  if(!s||s.offline)return null;
  const short=(price:number)=>town.gold<price?"Short of "+(price-town.gold)+" gold":"";
  const serviceBlock=!s.trips?"No wear":short(s.service);
  const locked=!!town.closed;
  return <details className="cage-panel" id="cage-controls">
    <summary data-alert={s.left<=1}><CageHeading status={s}/><Winch status={s}/></summary>
    <div className="cage-desk">
      <div>
        <strong>Winch · {s.trips}/{serviceInterval} rides since service</strong>
        <p>One ride covers both journeys. Existing returns stay booked.</p>
        <button className="btn" disabled={locked||!!serviceBlock} onClick={()=>act(t=>setCage(t,"service"))}>
          Service winch · {s.service} gold{serviceBlock && " · "+serviceBlock}
        </button>
        {town.foothold&&s.depth===5&&<button className="btn" onClick={()=>showFold("station","foothold")}>
          Second Mine Cage · {town.foothold.lowerCage?
            town.foothold.lowerCage.trips>=serviceInterval?"Service due":town.foothold.lowerCage.enabled?"Enabled":"Off"
            :"Review construction"} →
        </button>}
        {s.reason && <p className="warn">{s.reason}. New crews walk.</p>}
        {s.mode!=="sealed" && <>
          <h4>Return fares by landing</h4>
          {s.cageNote&&<p className="good">{s.cageNote} · included in these fares.</p>}
          <div className="cage-fares">{s.fares.map((cost,i)=>
            <span key={i}>F{i+1} · {cost} gold{cost>town.gold && <small>{short(cost)}</small>}</span>)}</div>
          <p>{s.depth<5 && "Deeper crews walk on from floor "+s.depth+". "}Monsters on skipped floors keep breeding.</p>
        </>}
      </div>
      <div>
        <strong>Tonight · {s.risk?"+"+s.risk+" raid strength":"No extra raid strength"}</strong>
        {s.risk>0 && s.mode!=="emergency" && <p>Crews below still have the shaft booked.</p>}
        <div className="cage-modes" role="group" aria-label="Mine Cage mode">
          {modes.map(m=>{
            const buy=m==="fortified"&&!town.cage?.fortified;
            const cost=buy?" · "+fortifyPrice+" gold":"";
            return <button key={m} className="btn" aria-pressed={s.mode===m}
              disabled={locked||s.mode===m||(buy&&town.gold<fortifyPrice)}
              onClick={()=>act(t=>setCage(t,buy?"fortify":m))}>
              <strong>{buy?"Fortify and switch":modeNames[m]}{cost}{s.mode===m && " · Active"}</strong>
              <span>{help[m]}</span>
              {buy && short(fortifyPrice) && <small>{short(fortifyPrice)}</small>}
            </button>;
          })}
        </div>
      </div>
    </div>
  </details>;
}
