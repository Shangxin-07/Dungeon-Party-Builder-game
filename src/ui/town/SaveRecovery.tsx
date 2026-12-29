import {datedDay} from "../../sim/town/year";
import {useState} from "react";
import type {TownState} from "../../sim/town";
import {indexed,recoveryPoints,skipped,type Point} from "../campaignDB";
import {askConfirm} from "../Confirm";
import {downloadPoint,fileSize,inspectSlot} from "../saves";

function preview(slot:number,point:Point){
  const state=inspectSlot(slot,point.raw);
  const label=state.state==="ok"
    ? datedDay(state.town.day)+" · "+state.town.gold+" gold · "+state.town.roster.length+" heroes"
    : "Cannot restore this version";
  return {...point,label,size:fileSize(point.raw),valid:state.state==="ok"};
}

export function SaveRecovery({slot,restore}:{
  slot:number;
  restore:(town:TownState)=>Promise<void>;
}){
  const [list,setList]=useState<ReturnType<typeof preview>[]>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  if(!indexed())return null;
  async function refresh(){
    setError("");
    setList(undefined);
    try{
      const entries=await recoveryPoints(slot);
      setList(entries.map(point=>preview(slot,point)));
    }catch{
      setError("Could not read recovery points. Reload and try again.");
    }
  }
  async function choose(point:ReturnType<typeof preview>){
    const selected=inspectSlot(slot,point.raw);
    if(selected.state!=="ok")return;
    if(!await askConfirm({
      message:"Restore slot "+slot+" to "+point.label+"? This replaces the current save. A recovery point keeps the previous save if present.",
      ok:"Restore slot "+slot,danger:true,
    }))return;
    setBusy(true);
    try{
      await restore(selected.town);
    }finally{setBusy(false);}
  }
  return <details className="recovery" onToggle={e=>{if(e.currentTarget.open)void refresh();else setList(undefined);}}>
    <summary>Recovery points · Slot {slot}</summary>
    <small>Up to three previous saves. A new day or replacement rolls out the oldest. Download a file to keep it permanently.</small>
    {skipped.has(slot)&&<p className="warn">Low storage. The latest daily point was skipped.</p>}
    {error?<p role="alert">{error}</p>:!list?<p role="status">Checking saves…</p>:list.length===0?<p>No recovery points yet.</p>:
      list.map((point,i)=><div key={i} className="recovery-row">
        <strong>{point.label}</strong>
        <small>{point.reason} · {new Date(point.at).toLocaleString()} · {point.size}</small>
        <div>
          <button type="button" className="btn" onClick={()=>downloadPoint(slot,point.raw,point.at)}>Download</button>
          {point.valid&&<button type="button" className="btn" disabled={busy} onClick={()=>choose(point)}>Restore</button>}
        </div>
      </div>)}
  </details>;
}
