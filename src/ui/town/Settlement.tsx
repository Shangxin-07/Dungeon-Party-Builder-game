import {inviteAt,dreams,callBlock,callFriend,contact,savings,toggleCare,trips,recallGuest} from "../../sim/town/settlement";
import {rosterSize} from "../../sim/town/read";
import { campaignNames as heroNames } from "../../content/names";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import type {Act} from "./shared";

export function Settlement({town:t,act}:{town:TownState;act:Act}){
  const goals=dreams(t);
  const crew=t.roster.filter(h=>!h.porter);
  const ready=t.roster.length>=rosterSize(ix,t)?0:crew.filter(h=>!callBlock(t,h)).length;
  return <details className="guild-plan small">
    <summary>Life in town · savings & ambitions{ready?" · "+ready+" can invite someone":""}</summary>
    <p>Pay and shares go into personal purses. Each week one person can buy missing kit or give a friend a gift. Your treasury is untouched.</p>
    <label><input type="checkbox" checked={!!t.settlement?.careful} onChange={()=>act(toggleCare)}/> Quiet outings · no wagers, forbidden reading or sparring injuries on routine visits</label>
    {t.evenings?.contacts?.filter(v=>!v.recalled&&crew.some(h=>h.id===v.from)).map(v=><div key={v.hero.id}>
      {v.name}’s {v.relation} · {v.hero.name} <button disabled={!!t.evenings?.visitor||t.evenings?.pending?.kind==="invite"||t.roster.length>=rosterSize(ix,t)}
        onClick={()=>act(u=>recallGuest(ix,u,v.hero.id))}>Invite back once · 5 days</button></div>)}
    <p>Invite once per veteran.</p>
    {crew.map(h=>{
      const block=callBlock(t,h)??(t.roster.length>=rosterSize(ix,t)?"Roster full":undefined);
      return <div key={h.id}>
        <p><b>{h.name}</b> · {savings(t,h)} gold · {trips(t,h)} {trips(t,h)===1?"trip":"trips"} · dreams of becoming {goals[h.id]}</p>
        <div>Invitation at {inviteAt(h)} trips</div>{trips(t,h)>=inviteAt(h)&&(block?<div>{block}</div>:<button onClick={()=>act(u=>callFriend(ix,u,h.id,heroNames))}>Invite {h.name}’s {contact(h)}</button>)}
      </div>;
    })}
  </details>;
}
