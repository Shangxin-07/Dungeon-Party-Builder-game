import {useState} from "react";
import {heroNames} from "../../content";
import type {TownState} from "../../sim/town";
import {dreams,callBlock,callFriend,contact,retire,retireBlock,roles,savings,toggleCare,trips,workplace} from "../../sim/town/settlement";
import {standing} from "../../sim/town/read";
import {ix} from "../game";
import type {Act} from "./shared";

export function Settlement({town:t,act}:{town:TownState;act:Act}){
  const [confirm,setConfirm]=useState("");
  const goals=dreams(t);
  const crew=t.roster.filter(h=>!h.porter);
  const ready=crew.filter(h=>!callBlock(t,h)).length;
  return <details className="guild-plan small">
    <summary>Life in town · savings & ambitions{ready?" · "+ready+" can invite someone":""}</summary>
    <p>Pay and shares go into personal purses. Each week one person can buy missing kit or give a friend a gift. Your treasury is untouched.</p>
    <label><input type="checkbox" checked={!!t.settlement?.careful} onChange={()=>act(toggleCare)}/> Quiet outings · no wagers, forbidden reading or sparring injuries on routine visits</label>
    <p>After five trips, each veteran can invite someone once. Sign them within five days for 20 gold less. After ten trips you can approve a permanent job.</p>
    <p>Weekly benefits while the building stands · Blacksmith adds one iron band, Innkeeper gives +1 morale at home, Advisor gives +1 to those home with fewer than five trips. A dream job doubles the benefit.</p>
    {t.settlement?.retired.map(({hero,role,day})=><p key={role}><b>{hero.name} · {role}</b> since day {day} · {savings(t,hero)} gold {standing(t,workplace(role))?"":"· awaiting repair"}</p>)}
    {crew.map(h=>{
      const block=callBlock(t,h);
      return <div key={h.id}>
        <p><b>{h.name}</b> · {savings(t,h)} gold · {trips(t,h)} {trips(t,h)===1?"trip":"trips"} · dreams of becoming {goals[h.id]}</p>
        {trips(t,h)>=5&&(block?<span>{block}</span>:<button onClick={()=>act(u=>callFriend(ix,u,h.id,heroNames))}>Invite {h.name}’s {contact(h)}</button>)}
        {trips(t,h)>=10&&<div className="row-buttons">{roles.map(role=>{
          const reason=retireBlock(t,h,role);
          const key=h.id+"/"+role;
          return confirm===key&&!reason?<div key={role}>
            <p>{h.name} will leave the roster permanently, return all kit and become {role}.</p>
            <button onClick={()=>{setConfirm("");act(u=>retire(u,h.id,role));}}>Confirm retirement</button>
            <button onClick={()=>setConfirm("")}>Cancel</button>
          </div>:<button key={role} disabled={!!reason} onClick={()=>setConfirm(key)}>{role}{reason?" · "+reason:""}</button>;
        })}</div>}
      </div>;
    })}
  </details>;
}
