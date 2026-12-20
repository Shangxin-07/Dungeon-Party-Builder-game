import {useState} from "react";
import type {Speech,Ledger} from "./conversations";

const sections=["Urgent","Personal","Guidance","Chatter"] as const;
export function category(m:Speech){
  if (m.priority === "urgent") return "Urgent";
  if (m.priority === "chatter") return "Chatter";
  if (m.hero || m.request || m.evening || m.priority === "request" || m.priority === "story") return "Personal";
  return "Guidance";
}
export function seen(book:Ledger,m:Speech) {
  return book.journal.some(x=>(m.id==="tour"?x.id.startsWith("tour-"):x.id===m.id)&&x.text===m.text);
}
export function unreadMail(book:Ledger,m:Speech) {
  return (category(m)==="Urgent"||category(m)==="Personal")&&!seen(book,m);
}
export function Inbox({queue,book,open}:{queue:Speech[];book:Ledger;open:(id:string)=>void}){
  const items=queue.filter(m=>m.id!=="quiet");
  const [section,set]=useState(()=>sections.find(s=>items.some(m=>category(m)===s&&unreadMail(book,m)))??sections.find(s=>items.some(m=>category(m)===s))??"Guidance");
  const [onlyUnread,filter]=useState(false);
  const waiting=items.filter(m=>unreadMail(book,m));
  const rows=(onlyUnread?waiting:items).filter(m=>category(m)===section).sort((a,b)=>
    Number(b.priority==="urgent")-Number(a.priority==="urgent")||Number(seen(book,a))-Number(seen(book,b)));
  const groups=new Map<string,Speech[]>();
  for(const m of rows) {
    const key=m.hero?.id??m.id;
    groups.set(key,[...(groups.get(key)??[]),m]);
  }
  return <>
    <strong>Inbox</strong> <button className="link small" aria-pressed={onlyUnread}
      onClick={()=>{filter(!onlyUnread);if(!onlyUnread&&waiting.length)set(category(waiting[0]!));}}>
      {onlyUnread?"Show all":"Unread only ("+waiting.length+")"}</button>
    <div className="speaker-nav" style={{flexWrap:"wrap"}}>{sections.map(s=><button key={s} aria-pressed={section===s}
      onClick={()=>set(s)}>{s} · {(onlyUnread?waiting:items).filter(m=>category(m)===s).length}</button>)}</div>
    <div className="guild-book" key={section}>
      {!rows.length&&<p>Nothing waiting here.</p>}
      {Array.from(groups,([key,messages])=><section key={key}>
        {messages.length>1&&<strong>{messages[0]!.hero?.name} · {messages.length} messages</strong>}
        {messages.map(m=><div key={m.id}>
        <button className="link small" style={{textAlign:"left",whiteSpace:"normal"}} onClick={()=>open(m.id)}>
          {m.evening?"Timed · ":""}{m.priority==="urgent"?"Urgent · ":unreadMail(book,m)?"New · ":""}{m.hero?.name??"Advisor"} · {m.title}
        </button>
        <div className="muted small">{m.text.length>86?m.text.slice(0,83)+"…":m.text}</div>
        </div>)}
      </section>)}
    </div>
    <small>Unread counts urgent and personal messages. Past conversations are in Journal.</small>
  </>;
}
