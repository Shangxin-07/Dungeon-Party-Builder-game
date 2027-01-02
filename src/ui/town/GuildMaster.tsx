import {useState} from "react";
import {handoverBlock,handoverLine,passSeal,successors} from "../../sim/town/guildMaster";
import {weeklyWage} from "../../sim/town/retirement";
import type {TownState} from "../../sim/town/state";
import {askConfirm} from "../Confirm";
import {showFold} from "../Fold";
import {ix} from "../game";
import type {Act} from "./shared";

export function GuildMaster({town:t,act}:{town:TownState;act:Act}){
  const [pick,select]=useState("");
  const terms=t.masters??[];
  const current=terms.at(-1);
  const options=successors(t);
  const blocked=handoverBlock(ix,t);
  const chosen=options.find(r=>r.hero.id===pick);
  const wage=chosen&&weeklyWage(chosen.role);
  const cost=chosen&&[
    chosen.role==="At home"?chosen.hero.name+" will leave retirement at home.":chosen.hero.name+" will leave the "+chosen.role+" post.",
    wage?"Their civilian wage of "+wage+" gold a week ends.":"",
    "The master cannot take other work while holding the seal. Savings and family ties stay with them."
  ].filter(Boolean).join(" ");
  async function pass(finish:boolean){
    if(!chosen||!cost||blocked)return;
    const name=chosen.hero.name;
    const ok=await askConfirm({
      message:(current?"Retire "+current.name:"Retire as master")+" and pass the guild seal to "+name+"?",
      notes:[cost,"The outgoing master cannot serve another term. The guild keeps its treasury, obligations and reputation.",
        finish?"The guild continues under "+name+", but this save becomes a permanent record. Save a playable copy first to keep both paths.":
          "Keep playing in this slot as "+name+". The handover is permanent."],
      ok:finish?"Finish campaign":"Confirm succession",cancel:"Keep the seal",danger:true
    });
    if(ok){
      act(u=>passSeal(ix,u,chosen.hero.id,chosen.role,current?.id,finish));
      if(!finish)showFold("memorial","guild-master");
    }
  }
  return <details className="guild-archives" id="guild-master">
    <summary>Guild master · {current?.name??"You"}</summary>
    {terms.map((m,i)=><p key={m.id}>Day {m.day} · {handoverLine(terms[i-1],m)}</p>)}
    {!t.closed&&<>
      <p>Retire as master and choose a veteran to lead the guild. Each can serve once. Keep playing under their seal or leave them the keys and end this campaign.</p>
      {blocked?<><p className="muted">{blocked}</p>
        {!options.length&&<button className="btn" onClick={()=>showFold("roster","retirement")}>Review retired heroes →</button>}
      </>:<>
        <label>Choose a successor
          <select value={chosen?.hero.id??""} onChange={e=>select(e.target.value)}>
            <option value="">Select a retired hero</option>
            {options.map(r=><option key={r.hero.id} value={r.hero.id}>{r.hero.name} · {r.role} · {t.records[r.hero.id]?.trips} trips</option>)}
          </select>
        </label>
        {chosen&&<>
          <p>{cost}</p>
          <p>Reputation, promises, payroll and history pass to the next master. Ending preserves this slot for reading only.</p>
          <button className="btn" onClick={()=>pass(false)}>Pass the seal and continue</button>{" "}
          <button className="btn" onClick={()=>pass(true)}>Pass the seal and end this campaign</button>
        </>}
      </>}
    </>}
  </details>;
}
