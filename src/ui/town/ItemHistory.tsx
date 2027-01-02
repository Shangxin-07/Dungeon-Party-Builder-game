import {useState,type ReactNode} from "react";
import type {EquipSlot,Hero} from "../../sim/hero";
import {validInscription} from "../../sim/equipment";
import {canName,historyOf,nameWeapon,type ItemHistory} from "../../sim/town/itemHistory";
import type {TownState} from "../../sim/town";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import type {Act} from "./shared";

export function ItemRecord({record:r,icon}:{record:ItemHistory;icon?:ReactNode}){
  const count=r.bearers.reduce((n,b)=>n+b.trips,0);
  return <details className="guild-plan small" style={{overflowWrap:"anywhere"}}>
    <summary>{icon}{r.name} · {count} {count===1?"trip":"trips"} · {r.bearers.length} {r.bearers.length===1?"bearer":"bearers"}</summary>
    <p>Day {r.day} · {r.origin}</p>
    {r.bearers.slice().reverse().map((b,i)=><p key={b.id}>
      <strong>{b.name}</strong>{i===0?" · Last bearer":""} · first carried on day {b.first}
      {b.inheritedFrom&&" · Inherited from "+b.inheritedFrom}
      <br/>{b.trips} {b.trips===1?"trip":"trips"}{b.deepest>0&&" · Deepest floor "+b.deepest}
    </p>)}
    {r.transfers?.map((x,i)=><div key={i}>Day {x.day} · {x.from.name} → {x.to.name}{x.inherited?" · inherited":""}</div>)}
    {r.victory&&<p>Day {r.victory.day} · Carried when {r.victory.crew} defeated {r.victory.foe}.</p>}
    {r.recovered&&<p>Last recovered on day {r.recovered}</p>}
    {r.end&&<p>{r.end.action} on day {r.end.day}</p>}
  </details>;
}

export function StoredHistory({town,id}:{town:TownState;id:string}){
  const record=historyOf(town,ix.item(id));
  return record?<ItemRecord record={record}/>:null;
}

export function Inscription({town,h,slot,id,act}:{town:TownState;h:Hero;slot:EquipSlot;id:string;act:Act}){
  const [input,write]=useState("");
  const name=input.trim().normalize("NFC").replace(/ +/g," ");
  if(town.camp||town.closed||!canName(ix.item(id)))return null;
  const taken=town.itemHistories?.["named:"+name.toLowerCase()];
  const why=taken?"That name is already in the guild records.":!validInscription(name)?"Start with a letter or number. Use letters, numbers, spaces, apostrophes or hyphens.":"";
  return <details className="guild-plan small">
    <summary>Name this weapon</summary>
    <p>Give this one weapon a permanent name. Its history starts today and stays with it through repairs, reforging and changes of owner.</p>
    <label>Weapon name · up to 24 characters
      <input style={{width:"100%",boxSizing:"border-box",minHeight:44}} value={input} maxLength={24} onChange={e=>write(e.target.value)}/>
    </label>
    {!!input&&why&&<p className="warn">{why}</p>}
    <button type="button" className="btn" disabled={!!why} onClick={async()=>{
      if(await askConfirm({message:"Name "+h.name+"’s "+ix.item(id).name+" “"+name+"” permanently?",ok:"Name weapon"}))
        act(t=>nameWeapon(ix,t,h.id,slot,id,name));
    }}>Name weapon</button>
  </details>;
}
