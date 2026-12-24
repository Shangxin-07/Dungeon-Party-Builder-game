import { useState } from "react";
import type { TownState } from "../../sim/town";
import { readStored } from "../stored";
import { Modal } from "../Controls";
import { Portrait } from "../art/Portrait";
import { ix } from "../game";
import { Badge } from "../town/Alignment";
import { deadline, ledgerFor } from "./conversations";
import { history, mailbox, speakerName } from "./mail";
import "./inbox.css";

export { category, seen, unreadMail } from "./mail";
export type Shelf="Decisions"|"Stories"|"Paused"|"Advice"|"Archive";
export function openInbox(shelf:Shelf="Decisions") {
  window.dispatchEvent(new CustomEvent("dpb-inbox",{detail:shelf}));
}

export function Inbox({town,initial,read,close}:{
  town:TownState;initial:Shelf;read:(id:string)=>void;close:()=>void;
}) {
  const [shelf,setShelf]=useState(initial);
  const [search,find]=useState("");
  const [onlyNew,toggle]=useState(false);
  const {tasks,paused,stories,unread,advice}=mailbox(ix,town);
  const chatter=readStored("dpb-ui-chatter")!=="off";
  const rows=shelf==="Advice"?advice.filter(m=>chatter||m.priority!=="chatter").map(m=>({m,label:m.action?.label??"Advice"})):
    shelf==="Stories" ? (onlyNew?unread:[...unread,...stories.filter(m=>!unread.includes(m))]).map(m=>({m,label:unread.includes(m)?"New":"Read"})) :
    (shelf==="Paused"?paused:tasks).map(d=>({m:d.m,label:deadline(town.day,d)}));
  const matches=(...fields:string[])=>fields.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const letters=rows.filter(({m})=>matches(speakerName(town,m),m.title,m.text));
  const past=shelf==="Archive"?history(ledgerFor(town)).filter(l=>matches(l.name,l.title,l.text)):[];
  const tabs:Record<Shelf,string>={
    Decisions:"Decisions ("+tasks.length+")", Stories:"Stories ("+unread.length+" new)",
    Paused:"Paused ("+paused.length+")", Advice:"Advice", Archive:"Archive"
  };
  return <Modal name="Guild inbox" kind="inbox" close={close}>
    <section className="mailbox">
      <header><h2>Guild inbox · Day {town.day}</h2><button className="btn" onClick={close}>Close</button></header>
      <nav aria-label="Inbox sections">
        {(Object.keys(tabs) as Shelf[]).map(s=><button key={s} aria-pressed={shelf===s}
          onClick={()=>{setShelf(s);find("");toggle(false);}}>{tabs[s]}</button>)}
      </nav>
      <div className="mail-list" key={shelf}>
        <label>Search <input type="search" value={search} placeholder="Name or words" onChange={e=>find(e.target.value)}/></label>
        {shelf==="Stories"&&<label><input type="checkbox" checked={onlyNew} onChange={e=>toggle(e.target.checked)}/> New only</label>}
        {shelf==="Archive"?<>
          <p className="muted small">Recent correspondence and conversations · read only</p>
          {past.map((l,i)=><details key={l.id+l.day+i}>
            <summary>Day {l.day} · {l.name} · {l.title}</summary><p className="ledger-page">{l.text}</p>
          </details>)}
        </>:letters.map(({m,label})=>
          <button className="mail-row" key={m.id} onClick={()=>read(m.id)}>
            {m.hero&&<Portrait hero={m.hero} size={52}/>}
            <span><strong>{speakerName(town,m)}</strong> {m.hero&&<Badge hero={m.hero}/>}
              <span className="mail-title">{m.title}</span>
              <span className="small">{label}</span>
            </span>
          </button>)}
        {!(shelf==="Archive"?past:letters).length&&<p>{search.trim()?"No matches in this section.":
          shelf==="Decisions"?"No decisions waiting.":shelf==="Paused"?"No choices on hold.":"No messages here."}</p>}
      </div>
    </section>
  </Modal>;
}
