import {useState} from "react";
import {handoverBlock,handoverLine,passSeal,successors} from "../../sim/town/guildMaster";
import {Portrait,SheetAccess} from "../art/Portrait";
import {datedDay} from "../../sim/town/year";
import {weeklyWage,type Career} from "../../sim/town/retirement";
import type {TownState} from "../../sim/town/state";
import {askConfirm} from "../Confirm";
import {showFold} from "../Fold";
import {ix} from "../game";
import type {Act} from "./shared";

// Use the office held at the handover. A veteran can change jobs after
// leaving office, but the words spoken in the hall should stay the same.
const promise:Record<Career,string>={
  "At home":"From my window I could hear the gate bell. I’ll keep a light on here for the last crew home.",
  Tradesperson:"The first thing I’ll mend is that loose step. Half the town comes up it to see us.",
  Shopkeeper:"I kept a book of debts. I’ll start this one with what we owe the town.",
  "Town guard":"I used to count you through the gate. I’ll still be counting.",
  "Regional representative":"The roads run both ways. There’ll always be a place at this table for our neighbours.",
  Mentor:"You can still bring me your mistakes. I’ll still tell you about mine.",
  "School instructor":"Leave the first bench empty tomorrow. I’ll come down and take questions.",
  Blacksmith:"When you come back with a broken blade, I’ll still be glad it was the blade.",
  Innkeeper:"We’ll keep a place at supper for anyone running late.",
  Advisor:"I’ve spent years telling you what I think. Now it’s my turn to listen."
};

export function SealCeremony({town:t,index}:{town:TownState;index:number}){
  const term=t.masters?.[index];
  const veteran=t.settlement?.retired.find(r=>r.hero.id===term?.id);
  if(!term||!veteran)return null;
  const record=t.records[term.id]!;
  return <section className="seal-ceremony" aria-label="Passing the guild seal">
    <div>
      <SheetAccess.Provider value={null}><Portrait hero={veteran.hero} size={64}/></SheetAccess.Provider>
      <div><strong>{term.name} · Guild master</strong><br/>{datedDay(term.day)}</div>
    </div>
    <p>The clerk read the first entry under {term.name}’s name. Joined day {record.joined}.
      {" "}{record.trips} {record.trips===1?"trip":"trips"}. Then came a space for a new entry.</p>
    <p>{handoverLine(t.masters?.[index-1],term)}</p>
    <blockquote>“{promise[term.from]}”</blockquote>
    <p>{term.name} pressed the seal into the wax. {term.ending?"As you handed over the keys, someone knocked. The new master went to answer.":"The hall broke into cheers. Then someone wanted to know who had the keys."}</p>
  </section>;
}

function EarlierTerm({town,index}:{town:TownState;index:number}){
  const [read,show]=useState(false);
  const term=town.masters![index]!;
  return <details onToggle={e=>show(e.currentTarget.open)}>
    <summary>Day {term.day} · {handoverLine(town.masters![index-1],term)}</summary>
    {read&&<SealCeremony town={town} index={index}/>}
  </details>;
}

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
    {terms.map((m,i)=>m.ending?
      <p key={m.id}>Day {m.day} · {handoverLine(terms[i-1],m)} The closing page keeps the ceremony.</p>:
      m===current&&m.day===t.day?<SealCeremony key={m.id} town={t} index={i}/>:
      <EarlierTerm key={m.id} town={t} index={i}/>).reverse()}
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
