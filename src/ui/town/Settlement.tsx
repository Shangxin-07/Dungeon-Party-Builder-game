import {Portrait} from "../art/Portrait";
import {showFold} from "../Fold";
import {tales,nextFloor} from "../../sim/town/stories";
import {inviteAt,retireAt,obligations,passOn,successors,unfinished} from "../../sim/town/settlement";
import {useState} from "react";
import { campaignNames as heroNames } from "../../content/names";
import type {TownState} from "../../sim/town";
import {dreams,callBlock,callFriend,contact,retire,retireBlock,roles,savings,toggleCare,trips,workplace} from "../../sim/town/settlement";
import {recallGuest} from "../../sim/town/settlement";
import {rosterSize,standing} from "../../sim/town/read";
import {ix} from "../game";
import type {Act} from "./shared";

export function Settlement({town:t,act}:{town:TownState;act:Act}){
  const [confirm,setConfirm]=useState("");
  const [heir,setHeir]=useState("");
  const [ceremony,celebrate]=useState("");
  const goals=dreams(t);
  const crew=t.roster.filter(h=>!h.porter);
  const ready=t.roster.length>=rosterSize(ix,t)?0:crew.filter(h=>!callBlock(t,h)).length;
  return <details className="guild-plan small">
    <summary>Life in town · savings & ambitions{crew.some(h=>trips(t,h)>=retireAt(t,h))?" · retirement":""}{ready?" · "+ready+" can invite someone":""}</summary>
    <p>Pay and shares go into personal purses. Each week one person can buy missing kit or give a friend a gift. Your treasury is untouched.</p>
    <label><input type="checkbox" checked={!!t.settlement?.careful} onChange={()=>act(toggleCare)}/> Quiet outings · no wagers, forbidden reading or sparring injuries on routine visits</label>
    {t.evenings?.contacts?.filter(v=>!v.recalled&&crew.some(h=>h.id===v.from)).map(v=><div key={v.hero.id}>
      {v.name}’s {v.relation} · {v.hero.name} <button disabled={!!t.evenings?.visitor||t.evenings?.pending?.kind==="invite"||t.roster.length>=rosterSize(ix,t)}
        onClick={()=>act(u=>recallGuest(ix,u,v.hero.id))}>Invite back once · 5 days</button></div>)}
    <p>Invite once per veteran. Retirement timing varies with ambition, injuries, morale and personal goals. Only you can approve it.</p>
    <p>Retirees coach lower-level heroes in classes they know. Each pupil can earn +10% base expedition XP on three trips while the mentor’s workplace is open.</p>
    <p>Weekly benefits while the building stands · Blacksmith adds one iron band, Innkeeper gives +1 morale at home, Advisor gives +1 to those home with fewer than five trips. A dream job doubles the benefit.</p>
    {t.settlement?.retired.map(({hero,role,day,farewell})=><details key={role} open={ceremony===hero.id}>
      <summary>{hero.name} · {role} since day {day}</summary>
      <Portrait hero={hero} size={88}/><strong> A toast to {hero.name}</strong>
      <p>{ix.cls(hero.classId).name} · {trips(t,hero)} trips · deepest floor {t.records[hero.id]?.deepest} · {savings(t,hero)} gold</p>
      <p>{farewell}</p>
      {t.stories?.threads.filter(q=>q.who===hero.id).map(q=><p key={q.key}>{tales[q.key].title} · {q.ending} {q.heirName&&"Passed to "+q.heirName} {q.finale}
        {!q.finale&&!t.roster.some(h=>h.id===q.heir)&&successors(t,hero.id).map(x=><button key={x.id} onClick={()=>act(u=>passOn(u,hero.id,x.id))}>Pass to {x.name}</button>)}</p>)}
      {!standing(t,workplace(role))&&"Awaiting repair"}
      <button className="link" onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Review succession</button>
    </details>)}
    {crew.map(h=>{
      const block=callBlock(t,h)??(t.roster.length>=rosterSize(ix,t)?"Roster full":undefined),when=retireAt(t,h),due=trips(t,h)>=when;
      const tasks=obligations(t,h),quests=unfinished(t,h.id),options=successors(t,h.id);
      return <div key={h.id}>
        <p><b>{h.name}</b> · {savings(t,h)} gold · {trips(t,h)} {trips(t,h)===1?"trip":"trips"} · dreams of becoming {goals[h.id]}</p>
        <div>Invitation at {inviteAt(h)} trips · Retirement at {when}</div>{trips(t,h)>=inviteAt(h)&&(block?<span>{block}</span>:<button onClick={()=>act(u=>callFriend(ix,u,h.id,heroNames))}>Invite {h.name}’s {contact(h)}</button>)}
        {due&&tasks.map((v,i)=><button className="link" key={i} onClick={()=>v.fold==="event"?window.dispatchEvent(new Event("dpb-review-evening")):showFold(v.fold,v.target??v.fold+"-heading")}>{v.text} →</button>)}
        {due&&!tasks.length&&<div className="row-buttons">{roles.map(role=>{
          const reason=retireBlock(t,h,role);
          const key=h.id+"/"+role;
          return confirm===key&&!reason?<div key={role}>
            {goals[h.id]!==role&&<p>Preferred role · {goals[h.id]}. This job grants the standard weekly benefit.</p>}
            <p>{h.name} will leave the roster permanently, return all kit and become {role}.</p>
            {quests.length>0&&<><p>Unfinished · {quests.map(q=>tales[q.key].title+" · floor "+(q.stage==="done"?nextFloor(q):tales[q.key].floor)).join(", ")}</p>
              <label>Story successor <select value={heir} onChange={e=>setHeir(e.target.value)}><option value="">Decide later</option>{options.map(x=><option key={x.id} value={x.id}>{x.name} · {ix.cls(x.classId).name}</option>)}</select></label></>}
            <button onClick={()=>{setConfirm("");celebrate(h.id);act(u=>retire(u,h.id,role,heir||undefined));}}>Confirm retirement</button>
            <button onClick={()=>setConfirm("")}>Cancel</button>
          </div>:<button key={role} disabled={!!reason} onClick={()=>{setHeir("");setConfirm(key);}}>{role}{reason?" · "+reason:""}</button>;
        })}</div>}
      </div>;
    })}
  </details>;
}
