import {useState} from "react";
import type {Speech,Ledger} from "./conversations";

const sections=["Urgent","Personal","Guidance","Chatter"] as const;
export function category(m:Speech){
  if (m.priority === "urgent") return "Urgent";
  if (m.priority === "chatter") return "Chatter";
  if (m.hero || m.request || m.evening || m.priority === "request" || m.priority === "story") return "Personal";
  return "Guidance";
}
export function Inbox({queue,book,open}:{queue:Speech[];book:Ledger;open:(id:string)=>void}){
  const items=queue.filter(m=>m.id!=="quiet");
  const [section,set]=useState(()=>sections.find(s=>items.some(m=>category(m)===s))??"Guidance");
  const seen=(m:Speech)=>book.journal.some(x=>(m.id==="tour"?x.id.startsWith("tour-"):x.id===m.id)&&x.text===m.text);
  const rows=items.filter(m=>category(m)===section).sort((a,b)=>
    Number(b.priority==="urgent")-Number(a.priority==="urgent")||Number(seen(a))-Number(seen(b)));
  return <>
    <strong>Inbox</strong>
    <div className="speaker-nav" style={{flexWrap:"wrap"}}>{sections.map(s=><button key={s} aria-pressed={section===s}
      onClick={()=>set(s)}>{s} · {items.filter(m=>category(m)===s).length}</button>)}</div>
    <div className="guild-book" key={section}>
      {!rows.length&&<p>Nothing waiting here.</p>}
      {rows.map(m=><section key={m.id}>
        <button className="link small" style={{textAlign:"left",whiteSpace:"normal"}} onClick={()=>open(m.id)}>
          {m.evening?"Timed · ":""}{m.priority==="urgent"?"Urgent · ":!seen(m)?"New · ":""}{m.hero?.name??"Advisor"} · {m.title}
        </button>
        <div className="muted small">{m.text.length>86?m.text.slice(0,83)+"…":m.text}</div>
      </section>)}
    </div>
    <small>Open a message to respond. Past conversations are in Journal.</small>
  </>;
}
